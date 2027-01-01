import { describe, expect, it } from "vitest";
import { checkDraft, commas, EMPTY_BAY, EMPTY_SKU, reviewPeriod, type Draft } from "./sales";

const draft: Draft = {
  asOf: "2026-12-11",
  bays: { top: [{ ...EMPTY_BAY, spot: "a", sales: "4,753", comp: "-167" }], bottom: [{ ...EMPTY_BAY, spot: "b" }] },
  skus: { top: [{ ...EMPTY_SKU, spot: "a", sku: "1005-931-455", description: "Battery" }], bottom: [{ ...EMPTY_SKU, spot: "b", sku: "456987" }, { ...EMPTY_SKU }] },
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
    expect(out.skus).toHaveLength(2);
    expect(out.skus?.[0]).toMatchObject({ sku: "1005931455", spot: "a" });
  });
  it("needs a top and a bottom bay and SKU, each SKU in a picked bay", () => {
    expect(checkDraft({ ...draft, skus: { ...draft.skus, bottom: [EMPTY_SKU] } }).error).toMatch(/bottom SKU/);
    expect(checkDraft({ ...draft, bays: { ...draft.bays, bottom: [] } }).error).toMatch(/bottom bay/);
    expect(checkDraft({ ...draft, skus: { top: [{ ...EMPTY_SKU, sku: "456987", spot: "z" }], bottom: [] } }).error).toMatch(/which of your bays/);
  });
  it("takes 1 to 3 bays each and never drops typed figures", () => {
    const three = ["a", "b", "c"].map((spot) => ({ ...EMPTY_BAY, spot }));
    const out = checkDraft({ ...draft, bays: { top: three, bottom: [{ ...EMPTY_BAY, spot: "d" }] },
      skus: { top: draft.skus.top, bottom: [{ ...EMPTY_SKU, spot: "d", sku: "456987" }] } });
    expect(out.bays).toHaveLength(4);
    const stray = { ...draft.bays, top: [...draft.bays.top, { ...EMPTY_BAY, sales: "10" }] };
    expect(checkDraft({ ...draft, bays: stray }).error).toMatch(/Pick the bay/);
  });
  it("asks for the fiscal month that just ended", () => {
    expect(reviewPeriod({}, "2027-01-05").start).toBe("2026-12-01");
    expect(reviewPeriod({}, "2027-01-03").start).toBe("2026-11-01");
  });
});
