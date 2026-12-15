import type { SupabaseClient } from "@supabase/supabase-js";
import { auditable, progress, type Mark } from "./audit";
import { sortAisles, type Spot } from "./spots";

type Row = { id: string; label: string; spots: (Spot & { active: boolean; tag_audits: Mark[] })[] };

/** Every aisle of a department with its overheads and this week's marks. */
export async function loadAudit(supabase: SupabaseClient, department: string, week: string) {
  const { data, error } = await supabase.from("aisles")
    .select("id, label, spots(id, kind, num, overhead_shelves, selling_shelves, active, other_department, tag_audits(spot_id, issues, tag_number, note))")
    .eq("department_id", department).eq("active", true)
    .eq("spots.tag_audits.week_start", week);
  if (error) throw new Error(error.message);
  return sortAisles((data ?? []) as unknown as Row[]).map((a) => {
    const spots = auditable(a.spots.filter((s) => s.active && !s.other_department));
    const marks = new Map(a.spots.flatMap((s) => s.tag_audits.map((m) => [m.spot_id, m] as const)));
    return { id: a.id, label: a.label, spots, marks, ...progress(spots, marks) };
  }).filter((a) => a.total > 0);
}
