import { describe, expect, it } from "vitest";
import { parseBays } from "./bay-pick";

describe("parseBays", () => {
  it("reads numbers and ranges, in order and without repeats", () => {
    expect(parseBays("1, 3-6 9,4", 20)).toEqual([1, 3, 4, 5, 6, 9]);
    expect(parseBays("", 20)).toEqual([]);
  });
  it("rejects anything that is not a bay of the aisle", () => {
    expect(parseBays("21", 20)).toBeNull();
    expect(parseBays("0", 20)).toBeNull();
    expect(parseBays("6-3", 20)).toBeNull();
    expect(parseBays("a", 20)).toBeNull();
  });
});
