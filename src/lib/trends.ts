import { CHECKS } from "./checks";
import { inPeriod } from "./periods";
import { spotCode, type SpotKind } from "./spots";

export type TrendWalk = {
  walked_on: string;
  aisles: { label: string };
  walk_checks: { check_key: string; status: string; walk_check_spots: { spots: { kind: SpotKind; num: number } }[] }[];
};

type Range = { from: string; to: string };

/** How often each check needed work in a period, against the same length of time before. */
export function repeatIssues(walks: TrendWalk[], range: Range, previous: Range) {
  const rate = (list: TrendWalk[], key: string) => {
    const answers = list.flatMap((w) => w.walk_checks.filter((c) => c.check_key === key && (c.status === "ok" || c.status === "needs_work")));
    return answers.length ? Math.round((100 * answers.filter((c) => c.status === "needs_work").length) / answers.length) : null;
  };
  const recent = walks.filter((w) => inPeriod(w.walked_on, range));
  const prior = walks.filter((w) => inPeriod(w.walked_on, previous));
  return CHECKS.flatMap((c) => {
    const now = rate(recent, c.key);
    if (!now) return [];
    const before = rate(prior, c.key);
    return [{ label: c.label, rate: now, change: before === null ? null : now - before }];
  }).sort((a, b) => b.rate - a.rate);
}

/** Bays and caps marked on the most walks in a period. */
export function repeatSpots(walks: TrendWalk[], range: Range) {
  const counts = new Map<string, number>();
  for (const w of walks.filter((x) => inPeriod(x.walked_on, range))) {
    const marked = new Set(w.walk_checks.flatMap((c) =>
      c.walk_check_spots.map((s) => spotCode(w.aisles.label, s.spots.kind, s.spots.num))));
    marked.forEach((code) => counts.set(code, (counts.get(code) ?? 0) + 1));
  }
  return [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5).map(([code, n]) => ({ code, walks: n }));
}
