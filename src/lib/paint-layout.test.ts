import { describe, expect, it } from "vitest";
import { departmentMap, rackFeet, type MapAisle } from "./dept-map";
import { aisleName, inLine } from "./desk";
import { columns, shareWalkthroughs } from "./layout";
import { sortAisles, spotCode } from "./spots";
import { walkAisle } from "./walk-aisle";
import { tagsFor } from "./walk-tags";
import type { Spot } from "./spots";

const aisle = (label: string, bay_count: number, extra: Partial<MapAisle> = {}): MapAisle => ({
  id: label, label, bay_count, layout: "odd_even", walkthrough_side: null, walkthrough_after: null, spots: [], ...extra,
});
const paint = [
  aisle("4", 19, { last_even: 14, even_start: 3 }),
  aisle("5", 14, { odd_start: 3, even_start: 3 }),
  aisle("6", 14, { odd_start: 3, even_start: 3, even_space: "Color wall" }),
  aisle("PD", 3, { layout: "desk" }),
];
const shared = paint.map((a) => shareWalkthroughs(a, paint));

describe("the paint department", () => {
  it("ends each side on its own bay", () => {
    const [even, odd] = columns(paint[0]).map((c) => c.sections.flat());
    expect([even.length, even.at(-1), odd.length, odd.at(-1)]).toEqual([7, 14, 10, 19]);
  });

  it("starts racks back from the front, except where a landmark is part of the rack", () => {
    const racks = departmentMap(shared).flatMap((b) => (b.type === "rack" ? [[b.label, b.indent, ...b.rows.map((r) => `${r.gap}${r.space}`)]] : []));
    expect(racks).toEqual([["7", 0, "3Color wall"], ["6", 3, "0", "0"], ["5", 3, "0", "0"], ["4", 0, "0"]]);
  });

  it("draws every rack the same length: ten bays and two end caps", () => {
    expect(rackFeet(departmentMap(shared))).toBe(88);
  });

  it("lines bays up on the walk only where the two sides differ", () => {
    const gaps = (n: number) => walkAisle({ ...paint[n], has_clip_strips: true }, [], paint).gaps;
    expect(gaps(0)).toEqual({ right: { bays: 0, name: "" }, left: { bays: 3, name: "" } });
    expect(gaps(1)).toBeUndefined();
    expect(gaps(2)?.left).toEqual({ bays: 3, name: "Color wall" });
  });

  it("walks the desk as its own stop, in order, after the aisles", () => {
    const spots = [3, 1, 2].map((num) => ({ id: `${num}`, kind: "bay", num, overhead_shelves: 0, selling_shelves: 0 }) as Spot);
    const desk = walkAisle({ ...paint[3], has_clip_strips: false }, spots, paint);
    expect([desk.desk, desk.stops.map((s) => s.num), desk.next, desk.behind]).toEqual([true, [1, 2, 3], null, null]);
    expect(sortAisles([paint[3], paint[2], paint[0]]).map((a) => aisleName(a.label))).toEqual(["Aisle 4", "Aisle 6", "Paint desk"]);
    expect(spotCode("PD", "bay", 1)).toBe("PD-001");
  });

  it("offers a wing stack tag only outside the desk", () => {
    const keys = (wing: boolean) => tagsFor({ kind: "bay", overhead_shelves: 0 }, false, wing).flatMap((g) => g.tags.map((t) => t.key));
    expect([keys(true).includes("wing_stacks"), keys(false).includes("wing_stacks")]).toEqual([true, false]);
  });

  it("puts the front line before the right side, and one with no place last", () => {
    const stack = (side: "left" | "right", line_no: number | null) => ({ side, line_no });
    expect(inLine([stack("right", 1), stack("left", null), stack("left", 2), stack("left", 1)]))
      .toEqual([stack("left", 1), stack("left", 2), stack("left", null), stack("right", 1)]);
  });
});

it("moves a shared walk-through to match a side that starts back", () => {
  const ten = aisle("10", 20, { walkthrough_side: "even", walkthrough_after: 10 });
  const eleven = aisle("11", 19, { odd_start: 2 });
  expect(shareWalkthroughs(eleven, [ten, eleven]).shared?.odd).toEqual([3]);
});
