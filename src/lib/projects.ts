/**
 * Project (tag) finance: setup vs running costs, revenue, budgets, a monthly
 * cash forecast and SaaS metrics (MRR, burn, runway, break-even).
 * Pure — no React, no Supabase. Amounts are in the display currency.
 */
import {
  addMonths,
  endOfMonth,
  format,
  isAfter,
  isBefore,
  parseISO,
  startOfDay,
  startOfMonth,
} from "date-fns";
import {
  convert,
  monthlyEquivalent,
  nextOccurrence,
  occurrencesBetween,
  type BudgetWarning,
} from "@/lib/budget";
import type { Currency } from "@/lib/utils";
import type { PlannedItem, Tag } from "@/types";

export interface ProjectMonth {
  key: string;
  label: string;
  start: Date;
  setup: number;
  running: number;
  revenue: number;
  /** revenue − setup − running */
  net: number;
  /** Running total of net, ignoring cash on hand. */
  cumulative: number;
  /** Cash on hand at month end (starts from the project's cash, or 0). */
  balance: number;
}

export interface CostShare {
  item: PlannedItem;
  monthly: number;
  share: number;
}

export interface ProjectSummary {
  /** Items counted in totals (active). */
  setup: PlannedItem[];
  recurring: PlannedItem[];
  revenue: PlannedItem[];
  /** Paused items: ideas/estimates that aren't counted. */
  paused: PlannedItem[];

  setupTotal: number;
  setupSpent: number;
  setupRemaining: number;
  /** Monthly running costs once every planned cost has started (gross burn). */
  monthlyCost: number;
  /** Recurring revenue already started (MRR today). */
  mrrNow: number;
  /** Recurring revenue at the end of the horizon. */
  mrrEnd: number;
  /** Recurring revenue once every planned income has started. */
  monthlyRevenue: number;
  oneTimeRevenue: number;
  /** monthlyRevenue − monthlyCost (steady state). */
  netMonthly: number;
  /** max(0, monthlyCost − mrrNow) */
  netBurnNow: number;

  cash: number | null;
  months: ProjectMonth[];
  horizonCost: number;
  horizonRevenue: number;
  /** Most money the plan needs at any point in the horizon (ignoring cash). */
  peakCashNeed: number;
  /** peakCashNeed − cash, when cash is set and short. */
  shortfall: number;
  /** First month the balance goes below zero (needs cash). */
  cashOutMonth: ProjectMonth | null;
  /** Months of runway; null when no cash is set; Infinity when never runs out. */
  runwayMonths: number | null;
  /** First month where revenue ≥ running costs. */
  profitableMonth: ProjectMonth | null;
  /** First month the cumulative net turns non-negative (setup paid back). */
  paybackMonth: ProjectMonth | null;

  unitPrice: number | null;
  customersNow: number | null;
  breakEvenCustomers: number | null;

