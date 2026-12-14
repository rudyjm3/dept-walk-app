import { describe, expect, it } from "vitest";
import { lastMonth } from "./dates";
import { checkDraft, commas, EMPTY_BAY, EMPTY_SKU, type Draft } from "./sales";

const draft: Draft = {
  asOf: "2026-12-11",
  bays: { top: [{ ...EMPTY_BAY, spot: "a", sales: "4,753", comp: "-167" }], bottom: [{ ...EMPTY_BAY, spot: "b" }] },
  skus: { top: [{ ...EMPTY_SKU, spot: "a", sku: "1005-931-455", description: "Battery" }], bottom: [{ ...EMPTY_SKU }] },
};

describe("sales review", () => {
  it("adds commas and keeps a minus", () => {
    expect(commas("32698")).toBe("32,698");
    expect(commas("-1854.5")).toBe("-1,854.5");
    expect(commas("-")).toBe("-");
  });
  it("turns typed figures into rows and ignores blank SKU lines", () => {
    const out = checkDraft(draft);
    expect(out.bays?.[0]).toMatchObject({ sales: 4753, comp: -167, units: null });
    expect(out.skus).toHaveLength(1);
    expect(out.skus?.[0]).toMatchObject({ sku: "1005931455", spot: "a" });
  });
  it("needs a top and a bottom bay, and SKUs in one of them", () => {
    expect(checkDraft({ ...draft, bays: { ...draft.bays, bottom: [] } }).error).toMatch(/bottom bay/);
    expect(checkDraft({ ...draft, skus: { top: [{ ...EMPTY_SKU, sku: "456987", spot: "z" }], bottom: [] } }).error).toMatch(/which of your bays/);
  });
  it("takes 1 to 3 bays each and never drops typed figures", () => {
    const three = ["a", "b", "c"].map((spot) => ({ ...EMPTY_BAY, spot }));
    const out = checkDraft({ ...draft, bays: { top: three, bottom: [{ ...EMPTY_BAY, spot: "d" }] }, skus: { top: [], bottom: [] } });
    expect(out.bays).toHaveLength(4);
    const stray = { ...draft.bays, top: [...draft.bays.top, { ...EMPTY_BAY, sales: "10" }] };
    expect(checkDraft({ ...draft, bays: stray }).error).toMatch(/Pick the bay/);
  });
  it("finds last month across a new year", () => {
    expect(lastMonth("2027-01-05")).toBe("2026-12-01");
  });
});
