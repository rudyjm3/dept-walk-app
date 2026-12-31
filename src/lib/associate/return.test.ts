import { describe, expect, it } from "vitest";
import { returnTo, safeReturn } from "./return";

const flag = "11111111-1111-1111-1111-111111111111", spot = "22222222-2222-2222-2222-222222222222";

describe("going back after No stock", () => {
  it("returns to the list or bay they were on, at that item", () => {
    for (const [from, page] of [
      [{ fromBay: false, support: false }, "/my/list"],
      [{ fromBay: false, support: true }, "/my/list?help=1"],
      [{ fromBay: true, support: true }, `/my/bay/${spot}`],
    ] as const) {
      const to = returnTo(flag, { ...from, spotId: spot });
      expect(to).toBe(`${page}#${flag}`);
      expect(safeReturn(to)).toBe(to);
    }
  });
  it("goes nowhere else a form might name", () => {
    for (const bad of ["https://example.com", "//example.com", "/my/list/../login", "help", ""]) expect(safeReturn(bad)).toBe("/my/list");
  });
});
