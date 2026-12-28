import { expect, test } from "vitest";
import { workWeek } from "./dates";
import { walkDue } from "./week-walks";
import { spotTone } from "./spot-tone";

test("says when the week's walk is due", () => {
  const { start, due } = workWeek("2026-12-30");
  expect(walkDue(false, start)).toMatch(/^The walk is due .+\.$/);
  expect(walkDue(false, due)).toBe("The walk is due today.");
  expect(walkDue(false, "2026-12-31")).toMatch(/^The walk was due /);
  expect(walkDue(true, "2026-12-31")).toBe("Every aisle is walked this week.");
});

test("a safety issue outranks other open items on a map", () => {
  const bay = { id: "a", kind: "bay" as const };
  const stock = { spot_id: "a", place: "walk:stock" };
  expect(spotTone([], bay).open).toBe(0);
  expect(spotTone([stock], bay).tile).toContain("bg-amber");
  expect(spotTone([stock, { spot_id: "a", place: "shelf:s1:2", issues: ["Safety issue"] }], bay)).toMatchObject({ open: 2, tile: expect.stringContaining("bg-danger") });
  expect(spotTone([{ spot_id: "b", place: "walk:safety" }], bay).open).toBe(0);
});
