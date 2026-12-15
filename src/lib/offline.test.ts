import { describe, expect, it } from "vitest";
import { flush, type QueuedWalk, type SendResult } from "./offline";
import { walkChecks } from "./walk-checks";

const walk = (id: string, problem?: string): QueuedWalk => ({ id, aisle: "a", label: "13", on: "2026-12-14", at: "2026-12-14T12:00:00Z", keys: [], entries: {}, problem });

it("sends oldest first, skips turned-down walks and stops with no signal", async () => {
  const results: Record<string, SendResult> = { a: { status: "saved", walk: "1" }, c: { status: "offline" } };
  const sent: string[] = [];
  await flush([walk("a"), walk("b", "bad"), walk("c"), walk("d")], async (w) => { sent.push(w.id); return results[w.id]; }, () => {});
  expect(sent).toEqual(["a", "c"]);
});

it("keeps only known checks, and bays only for needs work", () => {
  const got = walkChecks(["clean", "stock", "made_up"], { clean: { status: "ok", spots: ["x"] }, stock: { status: "needs_work", spots: ["y"] } });
  expect(got.map((c) => [c.key, c.status, c.spots])).toEqual([["stock", "needs_work", ["y"]], ["clean", "ok", []]]);
});

describe("walkChecks excluded spots", () => {
  it("drops bays that belong to another department", () => {
    const got = walkChecks(["stock"], { stock: { status: "needs_work", spots: ["a", "b"] } }, new Set(["b"]));
    expect(got[0].spots).toEqual(["a"]);
  });
});

describe("walkChecks with only excluded bays", () => {
  it("does not turn them into an aisle-wide problem", () => {
    const got = walkChecks(["stock"], { stock: { status: "needs_work", note: "x", spots: ["b"] } }, new Set(["b"]));
    expect(got[0]).toMatchObject({ status: "not_checked", note: "", spots: [] });
  });
});
