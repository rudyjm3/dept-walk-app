import { describe, expect, it } from "vitest";
import { onHands, safetyBays, topProblems, type TrendFlag } from "./trends";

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

describe("onHands", () => {
  it("counts an open out of stock SKU once, places in aisle then bay order", () => {
    const flags = [
      { ...flag(10, ["Out of stock"], "2026-12-15"), skus: [{ sku: "000123", description: "" }] },
      { ...flag(2, ["Out of stock"], "2026-12-15"), skus: [{ sku: "000123", description: "Roller" }] },
      { ...flag(3, ["Out of stock"], "2026-12-15"), sku: "" },
      { ...flag(4, ["Out of stock"], "2026-12-15", "2026-12-16"), sku: "000456" },
      { ...flag(5, ["Needs pack down"], "2026-12-15"), sku: "000789" },
    ];
    expect(onHands(flags)).toEqual({ skus: [{ sku: "000123", description: "Roller", places: ["12-002", "12-010"] }], unnamed: ["12-003"] });
  });
});

it("takes a clip strip's own products when its item names none, and joins both ways of writing a SKU", () => {
  const holds = [{ sku: "0000000123", description: "Roller" }];
  const flags = [
    { ...flag(1, ["Out of stock"], "2026-12-15"), sku: "", holds },
    { ...flag(2, ["Out of stock"], "2026-12-15"), sku: "000123" },
  ];
  expect(onHands(flags)).toEqual({ skus: [{ sku: "000123", description: "Roller", places: ["12-001", "12-002"] }], unnamed: [] });
});
