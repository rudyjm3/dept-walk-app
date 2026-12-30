import { describe, expect, it } from "vitest";
import { safetyBays, topProblems, type TrendFlag } from "./trends";

const flag = (spot: number, issues: string[], created: string, fixed: string | null = null): TrendFlag => ({
  spot_id: `s${spot}`, issues, created_at: `${created}T15:00:00Z`, open_since: null, fixed_at: fixed && `${fixed}T15:00:00Z`,
  spots: { kind: "bay", num: spot, aisles: { label: "12" } },
});
const week = { from: "2026-12-14", to: "2026-12-20" }, before = { from: "2026-12-07", to: "2026-12-13" };

describe("topProblems", () => {
  it("counts bays once, new apart from what was open before", () => {
    const flags = [
      flag(1, ["Needs filling"], "2026-12-15"), flag(1, ["Needs pack down"], "2026-12-16"), flag(2, ["Needs pack down"], "2026-12-08"),
      flag(3, ["Needs pack down"], "2026-12-08", "2026-12-09"),
    ];
    expect(topProblems(flags, week, before)).toEqual([{ label: "Needs pack down", bays: 2, fresh: 1, earlier: 1, before: 2 }]);
  });
  it("keeps safety apart", () => {
    const flags = [flag(5, ["Safety issue"], "2026-12-15"), flag(6, ["Safety issue"], "2026-12-15", "2026-12-16")];
    expect(topProblems(flags, week, before)).toEqual([]);
    expect(safetyBays(flags)).toEqual(["12-005"]);
  });
});
