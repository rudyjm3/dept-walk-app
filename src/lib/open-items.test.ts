import { describe, expect, it } from "vitest";
import { aisleNotes, carriedTag, earlierOpen, fromFlag, inAisleBayOrder, inBayOrder, noteDays } from "./open-items";
import { repeatIssues, repeatSpots, type TrendWalk } from "./trends";

const check = (status: string, spots: string[] = []) => ({ check_key: "clean", status, note: "n", walk_check_spots: spots.map((spot_id) => ({ spot_id })) });

describe("walk notes with no bay", () => {
  it("stay open until a newer walk answers the check again", () => {
    const aisle = (newest: string) => ({ id: "a", label: "13", walks: [{ walk_checks: [check(newest)] }, { walk_checks: [check("needs_work")] }] });
    expect(aisleNotes(aisle("not_checked"))).toHaveLength(1);
    expect(aisleNotes(aisle("ok"))).toHaveLength(0);
  });
  it("stay open when a later walk only tagged the same thing at a bay", () => {
    const later = { ...check("needs_work", ["x"]), note_open: true };
    expect(aisleNotes({ id: "a", label: "13", walks: [{ walk_checks: [later] }, { walk_checks: [check("needs_work")] }] })).toHaveLength(1);
  });
  it("add up until a walk marks them fixed", () => {
    const note = (text: string, note_open = false) => ({ walk_checks: [{ check_key: "aisle", status: "needs_work", note: text, note_open, walk_check_spots: [] }] });
    const shown = (...walks: ReturnType<typeof note>[]) => aisleNotes({ id: "a", label: "13", walks }).map((i) => i.note);
    expect(shown(note("Wet floor", true), note("Lights out"))).toEqual(["Lights out. Wet floor"]);
    expect(shown(note("Wet floor"), note("Lights out"))).toEqual(["Wet floor"]);
  });
  it("are left to the flags when bays were picked", () => {
    expect(aisleNotes({ id: "a", label: "13", walks: [{ walk_checks: [check("needs_work", ["x"])] }] })).toHaveLength(0);
  });
});

describe("trends", () => {
  const walk = (walked_on: string, status: string): TrendWalk => ({
    walked_on, aisles: { label: "13" },
    walk_checks: [{ check_key: "clean", status, walk_check_spots: status === "needs_work" ? [{ spots: { kind: "bay", num: 4 } }] : [] }],
  });
  const walks = [walk("2026-12-10", "needs_work"), walk("2026-12-03", "needs_work"), walk("2026-11-02", "ok")];
  it("compares a period with the same length before", () => {
    expect(repeatIssues(walks, { from: "2026-11-16", to: "2026-12-13" }, { from: "2026-10-19", to: "2026-11-15" })).toEqual([{ label: "Clean-up needed", needs: 2, walks: 2, rate: 100, change: 100 }]);
  });
  it("counts bays marked on more than one walk", () => {
    expect(repeatSpots(walks, { from: "2026-11-16", to: "2026-12-13" })).toEqual([{ code: "13-004", walks: 2 }]);
  });
});

describe("flags on a clip strip or wing stack", () => {
  const flag = { id: "f", place: "strip:x", issues: ["Needs to be filled"], note: "", spots: { id: "s", kind: "bay" as const, num: 3, active: true, aisles: { id: "a", label: "10" } } };
  const kit = { text: "SKU 1008-373-179 COMBO KIT dept 12", skus: ["1008373179"] };
  it("carries the saved SKU, description and department ahead of the note", () => {
    expect(fromFlag({ ...flag, note: "two left" }, kit).note).toBe(`${kit.text} · two left`);
    expect(fromFlag(flag, kit).note).toBe(kit.text);
    expect(fromFlag(flag).note).toBe("");
  });
  it("adds a SKU typed on the flag only when it is not one the strip or stack holds", () => {
    expect(fromFlag({ ...flag, sku: "1008373179" }, kit).note).toBe(kit.text);
    expect(fromFlag({ ...flag, sku: "123456" }, kit).note).toBe(`${kit.text} · SKU 123-456`);
    // The end of a longer SKU is not the same SKU.
    expect(fromFlag({ ...flag, sku: "373179" }, kit).note).toBe(`${kit.text} · SKU 373-179`);
    expect(fromFlag({ ...flag, sku: "123456" }).note).toBe("SKU 123-456");
  });
});

describe("items in bay order", () => {
  const item = (id: string, kind?: "bay" | "end_cap" | "side_cap", num?: number, safety = false) => ({ id, kind, num, safety });
  const ids = (items: { id: string }[]) => items.map((i) => i.id);
  it("puts the lowest bay first, then end caps, then side caps, then notes for the whole aisle", () => {
    const list = [item("note"), item("sc1", "side_cap", 1), item("ec1", "end_cap", 1), item("b12", "bay", 12), item("b3", "bay", 3), item("b9", "bay", 9)];
    expect(ids(inBayOrder(list))).toEqual(["b3", "b9", "b12", "ec1", "sc1", "note"]);
  });
  it("keeps the order of items for the same bay", () => {
    expect(ids(inBayOrder([item("a", "bay", 8), item("b", "bay", 5), item("c", "bay", 8)]))).toEqual(["b", "a", "c"]);
  });
});

