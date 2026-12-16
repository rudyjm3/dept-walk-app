import { describe, expect, it } from "vitest";
import { fromFlag } from "./open-items";
import { issueName, TAG_COLORS, tagColor } from "./tags";

describe("tags", () => {
  it("shows the old shelf and signage name as Shelf maintenance, once", () => {
    expect(issueName("Shelf maintenance and signage")).toBe("Shelf maintenance");
    const item = fromFlag({
      id: "f", place: "shelf:s2:0", issues: ["Shelf maintenance and signage", "Shelf maintenance", "Signage"], note: "",
      spots: { id: "s", kind: "bay", num: 4, active: true, aisles: { id: "a", label: "10" } },
    });
    expect(item.tags).toEqual(["Shelf maintenance", "Signage"]);
    expect(item.place).toBe("shelf 2, left");
  });
  it("colors by family, gray for anything else", () => {
    expect(tagColor("Signage")).toBe(TAG_COLORS.signs);
    expect(tagColor("Something new")).toBe(TAG_COLORS.other);
  });
});
