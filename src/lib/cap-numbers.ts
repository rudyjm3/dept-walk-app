import type { SupabaseClient } from "@supabase/supabase-js";
import type { Spot } from "./spots";

/**
 * Puts each end cap's map number on it, for the maps. Asked for on its own and let go if it fails,
 * so the maps still open before the database has the column.
 */
export async function addCapNumbers(supabase: SupabaseClient, spots: Spot[]) {
  const ids = spots.filter((s) => s.kind === "end_cap").map((s) => s.id);
  if (!ids.length) return;
  const { data } = await supabase.from("spots").select("id, cap_number").in("id", ids).not("cap_number", "is", null);
  const numbers = new Map((data ?? []).map((c) => [c.id as string, c.cap_number as number]));
  for (const spot of spots) spot.cap_number = numbers.get(spot.id) ?? null;
}
