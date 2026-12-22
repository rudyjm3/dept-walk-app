import { CHECKS } from "./checks";
import { inPeriod } from "./periods";
import { spotCode, type SpotKind } from "./spots";

export type TrendWalk = {
  walked_on: string;
  aisles: { label: string };
  walk_checks: { check_key: string; status: string; walk_check_spots: { spots: { kind: SpotKind; num: number } }[] }[];
};

type Range = { from: string; to: string };

/**
 * How many walks in a period marked each check as needing work, against the same length of
 * time before. A question left blank counts as no problem found; N/A walks are left out.
 */
export function repeatIssues(walks: TrendWalk[], range: Range, previous: Range) {
  const tally = (list: TrendWalk[], key: string) => {
    const asked = list.flatMap((w) => w.walk_checks.filter((c) => c.check_key === key && c.status !== "na"));
    const needs = asked.filter((c) => c.status === "needs_work").length;
    return { needs, walks: asked.length, rate: asked.length ? Math.round((100 * needs) / asked.length) : null };
  };
  const recent = walks.filter((w) => inPeriod(w.walked_on, range));
  const prior = walks.filter((w) => inPeriod(w.walked_on, previous));
  return CHECKS.flatMap((c) => {
    const now = tally(recent, c.key);
    if (!now.rate) return [];
    const before = tally(prior, c.key).rate;
    return [{ label: c.label, needs: now.needs, walks: now.walks, rate: now.rate, change: before === null ? null : now.rate - before }];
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
