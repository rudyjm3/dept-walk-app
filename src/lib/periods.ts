import { addDays, workWeek } from "./dates";

export const PERIODS = [
  { key: "wtd", label: "Week to date" },
  { key: "last-week", label: "Last week" },
  { key: "mtd", label: "Month to date" },
  { key: "last-month", label: "Last month" },
  { key: "qtd", label: "Quarter to date" },
  { key: "htd", label: "Half to date" },
  { key: "ytd", label: "Year to date" },
] as const;
export type PeriodKey = (typeof PERIODS)[number]["key"];

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const monthStart = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}-01`;

/**
 * Calendar months, quarters and halves until the store's fiscal calendar is loaded.
 * `previous` is the same number of days just before, for comparing.
 */
export function period(input: unknown, today: string) {
  const found = PERIODS.find((p) => p.key === input) ?? PERIODS[1];
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const week = workWeek(today).start;
  const firstOfMonth = monthStart(year, month);
  const [from, to] = {
    "wtd": [week, today],
    "last-week": [addDays(week, -7), addDays(week, -1)],
    "mtd": [firstOfMonth, today],
    "last-month": [monthStart(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1), addDays(firstOfMonth, -1)],
    "qtd": [monthStart(year, month - ((month - 1) % 3)), today],
    "htd": [monthStart(year, month > 6 ? 7 : 1), today],
    "ytd": [monthStart(year, 1), today],
  }[found.key];
  const length = daysBetween(from, to) + 1;
  return { ...found, from, to, previous: { from: addDays(from, -length), to: addDays(from, -1) } };
}

/** A week of numbers belongs to the period its Monday falls in. */
export const inPeriod = (date: string, range: { from: string; to: string }) => date >= range.from && date <= range.to;
