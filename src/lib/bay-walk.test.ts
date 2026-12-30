import { describe, expect, it } from "vitest";
import { leftOver, splitAbsorbed } from "./absorb";
import { counts, EMPTY_WALK, tidy, toSend, walkOpen, type BayWalk, type WalkOpen } from "./bay-walk";
import { fromFlag } from "./open-items";
import { bayWalkRows } from "./save-bay-walk";
import { savedWalk, type WalkRow } from "./saved-walk";
import type { Spot, SpotKind } from "./spots";
import { walkOrder } from "./walk-order";
import { tagsFor } from "./walk-tags";

const shape = { bay_count: 20, layout: "odd_even" as const, walkthrough_side: null, walkthrough_after: null };
const s = (kind: SpotKind, num: number): Spot => ({ id: `${kind}${num}`, kind, num, overhead_shelves: 1, selling_shelves: 4 });
const many = (kind: SpotKind, n: number) => Array.from({ length: n }, (_, i) => s(kind, i + 1));
const name = (x: { kind: SpotKind; num: number }) => (x.kind === "bay" ? String(x.num) : `${x.kind === "end_cap" ? "EC" : "SC"}${x.num}`);

describe("the order an aisle is walked in", () => {
  it("goes up the right and back down the left, with the caps where they stand", () => {
    const { stops, turn } = walkOrder(shape, [...many("bay", 20), ...many("end_cap", 2), ...many("side_cap", 4)]);
    expect(stops.map(name).join(" ")).toBe("EC1 SC1 1 3 5 7 9 11 13 15 17 19 SC3 EC2 SC4 20 18 16 14 12 10 8 6 4 2 SC2");
    expect(turn).toBe(14);
  });
  it("skips caps an aisle does not have", () => {
    expect(walkOrder({ ...shape, bay_count: 4 }, many("bay", 4)).stops.map(name)).toEqual(["1", "3", "4", "2"]);
  });
  it("stops at the caps beside a walk-through on the way up", () => {
    const { stops } = walkOrder({ ...shape, bay_count: 8, walkthrough_side: "odd", walkthrough_after: 3 }, [...many("bay", 8), ...many("end_cap", 4), ...many("side_cap", 4)]);
    expect(stops.map(name).join(" ")).toBe("EC1 SC1 1 3 EC2 EC3 5 7 SC3 EC4 SC4 8 6 4 2 SC2");
  });
  it("walks a one sided aisle straight through, and never loses a stop", () => {
    const spots = [...many("bay", 5), ...many("end_cap", 2), ...many("side_cap", 4)];
    const { stops } = walkOrder({ ...shape, bay_count: 5, layout: "one_run" }, spots);
    expect(stops.map(name).join(" ")).toBe("EC1 SC1 1 2 3 4 5 SC3 EC2 SC4 SC2");
    expect(walkOrder({ ...shape, bay_count: 2 }, spots).stops).toHaveLength(spots.length);
  });
});

describe("tags on offer", () => {
  const names = (x: Spot, strips = true) => tagsFor(x, strips).map((g) => `${g.name}: ${g.tags.length}`);
  it("fits what a bay, a side cap and a bay with no overhead have", () => {
    expect(names(s("bay", 1))).toEqual(["Overhead: 4", "Shelves: 8", "Posts, floor and safety: 4"]);
    expect(names(s("side_cap", 1))).toEqual(["Shelves: 8", "Floor and safety: 2"]);
    expect(names({ ...s("bay", 1), overhead_shelves: 0 }, false)).toEqual(["Shelves: 8", "Posts, floor and safety: 3"]);
  });
});

const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b", C = "00000000-0000-4000-8000-00000000000c";
const stops = [A, B, C].map((id, i) => ({ id, kind: "bay" as const, num: i * 2 + 1, overhead_shelves: 1 }));
const flag = (id: string, place: string, issues: string[], spot = A) =>
  fromFlag({ id, place, issues, note: "n", spots: { id: spot, kind: "bay", num: 1, active: true, aisles: { id: "x", label: "13" } } });
