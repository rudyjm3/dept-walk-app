import { describe, expect, it } from "vitest";
import { fixtureConflicts } from "./fixtures";

describe("fixtureConflicts", () => {
  it("is empty for one of each", () => {
    expect(fixtureConflicts([{ post: "left" }, { post: "right" }], [{}])).toEqual([]);
  });
  it("flags two on the same post and two stacks", () => {
    expect(fixtureConflicts([{ post: "left" }, { post: "left" }], [{}, {}])).toEqual([
      "Two clip strips on the left post",
      "Two wing stacks in this bay",
    ]);
  });
});
