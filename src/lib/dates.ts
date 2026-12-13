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
