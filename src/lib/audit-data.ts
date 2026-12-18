import type { SupabaseClient } from "@supabase/supabase-js";
import { auditable, progress, type Mark } from "./audit";
import { AUDIT_PLACE } from "./open-items";
import { sortAisles, spotCode, type Spot } from "./spots";

type Row = { id: string; label: string; spots: (Spot & { active: boolean; tag_audits: Mark[] })[] };

/** Every aisle of a department with its overheads and this week's marks. */
export async function loadAudit(supabase: SupabaseClient, department: string, week: string) {
  const { data, error } = await supabase.from("aisles")
    .select("id, label, spots(id, kind, num, overhead_shelves, selling_shelves, active, other_department, tag_audits(spot_id, issues, tag_number, note))")
    .eq("department_id", department).eq("active", true)
    .eq("spots.tag_audits.week_start", week);
  if (error) throw new Error(error.message);
  const rows = sortAisles((data ?? []) as unknown as Row[]);
  // Tag problems found this week, open or already fixed, so an aisle can say "1 of 2 fixed".
  const ids = rows.flatMap((a) => a.spots.map((s) => s.id));
  const found = new Map<string, boolean>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: flags, error: flagError } = await supabase.from("flags").select("spot_id, fixed_at")
      .eq("place", AUDIT_PLACE).or(`created_at.gte.${week}T00:00:00Z,fixed_at.is.null`).in("spot_id", ids.slice(i, i + 200));
    if (flagError) throw new Error(flagError.message);
    // Flags from this week, plus any still open from before: re-marking a bay keeps its older open flag.
    // A bay is fixed only when none of its flags is still open.
    for (const f of flags ?? []) found.set(f.spot_id, (found.get(f.spot_id) ?? true) && !!f.fixed_at);
  }
  return rows.map((a) => {
    const spots = auditable(a.spots.filter((s) => s.active && !s.other_department));
    const marks = new Map(a.spots.flatMap((s) => s.tag_audits.map((m) => [m.spot_id, m] as const)));
    // This week's problem marks count even when their flag is older, and a mark without a flag stays open.
    const problem = spots.filter((s) => found.has(s.id) || marks.get(s.id)?.issues.length);
    const open = problem.filter((s) => !(found.get(s.id) ?? false)).map((s) => ({ id: s.id, code: spotCode(a.label, s.kind, s.num) }));
    return { id: a.id, label: a.label, spots, marks, ...progress(spots, marks), problems: problem.length, fixed: problem.length - open.length, open };
  }).filter((a) => a.total > 0);
}
