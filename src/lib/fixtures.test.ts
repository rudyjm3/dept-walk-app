import { describe, expect, it } from "vitest";
import { fixtureConflicts, stripSkus, stripType } from "./fixtures";

describe("fixtureConflicts", () => {
  it("is empty for one of each on a post", () => {
    expect(fixtureConflicts([{ post: "left" }, { post: "right" }], [{ side: "left" }, { side: "right" }])).toEqual([]);
  });
  it("flags two on the same post", () => {
    expect(fixtureConflicts([{ post: "left" }, { post: "left" }], [{ side: "right" }, { side: "right" }])).toEqual([
      "Two clip strips on the left post",
      "Two wing stacks on the right post",
    ]);
  });
});

const TYPES = [{ id: "a", name: "CMAP", color: "#ff6a00" }, { id: "b", name: "Store Choice", color: "#00ab17" }];
const strip = { type_id: null, mapped: false, sku: "", item: "" };

describe("stripType", () => {
  it("reads strips saved before they had types", () => {
    expect(stripType({ ...strip, mapped: true }, TYPES)?.name).toBe("CMAP");
    expect(stripType({ ...strip, sku: "123456" }, TYPES)?.name).toBe("Store Choice");
    expect(stripType({ ...strip, mapped: true }, [])?.color).toBe("#1d4ed8");
  });
  it("has none for a strip with no details yet", () => expect(stripType(strip, TYPES)).toBeUndefined());
  it("uses the type that was picked", () => expect(stripType({ ...strip, type_id: "b", mapped: true }, TYPES)?.name).toBe("Store Choice"));
});

describe("stripSkus", () => {
  it("lists the first product and any more", () => {
    const more = { sku: "654321", description: "Hooks", other_department: "" };
    expect(stripSkus({ sku: "123456", item: "Anchors", other_department: "30", more_skus: [more] })).toEqual([
      { sku: "123456", description: "Anchors", other_department: "30" }, more]);
    expect(stripSkus({ sku: "", item: "", other_department: "", more_skus: [] })).toEqual([]);
  });
});
