"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageSection } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { ItemRow } from "@/components/plans/item-row";
import { Warnings } from "@/components/budget/warnings";
import { BudgetBar } from "@/components/tags/budget-bar";
import { CashFlowChart } from "@/components/projects/cash-flow-chart";
import { ProjectMoneyCard, ProjectTeamCard } from "@/components/projects/money-card";
import { useBudget } from "@/hooks/use-budget";
import { useDialogStore } from "@/lib/dialog-store";
import { convert } from "@/lib/budget";
import { HORIZONS } from "@/lib/constants";
import { computeProject, type ProjectSummary } from "@/lib/projects";
import { cn, formatCurrency, type Currency } from "@/lib/utils";
import type { PlannedItem } from "@/types";

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const { tags, items, buckets, tagIdsByItem, currency, rate, loading } = useBudget();
  const { openItem, openTag } = useDialogStore();
  const [horizon, setHorizon] = React.useState(12);
  const tag = tags.find((t) => t.id === id);
  const bucketById = new Map(buckets.map((b) => [b.id, b]));

  const tagged = React.useMemo(
    () => items.filter((i) => (tagIdsByItem.get(i.id) ?? []).includes(id)),
    [items, tagIdsByItem, id]
  );
  const summary = React.useMemo(
    () => (tag ? computeProject(tag, tagged, currency, rate, horizon) : null),
    [tag, tagged, currency, rate, horizon]
  );

  if (loading) {
    return (
      <PageSection className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40" />
      </PageSection>
    );
  }

  if (!tag || !summary) {
    return (
      <PageSection className="mx-auto max-w-3xl">
        <EmptyState
          title="Project not found"
          description="It may have been deleted."
          action={
            <Button asChild variant="outline">
              <Link href="/projects">Back to projects</Link>
            </Button>
          }
        />
      </PageSection>
    );
  }

  const s = summary;
  const toDisplay = (i: PlannedItem) =>
    convert(Number(i.amount), i.currency as Currency, currency, rate);
  const add = (initial: Partial<PlannedItem>) => openItem(initial, [tag.id]);
  const row = (i: PlannedItem) => (
    <ItemRow
      key={i.id}
      item={i}
      bucket={i.bucket_id ? bucketById.get(i.bucket_id) : null}
      displayAmount={toDisplay(i)}
      displayCurrency={currency}
    />
  );
  const hasActivity = s.months.some((m) => m.setup || m.running || m.revenue);
  const fmt = (n: number) => formatCurrency(n, currency);

  return (
    <div className="mx-auto max-w-4xl">
      <PageSection className="space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/projects" aria-label="Back to projects">
              <ArrowLeft />
            </Link>
          </Button>
          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tag.color }} />
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight md:text-2xl">
            {tag.is_project ? tag.name : `#${tag.name}`}
          </h1>
          <Button variant="outline" size="sm" onClick={() => openTag(tag)}>
            <Pencil /> Edit
          </Button>
        </div>
        {tag.note && <p className="text-sm text-muted-foreground">{tag.note}</p>}

        {!tag.is_project ? (
          <Card>
            <CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
              <p className="text-muted-foreground">
                This is a plain tag, so its expenses still count in your general budget.
                Make it a project to plan it separately.
              </p>
              <Button size="sm" variant="outline" onClick={() => openTag({ ...tag, is_project: true })}>
                Make it a project
              </Button>
            </CardContent>
          </Card>
        ) : (
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Expenses tagged with this project are kept out of your general budget, forecast and
            expense list.
            {tag.cash_available != null &&
              (tag.cash_from_funds
                ? " Its cash is set aside from your Money total."
                : " Its cash is tracked separately from your Money total.")}
          </p>
        )}

        {tag.is_project && (
          <div className="grid gap-3 sm:grid-cols-2">
            <ProjectMoneyCard tag={tag} />
            <ProjectTeamCard
              tag={tag}
              perMemberCount={tagged.filter((i) => i.per_member && i.is_active).length}
              monthlyCost={s.monthlyCost}
              currency={currency}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Key numbers</h2>
          <SegmentedControl
            size="sm"
            value={String(horizon)}
            onChange={(v) => setHorizon(Number(v))}
            options={HORIZONS.map((h) => ({ value: String(h.value), label: h.label }))}
          />
        </div>

        <Metrics s={s} fmt={fmt} horizon={horizon} onSetCash={() => openTag(tag)} />

        {tag.is_project && (s.setupBudget != null || s.monthlyBudget != null) && (
          <Card>
            <CardContent className="space-y-3 p-4">
              <p className="text-sm font-semibold">Budget</p>
              <BudgetBar label="Setup" value={s.setupTotal} budget={s.setupBudget} currency={currency} />
              <BudgetBar
                label="Monthly running costs"
                value={s.monthlyCost}
                budget={s.monthlyBudget}
                currency={currency}
                suffix="/mo"
              />
            </CardContent>
          </Card>
        )}

        <Warnings warnings={s.warnings} />

        {hasActivity && (
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">Forecast</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {fmt(s.horizonCost)} out · {fmt(s.horizonRevenue)} in
                </p>
              </div>
              <CashFlowChart months={s.months} currency={currency} />
              <ForecastTable s={s} currency={currency} />
            </CardContent>
          </Card>
        )}

        {s.topCosts.length > 0 && (
          <Card>
            <CardContent className="space-y-3 p-4">
              <p className="text-sm font-semibold">Where running costs go</p>
              {s.topCosts.map((c) => (
                <div key={c.item.id} className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate">{c.item.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {fmt(c.monthly)}/mo · {Math.round(c.share * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(2, c.share * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Group
          title="Setup costs"
          hint="One-time: development, design, legal, launch…"
          items={s.setup}
          render={row}
          onAdd={() => add({ frequency: "one_time" })}
        />
        <Group
          title="Running costs"
          hint="Recurring: hosting, domains, tools, subscriptions…"
          items={s.recurring}
          render={row}
          onAdd={() => add({ frequency: "monthly" })}
        />
        <Group
          title="Revenue"
          hint="Subscriptions, one-off sales, investment…"
          items={s.revenue}
          render={row}
          onAdd={() => add({ kind: "income", frequency: "monthly" })}
        />
        {s.paused.length > 0 && (
          <Group
            title="Ideas & paused"
            hint="Not counted in this project's numbers"
            items={s.paused}
            render={row}
          />
        )}
      </PageSection>
    </div>
  );
}

function Metrics({
  s,
  fmt,
  horizon,
  onSetCash,
}: {
  s: ProjectSummary;
  fmt: (n: number) => string;
  horizon: number;
  onSetCash: () => void;
}) {
  const runway =
    s.runwayMonths == null
      ? { value: "—", hint: "Set project cash", action: onSetCash }
      : s.runwayMonths === Infinity
        ? { value: "Covered", hint: `${fmt(s.cash ?? 0)} lasts` }
        : {
            value: `${s.runwayMonths} mo`,
            hint: s.cashOutMonth
              ? `Cash out ${format(s.cashOutMonth.start, "MMM yyyy")}`
              : `Beyond ${horizon} mo`,
            tone: s.runwayMonths < 3 ? ("bad" as const) : s.runwayMonths < 6 ? ("warn" as const) : undefined,
          };

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat
        label="Runway"
        value={runway.value}
        hint={runway.hint}
        tone={"tone" in runway ? runway.tone : undefined}
        onClick={"action" in runway ? runway.action : undefined}
      />
      <Stat
        label="MRR"
        value={fmt(s.mrrNow)}
        hint={
          s.mrrEnd !== s.mrrNow
            ? `${fmt(s.mrrEnd)} in ${horizon} mo · ARR ${fmt(s.mrrEnd * 12)}`
            : s.mrrNow > 0
              ? `ARR ${fmt(s.mrrNow * 12)}`
              : "No revenue yet"
        }
      />
      <Stat
        label="Burn / month"
        value={fmt(s.monthlyCost)}
        hint={s.netBurnNow > 0 ? `Net burn ${fmt(s.netBurnNow)}` : s.monthlyCost > 0 ? "Covered by revenue" : "No running costs"}
      />
      <Stat
        label="Break-even"
        value={s.profitableMonth ? format(s.profitableMonth.start, "MMM yyyy") : s.revenue.length ? "Not yet" : "—"}
        hint={
          s.paybackMonth
            ? `Setup paid back ${format(s.paybackMonth.start, "MMM yy")}`
            : s.profitableMonth
              ? "Revenue ≥ running costs"
              : s.revenue.length
                ? `Not within ${horizon} mo`
                : "Add expected revenue"
        }
        tone={s.profitableMonth ? "good" : undefined}
      />
      <Stat
        label="Setup"
        value={fmt(s.setupTotal)}
        hint={s.setupSpent > 0 ? `${fmt(s.setupSpent)} spent · ${fmt(s.setupRemaining)} left` : `${s.setup.length} item${s.setup.length === 1 ? "" : "s"}`}
      />
      <Stat
        label="Cash needed"
        value={fmt(s.peakCashNeed)}
        hint={
          s.cash == null
            ? `Peak over ${horizon} mo`
            : s.shortfall > 0
              ? `${fmt(s.shortfall)} short`
              : `Covered by ${fmt(s.cash)}`
        }
        tone={s.cash != null ? (s.shortfall > 0 ? "bad" : "good") : undefined}
      />
      <Stat
        label="Customers to break even"
        value={s.breakEvenCustomers != null ? String(s.breakEvenCustomers) : "—"}
        hint={
          s.unitPrice != null
            ? `At ${fmt(s.unitPrice)}/mo · ~${s.customersNow ?? 0} now`
            : "Set a price per customer"
        }
        onClick={s.unitPrice == null ? onSetCash : undefined}
      />
      <Stat
        label="Net / month"
        value={s.revenue.length || s.monthlyCost ? `${s.netMonthly < 0 ? "−" : "+"}${fmt(Math.abs(s.netMonthly))}` : "—"}
        hint="Once all revenue starts"
        tone={s.revenue.length ? (s.netMonthly >= 0 ? "good" : "bad") : undefined}
      />
    </div>
  );
}

function ForecastTable({ s, currency }: { s: ProjectSummary; currency: Currency }) {
  const withCash = s.cash != null;
  // Plain numbers keep five columns readable on a phone; the currency is in the caption.
  const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const fmt = (n: number) => (n < 0 ? `−${nf.format(-n)}` : nf.format(n));
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full text-xs tabular-nums">
        <caption className="caption-bottom pt-2 text-left text-[11px] text-muted-foreground">
          Amounts in {currency}. {withCash ? "Cash starts from the project's cash." : "Cumulative ignores any cash on hand."}
        </caption>
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-1.5 pr-2 font-medium">Month</th>
            <th className="py-1.5 pr-2 text-right font-medium">Costs</th>
            <th className="py-1.5 pr-2 text-right font-medium">Revenue</th>
            <th className="py-1.5 pr-2 text-right font-medium">Net</th>
            <th className="py-1.5 text-right font-medium">{withCash ? "Cash" : "Cumulative"}</th>
          </tr>
        </thead>
        <tbody>
          {s.months.map((m) => {
            const end = withCash ? m.balance : m.cumulative;
            return (
              <tr key={m.key} className="border-b border-border/60 last:border-0">
                <td className="py-1.5 pr-2">{format(m.start, "MMM yy")}</td>
                <td className="py-1.5 pr-2 text-right">{m.setup + m.running ? fmt(m.setup + m.running) : "—"}</td>
                <td className="py-1.5 pr-2 text-right">{m.revenue ? fmt(m.revenue) : "—"}</td>
                <td className={cn("py-1.5 pr-2 text-right", m.net < 0 ? "text-destructive" : m.net > 0 && "text-apple-700 dark:text-apple-400")}>
                  {m.net ? formatCurrencySigned(m.net, fmt) : "—"}
                </td>
                <td className={cn("py-1.5 text-right font-medium", end < 0 && "text-destructive")}>{fmt(end)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function formatCurrencySigned(n: number, fmt: (n: number) => string) {
  return `${n < 0 ? "−" : "+"}${fmt(Math.abs(n))}`;
}

function Stat({
  label,
  value,
  hint,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "good" | "warn" | "bad";
  onClick?: () => void;
}) {
  const body = (
    <CardContent className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 truncate text-lg font-semibold tabular-nums",
          tone === "bad" && "text-destructive",
          tone === "warn" && "text-amber-600 dark:text-amber-400"
        )}
      >
        {value}
      </p>
      <p
        className={cn(
          "truncate text-[11px] text-muted-foreground",
          tone === "good" && "text-apple-700 dark:text-apple-400",
          onClick && "underline underline-offset-2"
        )}
      >
        {hint}
      </p>
    </CardContent>
  );
  return onClick ? (
    <Card className="cursor-pointer transition-colors hover:bg-muted/40" onClick={onClick}>
      {body}
    </Card>
  ) : (
    <Card>{body}</Card>
  );
}

function Group({
  title,
  hint,
  items,
  render,
  onAdd,
}: {
  title: string;
  hint: string;
  items: PlannedItem[];
  render: (i: PlannedItem) => React.ReactNode;
  onAdd?: () => void;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-sm font-semibold">
            {title} <span className="font-normal text-muted-foreground">{items.length}</span>
          </h2>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {onAdd && (
          <Button variant="ghost" size="sm" onClick={onAdd}>
            <Plus /> Add
          </Button>
        )}
      </div>
      {items.length > 0 && (
        <Card>
          <CardContent className="divide-y divide-border px-4 py-1">{items.map(render)}</CardContent>
        </Card>
      )}
    </section>
  );
}
