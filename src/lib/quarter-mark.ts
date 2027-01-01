import type { SupabaseClient } from "@supabase/supabase-js";

/** Records that an item was reviewed for a quarter. False if it could not. */
export async function markReviewed(supabase: SupabaseClient, kind: string, id: string, quarter: string) {
  if (!["strip", "stack", "cap"].includes(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(quarter)) return false;
  const { error } = await supabase.from("quarter_reviews")
    .upsert({ item_kind: kind, item_id: id, quarter_start: quarter }, { onConflict: "owner_id,item_kind,item_id,quarter_start" });
  return !error;
}
