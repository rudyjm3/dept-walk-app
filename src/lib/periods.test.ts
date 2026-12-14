import { expect, it } from "vitest";
import { period, PERIODS } from "./periods";
import { rateOver, totalsOver } from "./week-stats";

it("works out each period from a Monday in December", () => {
  const got = Object.fromEntries(PERIODS.map((p) => { const r = period(p.key, "2026-12-14"); return [p.key, `${r.from} ${r.to}`]; }));
  expect(got).toEqual({
    "wtd": "2026-12-14 2026-12-14",
    "last-week": "2026-12-07 2026-12-13",
    "mtd": "2026-12-01 2026-12-14",
    "last-month": "2026-11-01 2026-11-30",
    "qtd": "2026-10-01 2026-12-14",
    "htd": "2026-07-01 2026-12-14",
    "ytd": "2026-01-01 2026-12-14",
  });
});

it("handles January, defaults to last week and compares equal lengths", () => {
  expect(period("last-month", "2027-01-05").from).toBe("2026-12-01");
  expect(period("junk", "2026-12-14").key).toBe("last-week");
  expect(period("last-week", "2026-12-14").previous).toEqual({ from: "2026-11-30", to: "2026-12-06" });
});

it("leaves a total blank only when nothing was entered", () => {
  const week = (claimed: number | null) => ({ week_start: "w", scanned: 10, claimed, completed: null, expired: null });
  expect(totalsOver([week(null), week(4)])).toEqual({ scanned: 20, claimed: 4, completed: null, expired: null });
});

it("leaves half-entered weeks out of the percentage", () => {
  const week = (scanned: number | null, completed: number) => ({ week_start: "w", scanned, claimed: null, completed, expired: null });
  expect(rateOver([week(100, 50), week(null, 80)], "completed")).toBe(50);
});
