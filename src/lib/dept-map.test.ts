import { expect, it } from "vitest";
import { departmentMap, rackCaps, rackFeet, type MapAisle } from "./dept-map";
import type { Spot } from "./spots";

const spot = (kind: Spot["kind"], num: number): Spot => ({ id: `${kind}${num}`, kind, num, overhead_shelves: 1, selling_shelves: 4 });
const aisle = (label: string, extra: Partial<MapAisle> = {}): MapAisle => ({
  id: label, label, bay_count: 4, layout: "odd_even", walkthrough_side: null, walkthrough_after: null,
  spots: [spot("end_cap", 1), spot("end_cap", 2), spot("side_cap", 1), spot("side_cap", 2)], ...extra,
});
const shape = (aisles: MapAisle[]) => departmentMap(aisles).map((b) =>
  b.type === "walkway" ? `walk ${b.aisle.label}` : `rack ${b.label}: ${b.rows.map((r) => `${r.aisle.label}${r.side[0]}`).join("+")}`);

it("puts the highest aisle on top with racks back to back", () => {
  expect(shape([aisle("10"), aisle("11")])).toEqual(["rack 12: 11e", "walk 11", "rack 11: 11o+10e", "walk 10", "rack 10: 10o"]);
});

it("keeps gaps and one-run aisles apart", () => {
  expect(shape([aisle("10"), aisle("14"), aisle("28/27", { layout: "one_run" })])).toEqual(
    ["walk 28/27", "rack 28/27: 28/27r", "rack 15: 14e", "walk 14", "rack 14: 14o", "rack 11: 10e", "walk 10", "rack 10: 10o"]);
});

it("uses the middle caps only where a rack has four", () => {
  expect(rackCaps(aisle("10")).back?.num).toBe(2);
  const four = rackCaps(aisle("12", { spots: [1, 2, 3, 4].map((n) => spot("end_cap", n)) }));
  expect([four.front?.num, four.beforeCut?.num, four.afterCut?.num, four.back?.num]).toEqual([1, 2, 3, 4]);
});

it("shows every bay of a slash-labelled odd and even aisle", () => {
  const blocks = departmentMap([aisle("28/27")]);
  const bays = blocks.flatMap((b) => (b.type === "rack" ? b.rows.flatMap((r) => r.sections.flat()) : []));
  expect(bays.sort()).toEqual([1, 2, 3, 4]);
});

it("draws every rack as long as the one with a walk-through needs at true size", () => {
  // 9 bays a side, 3 before the walk-through: 72 ft of bays, 12 ft of cut, 8 ft of end caps.
  const cut = aisle("10", { bay_count: 18, walkthrough_side: "both", walkthrough_after: 6 });
  expect(rackFeet(departmentMap([cut, aisle("14", { bay_count: 20 })]))).toBe(92);
});
