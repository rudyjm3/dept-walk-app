import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, today } from "./dates";

/** One walk per aisle per day, whether it is marked on the form or in bay view. */
export async function findDayWalk(supabase: SupabaseClient, aisle: string, day: string) {
  const { data, error } = await supabase.from("walks").select("id, walk_checks(status)")
    .eq("aisle_id", aisle).eq("walked_on", day).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const checks = data.walk_checks as { status: string }[];
  return { id: data.id as string, answered: checks.some((c) => c.status !== "not_checked") };
}

/** Marking something in bay view starts today's walk of that aisle, if there is none. */
export async function startDayWalk(supabase: SupabaseClient, spot: string) {
  const { data } = await supabase.from("spots").select("aisle_id").eq("id", spot).maybeSingle();
  if (!data) return;
  const day = today();
  if (!(await findDayWalk(supabase, data.aisle_id, day)))
    await supabase.from("walks").insert({ aisle_id: data.aisle_id, walked_on: day });
}

/** After a mistaken mark is removed: a walk with nothing left in it never happened. */
export async function dropEmptyWalk(supabase: SupabaseClient, spot: string, markedAt: string) {
  const { data } = await supabase.from("spots").select("aisle_id").eq("id", spot).maybeSingle();
  if (!data) return;
  const day = today(new Date(markedAt));
  const walk = await findDayWalk(supabase, data.aisle_id, day);
  if (!walk || walk.answered) return;
  const { data: left } = await supabase.from("flags").select("place, created_at, spots!inner(aisle_id)")
    .eq("spots.aisle_id", data.aisle_id).gte("created_at", `${addDays(day, -1)}T00:00:00Z`)
    .lt("created_at", `${addDays(day, 2)}T00:00:00Z`);
  // Without an answer from the database, keep the walk.
  if (!left || left.some((f) => /^(shelf|strip|stack):/.test(f.place) && today(new Date(f.created_at)) === day)) return;
  await supabase.from("walks").delete().eq("id", walk.id);
}