const open: WalkOpen[] = walkOpen([
  flag("f1", "shelf:s1:2", ["Out of stock"]), flag("f2", "strip:abc", ["Needs pack down"]), flag("f3", "walk:signage", ["Signage"], B),
  { ...flag("f4", "", []), flagId: null, spotId: null, key: "x:clean", tags: ["Clean-up needed"], note: "wet floor" },
]);
const walk = (w: Partial<BayWalk>): BayWalk => ({ ...EMPTY_WALK, ...w });

describe("a walk against what is already open", () => {
  it("drops a drafted tag once the same thing is marked in bay view, and keeps the bay as seen", () => {
    const got = tidy(walk({ tags: { [A]: { out_of_stock: [], needs_filling: [], clip_strips: ["Needs pack down", "Wrong item"] }, gone: { clean: [] } } }), stops, open);
    // Shelves that need filling are not the clip strip that needs filling.
    expect(got.tags).toEqual({ [A]: { needs_filling: [], clip_strips: ["Wrong item"] } });
    expect(got.seen).toEqual([A]);
  });
  it("lets a fixed item be tagged again", () => {
    expect(tidy(walk({ fixed: ["f1"], tags: { [A]: { out_of_stock: [] } } }), stops, open).tags).toEqual({ [A]: { out_of_stock: [] } });
  });
  it("counts each bay once", () => {
    expect(counts(walk({ seen: [A, B], tags: { [A]: { clean: [] } } }), stops, open)).toEqual({ good: 0, tagged: 1, open: 1, left: 1 });
    expect(counts(walk({ seen: [A, B, C], fixed: ["f1", "f2", "f3"] }), stops, open)).toEqual({ good: 3, tagged: 0, open: 0, left: 0 });
  });
});

describe("what a walk saves", () => {
  it("records tags, what is still open and what was fixed, only for bays looked at", () => {
    const sent = toSend(walk({ seen: [A], tags: { [A]: { clean: [] } }, notes: { [A]: " wipe shelf " }, fixed: ["f1", "note:clean"], note: "Lights out" }), stops, open);
    expect(sent.bays).toEqual([{ spot: A, note: "wipe shelf", tags: [{ key: "clean", issues: [] }, { key: "clip_strips", issues: ["Needs pack down"], open: true }] }]);
    expect(sent).toMatchObject({ fixed: ["f1"], fixedNotes: ["clean"], openNotes: [], note: "Lights out" });
    const rows = bayWalkRows(sent)!;
    const status = (key: string) => rows.p_checks.find((c) => c.key === key)?.status;
    expect([status("clean"), status("clip_strips"), status("signage"), status("aisle"), status("stock")]).toEqual(["needs_work", "needs_work", "ok", "needs_work", undefined]);
  });
  it("counts a bay where something was found fixed as looked at", () => {
    expect(bayWalkRows(toSend(walk({ fixed: ["f3"] }), stops, open))?.p_bays).toEqual([{ spot: B, note: "", tags: [] }]);
  });
  it("keeps a note typed at a bay without moving on", () => {
    const typed = walk({ notes: { [C]: "ask about truck", [A]: " " } });
    expect(toSend(typed, stops, open).bays).toEqual([{ spot: C, note: "ask about truck", tags: [] }]);
    expect(counts(typed, stops, open)).toMatchObject({ good: 1, left: 2 });
  });
  it("gives no answer for a check whose aisle note is still open", () => {
    const rows = bayWalkRows(toSend(walk({ seen: [C] }), stops, open))!;
    expect(rows.p_checks.some((c) => c.key === "clean")).toBe(false);
    const both = bayWalkRows(toSend(walk({ tags: { [C]: { clean: [] } } }), stops, open))!;
    expect(both.p_checks.find((c) => c.key === "clean")).toMatchObject({ status: "needs_work", note_open: true });
  });
  it("says when an earlier aisle note is still open beside a new one, even with no signal", () => {
    // The tablet's copy has no text for it.
    const before: WalkOpen[] = [{ id: "note:aisle", spot: "", keys: [], subs: [], tags: ["Aisle note"], detail: "", since: "" }];
    const aisle = (w: Partial<BayWalk>) => bayWalkRows(toSend(walk({ note: "Wet floor", ...w }), stops, before))!.p_checks.find((c) => c.key === "aisle");
    expect(aisle({})).toMatchObject({ note: "Wet floor", note_open: true });
    expect(aisle({ fixed: ["note:aisle"] })).toEqual({ key: "aisle", label: "Aisle note", status: "needs_work", note: "Wet floor" });
  });
  it("ignores what it does not know, other departments' bays, and an empty walk", () => {
    const bays = [{ spot: A, note: "", tags: [{ key: "made_up" }, { key: "clip_strips", issues: ["Wrong item", "nonsense"] }] }, { spot: B, tags: [] }, { spot: "x" }];
    expect(bayWalkRows({ bays, fixed: ["x"] }, new Set([B]))).toMatchObject({ p_bays: [{ spot: A, tags: [{ key: "clip_strips", issues: ["Wrong item"] }] }], p_fixed: [] });
    expect(bayWalkRows({ bays: [], fixed: [] })).toBeNull();
  });
});

