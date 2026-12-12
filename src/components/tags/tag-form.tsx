"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { createClient } from "@/lib/supabase/client";
import { emitMutation } from "@/lib/data-bus";
import { useBudget } from "@/hooks/use-budget";
import { CURRENCIES } from "@/lib/constants";
import { TAG_COLORS, nextTagColor } from "@/lib/tags";
import { cn, type Currency } from "@/lib/utils";
import type { Tag } from "@/types";

/** Create or edit a tag; optionally turn it into a budgeted project. */
export function TagForm({
  initial,
  onDone,
}: {
  initial?: Partial<Tag>;
  onDone: () => void;
}) {
  const supabase = React.useMemo(() => createClient(), []);
  const router = useRouter();
  const { tags, tagIdsByItem, currency: defaultCurrency } = useBudget();
  const editing = Boolean(initial?.id);

  const [name, setName] = React.useState(initial?.name ?? "");
  const [color, setColor] = React.useState(initial?.color ?? nextTagColor(tags.length));
  const [isProject, setIsProject] = React.useState(initial?.is_project ?? false);
  const [setup, setSetup] = React.useState(
    initial?.setup_budget != null ? String(initial.setup_budget) : ""
  );
  const [monthly, setMonthly] = React.useState(
    initial?.monthly_budget != null ? String(initial.monthly_budget) : ""
  );
  const [currency, setCurrency] = React.useState<Currency>(
    (initial?.budget_currency as Currency) ?? defaultCurrency
  );
  const [note, setNote] = React.useState(initial?.note ?? "");
  const [cash, setCash] = React.useState(
    initial?.cash_available != null ? String(initial.cash_available) : ""
  );
  const [teamSize, setTeamSize] = React.useState(String(initial?.team_size ?? 1));
  const [cashFromFunds, setCashFromFunds] = React.useState(initial?.cash_from_funds ?? true);
  const [price, setPrice] = React.useState(
    initial?.unit_price != null ? String(initial.unit_price) : ""
  );
  const [saving, setSaving] = React.useState(false);

  const usedBy = initial?.id
    ? [...tagIdsByItem.values()].filter((ids) => ids.includes(initial.id!)).length
    : 0;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Give the tag a name");
      return;
    }
    const clash = tags.find(
      (t) => t.id !== initial?.id && t.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (clash) {
      toast.error(`A tag called “${clash.name}” already exists`);
      return;
    }
    setSaving(true);
    const payload = {
      name: trimmed,
      color,
      is_project: isProject,
      setup_budget: isProject && setup !== "" ? Number(setup) : null,
      monthly_budget: isProject && monthly !== "" ? Number(monthly) : null,
      budget_currency: currency,
      note: note.trim() || null,
      cash_available: isProject && cash !== "" ? Number(cash) : null,
      team_size: Math.min(10000, Math.max(1, Math.round(Number(teamSize) || 1))),
      ...(String(initial?.cash_available ?? "") !== cash
        ? { cash_updated_at: new Date().toISOString() }
        : {}),
      cash_from_funds: cashFromFunds,
      unit_price: isProject && price !== "" && Number(price) > 0 ? Number(price) : null,
    };
    const { data, error } = editing
      ? await supabase.from("tags").update(payload).eq("id", initial!.id!).select("id").single()
      : await supabase.from("tags").insert(payload).select("id").single();
    setSaving(false);
    if (error || !data) {
      toast.error(error?.message ?? "Could not save");
      return;
    }
    toast.success(editing ? "Saved" : isProject ? "Project created" : "Tag created");
    emitMutation("tags");
    onDone();
    if (!editing && isProject) router.push(`/projects/${data.id}`);
  }

  async function onDelete() {
    if (!initial?.id) return;
    const msg = usedBy
      ? `Delete “${initial.name}”? It will be removed from ${usedBy} expense${usedBy === 1 ? "" : "s"} (the expenses stay).`
      : `Delete “${initial.name}”?`;
    if (!window.confirm(msg)) return;
    const { error } = await supabase.from("tags").delete().eq("id", initial.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Deleted");
    emitMutation("tags");
    onDone();
    router.push("/projects");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="tag-name">Name</Label>
        <Input
          id="tag-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="MySaaS, Wedding, Home office…"
          maxLength={40}
          autoComplete="off"
          required
        />
      </div>

      <div className="space-y-2">
        <Label>Color</Label>
        <div className="flex flex-wrap gap-2">
          {TAG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={cn(
                "h-8 w-8 rounded-full ring-offset-2 ring-offset-background transition",
                color === c && "ring-2 ring-foreground"
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
        <div>
          <p className="text-sm font-medium">Plan as a project</p>
          <p className="text-xs text-muted-foreground">
            Its expenses leave your general budget and get their own budget, runway and forecast
          </p>
        </div>
        <Switch checked={isProject} onCheckedChange={setIsProject} />
      </div>

      {isProject && (
        <div className="space-y-4 rounded-lg bg-muted/40 p-3">
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-2">
              <Label htmlFor="tag-setup">Setup budget</Label>
              <Input
                id="tag-setup"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={setup}
                onChange={(e) => setSetup(e.target.value)}
                placeholder="One-time costs"
                className="tabular-nums"
              />
            </div>
            <div className="flex-1 space-y-2">
              <Label htmlFor="tag-monthly">Monthly budget</Label>
              <Input
                id="tag-monthly"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={monthly}
                onChange={(e) => setMonthly(e.target.value)}
                placeholder="Running costs"
                className="tabular-nums"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tag-cash">
              Cash for this project <span className="text-muted-foreground">(for runway)</span>
            </Label>
            <Input
              id="tag-cash"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={cash}
              onChange={(e) => setCash(e.target.value)}
              placeholder="Money you can put into it today"
              className="tabular-nums"
            />
          </div>
          {cash !== "" && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Take it from my money</p>
                <p className="text-xs text-muted-foreground">
                  Sets it aside from your Money total so it isn&apos;t counted twice. Turn off if
                  it&apos;s in an account you don&apos;t track here.
                </p>
              </div>
              <Switch checked={cashFromFunds} onCheckedChange={setCashFromFunds} />
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="tag-team">Team size</Label>
              <p className="text-xs text-muted-foreground">
                Per-member subscriptions use this many seats
              </p>
            </div>
            <Input
              id="tag-team"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={teamSize}
              onChange={(e) => setTeamSize(e.target.value)}
              className="w-20 text-center tabular-nums"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tag-price">
              Price per customer / month <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="tag-price"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g. 199 — used for customers to break even"
              className="tabular-nums"
            />
          </div>
          <div className="space-y-2">
            <Label>Currency for these amounts</Label>
            <SegmentedControl
              value={currency}
              onChange={(v) => setCurrency(v as Currency)}
              options={CURRENCIES.map((c) => ({ value: c.value, label: c.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tag-note">
              Notes <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="tag-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Launch target, assumptions…"
            />
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {editing && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onDelete}
            aria-label="Delete"
            className="text-destructive"
          >
            <Trash2 />
          </Button>
        )}
        <Button type="submit" size="lg" className="flex-1" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {editing ? "Save" : isProject ? "Create project" : "Create tag"}
        </Button>
      </div>
    </form>
  );
}
