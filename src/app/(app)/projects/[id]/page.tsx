"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageSection } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ItemRow } from "@/components/plans/item-row";
import { Warnings } from "@/components/budget/warnings";
import { MonthlyChart } from "@/components/forecast/monthly-chart";
import { BudgetBar } from "@/components/tags/budget-bar";
import { useBudget } from "@/hooks/use-budget";
import { useDialogStore } from "@/lib/dialog-store";
import { computeBudget, convert } from "@/lib/budget";
import { computeProject } from "@/lib/projects";
import { cn, formatCurrency, type Currency } from "@/lib/utils";
import type { PlannedItem } from "@/types";

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const { tags, items, buckets, tagIdsByItem, currency, rate, loading } = useBudget();
  const { openItem, openTag } = useDialogStore();
  const tag = tags.find((t) => t.id === id);
  const bucketById = new Map(buckets.map((b) => [b.id, b]));

  const tagged = React.useMemo(
    () => items.filter((i) => (tagIdsByItem.get(i.id) ?? []).includes(id)),
    [items, tagIdsByItem, id]
  );
  const summary = React.useMemo(
    () => (tag ? computeProject(tag, tagged, currency, rate) : null),
    [tag, tagged, currency, rate]
  );
  const months = React.useMemo(
    () =>
      computeBudget([], buckets, tagged, {
        displayCurrency: currency,
        rate,
        horizonMonths: 12,
        includeIncome: false,
        safetyBuffer: 0,
      }).months,
    [buckets, tagged, currency, rate]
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
  const hasCosts = s.setup.length + s.recurring.length > 0;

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

        {/* headline numbers */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Setup (one-time)" value={formatCurrency(s.setupTotal, currency)} hint={s.setupSpent > 0 ? `${formatCurrency(s.setupSpent, currency)} already spent` : `${s.setup.length} item${s.setup.length === 1 ? "" : "s"}`} />
          <Stat label="Running costs" value={`${formatCurrency(s.monthlyCost, currency)}/mo`} hint={`${formatCurrency(s.monthlyCost * 12, currency)}/yr`} />
          <Stat
            label="Revenue"
            value={`${formatCurrency(s.monthlyRevenue, currency)}/mo`}
            hint={s.revenue.length ? (s.netMonthly >= 0 ? `Net +${formatCurrency(s.netMonthly, currency)}/mo` : `Net −${formatCurrency(-s.netMonthly, currency)}/mo`) : "None planned"}
            tone={s.revenue.length ? (s.netMonthly >= 0 ? "good" : "bad") : undefined}
          />
          <Stat
            label="Next 12 months"
            value={formatCurrency(s.next12Cost, currency)}
            hint={s.breakEvenMonths != null ? (s.breakEvenMonths === 0 ? "Setup already covered" : `Break-even in ~${s.breakEvenMonths} mo`) : "total cost"}
          />
        </div>

        {tag.is_project ? (
          <Card>
            <CardContent className="space-y-3 p-4">
              <p className="text-sm font-semibold">Budget</p>
              {s.setupBudget == null && s.monthlyBudget == null ? (
                <p className="text-sm text-muted-foreground">
                  No budget set.{" "}
                  <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => openTag(tag)}>
                    Add one
                  </button>{" "}
                  to get warnings when the plan goes over.
                </p>
              ) : (
                <>
                  <BudgetBar label="Setup" value={s.setupTotal} budget={s.setupBudget} currency={currency} />
                  <BudgetBar label="Monthly running costs" value={s.monthlyCost} budget={s.monthlyBudget} currency={currency} suffix="/mo" />
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
              <p className="text-muted-foreground">Want a setup and monthly budget for this tag?</p>
              <Button size="sm" variant="outline" onClick={() => openTag({ ...tag, is_project: true })}>
                Make it a project
              </Button>
            </CardContent>
          </Card>
        )}

        <Warnings warnings={s.warnings} />

        {hasCosts && (
          <Card>
            <CardContent className="p-4">
              <p className="mb-3 text-sm font-semibold">Cost per month</p>
              <MonthlyChart months={months} buckets={buckets} currency={currency} />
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
          hint="Expected income from the project"
          items={s.revenue}
          render={row}
          onAdd={() => add({ kind: "income", frequency: "monthly" })}
        />
        {s.paused.length > 0 && (
          <Group
            title="Ideas & paused"
            hint="Not counted in totals or your main budget"
            items={s.paused}
            render={row}
          />
        )}

        <Button variant="link" asChild className="px-1">
          <Link href={`/expenses?tags=${tag.id}&inactive=1`}>See all in Expenses</Link>
        </Button>
      </PageSection>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "good" | "bad";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 truncate text-lg font-semibold tabular-nums">{value}</p>
        <p
          className={cn(
            "truncate text-[11px] text-muted-foreground",
            tone === "good" && "text-apple-700 dark:text-apple-400",
            tone === "bad" && "text-destructive"
          )}
        >
          {hint}
        </p>
      </CardContent>
    </Card>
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
