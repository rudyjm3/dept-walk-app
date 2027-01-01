import { addDays } from "./dates";
import { fiscalStarts } from "./fiscal";

/** No reminders for quarters that started before this was in use. */
const FIRST = "2027-02-01";

/**
 * The quarter whose mapped items are to be reviewed. The next one is asked for two weeks before it starts,
 * and it is due by the end of its first week.
 */
export function reviewQuarter(today: string) {
  const current = fiscalStarts(today).quarter;
  // 14 weeks on is inside the next quarter, whether this one has 13 weeks or 14.
  const next = fiscalStarts(addDays(current, 98)).quarter;
  const start = today >= addDays(next, -14) ? next : current;
  return { start, due: addDays(start, 6), remind: start >= FIRST, ahead: today < start };
}
