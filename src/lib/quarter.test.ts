import { describe, expect, it } from "vitest";
import { reviewQuarter } from "./quarter";

describe("quarterly review", () => {
  it("asks for the next quarter two weeks ahead, due after its first week", () => {
    expect(reviewQuarter("2027-01-17")).toMatchObject({ start: "2026-11-02", remind: false });
    expect(reviewQuarter("2027-01-18")).toEqual({ start: "2027-02-01", due: "2027-02-07", remind: true, ahead: true });
  });
  it("keeps asking after it is due, then moves on to the following one", () => {
    expect(reviewQuarter("2027-03-01")).toMatchObject({ start: "2027-02-01", ahead: false });
    expect(reviewQuarter("2027-04-19")).toMatchObject({ start: "2027-05-03", ahead: true });
  });
});
