import { CHECKS } from "./checks";
import { addDays, today, workWeek } from "./dates";
import { inPeriod } from "./periods";
import { spotCode, type SpotKind } from "./spots";
import { issueName } from "./tags";

export type TrendWalk = {
  walked_on: string;
  aisles: { label: string };
  walk_checks: { check_key: string; walk_check_spots: { carried: boolean; spots: { kind: SpotKind; num: number } }[] }[];
};
export type TrendFlag = {
  spot_id: string; issues: string[]; created_at: string; open_since: string | null; fixed_at: string | null;
  spots: { kind: SpotKind; num: number; aisles: { label: string } };
};

type Range = { from: string; to: string };

const day = (at: string) => today(new Date(at));

/** For each problem, the bays that had it open at any time in a period, and which of those first got it then. */
function baysByTag(flags: TrendFlag[], range: Range) {
  const tags = new Map<string, { all: Set<string>; fresh: Set<string> }>();
  for (const f of flags) {
    const opened = day(f.open_since ?? f.created_at);
    if (opened > range.to || (f.fixed_at && day(f.fixed_at) < range.from)) continue;
    for (const name of new Set(f.issues.map(issueName))) {
      // Safety has its own card, and these two say only that something is wrong with the thing.
      if (["Safety issue", "Clip strip", "Wing stack"].includes(name)) continue;
      const t = tags.get(name) ?? { all: new Set<string>(), fresh: new Set<string>() };
      t.all.add(f.spot_id);
      if (inPeriod(opened, range)) t.fresh.add(f.spot_id);
      tags.set(name, t);
    }
  }
  return tags;
}

/** The problems on the most bays in a period, against the same length of time before. */
export function topProblems(flags: TrendFlag[], range: Range, previous: Range, most = 3) {
  const before = baysByTag(flags, previous);
  return [...baysByTag(flags, range)]
    .map(([label, t]) => ({ label, bays: t.all.size, fresh: t.fresh.size, earlier: t.all.size - t.fresh.size, before: before.get(label)?.all.size ?? 0 }))
    .sort((a, b) => b.bays - a.bays || a.label.localeCompare(b.label)).slice(0, most);
}

/** Bays with something open now that is a safety issue. */
export const safetyBays = (flags: TrendFlag[]) =>
  [...new Set(flags.filter((f) => !f.fixed_at && f.issues.includes("Safety issue")).map((f) => spotCode(f.spots.aisles.label, f.spots.kind, f.spots.num)))]
    .sort((a, b) => a.localeCompare(b, "en-US", { numeric: true }));

/** Bays tagged afresh in more than one of the eight weeks up to a day. What is only still open does not count. */
export function repeatSpots(walks: TrendWalk[], to: string) {
  const from = addDays(workWeek(to).start, -49);
  const seen = new Map<string, { weeks: Set<string>; tags: Map<string, number> }>();
  for (const w of walks.filter((x) => inPeriod(x.walked_on, { from, to }))) {
    for (const c of w.walk_checks) {
      const name = CHECKS.find((x) => x.key === c.check_key)?.label ?? c.check_key;
      for (const s of c.walk_check_spots) {
        if (s.carried) continue;
        const code = spotCode(w.aisles.label, s.spots.kind, s.spots.num);
        const it = seen.get(code) ?? { weeks: new Set<string>(), tags: new Map<string, number>() };
        it.weeks.add(workWeek(w.walked_on).start);
        it.tags.set(name, (it.tags.get(name) ?? 0) + 1);
        seen.set(code, it);
      }
    }
  }
  return [...seen].filter(([, v]) => v.weeks.size > 1)
    .sort((a, b) => b[1].weeks.size - a[1].weeks.size || a[0].localeCompare(b[0]))
    .slice(0, 5).map(([code, v]) => ({ code, weeks: v.weeks.size, tag: [...v.tags].sort((a, b) => b[1] - a[1])[0][0] }));
}
