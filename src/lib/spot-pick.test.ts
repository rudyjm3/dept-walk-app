import { describe, expect, it } from "vitest";
import { mergeMark, togglePick } from "./spot-pick";

describe("togglePick", () => {
  it("picks spots across shelves and unpicks on a second tap", () => {
    const picked = togglePick(togglePick(["shelf:s3:1"], "shelf:s1:0"), "shelf:s1:2");
    expect(picked).toEqual(["shelf:s3:1", "shelf:s1:0", "shelf:s1:2"]);
    expect(togglePick(picked, "shelf:s1:0")).toEqual(["shelf:s3:1", "shelf:s1:2"]);
  });
  it("keeps a whole shelf and its single spots from overlapping", () => {
    expect(togglePick(["shelf:s1:0", "shelf:s2:0"], "shelf:s1:all")).toEqual(["shelf:s2:0", "shelf:s1:all"]);
    expect(togglePick(["shelf:s1:all"], "shelf:s1:3")).toEqual(["shelf:s1:3"]);
  });
});

describe("mergeMark", () => {
  it("adds to what is already open without losing any of it", () => {
    const was = { issues: ["Out of stock"], skus: [{ sku: "000123", description: "Roller" }], note: "Top one" };
    expect(mergeMark(was, { issues: ["Shelf maintenance"], skus: [], note: "" })).toEqual({ ...was, issues: ["Out of stock", "Shelf maintenance"] });
    const more = mergeMark(was, { issues: ["Out of stock"], skus: [{ sku: "000123", description: "" }, { sku: "000456", description: "Tray" }], note: "And tray" });
    expect(more.skus).toEqual([...was.skus, { sku: "000456", description: "Tray" }]);
    expect(more.note).toBe("Top one · And tray");
  });
});
