import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { fiscalMonth, fiscalMonthOf, fiscalMonths, fiscalStarts, previousFiscalMonth, salesDue } from "./fiscal";

describe("fiscal calendar", () => {
  it("matches the store's fiscal 2026 quarters", () => {
    const m = fiscalMonths(2026);
    expect([0, 3, 6, 9].map((i) => [m[i].start, m[i + 2].end])).toEqual([
      ["2026-02-02", "2026-05-03"], ["2026-05-04", "2026-08-02"],
      ["2026-08-03", "2026-11-01"], ["2026-11-02", "2027-01-31"],
    ]);
    expect(fiscalMonths(2027)[0].start).toBe("2027-02-01");
  });
  it("keeps December going until January 3", () => {
    expect(fiscalMonth("2027-01-03")).toMatchObject({ key: "2026-12-01", start: "2026-11-30", end: "2027-01-03" });
    expect(fiscalMonth("2027-01-04").key).toBe("2027-01-01");
    expect(previousFiscalMonth("2027-01-04").key).toBe("2026-12-01");
    expect(previousFiscalMonth("2027-01-03").key).toBe("2026-11-01");
    expect(fiscalMonthOf("2026-12-01").start).toBe("2026-11-30");
  });
  it("gives a 53 week year its extra week in January", () => {
    const january = fiscalMonths(2023)[11];
    expect(fiscalMonths(2024)[11]).toMatchObject({ end: "2025-02-02" });
    expect(addDays(january.start, 27)).toBe(january.end);
    expect(addDays(fiscalMonths(2024)[11].start, 34)).toBe("2025-02-02");
  });
  it("finds where periods start and when sales are due", () => {
    expect(fiscalStarts("2027-01-15")).toEqual({ month: "2027-01-04", quarter: "2026-11-02", half: "2026-08-03", year: "2026-02-02" });
    expect(salesDue("2027-01-05")).toBe("2027-01-10");
    expect(salesDue("2027-02-20")).toBe("2027-02-07");
  });
});
