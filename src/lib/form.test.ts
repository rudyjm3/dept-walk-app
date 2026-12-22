import { expect, it } from "vitest";
import { safePath } from "./form";

it("keeps a page of this app with its query, and nothing else", () => {
  expect(safePath("/open")).toBe("/open");
  expect(safePath("/done?audit=1&week=2026-12-14")).toBe("/done?audit=1&week=2026-12-14");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "/done?to=https://evil.com", "/a?b#c"]) expect(safePath(bad)).toBe("/");
});
