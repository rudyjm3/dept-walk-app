import { addDays, TIME_ZONE, today, workWeek } from "./dates";

/** How many finished weeks can still be opened. Older ones show only their count. */
export const WEEKS_KEPT = 4;

/** The Monday this work week started. */
export const thisMonday = () => workWeek(today()).start;

/** The moment a day starts at the store, for comparing with saved times. */
export function dayStart(date: string, timeZone = TIME_ZONE): string {
  // The first quarter hour that is this date at the store; clock changes never move midnight by less.
  const quarter = 15 * 60 * 1000;
  const noon = Date.parse(`${date}T12:00:00Z`);
  let low = Math.round((noon - 36 * 3600 * 1000) / quarter);
  let high = Math.round((noon + 36 * 3600 * 1000) / quarter);
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (today(new Date(mid * quarter), timeZone) < date) low = mid; else high = mid;
  }
  return new Date(high * quarter).toISOString();
}

export type DoneWeek = { start: string; count: number; canOpen: boolean };

/**
 * Completed items counted by work week, newest first: this week, the weeks that can still be
 * opened, then any older week that has something in it.
 */
export function doneWeeks(times: string[], now = today()): DoneWeek[] {
  const counts = new Map<string, number>();
  for (const at of times) {
    const start = workWeek(today(new Date(at))).start;
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  const current = workWeek(now).start;
  const oldest = addDays(current, -7 * WEEKS_KEPT);
  return [...counts].map(([start, count]) => ({ start, count, canOpen: start >= oldest }))
    .sort((a, b) => b.start.localeCompare(a.start));
}
