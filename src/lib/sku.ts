/** SKUs are stored as digits only: 6 digits, or 10. Pasting with dashes works. */
export function parseSku(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "");
  return /^(\d{6}|\d{10})?$/.test(digits) ? digits : null;
}

export function formatSku(digits: string): string {
  if (digits.length === 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10) return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  return digits;
}

/** A 6 digit SKU is printed on shelf labels as 0000-XXX-XXX, so both ways of writing it are the same item. */
export function skuForms(digits: string): string[] {
  if (digits.length === 6) return [digits, `0000${digits}`];
  if (digits.length === 10 && digits.startsWith("0000")) return [digits, digits.slice(4)];
  return digits ? [digits] : [];
}

/** One product on a flag. The first is also kept in the flag's own `sku`. */
export type FlagSku = {
  sku: string; description: string;
  /** What was said about this one being out of stock. `comment` is there, even if empty, once it has its own. */
  due?: string | null; no_due?: boolean; comment?: string;
};
export const flagSkus = (f: { sku?: string; skus?: FlagSku[] }): FlagSku[] =>
  f.skus?.length ? f.skus : f.sku ? [{ sku: f.sku, description: "" }] : [];
export const skuText = (k: FlagSku) => [k.sku && `SKU ${formatSku(k.sku)}`, k.description].filter(Boolean).join(" ");
