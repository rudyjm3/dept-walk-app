import { currentTags, type BayWalk } from "./bay-walk";
import { AISLE_NOTE, type Status } from "./checks";

export const WALK_COLUMNS = "walked_on, created_at, walk_spots(spot_id, note), walk_checks(check_key, status, note, walk_check_spots(spot_id, issues, carried))";
export type WalkRow = {
  walked_on: string; created_at: string;
  walk_spots: { spot_id: string; note: string }[];
  walk_checks: { check_key: string; status: Status; note: string; walk_check_spots: { spot_id: string; issues: string[]; carried: boolean }[] }[];
};

/**
 * A walk as it was saved, back in the shape it is filled in. One from the old form has no list of bays
 * looked at, and its notes belonged to questions, so each is shown on the bays of its question.
 */
export function savedWalk(row: WalkRow): BayWalk {
  const byBay = row.walk_spots.length > 0;
  const tags: BayWalk["tags"] = {};
  const notes: BayWalk["notes"] = Object.fromEntries(row.walk_spots.filter((s) => s.note).map((s) => [s.spot_id, s.note]));
  for (const c of row.walk_checks) {
    for (const s of c.walk_check_spots) {
      if (s.carried) continue;
      tags[s.spot_id] = { ...tags[s.spot_id], [c.check_key]: s.issues };
      if (!byBay && c.note) notes[s.spot_id] = [notes[s.spot_id], c.note].filter((n, i, all) => n && all.indexOf(n) === i).join("; ");
    }
  }
  for (const spot in tags) tags[spot] = currentTags(tags[spot]);
  return {
    seen: row.walk_spots.map((s) => s.spot_id), tags, notes, fixed: [],
    note: row.walk_checks.find((c) => c.check_key === AISLE_NOTE && c.status === "needs_work")?.note ?? "",
  };
}
