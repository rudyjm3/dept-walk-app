import { expect, it } from "vitest";
import { columns, shareWalkthroughs, type AisleShape } from "./layout";

const aisle = (label: string, extra: Partial<AisleShape> = {}) =>
  ({ label, bay_count: 12, layout: "odd_even" as const, walkthrough_side: null, walkthrough_after: null, ...extra });
const sides = (a: ReturnType<typeof aisle>, all: ReturnType<typeof aisle>[]) =>
  columns(shareWalkthroughs(a, all)).map((c) => c.sections);

it("carries a walk-through into the aisle backing onto that side, lined up bay for bay", () => {
  const all = [aisle("10", { walkthrough_side: "even", walkthrough_after: 6 }), aisle("11"), aisle("9")];
  expect(sides(all[1], all)).toEqual([[[2, 4, 6, 8, 10, 12]], [[1, 3, 5], [7, 9, 11]]]);
  expect(sides(all[2], all)).toEqual([[[2, 4, 6, 8, 10, 12]], [[1, 3, 5, 7, 9, 11]]]);
});

it("carries an odd side walk-through the other way", () => {
  const all = [aisle("10", { walkthrough_side: "odd", walkthrough_after: 5 }), aisle("9")];
  expect(sides(all[1], all)).toEqual([[[2, 4, 6], [8, 10, 12]], [[1, 3, 5, 7, 9, 11]]]);
});
