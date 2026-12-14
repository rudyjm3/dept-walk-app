import { expect, it } from "vitest";
import { allRows } from "./all-rows";

it("reads every page", async () => {
  const all = Array.from({ length: 25 }, (_, i) => i);
  expect(await allRows(async (from, to) => ({ data: all.slice(from, to + 1), error: null }), 10)).toEqual(all);
});
