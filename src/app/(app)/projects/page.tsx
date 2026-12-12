"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight, FolderKanban, Plus, Tag as TagIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, PageSection } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ExpensesTabs } from "@/components/plans/expenses-tabs";
import { useBudget } from "@/hooks/use-budget";
import { useDialogStore } from "@/lib/dialog-store";
import { BudgetBar } from "@/components/tags/budget-bar";
import { computeProject, type ProjectSummary } from "@/lib/projects";
import { cn, formatCurrency, type Currency } from "@/lib/utils";
import type { Tag } from "@/types";

export default function ProjectsPage() {
  const { tags, items, tagIdsByItem, currency, rate, loading } = useBudget();
  const openTag = useDialogStore((s) => s.openTag);

  const rows = React.useMemo(
    () =>
      tags.map((tag) => {
        const tagged = items.filter((i) => (tagIdsByItem.get(i.id) ?? []).includes(tag.id));
        return { tag, count: tagged.length, summary: computeProject(tag, tagged, currency, rate) };
      }),
    [tags, items, tagIdsByItem, currency, rate]
  );
  const projects = rows.filter((r) => r.tag.is_project);
  const plainTags = rows.filter((r) => !r.tag.is_project);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Projects & tags"
        description="Group expenses across categories and plan budgets for projects"
        className="hidden md:flex"
        actions={
          <Button onClick={() => openTag({ is_project: true })}>
            <Plus /> New project
          </Button>
        }
      />
      <PageSection className="space-y-4">
        <ExpensesTabs />

        {loading ? (
          <Skeleton className="h-48" />
        ) : tags.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects or tags yet"
            description="Tag expenses to group them (e.g. #MySaaS), or create a project to plan its setup and monthly budget."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => openTag({ is_project: true })}>
                  <Plus /> New project
                </Button>
                <Button variant="outline" onClick={() => openTag()}>
                  <TagIcon /> New tag
                </Button>
              </div>
            }
          />
        ) : (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold">
                  Projects <span className="font-normal text-muted-foreground">{projects.length}</span>
                </h2>
                <Button variant="ghost" size="sm" onClick={() => openTag({ is_project: true })}>
                  <Plus /> New project
                </Button>
              </div>
              {projects.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                  Turn a tag into a project to give it a setup and monthly budget.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {projects.map((r) => (
                    <ProjectCard key={r.tag.id} tag={r.tag} summary={r.summary} count={r.count} currency={currency} />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold">
                  Tags <span className="font-normal text-muted-foreground">{plainTags.length}</span>
                </h2>
                <Button variant="ghost" size="sm" onClick={() => openTag()}>
                  <Plus /> New tag
                </Button>
              </div>
              {plainTags.length > 0 && (
                <Card>
                  <CardContent className="divide-y divide-border px-4 py-1">
                    {plainTags.map((r) => (
                      <Link
                        key={r.tag.id}
                        href={`/projects/${r.tag.id}`}
                        className="flex items-center gap-3 py-3 active:opacity-70"
                      >
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold"
                          style={{ backgroundColor: `${r.tag.color}1f`, color: r.tag.color }}
                        >
                          #
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{r.tag.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {r.count} item{r.count === 1 ? "" : "s"}
                          </p>
                        </div>
                        <p className="text-sm tabular-nums text-muted-foreground">
                          {formatCurrency(r.summary.monthlyCost, currency)}/mo
                        </p>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/50" />
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}
            </section>
          </>
        )}
      </PageSection>
    </div>
  );
}

function ProjectCard({
  tag,
  summary: s,
  count,
  currency,
}: {
  tag: Tag;
  summary: ProjectSummary;
  count: number;
  currency: Currency;
}) {
  const worst = s.warnings.find((w) => w.level === "danger") ?? s.warnings.find((w) => w.level === "warning");
  return (
    <Link href={`/projects/${tag.id}`} className="block active:opacity-80">
      <Card className="h-full">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tag.color }} />
            <p className="flex-1 truncate font-semibold">{tag.name}</p>
            <span className="text-xs text-muted-foreground">
              {count} item{count === 1 ? "" : "s"}
            </span>
          </div>
          <BudgetBar label="Setup" value={s.setupTotal} budget={s.setupBudget} currency={currency} />
          <BudgetBar label="Monthly" value={s.monthlyCost} budget={s.monthlyBudget} currency={currency} suffix="/mo" />
          <div className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>MRR {formatCurrency(s.mrrNow, currency)}</span>
            <span>
              Runway{" "}
              {s.runwayMonths == null
                ? "—"
                : s.runwayMonths === Infinity
                  ? "covered"
                  : `${s.runwayMonths} mo`}
            </span>
          </div>
          {worst && (
            <p
              className={cn(
                "text-xs font-medium",
                worst.level === "danger" ? "text-destructive" : "text-amber-600 dark:text-amber-400"
              )}
            >
              {worst.title}
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
