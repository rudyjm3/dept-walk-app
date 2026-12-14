import { describe, expect, it } from "vitest";
import { today, weekEnds, workWeek } from "./dates";
import { sortAisles, spotCode } from "./spots";
import { checksFor } from "./checks";
import { safePath } from "./form";

describe("work week", () => {
  it("runs Monday to Sunday with a Tuesday due date", () => {
    expect(workWeek("2026-12-14")).toEqual({ start: "2026-12-14", due: "2026-12-15", end: "2026-12-20" });
    expect(workWeek("2026-12-20").start).toBe("2026-12-14");
    expect(workWeek("2026-12-13").start).toBe("2026-12-07");
  });
  it("uses the store's date, not UTC", () => {
    expect(today(new Date("2026-12-14T03:00:00Z"), "America/New_York")).toBe("2026-12-13");
  });
});

describe("locations", () => {
  it("formats bay and cap codes", () => {
    expect(spotCode("13", "bay", 4)).toBe("13-004");
    expect(spotCode("12", "end_cap", 3)).toBe("12-EC3");
    expect(spotCode("10", "side_cap", 3)).toBe("10-SC3");
  });
  it("sorts aisles by number", () => {
    expect(sortAisles([{ label: "28/27" }, { label: "10" }, { label: "9" }]).map((a) => a.label)).toEqual(["9", "10", "28/27"]);
  });
});

describe("walk checks", () => {
  const spot = { id: "a", kind: "bay" as const, num: 1, overhead_shelves: 0, selling_shelves: 4 };
  it("skips overhead, cap and clip strip checks that do not apply", () => {
    const keys = checksFor([spot], false).map((c) => c.key);
    expect(keys).not.toContain("overhead_tags");
    expect(keys).not.toContain("clip_strips");
    expect(keys).not.toContain("caps");
    expect(keys).toContain("safety");
  });
});

describe("redirect safety", () => {
  it("rejects other sites", () => {
    expect(safePath("//evil.test")).toBe("/");
    expect(safePath("/\\evil.test")).toBe("/");
    expect(safePath("https://evil.test")).toBe("/");
    expect(safePath("/walk/abc-1")).toBe("/walk/abc-1");
  });
});

describe("weekEnds", () => {
  it("gives the Monday and Sunday of one week or a run of weeks", () => {
    expect(weekEnds("2026-12-07")).toEqual(["12/7", "12/13"]);
    expect(weekEnds("2026-11-30", "2026-12-28")).toEqual(["11/30", "1/3"]);
  });
});
