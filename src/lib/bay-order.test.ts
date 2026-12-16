import { describe, expect, it } from "vitest";
import { groupByBay } from "./bay-order";

describe("groupByBay", () => {
  it("puts a bay's items together, lowest bay first, then caps and unplaced notes", () => {
    const items = ["Aisle 10", "10-EC1", "10-010", "10-002", "10-010"].map((where, n) => ({ where, n }));
    expect(groupByBay(items).map((g) => [g.where, g.items.map((i) => i.n)])).toEqual([
      ["10-002", [3]], ["10-010", [2, 4]], ["10-EC1", [1]], ["Aisle 10", [0]],
    ]);
  });
});
