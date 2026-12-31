import { describe, expect, it } from "vitest";
import { ownStock, readStock, skuStock, stockRow, stockSaid, stockSkus, withOwnStock } from "./stock-info";

describe("stock info", () => {
  it("drops the date when there is no due date", () => {
    expect(readStock("2027-01-08", "1", " Truck Friday ")).toEqual({ due: "", noDue: true, comment: "Truck Friday" });
  });
  it("ignores anything that is not a date or text", () => {
    const none = readStock("soon", undefined, null);
    expect(stockSaid(none)).toBe(false);
    expect(stockRow(none)).toEqual({ stock_due: null, stock_no_due: false, stock_comment: "" });
  });
});

describe("stock per SKU", () => {
  const item = { sku: "123456", skus: [{ sku: "123456", description: "" }, { sku: "654321", description: "" }], stock_due: null, stock_no_due: true, stock_comment: "First" };
  it("gives each SKU what was said about the whole item", () => {
    expect(stockSkus(item).map((k) => k.comment)).toEqual(["First", "First"]);
  });
  it("leaves each with its own once one has its own", () => {
    const own = { ...item, skus: [withOwnStock(item.skus[0], readStock("2027-01-05", "", "Mine")), item.skus[1]] };
    expect(skuStock(own, "123456")).toEqual({ due: "2027-01-05", noDue: false, comment: "Mine" });
    expect(stockSkus(own)[1].comment).toBeUndefined();
    expect(skuStock({ ...own, stock_comment: "Mine" }, "654321")).toEqual({ due: "", noDue: false, comment: "" });
  });
});

describe("rows with only a description", () => {
  it("each keep their own", () => {
    const skus = [{ sku: "", description: "A" }, { sku: "", description: "B" }];
    const list = stockSkus({ skus: [withOwnStock(skus[0], readStock("", "1", "a")), withOwnStock(skus[1], readStock("", "", "b"))] });
    expect(list.map((k) => ownStock(k).comment)).toEqual(["a", "b"]);
  });
});
