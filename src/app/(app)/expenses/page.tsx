"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { parseISO, startOfDay } from "date-fns";
import { Plus, Receipt, SlidersHorizontal, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { PageHeader, PageSection } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ItemRow } from "@/components/plans/item-row";
import { ExpensesTabs } from "@/components/plans/expenses-tabs";
import { useBudget } from "@/hooks/use-budget";
import { useDialogStore } from "@/lib/dialog-store";
import { convert, monthlyEquivalent, nextOccurrence } from "@/lib/budget";
import { FREQUENCIES, type Frequency } from "@/lib/constants";
import { cn, formatCurrency, type Currency } from "@/lib/utils";
import type { PlannedItem } from "@/types";

export default function ExpensesPage() {
  return (
    <React.Suspense fallback={<PageSection><Skeleton className="h-60" /></PageSection>}>
      <Expenses />
    </React.Suspense>
  );
}

function Expenses() {
  const {
    generalItems: items,
    projectItemIds,
    buckets,
    tags: allTags,
    tagIdsByItem,
    loading,
    currency,
    rate,
  } = useBudget();
  // Project expenses live on their project page; only plain tags filter here.
  const tags = allTags.filter((t) => !t.is_project);
  const projectCount = projectItemIds.size;
  const openItem = useDialogStore((s) => s.openItem);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filter = params.get("bucket"); // bucket id | "none" | null
  const freqs = new Set(
    (params.get("freq") ?? "").split(",").filter(Boolean) as Frequency[]
  );
  const kind = (params.get("type") ?? "all") as "all" | "expense" | "income";
  const showInactive = params.get("inactive") === "1";
  const tagFilter = new Set((params.get("tags") ?? "").split(",").filter(Boolean));
  const today = startOfDay(new Date());
  const bucketById = new Map(buckets.map((b) => [b.id, b]));
  const bucketIds = new Set(buckets.map((b) => b.id));

  // Home-screen shortcut: /expenses?new=1 opens the add sheet.
  const wantsNew = params.get("new") === "1";
  React.useEffect(() => {
    if (!wantsNew) return;
    openItem();
    router.replace(pathname, { scroll: false });
  }, [wantsNew, openItem, router, pathname]);

  /** Update one or more filters in the URL, dropping empty/default values. */
  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    next.delete("new");
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const setFilter = (v: string | null) => setParams({ bucket: v });
  const toggleFreq = (f: Frequency) => {
    const n = new Set(freqs);
    if (n.has(f)) n.delete(f);
    else n.add(f);
    setParams({ freq: [...n].join(",") || null });
  };
  const toggleTag = (id: string) => {
    const n = new Set(tagFilter);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setParams({ tags: [...n].join(",") || null });
  };
  const clearFilters = () =>
    setParams({ bucket: null, freq: null, type: null, tags: null });

  const isInactive = (i: PlannedItem) =>
    !i.is_active || !nextOccurrence(i, today);

  // Everything except the inactive switch, so we can count what it hides.
  const matching = items.filter((i) => {
    if (kind !== "all" && i.kind !== kind) return false;
    if (freqs.size && !freqs.has(i.frequency as Frequency)) return false;
    if (tagFilter.size) {
      const ids = tagIdsByItem.get(i.id) ?? [];
      if (!ids.some((id) => tagFilter.has(id))) return false;
    }
    if (!filter) return true;
    if (i.kind === "income") return false;
    if (filter === "none") return !i.bucket_id || !bucketIds.has(i.bucket_id);
    return i.bucket_id === filter;
  });
  const inactiveCount = matching.filter(isInactive).length;
  const visible = showInactive
    ? matching
    : matching.filter((i) => !isInactive(i));
  const extraFilters = freqs.size + tagFilter.size + (kind !== "all" ? 1 : 0);
  const anyFilter = Boolean(filter) || extraFilters > 0;

  const toDisplay = (i: PlannedItem, amount = Number(i.amount)) =>
    convert(amount, i.currency as Currency, currency, rate);

  const recurring = visible
    .filter((i) => i.kind === "expense" && i.frequency !== "one_time")
    .sort(
      (a, b) =>
        Number(isInactive(a)) - Number(isInactive(b)) ||
        toDisplay(b, monthlyEquivalent(b)) - toDisplay(a, monthlyEquivalent(a))
    );
  const oneTime = visible
    .filter((i) => i.kind === "expense" && i.frequency === "one_time")
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  // Group by date, not activity, so a paused future plan stays under "One-time".
  const isPastDate = (i: PlannedItem) => startOfDay(parseISO(i.start_date)) < today;
  const upcomingOneTime = oneTime.filter((i) => !isPastDate(i));
  const pastOneTime = oneTime.filter(isPastDate);
  const income = visible.filter((i) => i.kind === "income");

  const monthlyTotal = recurring
    .filter((i) => !isInactive(i))
    .reduce((s, i) => s + toDisplay(i, monthlyEquivalent(i)), 0);
  const oneTimeTotal = upcomingOneTime
    .filter((i) => !isInactive(i))
    .reduce((s, i) => s + toDisplay(i), 0);

  const row = (i: PlannedItem) => {
    const next = nextOccurrence(i, today);
    return (
      <ItemRow
        key={i.id}
        item={i}
        bucket={i.bucket_id ? bucketById.get(i.bucket_id) : null}
        displayAmount={toDisplay(i)}
        displayCurrency={currency}
        muted={!next}
        subtitle={[
          !i.is_active
            ? "Paused"
            : next
              ? `Next ${next.toLocaleDateString("en-US", { month: "short", day: "numeric", year: next.getFullYear() !== today.getFullYear() ? "numeric" : undefined })}`
              : i.frequency === "one_time"
                ? "Done"
                : "Ended",
          i.kind === "income"
            ? "Income"
            : (i.bucket_id && bucketById.get(i.bucket_id)?.name) || "Not set",
        ]
          .filter(Boolean)
          .join(" · ")}
      />
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Expenses"
        description="Recurring bills, subscriptions and future plans"
        className="hidden md:flex"
        actions={
          <Button onClick={() => openItem()}>
            <Plus /> New
          </Button>
        }
      />
      <PageSection className="space-y-4">
        <ExpensesTabs />
        {projectCount > 0 && (
          <p className="px-1 text-xs text-muted-foreground">
            {projectCount} expense{projectCount === 1 ? " belongs" : "s belong"} to projects and{" "}
            {projectCount === 1 ? "is" : "are"} kept out of this list, your budget and forecast.{" "}
            <Link href="/projects" className="font-medium text-foreground underline-offset-2 hover:underline">
              See projects
            </Link>
          </p>
        )}

        {/* filter chips */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:flex-wrap md:px-0">
          <Chip active={!filter} onClick={() => setFilter(null)}>
            All
          </Chip>
          {buckets.map((b) => (
            <Chip
              key={b.id}
              active={filter === b.id}
              color={b.color}
              onClick={() => setFilter(b.id)}
            >
              {b.name}
            </Chip>
          ))}
          <Chip active={filter === "none"} onClick={() => setFilter("none")}>
            Not set
          </Chip>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9">
                <SlidersHorizontal /> Filters
                {extraFilters > 0 && (
                  <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                    {extraFilters}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] space-y-4 p-4">
              <div className="space-y-2">
                <Label>Type</Label>
                <SegmentedControl
                  size="sm"
                  value={kind}
                  onChange={(v) => setParams({ type: v === "all" ? null : v })}
                  options={[
                    { value: "all", label: "All" },
                    { value: "expense", label: "Expenses" },
                    { value: "income", label: "Income" },
                  ]}
                />
              </div>
              {tags.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Tags</Label>
                    {tagFilter.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setParams({ tags: null })}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Any
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((t) => {
                      const on = tagFilter.has(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleTag(t.id)}
                          className={cn(
                            "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                            on
                              ? "border-transparent text-white"
                              : "border-border text-muted-foreground hover:bg-muted"
                          )}
                          style={on ? { backgroundColor: t.color } : undefined}
                        >
                          #{t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>How often</Label>
                  {freqs.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setParams({ freq: null })}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Any
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {FREQUENCIES.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={freqs.has(f.value)}
                      onClick={() => toggleFreq(f.value)}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-xs font-medium transition-colors",
                        freqs.has(f.value)
                          ? "border-primary bg-accent text-accent-foreground"
                          : "border-border text-muted-foreground hover:bg-muted"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              {anyFilter && (
                <Button variant="ghost" size="sm" className="w-full" onClick={clearFilters}>
                  <X /> Clear filters
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            Show inactive
            {!showInactive && inactiveCount > 0 && (
              <span className="tabular-nums">({inactiveCount})</span>
            )}
            <Switch
              checked={showInactive}
              onCheckedChange={(v) => setParams({ inactive: v ? "1" : null })}
              aria-label="Show paused and ended expenses"
            />
          </label>
        </div>

        {(freqs.size > 0 || tagFilter.size > 0 || kind !== "all") && (
          <div className="flex flex-wrap gap-1.5">
            {kind !== "all" && (
              <ActiveTag onRemove={() => setParams({ type: null })}>
                {kind === "income" ? "Income" : "Expenses"}
              </ActiveTag>
            )}
            {tags
              .filter((t) => tagFilter.has(t.id))
              .map((t) => (
                <ActiveTag key={t.id} onRemove={() => toggleTag(t.id)}>
                  #{t.name}
                </ActiveTag>
              ))}
            {FREQUENCIES.filter((f) => freqs.has(f.value)).map((f) => (
              <ActiveTag key={f.value} onRemove={() => toggleFreq(f.value)}>
                {f.label}
              </ActiveTag>
            ))}
          </div>
        )}

        {loading ? (
          <Skeleton className="h-60" />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={
              items.length === 0
                ? "No planned expenses yet"
                : anyFilter || inactiveCount > 0
                  ? "Nothing matches these filters"
                  : "Nothing here yet"
            }
            description={
              items.length === 0
                ? "Add rent, subscriptions, insurance, a trip — anything that will cost you money."
                : !showInactive && inactiveCount > 0
                  ? `${inactiveCount} paused or ended item${inactiveCount === 1 ? " is" : "s are"} hidden.`
                  : "Try another category or frequency."
            }
            action={
              items.length > 0 && anyFilter ? (
                <Button variant="outline" onClick={clearFilters}>
                  <X /> Clear filters
                </Button>
              ) : (
                <Button onClick={() => openItem({ bucket_id: filter && filter !== "none" ? filter : null })}>
                  <Plus /> Add expense
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Recurring</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatCurrency(monthlyTotal, currency)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">per month, on average</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">One-time ahead</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatCurrency(oneTimeTotal, currency)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {upcomingOneTime.length} planned
                  </p>
                </CardContent>
              </Card>
            </div>

            <Group title="Recurring" items={recurring} render={row} />
            <Group title="One-time" items={upcomingOneTime} render={row} />
            <Group title="Expected income" items={income} render={row} />
            <Group title="Past one-time" items={pastOneTime} render={row} />
          </>
        )}
      </PageSection>
    </div>
  );
}

function Group({
  title,
  items,
  render,
}: {
  title: string;
  items: PlannedItem[];
  render: (i: PlannedItem) => React.ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-sm font-semibold">
        {title} <span className="font-normal text-muted-foreground">{items.length}</span>
      </h2>
      <Card>
        <CardContent className="divide-y divide-border px-4 py-1">
          {items.map(render)}
        </CardContent>
      </Card>
    </section>
  );
}

function ActiveTag({
  onRemove,
  children,
}: {
  onRemove: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/70"
      aria-label={`Remove filter`}
    >
      {children}
      <X className="h-3 w-3 text-muted-foreground" />
    </button>
  );
}

function Chip({
  active,
  color,
  onClick,
  children,
}: {
  active: boolean;
  color?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border text-muted-foreground hover:bg-muted"
      )}
    >
      {color && (
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      )}
      {children}
    </button>
  );
}
