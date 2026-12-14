export type DeptWeek = { week_start: string; scanned: number | null; claimed: number | null; completed: number | null; expired: number | null };
export type AssocWeek = { week_start: string; associate_id: string; assists: number | null; packdowns: number | null };

export const GOAL = 85;

export const pct = (part: number | null, whole: number | null) =>
  part === null || !whole ? null : Math.round((part / whole) * 100);

export const assistsIn = (rows: AssocWeek[], week: string) =>
  rows.filter((r) => r.week_start === week).reduce((n, r) => n + (r.assists ?? 0), 0);

/** Weeks with a completed total, oldest first, split into your associates and the rest of the store. */
export function byWeek(depts: DeptWeek[], rows: AssocWeek[]) {
  return depts
    .filter((d) => d.completed !== null)
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
    .map((d) => {
      const mine = assistsIn(rows, d.week_start);
      return { week: d.week_start, mine, store: Math.max(0, d.completed! - mine) };
    });
}

/** Adds what was entered; blank if nothing was. */
export const sum = (values: (number | null)[]) =>
  values.every((v) => v === null) ? null : values.reduce<number>((n, v) => n + (v ?? 0), 0);

export const totalsOver = (weeks: DeptWeek[]) => ({
  scanned: sum(weeks.map((w) => w.scanned)),
  claimed: sum(weeks.map((w) => w.claimed)),
  completed: sum(weeks.map((w) => w.completed)),
  expired: sum(weeks.map((w) => w.expired)),
});

/** A percentage of scans, using only the weeks where both numbers were entered. */
export function rateOver(weeks: DeptWeek[], key: "claimed" | "completed") {
  const both = weeks.filter((w) => w.scanned !== null && w[key] !== null);
  return pct(sum(both.map((w) => w[key])), sum(both.map((w) => w.scanned)));
}
