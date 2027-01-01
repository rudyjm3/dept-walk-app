import { addDays, workWeek } from "./dates";
import { fiscalStarts, previousFiscalMonth } from "./fiscal";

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
/**
 * Months, quarters, halves and years follow the store's fiscal calendar.
 * `previous` is the same number of days just before, for comparing.
 */
export function period(input: unknown, today: string) {
  const found = PERIODS.find((p) => p.key === input) ?? PERIODS[1];
  const week = workWeek(today).start;
  const starts = fiscalStarts(today);
  const before = previousFiscalMonth(today);
  const [from, to] = {
    "wtd": [week, today],
    "last-week": [addDays(week, -7), addDays(week, -1)],
    "mtd": [starts.month, today],
    "last-month": [before.start, before.end],
    "qtd": [starts.quarter, today],
    "htd": [starts.half, today],
    "ytd": [starts.year, today],
  }[found.key];
  const length = daysBetween(from, to) + 1;
  return { ...found, from, to, previous: { from: addDays(from, -length), to: addDays(from, -1) } };
}

/** A week of numbers belongs to the period its Monday falls in. */
export const inPeriod = (date: string, range: { from: string; to: string }) => date >= range.from && date <= range.to;
