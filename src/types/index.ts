import type { Tables } from "@/lib/supabase/types";

export type Profile = Tables<"profiles">;
export type Fund = Tables<"funds">;
export type Bucket = Tables<"buckets">;
export type PlannedItem = Tables<"planned_items">;
export type Tag = Tables<"tags">;
export type PlannedItemTag = Tables<"planned_item_tags">;

/**
 * A planned item as the app uses it: `amount` is the total (per-seat amount ×
 * seats), `unit_amount` the stored per-seat amount, `seat_count` the seats in
 * effect (its project's team size when `per_member` is on).
 */
export type ItemView = PlannedItem & { unit_amount: number; seat_count: number };
