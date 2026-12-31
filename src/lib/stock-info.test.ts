import { describe, expect, it } from "vitest";
import { readStock, stockRow, stockSaid } from "./stock-info";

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
