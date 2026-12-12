/**
 * Project (tag) math: setup vs running costs, revenue, budgets and warnings
 * for the planned items carrying one tag. Pure — no React, no Supabase.
 */
import { addMonths, startOfDay } from "date-fns";
import {
  convert,
  monthlyEquivalent,
  nextOccurrence,
  occurrencesBetween,
  type BudgetWarning,
} from "@/lib/budget";
import type { Currency } from "@/lib/utils";
import type { PlannedItem, Tag } from "@/types";

export interface ProjectSummary {
  /** Items counted in totals (active, still has a future/past occurrence). */
  setup: PlannedItem[];
  recurring: PlannedItem[];
  revenue: PlannedItem[];
  /** Paused items: ideas/estimates that aren't counted yet. */
  paused: PlannedItem[];
  setupTotal: number;
  setupSpent: number;
  monthlyCost: number;
  monthlyRevenue: number;
  oneTimeRevenue: number;
  netMonthly: number;
  next12Cost: number;
  setupBudget: number | null;
  monthlyBudget: number | null;
  /** Months of positive net needed to recover the setup cost. */
  breakEvenMonths: number | null;
  warnings: BudgetWarning[];
}

const money = (n: number, cur: Currency) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: cur,
    maximumFractionDigits: 0,
  }).format(n);

export function computeProject(
  tag: Tag,
  items: PlannedItem[],
  cur: Currency,
  rate: number,
  today = startOfDay(new Date())
): ProjectSummary {
  const conv = (n: number, from: string) =>
    convert(Number(n), from as Currency, cur, rate);
  const ended = (i: PlannedItem) =>
    i.frequency !== "one_time" && !nextOccurrence(i, today);

  const paused = items.filter((i) => !i.is_active);
  const live = items.filter((i) => i.is_active);
  const setup = live.filter((i) => i.kind === "expense" && i.frequency === "one_time");
  const recurring = live.filter(
    (i) => i.kind === "expense" && i.frequency !== "one_time"
  );
  const revenue = live.filter((i) => i.kind === "income");

  const setupTotal = setup.reduce((s, i) => s + conv(i.amount, i.currency), 0);
  const setupSpent = setup
    .filter((i) => startOfDay(new Date(`${i.start_date}T00:00:00`)) < today)
    .reduce((s, i) => s + conv(i.amount, i.currency), 0);
  const monthlyCost = recurring
    .filter((i) => !ended(i))
    .reduce((s, i) => s + conv(monthlyEquivalent(i), i.currency), 0);
  const monthlyRevenue = revenue
    .filter((i) => i.frequency !== "one_time" && !ended(i))
    .reduce((s, i) => s + conv(monthlyEquivalent(i), i.currency), 0);
  const oneTimeRevenue = revenue
    .filter((i) => i.frequency === "one_time")
    .reduce((s, i) => s + conv(i.amount, i.currency), 0);
  const netMonthly = monthlyRevenue - monthlyCost;

  const horizonEnd = addMonths(today, 12);
  const next12Cost = live
    .filter((i) => i.kind === "expense")
    .reduce(
      (s, i) =>
        s + occurrencesBetween(i, today, horizonEnd).length * conv(i.amount, i.currency),
      0
    );

  const budgetCur = tag.budget_currency as Currency;
  const setupBudget =
    tag.setup_budget != null ? convert(Number(tag.setup_budget), budgetCur, cur, rate) : null;
  const monthlyBudget =
    tag.monthly_budget != null
      ? convert(Number(tag.monthly_budget), budgetCur, cur, rate)
      : null;

  const toRecover = Math.max(0, setupTotal - oneTimeRevenue);
  const breakEvenMonths =
    revenue.length > 0 && netMonthly > 0 ? Math.ceil(toRecover / netMonthly) : null;

  const warnings: BudgetWarning[] = [];
  if (setupBudget != null && setupTotal > setupBudget) {
    warnings.push({
      id: "setup-over",
      level: "danger",
      title: `Setup is over budget by ${money(setupTotal - setupBudget, cur)}`,
      detail: `${money(setupTotal, cur)} planned vs. ${money(setupBudget, cur)} budgeted.`,
    });
  } else if (setupBudget != null && setupBudget > 0 && setupTotal >= setupBudget * 0.85) {
    warnings.push({
      id: "setup-near",
      level: "warning",
      title: `Setup is at ${Math.round((setupTotal / setupBudget) * 100)}% of its budget`,
      detail: `${money(setupBudget - setupTotal, cur)} left for one-time costs.`,
    });
  }
  if (monthlyBudget != null && monthlyCost > monthlyBudget) {
    warnings.push({
      id: "monthly-over",
      level: "danger",
      title: `Running costs are over budget by ${money(monthlyCost - monthlyBudget, cur)}/mo`,
      detail: `${money(monthlyCost, cur)}/mo planned vs. ${money(monthlyBudget, cur)}/mo budgeted.`,
    });
  } else if (
    monthlyBudget != null &&
    monthlyBudget > 0 &&
    monthlyCost >= monthlyBudget * 0.85
  ) {
    warnings.push({
      id: "monthly-near",
      level: "warning",
      title: `Running costs are at ${Math.round((monthlyCost / monthlyBudget) * 100)}% of budget`,
      detail: `${money(monthlyBudget - monthlyCost, cur)}/mo of headroom left.`,
    });
  }
  if (revenue.length > 0 && netMonthly < 0) {
    warnings.push({
      id: "net-negative",
      level: "warning",
      title: `Losing ${money(-netMonthly, cur)}/mo at current revenue`,
      detail: `Revenue ${money(monthlyRevenue, cur)}/mo vs. costs ${money(monthlyCost, cur)}/mo.`,
    });
  }
  if (paused.length > 0) {
    warnings.push({
      id: "paused",
      level: "info",
      title: `${paused.length} paused item${paused.length === 1 ? "" : "s"} not counted`,
      detail: "Pause ideas or estimates you haven't committed to; turn them on to include them.",
    });
  }

  return {
    setup,
    recurring,
    revenue,
    paused,
    setupTotal,
    setupSpent,
    monthlyCost,
    monthlyRevenue,
    oneTimeRevenue,
    netMonthly,
    next12Cost,
    setupBudget,
    monthlyBudget,
    breakEvenMonths,
    warnings,
  };
}
