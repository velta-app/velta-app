"use client";

import * as React from "react";
import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { Loader2, Minus, Plus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { emitMutation } from "@/lib/data-bus";
import { formatCurrency, type Currency } from "@/lib/utils";
import type { Tag } from "@/types";

/** The project's money on hand, editable in place. */
export function ProjectMoneyCard({ tag }: { tag: Tag }) {
  const supabase = React.useMemo(() => createClient(), []);
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const cur = tag.budget_currency as Currency;
  const has = tag.cash_available != null;

  function start() {
    setValue(has ? String(tag.cash_available) : "");
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = value.trim() === "" ? null : Number(value);
    if (n != null && (!Number.isFinite(n) || n < 0)) {
      toast.error("Enter an amount of 0 or more");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("tags")
      .update({ cash_available: n, cash_updated_at: new Date().toISOString() })
      .eq("id", tag.id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Project money updated");
    emitMutation("tags");
    setEditing(false);
  }

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Wallet className="h-3.5 w-3.5" /> Project money
        </div>
        {editing ? (
          <form onSubmit={save} className="flex gap-2">
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={`Amount in ${cur}`}
              autoFocus
              className="tabular-nums"
              aria-label={`Project money in ${cur}`}
            />
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save
            </Button>
          </form>
        ) : (
          <button type="button" onClick={start} className="block w-full text-left">
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {has ? formatCurrency(Number(tag.cash_available), cur) : "Add money"}
            </p>
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>
              {has
                ? `${tag.cash_from_funds ? "Set aside from your money" : "Tracked separately"}${
                    tag.cash_updated_at
                      ? ` · updated ${formatDistanceToNowStrict(parseISO(tag.cash_updated_at), { addSuffix: true })}`
                      : ""
                  } · tap to update`
                : "How much the project has today, even with no revenue yet"}
            </p>
          </button>
        )}
      </CardContent>
    </Card>
  );
}

/** Team size stepper; per-member subscriptions follow it. */
export function ProjectTeamCard({
  tag,
  perMemberCount,
  monthlyCost,
  currency,
}: {
  tag: Tag;
  perMemberCount: number;
  monthlyCost: number;
  currency: Currency;
}) {
  const supabase = React.useMemo(() => createClient(), []);
  const [busy, setBusy] = React.useState(false);

  async function change(delta: number) {
    const next = Math.min(10000, Math.max(1, tag.team_size + delta));
    if (next === tag.team_size) return;
    setBusy(true);
    const { error } = await supabase.from("tags").update({ team_size: next }).eq("id", tag.id);
    setBusy(false);
    if (error) toast.error(error.message);
    else emitMutation("tags");
  }

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Users className="h-3.5 w-3.5" /> Team
        </div>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => change(-1)}
            disabled={busy || tag.team_size <= 1}
            aria-label="Remove a member"
          >
            <Minus />
          </Button>
          <p className="min-w-16 text-center text-2xl font-semibold tabular-nums">
            {tag.team_size}
          </p>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={() => change(1)}
            disabled={busy}
            aria-label="Add a member"
          >
            <Plus />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {perMemberCount > 0
            ? `${perMemberCount} per-member subscription${perMemberCount === 1 ? "" : "s"}`
            : "No per-member subscriptions yet"}
          {monthlyCost > 0 &&
            ` · ${formatCurrency(monthlyCost / tag.team_size, currency)}/mo per member`}
        </p>
      </CardContent>
    </Card>
  );
}
