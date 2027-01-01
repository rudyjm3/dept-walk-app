import { addDays } from "./dates";

/**
 * The store's 4-5-4 retail calendar. A year ends on the Sunday nearest January 31, weeks run Monday
 * to Sunday, and each quarter is a 4, a 5 and a 4 week month. In a 53 week year the extra week goes
 * to January.
 */
export type FiscalMonth = {
  /** The first of the calendar month it is named for, such as 2026-12-01. Reviews are saved under this. */
  key: string;
  start: string;
  end: string;
  /** The year it began in: fiscal 2026 runs from February 2026 to January 2027. */
  year: number;
  quarter: 1 | 2 | 3 | 4;
};

/** The Sunday nearest January 31 after the year starts. */
function yearEnd(year: number) {
  const jan31 = `${year + 1}-01-31`;
  const day = new Date(`${jan31}T12:00:00Z`).getUTCDay();
  return addDays(jan31, day <= 3 ? -day : 7 - day);
}

export function fiscalMonths(year: number): FiscalMonth[] {
  let start = addDays(yearEnd(year - 1), 1);
  const end = yearEnd(year);
  return Array.from({ length: 12 }, (_, i) => {
    const month = ((i + 1) % 12) + 1;
    const key = `${month === 1 ? year + 1 : year}-${String(month).padStart(2, "0")}-01`;
    const last = i === 11 ? end : addDays(start, (i % 3 === 1 ? 5 : 4) * 7 - 1);
    const found: FiscalMonth = { key, start, end: last, year, quarter: (Math.floor(i / 3) + 1) as FiscalMonth["quarter"] };
    start = addDays(last, 1);
    return found;
  });
}

export function fiscalMonth(date: string): FiscalMonth {
  const year = Number(date.slice(0, 4));
  const months = fiscalMonths(date > yearEnd(year - 1) ? year : year - 1);
  return months.find((m) => date <= m.end)!;
}

export const previousFiscalMonth = (date: string) => fiscalMonth(addDays(fiscalMonth(date).start, -1));

/** The month a fiscal month's key belongs to, for showing its dates. */
export const fiscalMonthOf = (key: string) => fiscalMonth(addDays(key, 14));

/** Where the quarter, half and year holding `date` began. */
export function fiscalStarts(date: string) {
  const now = fiscalMonth(date);
  const months = fiscalMonths(now.year);
  return {
    month: now.start,
    quarter: months[(now.quarter - 1) * 3].start,
    half: months[now.quarter > 2 ? 6 : 0].start,
    year: months[0].start,
  };
}

/** Last month's numbers are due by the end of the first week of this one. */
export const salesDue = (today: string) => addDays(fiscalMonth(today).start, 6);
