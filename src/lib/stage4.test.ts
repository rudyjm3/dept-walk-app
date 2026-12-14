import { describe, expect, it } from "vitest";
import { nextUnchecked, progress } from "./audit";
import type { Spot } from "./spots";
import { byWeek, pct } from "./week-stats";

const bay = (id: string, num: number, oh = 1): Spot => ({ id, kind: "bay", num, overhead_shelves: oh, selling_shelves: 4 });

describe("weekly stats", () => {
  it("splits completed assists between your associates and the rest of the store", () => {
    const depts = [{ week_start: "2026-11-30", scanned: 14, claimed: 12, completed: 12, expired: 2 }];
    const rows = [{ week_start: "2026-11-30", associate_id: "a", assists: 6, packdowns: null }];
    expect(byWeek(depts, rows)).toEqual([{ week: "2026-11-30", mine: 6, store: 6 }]);
    expect(pct(12, 14)).toBe(86);
    expect(pct(0, 0)).toBeNull();
  });
});

describe("bear tag audit", () => {
  const spots = [bay("a", 1), bay("b", 2, 0), bay("c", 3)];
  const marks = new Map([["a", { spot_id: "a", issues: ["x"], tag_number: "", note: "" }]]);
  it("skips bays with no overhead and moves to the next unchecked one", () => {
    expect(progress(spots, marks)).toEqual({ total: 2, checked: 1, toFix: 1 });
    expect(nextUnchecked(spots, marks, "a")).toBe("c");
    expect(nextUnchecked(spots, marks, "c")).toBeNull();
  });
});
