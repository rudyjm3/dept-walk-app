import { describe, expect, it } from "vitest";
import { hasValidCheckDigit, parseBarcode } from "./barcode";
import { parseSku, skuForms } from "./sku";

describe("hasValidCheckDigit", () => {
  it("accepts the UPCs on real shelf labels", () => {
    expect(hasValidCheckDigit("840254200814")).toBe(true);
    expect(hasValidCheckDigit("648846097282")).toBe(true);
  });
  it("accepts an EAN-13 and an EAN-8", () => {
    expect(hasValidCheckDigit("4006381333931")).toBe(true);
    expect(hasValidCheckDigit("96385074")).toBe(true);
  });
  it("rejects a mis-read digit", () => {
    expect(hasValidCheckDigit("840254200815")).toBe(false);
    expect(hasValidCheckDigit("640254200814")).toBe(false);
  });
  it("rejects the wrong length or non-digits", () => {
    expect(hasValidCheckDigit("84025420081")).toBe(false);
    expect(hasValidCheckDigit("84025420081x")).toBe(false);
    expect(hasValidCheckDigit("")).toBe(false);
  });
});

describe("parseBarcode", () => {
  it("keeps digits and ignores the spaces printed under the bars", () => {
    expect(parseBarcode("8 40254 20081 4")).toBe("840254200814");
  });
  it("treats a leading-zero EAN-13 as the same item as its UPC-A", () => {
    expect(parseBarcode("0840254200814")).toBe("840254200814");
  });
  it("is null for a SKU, which is never a barcode", () => {
    expect(parseBarcode("1013-003-304")).toBeNull();
    expect(parseBarcode("456987")).toBeNull();
    expect(parseSku("1013003304")).toBe("1013003304");
  });
  it("reads the store code on a printed shelf label", () => {
    expect(parseBarcode("9807606517")).toBe("9807606517");
  });
  it("is null for a bad check digit", () => {
    expect(parseBarcode("840254200815")).toBeNull();
  });
});

describe("skuForms", () => {
  it("treats a 6 digit SKU and its 0000 label form as one item", () => {
    expect(skuForms("606517")).toEqual(["606517", "0000606517"]);
    expect(skuForms("0000606517")).toEqual(["0000606517", "606517"]);
  });
  it("leaves a 10 digit SKU alone and gives nothing for a blank", () => {
    expect(skuForms("1013003304")).toEqual(["1013003304"]);
    expect(skuForms("")).toEqual([]);
  });
});
