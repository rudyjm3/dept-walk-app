import { describe, expect, it } from "vitest";
import { checkDraft, commas, EMPTY_BAY, EMPTY_SKU, pastMonths, reviewPeriod, sectionsDone, type Draft } from "./sales";

const full = { sales: "4,753", comp: "-167", units: "20", unit_comp: "-2" };
const bay = (spot: string) => ({ ...EMPTY_BAY, ...full, spot });
const item = (spot: string, sku: string) => ({ ...EMPTY_SKU, ...full, spot, sku });
const draft: Draft = {
  asOf: "2026-12-11",
  bays: { top: [bay("a")], bottom: [bay("b")] },
  skus: { top: [item("a", "1005-931-455")], bottom: [item("b", "456987"), { ...EMPTY_SKU }] },
};
const none = { top: [EMPTY_SKU], bottom: [EMPTY_SKU] };

describe("sales review", () => {
  it("adds commas and keeps a minus", () => {
    expect(commas("32698")).toBe("32,698");
    expect(commas("-1854.5")).toBe("-1,854.5");
    expect(commas("-")).toBe("-");
  });
  it("turns typed figures into rows and ignores blank lines", () => {
    const out = checkDraft(draft);
    expect(out.bays?.[0]).toMatchObject({ sales: 4753, comp: -167, units: 20 });
    expect(out.skus).toHaveLength(2);
    expect(out.skus?.[0]).toMatchObject({ sku: "1005931455", spot: "a" });
  });
  it("saves whole sections and leaves the rest for later", () => {
    const out = checkDraft({ ...draft, bays: { top: [bay("a")], bottom: [EMPTY_BAY] }, skus: none });
    expect(out.bays).toHaveLength(1);
    expect(out.skus).toHaveLength(0);
    expect(sectionsDone(out.bays, out.skus)).toBe(1);
    expect(checkDraft({ ...draft, bays: { top: [EMPTY_BAY], bottom: [] }, skus: none }).error).toMatch(/at least one/);
  });
  it("blocks a line that is only partly filled in", () => {
    const half = { ...EMPTY_BAY, spot: "a", sales: "10" };
    for (const comp of ["-", "."])
      expect(checkDraft({ ...draft, bays: { ...draft.bays, top: [{ ...bay("a"), comp }] } }).error).toMatch(/Check the numbers/);
    expect(checkDraft({ ...draft, bays: { ...draft.bays, top: [half] } }).error).toMatch(/Top bay 1 .*Comp \$, Units and Unit comp/);
    expect(checkDraft({ ...draft, bays: { ...draft.bays, top: [{ ...bay("a"), spot: "" }] } }).error).toMatch(/the bay/);
    expect(checkDraft({ ...draft, skus: { ...none, top: [{ ...EMPTY_SKU, sku: "456987" }] } }).error).toMatch(/Top SKU 1 /);
  });
  it("takes up to 3 bays each, with each SKU in a picked bay", () => {
    const out = checkDraft({ ...draft, bays: { top: ["a", "c", "d"].map(bay), bottom: [bay("b")] } });
    expect(out.bays).toHaveLength(4);
    expect(checkDraft({ ...draft, bays: { ...draft.bays, top: [bay("a"), bay("a")] } }).error).toMatch(/twice/);
    expect(checkDraft({ ...draft, skus: { ...none, top: [item("z", "456987")] } }).error).toMatch(/which of your bays/);
  });
  it("lists months older than last month, from December 2026", () => {
    expect(pastMonths("2027-01-05")).toEqual([]);
    expect(pastMonths("2027-03-10")).toEqual(["2027-01-01", "2026-12-01"]);
    expect(pastMonths("2029-03-10")).toHaveLength(12);
  });
  it("asks for the fiscal month that just ended", () => {
    expect(reviewPeriod({}, "2027-01-05").start).toBe("2026-12-01");
    expect(reviewPeriod({}, "2027-01-03").start).toBe("2026-11-01");
  });
});
