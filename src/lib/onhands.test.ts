import { describe, expect, it } from "vitest";
import { allCorrected, bySku, openSkus, parseCount, skuChange, toPack, withWaiting, type OnHandsChange } from "./onhands";

const change = (sku: string, status: OnHandsChange["status"], at = "2026-12-31T10:00:00Z"): OnHandsChange =>
  ({ id: sku + status + at, sku, status, was: 6, became: 0, note: "", back_to: null, back_note: "", created_at: at });
const skus = [{ sku: "123456", description: "" }, { sku: "654321", description: "" }];

describe("on-hands", () => {
  it("closes only once every SKU is corrected", () => {
    expect(allCorrected(skus, [change("123456", "ok")])).toBe(false);
    expect(allCorrected(skus, [change("123456", "ok"), change("654321", "pending")])).toBe(false);
    expect(allCorrected(skus, [change("123456", "ok"), change("654321", "ok")])).toBe(true);
    expect(allCorrected([], [])).toBe(false);
    expect(allCorrected([...skus, { sku: "", description: "No number" }], [change("123456", "ok"), change("654321", "ok")])).toBe(true);
  });
  it("puts a waiting change ahead of an earlier correction, and passes over one changed back", () => {
    expect(skuChange([change("123456", "ok"), change("123456", "pending")], "123456")?.status).toBe("pending");
    expect(skuChange([change("123456", "changed_back")], "123456")).toBeUndefined();
  });
  it("keeps a waiting change in sight after its SKU is edited off", () => {
    const changes = [change("999999", "pending")];
    expect(withWaiting(skus, changes).map((k) => k.sku)).toEqual(["123456", "654321", "999999"]);
    expect(bySku(["Out of stock"], [], changes)).toBe(true);
  });
  it("has a found SKU wait for its pack down until it is listed as out again", () => {
    const found = { ...change("999999", "changed_back"), pack_down: true };
    expect(toPack([found, change("888888", "changed_back")], skus).map((c) => c.sku)).toEqual(["999999"]);
    expect(toPack([found], [{ sku: "999999", description: "" }])).toEqual([]);
  });
  it("drops a corrected SKU from the lists", () => {
    expect(openSkus(skus, [change("123456", "ok")]).map((k) => k.sku)).toEqual(["654321"]);
  });
  it("reads whole counts only", () => {
    expect([parseCount("6"), parseCount(" 0 "), parseCount("-2"), parseCount(""), parseCount("1.5")]).toEqual([6, 0, -2, null, null]);
  });
});
