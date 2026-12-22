/**
 * Two kinds of barcode are read: the UPC or EAN on a product, and the store's own code on a printed
 * shelf label (Code 128, 10 digits starting 98; the UPC printed under those bars is not what they hold).
 * Neither is taken as the SKU: the SKU is typed once and remembered against the code.
 */
const LABEL_CODE = /^98\d{8}$/;

/** True when the last digit is the right check digit for an 8, 12, 13 or 14 digit UPC or EAN. */
export function hasValidCheckDigit(digits: string): boolean {
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return false;
  const body = digits.slice(0, -1);
  let sum = 0;
  // Weights 3,1,3,1... counted from the digit next to the check digit.
  for (let i = 0; i < body.length; i++) {
    sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === Number(digits.slice(-1));
}

/**
 * The barcode as stored: digits only, and a 13 digit EAN that starts with 0 is the same item as
 * its 12 digit UPC-A. Returns null when the text is not a barcode, so a mis-read is never kept.
 */
export function parseBarcode(input: string): string | null {
  let digits = input.replace(/[\s-]/g, "");
  if (digits.length === 13 && digits.startsWith("0")) digits = digits.slice(1);
  return LABEL_CODE.test(digits) || hasValidCheckDigit(digits) ? digits : null;
}
