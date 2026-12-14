import { expect, test } from "vitest";
import { stamp } from "./dates";

test("completed times read as day, date and year in store time on a 12 hour clock", () => {
  expect(stamp("2026-12-14T12:24:00Z", "America/New_York").replace(/\s/g, " ")).toBe("Mon, Dec 14, 2026, 7:24 AM");
  expect(stamp("2026-12-15T01:05:00Z", "America/New_York").replace(/\s/g, " ")).toBe("Mon, Dec 14, 2026, 8:05 PM");
});
