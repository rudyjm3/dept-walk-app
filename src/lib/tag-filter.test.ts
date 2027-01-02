import { describe, expect, it } from "vitest";
import { hasPicked, tagChoices } from "./tag-filter";

describe("tag filter", () => {
  it("shows everything until a tag is picked, then items with any picked tag", () => {
    expect(hasPicked(["Out of stock"], [])).toBe(true);
    expect(hasPicked(["Shelf maintenance", "Wrong location"], ["Needs pack down", "Wrong location"])).toBe(true);
    expect(hasPicked(["Out of stock"], ["Needs pack down"])).toBe(false);
  });

  it("offers the tags on the list in walk order, counting items", () => {
    const items = [{ tags: ["Safety issue"] }, { tags: ["Needs pack down", "Safety issue"] }, { tags: ["Something old"] }];
    expect(tagChoices(items)).toEqual([
      { tag: "Needs pack down", count: 1 }, { tag: "Safety issue", count: 2 }, { tag: "Something old", count: 1 },
    ]);
  });

  it("keeps a picked tag that nothing has any more", () => {
    expect(tagChoices([], ["Out of stock"])).toEqual([{ tag: "Out of stock", count: 0 }]);
  });
});
