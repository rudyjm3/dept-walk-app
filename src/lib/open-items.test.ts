import { describe, expect, it } from "vitest";
import { aisleNotes, fromFlag } from "./open-items";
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

describe("flags on a clip strip or wing stack", () => {
  const flag = { id: "f", place: "strip:x", issues: ["Needs to be filled"], note: "", spots: { id: "s", kind: "bay" as const, num: 3, active: true, aisles: { id: "a", label: "10" } } };
  const kit = { text: "SKU 1008-373-179 COMBO KIT dept 12", skus: ["1008373179"] };
  it("carries the saved SKU, description and department ahead of the note", () => {
    expect(fromFlag({ ...flag, note: "two left" }, kit).note).toBe(`${kit.text} · two left`);
    expect(fromFlag(flag, kit).note).toBe(kit.text);
    expect(fromFlag(flag).note).toBe("");
  });
  it("adds a SKU typed on the flag only when it is not one the strip or stack holds", () => {
    expect(fromFlag({ ...flag, sku: "1008373179" }, kit).note).toBe(kit.text);
    expect(fromFlag({ ...flag, sku: "123456" }, kit).note).toBe(`${kit.text} · SKU 123-456`);
    // The end of a longer SKU is not the same SKU.
    expect(fromFlag({ ...flag, sku: "373179" }, kit).note).toBe(`${kit.text} · SKU 373-179`);
    expect(fromFlag({ ...flag, sku: "123456" }).note).toBe("SKU 123-456");
  });
});
