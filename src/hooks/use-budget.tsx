"use client";

import * as React from "react";
import { differenceInHours, parseISO } from "date-fns";
import { createClient } from "@/lib/supabase/client";
import { useMutationListener } from "@/lib/data-bus";
import { computeBudget, convert, type BudgetSummary } from "@/lib/budget";
import { createChannelName, type Currency } from "@/lib/utils";
import { useSession } from "@/hooks/use-session";
import type { TablesUpdate } from "@/lib/supabase/types";
import type { Bucket, Fund, ItemView, PlannedItem, Tag } from "@/types";

interface BudgetData {
  funds: Fund[];
  buckets: Bucket[];
  /** Every planned item, project ones included (amounts include seats). */
  items: ItemView[];
  /** Items not tagged with any project — what the general budget uses. */
  generalItems: ItemView[];
  projectItemIds: Set<string>;
  tags: Tag[];
  /** Tag ids per planned item id. */
  tagIdsByItem: Map<string, string[]>;
  loading: boolean;
  summary: BudgetSummary;
  currency: Currency;
  rate: number;
  horizon: number;
  reload: () => Promise<void>;
}

const BudgetContext = React.createContext<BudgetData | undefined>(undefined);

/**
 * Loads funds, buckets and planned items once for the whole app and keeps
 * them fresh via local mutation events + Supabase realtime. All screens read
 * from here so navigation between tabs is instant on mobile.
 */
export function BudgetProvider({ children }: { children: React.ReactNode }) {
  const supabase = React.useMemo(() => createClient(), []);
  const { user, profile, refresh } = useSession();
  const [funds, setFunds] = React.useState<Fund[]>([]);
  const [buckets, setBuckets] = React.useState<Bucket[]>([]);
  const [rawItems, setItems] = React.useState<PlannedItem[]>([]);
  const [tags, setTags] = React.useState<Tag[]>([]);
  const [links, setLinks] = React.useState<{ item_id: string; tag_id: string }[]>([]);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    const [f, b, i, t, l] = await Promise.all([
      supabase.from("funds").select("*").order("sort_order").order("created_at"),
      supabase.from("buckets").select("*").order("sort_order").order("created_at"),
      supabase.from("planned_items").select("*").order("start_date"),
      supabase.from("tags").select("*").order("name"),
      supabase.from("planned_item_tags").select("item_id, tag_id"),
    ]);
    if (f.data) setFunds(f.data);
    if (b.data) setBuckets(b.data);
    if (i.data) setItems(i.data);
    if (t.data) setTags(t.data);
    if (l.data) setLinks(l.data);
    setLoading(false);
  }, [supabase]);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
    const channel = supabase
      .channel(createChannelName("budget-changes"))
      .on("postgres_changes", { event: "*", schema: "public", table: "funds" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "buckets" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "planned_items" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "tags" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "planned_item_tags" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, load]);

  useMutationListener(["funds", "buckets", "planned_items", "tags"], load);
  useMutationListener(["profiles"], refresh);

  // Keep the USD→MXN rate fresh (once a day) when auto-update is on.
  React.useEffect(() => {
    if (!user || !profile?.fx_auto) return;
    const last = profile.fx_updated_at ? parseISO(profile.fx_updated_at) : null;
    if (last && differenceInHours(new Date(), last) < 20) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/fx", { cache: "no-store" });
        if (!res.ok) return;
        const { rate } = (await res.json()) as { rate?: number };
        if (cancelled || !rate) return;
        await supabase
          .from("profiles")
          .update({ usd_mxn_rate: rate, fx_updated_at: new Date().toISOString() })
          .eq("id", user.id);
        refresh();
      } catch {
        // offline — keep the last known rate
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, profile?.fx_auto, profile?.fx_updated_at, supabase, refresh]);

  const currency = (profile?.default_currency ?? "MXN") as Currency;
  const rate = Number(profile?.usd_mxn_rate ?? 18.5);
  const horizon = profile?.horizon_months ?? 12;
  const includeIncome = profile?.include_income ?? true;
  const safetyBuffer = Number(profile?.safety_buffer ?? 0);

  const tagIdsByItem = React.useMemo(() => {
    const m = new Map<string, string[]>();
    for (const l of links) {
      const arr = m.get(l.item_id);
      if (arr) arr.push(l.tag_id);
      else m.set(l.item_id, [l.tag_id]);
    }
    return m;
  }, [links]);

  // Seats: the stored amount is per seat; the app works with totals.
  const items = React.useMemo<ItemView[]>(() => {
    const teamOf = new Map(tags.filter((t) => t.is_project).map((t) => [t.id, t.team_size]));
    return rawItems.map((i) => {
      let seats = Math.max(1, i.seats ?? 1);
      if (i.per_member) {
        const projectId = (tagIdsByItem.get(i.id) ?? []).find((id) => teamOf.has(id));
        if (projectId) seats = Math.max(1, teamOf.get(projectId) ?? 1);
      }
      const unit = Number(i.amount);
      return { ...i, amount: unit * seats, unit_amount: unit, seat_count: seats };
    });
  }, [rawItems, tags, tagIdsByItem]);

  // Items tagged with a project belong only to that project: they are kept
  // out of the general budget, forecast, warnings and expense list.
  const projectTagIds = React.useMemo(
    () => new Set(tags.filter((t) => t.is_project).map((t) => t.id)),
    [tags]
  );
  const projectItemIds = React.useMemo(() => {
    const ids = new Set<string>();
    for (const [itemId, tagIds] of tagIdsByItem) {
      if (tagIds.some((id) => projectTagIds.has(id))) ids.add(itemId);
    }
    return ids;
  }, [tagIdsByItem, projectTagIds]);
  const generalItems = React.useMemo(
    () => items.filter((i) => !projectItemIds.has(i.id)),
    [items, projectItemIds]
  );
  // Project cash taken out of the user's money (when the project says so).
  const reserved = React.useMemo(
    () =>
      tags
        .filter((t) => t.is_project && t.cash_from_funds && t.cash_available != null)
        .reduce(
          (sum, t) =>
            sum + convert(Number(t.cash_available), t.budget_currency as Currency, currency, rate),
          0
        ),
    [tags, currency, rate]
  );

  const summary = React.useMemo(
    () =>
      computeBudget(funds, buckets, generalItems, {
        displayCurrency: currency,
        rate,
        horizonMonths: horizon,
        includeIncome,
        safetyBuffer,
        reserved,
      }),
    [funds, buckets, generalItems, currency, rate, horizon, includeIncome, safetyBuffer, reserved]
  );

  const value = React.useMemo(
    () => ({
      funds,
      buckets,
      items,
      generalItems,
      projectItemIds,
      tags,
      tagIdsByItem,
      loading,
      summary,
      currency,
      rate,
      horizon,
      reload: load,
    }),
    [funds, buckets, items, generalItems, projectItemIds, tags, tagIdsByItem, loading, summary, currency, rate, horizon, load]
  );

  return <BudgetContext.Provider value={value}>{children}</BudgetContext.Provider>;
}

export function useBudget() {
  const ctx = React.useContext(BudgetContext);
  if (!ctx) throw new Error("useBudget must be used inside <BudgetProvider>");
  return ctx;
}

/** Update a profile preference and refresh the session. */
export function useUpdateProfile() {
  const supabase = React.useMemo(() => createClient(), []);
  const { user, refresh } = useSession();
  return React.useCallback(
    async (patch: TablesUpdate<"profiles">) => {
      if (!user) return { error: new Error("Not signed in") };
      const { error } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", user.id);
      if (!error) await refresh();
      return { error };
    },
    [supabase, user, refresh]
  );
}
