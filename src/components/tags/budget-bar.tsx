import { formatCurrency, type Currency } from "@/lib/utils";

/** Amount vs. budget with a progress bar that turns amber at 85% and red over 100%. */
export function BudgetBar({
  label,
  value,
  budget,
  currency,
  suffix = "",
}: {
  label: string;
  value: number;
  budget: number | null;
  currency: Currency;
  suffix?: string;
}) {
  const pct = budget && budget > 0 ? (value / budget) * 100 : null;
  const color =
    pct == null ? "var(--primary)" : pct > 100 ? "var(--destructive)" : pct >= 85 ? "var(--warning)" : "var(--primary)";
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums">
          <span className="font-semibold">
            {formatCurrency(value, currency)}
            {suffix}
          </span>
          {budget != null && (
            <span className="text-muted-foreground">
              {" "}
              / {formatCurrency(budget, currency)}
              {suffix}
            </span>
          )}
        </span>
      </div>
      {budget != null && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${Math.min(100, pct ?? 0)}%`, backgroundColor: color }}
          />
        </div>
      )}
    </div>
  );
}
