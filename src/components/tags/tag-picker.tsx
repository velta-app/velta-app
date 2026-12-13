"use client";

import * as React from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { emitMutation } from "@/lib/data-bus";
import { nextTagColor } from "@/lib/tags";
import { useBudget } from "@/hooks/use-budget";
import { cn } from "@/lib/utils";

/** Toggle existing tags on an item, or create a new one inline. */
export function TagPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const supabase = React.useMemo(() => createClient(), []);
  const { tags } = useBudget();
  const [draft, setDraft] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  async function create() {
    const name = draft.trim();
    if (!name) return;
    const existing = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!value.includes(existing.id)) onChange([...value, existing.id]);
      setDraft("");
      return;
    }
    setCreating(true);
    const { data, error } = await supabase
      .from("tags")
      .insert({ name, color: nextTagColor(tags.length) })
      .select("id")
      .single();
    setCreating(false);
    if (error || !data) {
      toast.error(error?.message ?? "Could not create tag");
      return;
    }
    onChange([...value, data.id]);
    setDraft("");
    emitMutation("tags");
  }

  return (
    <div className="space-y-2">
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => {
            const on = value.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t.id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                  on
                    ? "border-transparent text-white"
                    : "border-border text-muted-foreground hover:bg-muted"
                )}
                style={on ? { backgroundColor: t.color } : undefined}
              >
                {!on && (
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                )}
                {t.is_project ? t.name : `#${t.name}`}
              </button>
            );
          })}
        </div>
      )}
      {(() => {
        const projects = tags.filter((t) => t.is_project && value.includes(t.id));
        if (!projects.length) return null;
        return (
          <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
            Belongs to {projects.map((p) => p.name).join(", ")}: kept out of your general budget
            and forecast, and counted only in the project.
          </p>
        );
      })()}
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              create();
            }
          }}
          placeholder={tags.length ? "New tag…" : "Add a tag, e.g. MySaaS"}
          maxLength={40}
          aria-label="New tag name"
        />
        <button
          type="button"
          onClick={create}
          disabled={!draft.trim() || creating}
          className="flex h-11 shrink-0 items-center gap-1 rounded-md border border-border px-3 text-sm font-medium disabled:opacity-50 md:h-10"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add
        </button>
      </div>
    </div>
  );
}
