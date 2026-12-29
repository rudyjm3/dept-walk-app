import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { renderReport } from "./report-pdf";
import { buildPage, helpFirst, ordinal, progressText, rank, toFix, weekCounts, type ReportAisle } from "./report";

const item = (where: string, what: string, extra: Partial<ReportAisle["items"][number]> = {}) => ({
  key: where + what, flagId: "f", aisleId: "a", aisle: "13", spotId: "s", where, what, tags: [what], place: "", note: "", safety: false, repeat: false, ...extra,
});
const aisle = (id: string, label: string, items: ReportAisle["items"] = []): ReportAisle =>
  ({ id, label, main: "Main Person", support: [], items, week: { done: 1, total: 4, added: 2, carried: 1 }, sales: null });
const numbers = [
  { associate_id: "me", assists: 6, packdowns: null },
  { associate_id: "b", assists: 6, packdowns: 3 },
  { associate_id: "c", assists: 9, packdowns: 1 },
];

describe("report", () => {
  it("ranks with ties and hides what was not entered", () => {
    expect(rank(numbers, "me", "assists")).toEqual({ value: 6, place: "2nd of 3" });
    expect(rank(numbers, "me", "packdowns")).toBeNull();
    expect([1, 2, 3, 4, 11, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "21st"]);
  });
  it("groups problems and picks what to help with first", () => {
    expect(toFix([item("13-EC1", "Clean"), item("13-010", "Clean"), item("13-003", "Clean", { note: "boxes" }), item("13-010", "Front")])).toEqual([
      { lead: "13-003", rows: [{ tags: ["Clean"], text: "", note: "boxes" }] },
      { lead: "13-010", rows: [{ tags: ["Clean"], text: "" }, { tags: ["Front"], text: "" }] },
      { lead: "13-EC1", rows: [{ tags: ["Clean"], text: "" }] },
    ]);
    const items = [item("1", "old"), item("2", "again", { repeat: true }), item("3", "trip", { safety: true }), item("4", "new")];
    expect(helpFirst(items, 3).map((i) => i.where)).toEqual(["3", "2", "1"]);
  });
  it("keeps sales and ranks to the main aisle", () => {
    const page = buildPage({
      person: { id: "me", name: "Sam" }, department: "25", week: "2026-12-07", numbers,
      aisles: [aisle("a", "13"), aisle("b", "14", [item("14-001", "x"), item("14-002", "y"), item("14-003", "z")]), aisle("c", "10")],
      mains: ["a"], supports: ["b", "c"],
    });
    expect(page.blocks.map((b) => b.heading.split(",")[0])).toEqual(["", "", "To fix", "Aisle 14", "Aisle 10"]);
    expect(page.blocks.flatMap((b) => b.group ?? [])).toEqual(["Last week, Mon, Nov 30 to Sun, Dec 6", "Progress during the week", "Aisle 13: your main aisle", "Also help with"]);
    // Walk week is Dec 7 to 13; the numbers shown are the ones entered for the week before.
    expect(page.subtitle).toContain("Mon, Dec 7 to Sun, Dec 13");
    expect(page.blocks.find((b) => b.heading === "Aisle 14")!.entries.at(-1)).toEqual({ rows: [{ text: "1 more open." }] });
  });
  it("says whose aisles they are and shows the numbers with their names", () => {
    const page = buildPage({
      person: { id: "b", name: "Sam" }, department: "25", week: "2026-12-07", numbers,
      aisles: [{ ...aisle("a", "13"), support: ["Pat"] }, { ...aisle("b", "14"), support: ["Pat", "Lee"] }, aisle("c", "10")],
      mains: ["a", "b"], supports: ["c"],
    });
    expect(page.facts).toEqual([
      { label: "Main aisles", value: "13, 14" }, { label: "Support aisle", value: "10" }, { label: "Your support", value: "Pat (13, 14), Lee (14)" },
    ]);
    expect(page.blocks[1].progress).toEqual([
      { label: "Aisle 13", done: 1, total: 4, note: "2 new this week, 1 still open from earlier weeks" }, { label: "Aisle 14", done: 1, total: 4, note: "2 new this week, 1 still open from earlier weeks" },
    ]);
    expect(page.blocks.find((b) => b.stats)!.stats).toEqual([
      { label: "Aisle assist", value: "6", place: "2nd of 3 in the department" },
      { label: "SKU pack down logged", value: "3", place: "1st of 2 in the department" },
    ]);
  });
  it("counts what is completed out of the whole list, and lists it lowest bay first", () => {
    const items = [item("13-010", "Clean"), item("13-003", "Front", { carried: "Open since Dec 1" }), item("13-010", "Signage")];
    const page = buildPage({
      person: { id: "me", name: "Sam" }, department: "25", week: "2026-12-07", numbers,
      aisles: [aisle("a", "13", items)], mains: ["a"], supports: [],
    });
    const [p] = page.blocks[1].progress!;
    expect(p).toEqual({ done: 1, total: 4, note: "2 new this week, 1 still open from earlier weeks" });
    expect(progressText(p)).toBe("1 out of 4 completed");
    expect(progressText({ done: 0, total: 0, note: "" })).toBe("Nothing to fix");
    expect(page.blocks[2].entries.map((e) => e.lead)).toEqual(["13-003", "13-010"]);
  });
  it("counts only what was open during the week", () => {
    const items = [
      { opened: "2026-12-01", fixed: null }, { opened: "2026-12-01", fixed: "2026-12-09" }, { opened: "2026-12-08", fixed: "2026-12-13" },
      { opened: "2026-12-08", fixed: "2026-12-15" }, { opened: "2026-12-01", fixed: "2026-12-06" }, { opened: "2026-12-14", fixed: null },
    ];
    expect(weekCounts(items, "2026-12-07")).toEqual({ done: 2, total: 4, added: 2, carried: 1 });
  });
  it("makes one sheet for a normal page and copes with odd characters and a flood of items", async () => {
    const make = (count: number) => buildPage({
      person: { id: "me", name: "Zoë 😀 →" }, department: "25", week: "2026-12-07", numbers,
      aisles: [aisle("a", "13", Array.from({ length: count }, (_, i) => item(`13-${i}`, `Problem number ${i}`, { note: "a long note ".repeat(4) })))],
      mains: ["a"], supports: [],
    });
    const sheets = async (count: number) => (await PDFDocument.load(await renderReport([make(count)]))).getPageCount();
    expect(await sheets(8)).toBe(1);
    expect(await sheets(120)).toBeGreaterThan(1);
  });
});
