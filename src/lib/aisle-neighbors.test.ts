import { expect, it } from "vitest";
import { aisleNeighbors } from "./aisle-neighbors";
import { aisleFeet } from "./dept-map";

const aisles = ["28", "9", "10", "14"].map((label) => ({ id: label, label }));
const codes = (id: string) => { const n = aisleNeighbors(aisles, id); return [n.prev?.code ?? null, n.next?.code ?? null]; };

it("goes between aisles by number, skipping ones that are not ours", () => {
  expect(codes("9")).toEqual([null, "Aisle 10"]);
  expect(codes("10")).toEqual(["Aisle 9", "Aisle 14"]);
  expect(codes("28")).toEqual(["Aisle 14", null]);
});

it("gives every aisle of a department one length, set by the longest", () => {
  const shape = { layout: "odd_even" as const, walkthrough_side: null, walkthrough_after: null };
  // 10 bays a side and two caps is 88 ft; 9 a side with a walk-through is 92.
  expect(aisleFeet([{ ...shape, label: "14", bay_count: 20 }])).toBe(88);
  expect(aisleFeet([{ ...shape, label: "14", bay_count: 20 }, { ...shape, label: "10", bay_count: 18, walkthrough_side: "both", walkthrough_after: 6 }])).toBe(92);
});