it("opens a saved walk as it was filled in, and an old form walk by its bays", () => {
  const row = (walk_spots: WalkRow["walk_spots"]): WalkRow => ({
    walked_on: "2026-12-28", created_at: "", walk_spots,
    walk_checks: [
      { check_key: "clean", status: "needs_work", note: "spill", walk_check_spots: [{ spot_id: A, issues: [], carried: false }, { spot_id: B, issues: [], carried: true }] },
      { check_key: "aisle", status: "needs_work", note: "Lights out", walk_check_spots: [] },
    ],
  });
  expect(savedWalk(row([{ spot_id: A, note: "mop" }, { spot_id: B, note: "" }]))).toEqual({ seen: [A, B], tags: { [A]: { clean: [] } }, notes: { [A]: "mop" }, fixed: [], note: "Lights out" });
  expect(savedWalk(row([])).notes).toEqual({ [A]: "spill" });
});

it("bay view takes over only the same problem from a walk's item", () => {
  expect(leftOver({ place: "walk:out_of_stock", issues: ["Out of stock"] }, "shelf:s1:2", ["Out of stock"])).toEqual([]);
  expect(leftOver({ place: "walk:signage", issues: ["Signage"] }, "shelf:s1:2", ["Out of stock"])).toEqual(["Signage"]);
  expect(leftOver({ place: "walk:needs_filling", issues: ["Needs pack down"] }, "strip:x", ["Needs pack down"])).toEqual(["Needs pack down"]);
  expect(leftOver({ place: "walk:clip_strips", issues: ["Needs pack down", "Wrong item"] }, "strip:x", ["Needs pack down"])).toEqual(["Wrong item"]);
  expect(leftOver({ place: "walk:clip_strips", issues: ["Needs pack down"] }, "shelf:s1:0", ["Needs pack down"])).toEqual(["Needs pack down"]);
});

it("a bay view mark gives back what it no longer covers", () => {
  const took = { place: "walk:clip_strips", issues: ["Needs pack down", "Not located"], note: "", created_at: "2026-12-20" };
  const got = splitAbsorbed([took], ["Not located", "Wrong item"]);
  expect([got.kept[0].issues, got.given[0].issues]).toEqual([["Not located"], ["Needs pack down"]]);
  expect(splitAbsorbed([took], took.issues).given).toEqual([]);
  expect(splitAbsorbed([{ ...took, issues: ["Clip strip"] }], ["Wrong item"]).given).toEqual([]);
});

it("takes a walk drafted under the old names", () => {
  const old = { spot: A, note: "", tags: [{ key: "not_striped" }, { key: "clip_strips", issues: ["Needs filling", "Price sign missing"] }] };
  expect(bayWalkRows({ bays: [old] })?.p_bays[0].tags).toEqual([
    { key: "shelf_maintenance", open: false, issues: [] },
    { key: "clip_strips", open: false, issues: ["Needs pack down", "Sign or price label issue"] },
  ]);
});
