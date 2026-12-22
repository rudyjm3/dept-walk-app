import { expect, it } from "vitest";
import { dayStart, doneWeeks } from "./done-weeks";

it("starts a day at midnight in the store, in winter, summer and on clock changes", () => {
  const start = (d: string) => dayStart(d, "America/New_York");
  expect(start("2026-12-21")).toBe("2026-12-21T05:00:00.000Z");
  expect(start("2026-07-06")).toBe("2026-07-06T04:00:00.000Z");
  expect(start("2026-03-08")).toBe("2026-03-08T05:00:00.000Z");
  expect(start("2026-11-01")).toBe("2026-11-01T04:00:00.000Z");
});

it("counts by work week and opens only this week and the four before it", () => {
  // The first is Sunday night at the store, so it belongs to the week before.
  const times = ["2026-12-21T03:00:00Z", "2026-12-21T15:00:00Z", "2026-11-23T15:00:00Z", "2026-11-20T15:00:00Z", "2026-11-19T15:00:00Z"];
  expect(doneWeeks(times, "2026-12-22")).toEqual([
    { start: "2026-12-21", count: 1, canOpen: true },
    { start: "2026-12-14", count: 1, canOpen: true },
    { start: "2026-11-23", count: 1, canOpen: true },
    { start: "2026-11-16", count: 2, canOpen: false },
  ]);
});
