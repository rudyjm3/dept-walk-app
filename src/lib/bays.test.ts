import { describe, expect, it } from "vitest";
import { levels } from "./issues";
import { columns, rightPostFree, type AisleShape } from "./layout";
import { formatSku, parseSku } from "./sku";

const aisle: AisleShape = { bay_count: 20, layout: "odd_even", walkthrough_side: null, walkthrough_after: null };

describe("posts", () => {
  it("frees the right post only at the end of a run", () => {
    expect(rightPostFree(aisle, 1)).toBe(true);
    expect(rightPostFree(aisle, 20)).toBe(true);
    expect(rightPostFree(aisle, 2)).toBe(false);
    expect(rightPostFree(aisle, 3)).toBe(false);
  });
  it("treats a walk-through as the end of a run on the side it cuts", () => {
    const cut: AisleShape = { ...aisle, walkthrough_side: "odd", walkthrough_after: 10 };
    expect(rightPostFree(cut, 11)).toBe(true);
    expect(rightPostFree(cut, 10)).toBe(false);
    expect(columns(cut).map((c) => c.sections.length)).toEqual([1, 2]);
  });
});

describe("SKUs", () => {
  it("accepts typed or pasted numbers and formats them", () => {
    expect(formatSku(parseSku("456987")!)).toBe("456-987");
    expect(formatSku(parseSku("1015-675-789")!)).toBe("1015-675-789");
    expect(parseSku("12345")).toBeNull();
    expect(parseSku("")).toBe("");
  });
});

describe("shelf levels", () => {
  it("lists from the top down", () => {
    expect(levels(2, 3)).toEqual(["oh2", "oh1", "s3", "s2", "s1"]);
    expect(levels(0, 1)).toEqual(["s1"]);
  });
});
