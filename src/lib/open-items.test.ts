import { describe, expect, it } from "vitest";
import { aisleNotes } from "./open-items";
import { repeatIssues, repeatSpots, type TrendWalk } from "./trends";

const check = (status: string, spots: string[] = []) => ({ check_key: "clean", status, note: "n", walk_check_spots: spots.map((spot_id) => ({ spot_id })) });

describe("walk notes with no bay", () => {
  it("stay open until a newer walk answers the check again", () => {
    const aisle = (newest: string) => ({ id: "a", label: "13", walks: [{ walk_checks: [check(newest)] }, { walk_checks: [check("needs_work")] }] });
    expect(aisleNotes(aisle("not_checked"))).toHaveLength(1);
    expect(aisleNotes(aisle("ok"))).toHaveLength(0);
  });
  it("are left to the flags when bays were picked", () => {
    expect(aisleNotes({ id: "a", label: "13", walks: [{ walk_checks: [check("needs_work", ["x"])] }] })).toHaveLength(0);
  });
});

describe("trends", () => {
  const walk = (walked_on: string, status: string): TrendWalk => ({
    walked_on, aisles: { label: "13" },
    walk_checks: [{ check_key: "clean", status, walk_check_spots: status === "needs_work" ? [{ spots: { kind: "bay", num: 4 } }] : [] }],
  });
  const walks = [walk("2026-12-10", "needs_work"), walk("2026-12-03", "needs_work"), walk("2026-11-02", "ok")];
  it("compares a period with the same length before", () => {
    expect(repeatIssues(walks, { from: "2026-11-16", to: "2026-12-13" }, { from: "2026-10-19", to: "2026-11-15" })).toEqual([{ label: "Clean and clear", rate: 100, change: 100 }]);
  });
  it("counts bays marked on more than one walk", () => {
    expect(repeatSpots(walks, { from: "2026-11-16", to: "2026-12-13" })).toEqual([{ code: "13-004", walks: 2 }]);
  });
});
