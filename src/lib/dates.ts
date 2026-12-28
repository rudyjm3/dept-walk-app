export const TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || "America/New_York";

/** Today's date (YYYY-MM-DD) where the store is, not where the server is. */
export function today(now = new Date(), timeZone = TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Work week runs Monday to Sunday; the department walk is due Tuesday. */
export function workWeek(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const start = addDays(date, -((day + 6) % 7));
  return { start, due: addDays(start, 1), end: addDays(start, 6) };
}

export function shortDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
}

/** "Dec 14". */
export const dayName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const monthDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

/** The two ends of the work weeks from `first` to `last` (both Mondays), such as ["12/7", "12/13"]. */
export const weekEnds = (first: string, last = first): [string, string] => [monthDay(first), monthDay(addDays(last, 6))];

/** First day of the month before the one `date` is in. */
export function lastMonth(date: string): string {
  const d = new Date(`${date.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
}

export const monthName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** A moment at the store, such as "Mon, Dec 14, 2026, 7:24 AM". */
export function stamp(at: string | Date, timeZone = TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  }).format(new Date(at));
}

/** When a page was drawn. The server's clock, so it compares with times the server answers with. */
export const serverNow = () => Date.now();