describe("walk flags still open from other walks", () => {
  const flag = (checkKey: string, id: string, num: number) => ({ place: `walk:${checkKey}`, spots: { id, kind: "bay" as const, num } });
  const walk = (walked_on: string, checks: { check_key: string; status: string; spots: string[] }[]) => ({
    walked_on, walk_checks: checks.map((c) => ({ check_key: c.check_key, status: c.status, note: "", walk_check_spots: c.spots.map((spot_id) => ({ spot_id })) })),
  });
  it("dates each flag by the newest walk that marked that bay for that question", () => {
    const walks = [
      walk("2026-12-17", [{ check_key: "overhead_tags", status: "not_checked", spots: [] }, { check_key: "stock", status: "needs_work", spots: ["s12"] }]),
      walk("2026-12-14", [{ check_key: "overhead_tags", status: "needs_work", spots: ["s5", "s8"] }, { check_key: "stock", status: "needs_work", spots: ["s12"] }]),
    ];
    const found = earlierOpen([flag("overhead_tags", "s5", 5), flag("stock", "s12", 12)], walks);
    expect(found.map((f) => [f.checkKey, f.num, f.walkedOn])).toEqual([["overhead_tags", 5, "2026-12-14"], ["stock", 12, "2026-12-17"]]);
  });
  it("has no date for a flag that no walk marked", () => {
    expect(earlierOpen([flag("clean", "s1", 1)], [walk("2026-12-14", [])])[0].walkedOn).toBeNull();
  });
});

describe("items by aisle, then bay", () => {
  const item = (id: string, aisle: string, num?: number) => ({ id, aisle, kind: num ? ("bay" as const) : undefined, num });
  it("puts aisle 9 before 10 and the lowest bay first in each aisle", () => {
    const list = [item("11-9", "11", 9), item("10-2", "10", 2), item("11-8", "11", 8), item("9-5", "9", 5), item("11-9b", "11", 9)];
    expect(inAisleBayOrder(list).map((i) => i.id)).toEqual(["9-5", "10-2", "11-8", "11-9", "11-9b"]);
  });
});

it("names a mark on a whole shelf or overhead", () => {
  const row = (place: string) => ({ id: "f", place, issues: ["Shelf maintenance"], note: "",
    spots: { id: "s", kind: "bay" as const, num: 2, active: true, aisles: { id: "a", label: "10" } } });
  expect(fromFlag(row("shelf:s2:all")).place).toBe("shelf 2, whole shelf");
  expect(fromFlag(row("shelf:oh1:all")).place).toBe("overhead 1, whole overhead");
});

describe("items still open from an earlier week", () => {
  it("are tagged with the day they were first marked", () => {
    expect(carriedTag("2026-12-20", "2026-12-21")).toBe("Open since Dec 20");
    expect(carriedTag("2026-12-21", "2026-12-27")).toBeUndefined();
  });
  it("count a walk note from the first walk in a row that said so", () => {
    const walks = [["2026-01-20", "needs_work"], ["2026-01-13", "not_checked"], ["2026-01-06", "needs_work"], ["2026-01-02", "ok"], ["2026-01-01", "needs_work"]]
      .map(([walked_on, status]) => ({ walked_on, walk_checks: [check(status)] }));
    expect(aisleNotes({ id: "a", label: "13", walks })[0].carried).toBe("Open since Jan 6");
  });
});

describe("noteDays", () => {
  const walk = (walked_on: string, status: string, spots: string[] = []) =>
    ({ walked_on, walk_checks: [{ check_key: "safety", status, note: "", walk_check_spots: spots.map((spot_id) => ({ spot_id })) }] });
  const days = (...walks: ReturnType<typeof walk>[]) => noteDays({ id: "a", label: "13", walks: walks.reverse() });

  it("closes a note on the walk that found it fine, and keeps one still open", () => {
    expect(days(walk("2026-12-01", "needs_work"), walk("2026-12-08", "needs_work"), walk("2026-12-15", "ok"), walk("2026-12-22", "needs_work"))).toEqual([
      { opened: "2026-12-01", fixed: "2026-12-15" }, { opened: "2026-12-22", fixed: null },
    ]);
  });
  it("is not closed by a walk that skipped the question", () => {
    expect(days(walk("2026-12-01", "needs_work"), walk("2026-12-08", "not_checked"))).toEqual([{ opened: "2026-12-01", fixed: null }]);
  });
  it("starts again when a note was marked fixed and another written on the same walk", () => {
    const note = (walked_on: string, note_open = false) => ({ walked_on, walk_checks: [{ check_key: "aisle", status: "needs_work", note: "n", note_open, walk_check_spots: [] }] });
    const walks = [note("2026-12-22", true), note("2026-12-15"), note("2026-12-08", true), note("2026-12-01")];
    expect(noteDays({ id: "a", label: "13", walks })).toEqual([{ opened: "2026-12-01", fixed: "2026-12-15" }, { opened: "2026-12-15", fixed: null }]);
    expect(aisleNotes({ id: "a", label: "13", walks: [note("2020-01-13"), note("2020-01-06")] })[0].carried).toBe("Open since Jan 13");
  });
  it("leaves out a note that became bays", () => {
    expect(days(walk("2026-12-01", "needs_work"), walk("2026-12-08", "needs_work", ["s"]), walk("2026-12-15", "ok"))).toEqual([]);
  });
});
