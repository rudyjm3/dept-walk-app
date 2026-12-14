import { expect, it } from "vitest";
import { readFlash } from "./flash-cookie";

it("reads the message from the cookie", () => {
  expect(readFlash("dept=1; flash=Walk%20saved.")).toBe("Walk saved.");
  expect(readFlash("dept=1")).toBeNull();
});
