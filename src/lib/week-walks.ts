import type { SupabaseClient } from "@supabase/supabase-js";
import { shortDate, today, workWeek } from "./dates";

/** The aisles of a department walked since Monday. */
export async function walkedThisWeek(supabase: SupabaseClient, department: string) {
  const { data, error } = await supabase.from("walks").select("aisle_id, aisles!inner(department_id)")
    .eq("aisles.department_id", department).gte("walked_on", workWeek(today()).start);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((w) => w.aisle_id as string));
}

/** Where this week's department walk stands against its due day. */
export function walkDue(done: boolean, now: string) {
  const { due } = workWeek(now);
  if (done) return "Every aisle is walked this week.";
  if (now === due) return "The walk is due today.";
  return now < due ? `The walk is due ${shortDate(due)}.` : `The walk was due ${shortDate(due)}.`;
}
