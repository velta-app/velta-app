"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format } from "date-fns";
import type { ProjectMonth } from "@/lib/projects";
import { formatCurrency, type Currency } from "@/lib/utils";

const SERIES = [
  { key: "revenue", name: "Revenue", color: "#00a63e" },
  { key: "running", name: "Running costs", color: "#3b82f6" },
  { key: "setup", name: "Setup costs", color: "#db2777" },
] as const;

/** Monthly cash flow: revenue above zero, costs below, on one axis. */
export function CashFlowChart({
  months,
  currency,
}: {
  months: ProjectMonth[];
  currency: Currency;
}) {
  const data = months.map((m) => ({
    label: format(m.start, months.length > 12 ? "MMM yy" : months.length > 6 ? "MMM" : "MMM yy"),
    full: m.label,
    revenue: m.revenue,
    running: -m.running,
    setup: -m.setup,
    net: m.net,
    balance: m.balance,
  }));
  const used = SERIES.filter((s) => data.some((d) => d[s.key] !== 0));
  const compact = (v: number) =>
    new Intl.NumberFormat("en-US", { notation: "compact" }).format(v);

  return (
    <div className="space-y-3">
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} stackOffset="sign" margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              interval={months.length > 12 ? 2 : 0}
            />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              tickFormatter={compact}
            />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.5} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as (typeof data)[number];
                return (
                  <div className="min-w-44 rounded-lg border border-border bg-popover p-2.5 text-xs shadow-lg">
                    <p className="mb-1.5 font-semibold">{row.full}</p>
                    {used.map((s) => (
                      <div key={s.key} className="flex items-center justify-between gap-3 py-0.5">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: s.color }} />
                          {s.name}
                        </span>
                        <span className="tabular-nums">
                          {formatCurrency(Math.abs(row[s.key]), currency)}
                        </span>
                      </div>
                    ))}
                    <div className="mt-1 flex justify-between border-t border-border pt-1 font-medium">
                      <span>Net</span>
                      <span className="tabular-nums">{formatCurrency(row.net, currency, { signed: true })}</span>
                    </div>
                  </div>
                );
              }}
            />
            {used.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId="flow"
                fill={s.color}
                stroke="var(--card)"
                strokeWidth={1}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {used.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {used.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
