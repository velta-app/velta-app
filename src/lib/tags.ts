import type { createClient } from "@/lib/supabase/client";

type Client = ReturnType<typeof createClient>;

/** Suggested colors for new tags (cycled by how many tags exist). */
export const TAG_COLORS = [
  "#8b5cf6",
  "#0891b2",
  "#ea580c",
  "#db2777",
  "#16a34a",
  "#ca8a04",
  "#2563eb",
  "#dc2626",
];

export function nextTagColor(count: number) {
  return TAG_COLORS[count % TAG_COLORS.length];
}

/** Replace the tags linked to an item with `tagIds`. */
export async function saveItemTags(
  supabase: Client,
  itemId: string,
  current: string[],
  next: string[]
) {
  const remove = current.filter((id) => !next.includes(id));
  const add = next.filter((id) => !current.includes(id));
  if (remove.length) {
    const { error } = await supabase
      .from("planned_item_tags")
      .delete()
      .eq("item_id", itemId)
      .in("tag_id", remove);
    if (error) return error;
  }
  if (add.length) {
    const { error } = await supabase
      .from("planned_item_tags")
      .insert(add.map((tag_id) => ({ item_id: itemId, tag_id })));
    if (error) return error;
  }
  return null;
}