  setupBudget: number | null;
  monthlyBudget: number | null;
  topCosts: CostShare[];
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
  horizonMonths = 12,
  today = startOfDay(new Date())
): ProjectSummary {
  const conv = (n: number | string, from: string) =>
    convert(Number(n), from as Currency, cur, rate);
  const budgetCur = tag.budget_currency as Currency;
  const fromBudget = (n: number | string | null) =>
    n == null ? null : convert(Number(n), budgetCur, cur, rate);
  const started = (i: PlannedItem, at: Date) => !isAfter(parseISO(i.start_date), at);
  const ended = (i: PlannedItem, at: Date) =>
    i.frequency !== "one_time" && !nextOccurrence(i, at);

  const paused = items.filter((i) => !i.is_active);
  const live = items.filter((i) => i.is_active);
  const setup = live.filter((i) => i.kind === "expense" && i.frequency === "one_time");
  const recurring = live.filter((i) => i.kind === "expense" && i.frequency !== "one_time");
  const revenue = live.filter((i) => i.kind === "income");
  const recurringRevenue = revenue.filter((i) => i.frequency !== "one_time");

  const setupTotal = setup.reduce((s, i) => s + conv(i.amount, i.currency), 0);
  const setupSpent = setup
    .filter((i) => isBefore(parseISO(i.start_date), today))
    .reduce((s, i) => s + conv(i.amount, i.currency), 0);
  const monthlyOf = (list: PlannedItem[]) =>
    list.reduce((s, i) => s + conv(monthlyEquivalent(i), i.currency), 0);
  const monthlyCost = monthlyOf(recurring.filter((i) => !ended(i, today)));
  const monthlyRevenue = monthlyOf(recurringRevenue.filter((i) => !ended(i, today)));
  const mrrNow = monthlyOf(
    recurringRevenue.filter((i) => started(i, today) && !ended(i, today))
  );
  const oneTimeRevenue = revenue
    .filter((i) => i.frequency === "one_time")
    .reduce((s, i) => s + conv(i.amount, i.currency), 0);
  const netMonthly = monthlyRevenue - monthlyCost;
  const netBurnNow = Math.max(0, monthlyCost - mrrNow);

  // ── Monthly forecast ────────────────────────────────────────────────────
  const cash = fromBudget(tag.cash_available);
  const H = Math.max(1, horizonMonths);
  const months: ProjectMonth[] = [];
  let cumulative = 0;
  let balance = cash ?? 0;
  for (let m = 0; m < H; m++) {
    const start = startOfMonth(addMonths(today, m));
    const from = m === 0 ? today : start;
    const end = endOfMonth(start);
    let setupAmt = 0;
    let runningAmt = 0;
    let revenueAmt = 0;
    for (const i of live) {
      const n = occurrencesBetween(i, from, end).length;
      if (!n) continue;
      const amt = n * conv(i.amount, i.currency);
      if (i.kind === "income") revenueAmt += amt;
      else if (i.frequency === "one_time") setupAmt += amt;
      else runningAmt += amt;
    }
    const net = revenueAmt - setupAmt - runningAmt;
    cumulative += net;
    balance += net;
    months.push({
      key: format(start, "yyyy-MM"),
      label: format(start, "MMM yyyy"),
      start,
      setup: setupAmt,
      running: runningAmt,
      revenue: revenueAmt,
      net,
      cumulative,
      balance,
    });
  }
  const last = months[months.length - 1];
  const mrrEnd = monthlyOf(
    recurringRevenue.filter((i) => started(i, endOfMonth(last.start)) && !ended(i, last.start))
  );
  const horizonCost = months.reduce((s, m) => s + m.setup + m.running, 0);
  const horizonRevenue = months.reduce((s, m) => s + m.revenue, 0);
  const peakCashNeed = Math.max(0, -Math.min(0, ...months.map((m) => m.cumulative)));
  const shortfall = cash != null ? Math.max(0, peakCashNeed - cash) : 0;

  const cashOutIdx = cash != null ? months.findIndex((m) => m.balance < 0) : -1;
  const cashOutMonth = cashOutIdx >= 0 ? months[cashOutIdx] : null;
  let runwayMonths: number | null = null;
  if (cash != null) {
    if (cashOutIdx >= 0) runwayMonths = cashOutIdx;
    else if (netMonthly >= 0) runwayMonths = Infinity;
    else {
      // Beyond the horizon: extend at the steady-state burn.
      runwayMonths = H + Math.floor(Math.max(0, last.balance) / -netMonthly);
    }
  }

  const profitableMonth =
    months.find((m) => m.revenue > 0 && m.revenue >= m.running) ?? null;
  const everNegative = months.some((m) => m.cumulative < 0);
  const paybackMonth = everNegative
    ? (months.find(
        (m, idx) => m.cumulative >= 0 && months.slice(0, idx).some((p) => p.cumulative < 0)
      ) ?? null)
    : null;

  const unitPrice = fromBudget(tag.unit_price);
  const customersNow = unitPrice ? Math.round(mrrNow / unitPrice) : null;
  const breakEvenCustomers =
    unitPrice && monthlyCost > 0 ? Math.ceil(monthlyCost / unitPrice) : null;

  const setupBudget = fromBudget(tag.setup_budget);
  const monthlyBudget = fromBudget(tag.monthly_budget);

  const costRows = recurring
    .filter((i) => !ended(i, today))
    .map((i) => ({ item: i, monthly: conv(monthlyEquivalent(i), i.currency) }))
    .sort((a, b) => b.monthly - a.monthly);
  const topCosts = costRows.slice(0, 5).map((r) => ({
    ...r,
    share: monthlyCost > 0 ? r.monthly / monthlyCost : 0,
  }));

  // ── Warnings ────────────────────────────────────────────────────────────
  const warnings: BudgetWarning[] = [];
  if (cash != null && cashOutMonth) {
    warnings.push({
      id: "cash-out",
      level: runwayMonths != null && runwayMonths < 3 ? "danger" : "warning",
      title: `Project cash runs out in ${format(cashOutMonth.start, "MMMM yyyy")}`,
      detail: `${runwayMonths} month${runwayMonths === 1 ? "" : "s"} of runway. You'd need ${money(shortfall, cur)} more to cover the next ${H} months.`,
    });
  } else if (cash == null && peakCashNeed > 0) {
    warnings.push({
      id: "cash-need",
      level: "info",
      title: `This plan needs ${money(peakCashNeed, cur)} over ${H} months`,
      detail: "Set the cash you have for this project to see runway.",
    });
  }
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
  } else if (monthlyBudget != null && monthlyBudget > 0 && monthlyCost >= monthlyBudget * 0.85) {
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
      title: `Still losing ${money(-netMonthly, cur)}/mo once all revenue starts`,
      detail: `Revenue ${money(monthlyRevenue, cur)}/mo vs. running costs ${money(monthlyCost, cur)}/mo.`,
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
  const order = { danger: 0, warning: 1, info: 2 } as const;
  warnings.sort((a, b) => order[a.level] - order[b.level]);

  return {
    setup,
    recurring,
    revenue,
    paused,
    setupTotal,
    setupSpent,
    setupRemaining: setupTotal - setupSpent,
    monthlyCost,
    mrrNow,
    mrrEnd,
    monthlyRevenue,
    oneTimeRevenue,
    netMonthly,
    netBurnNow,
    cash,
    months,
    horizonCost,
    horizonRevenue,
    peakCashNeed,
    shortfall,
    cashOutMonth,
    runwayMonths,
    profitableMonth,
    paybackMonth,
    unitPrice,
    customersNow,
    breakEvenCustomers,
    setupBudget,
    monthlyBudget,
    topCosts,
    warnings,
  };
}
