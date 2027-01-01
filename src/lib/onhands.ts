import type { FlagSku } from "./sku";

/** One on-hands change. With no `was`, the supervisor made it. */
export type OnHandsChange = {
  id: string; sku: string; was: number | null; became: number | null; note: string;
  /** "past" was corrected before the item stopped being out of stock. */
  status: "pending" | "ok" | "changed_back" | "past";
  back_to: number | null; back_note: string; created_at: string;
  /** Changed back because stock was found, which still has to be packed down. */
  pack_down?: boolean;
  by_associate?: string | null;
  associates?: { name: string } | null;
};

export const ONHANDS_COLUMNS = "onhands_changes(id, sku, was, became, note, status, back_to, back_note, created_at, pack_down, by_associate, associates(name))";

const newestFirst = (a: OnHandsChange, b: OnHandsChange) => b.created_at.localeCompare(a.created_at);

/** Where a SKU stands: waiting to be checked, corrected, or neither. */
export function skuChange(changes: OnHandsChange[] = [], sku: string) {
  const own = changes.filter((c) => c.sku === sku).sort(newestFirst);
  return own.find((c) => c.status === "pending") ?? own.find((c) => c.status === "ok");
}

/** The counts an associate sent that the supervisor found right, newest first. */
export const approved = (changes: OnHandsChange[] = []) =>
  changes.filter((c) => c.status === "ok" && c.was !== null).sort(newestFirst);

export const waiting = (changes: OnHandsChange[] = []) => changes.filter((c) => c.status === "pending");
/** The SKUs to show: those on the item, and any with a change still to check that an edit has since taken off. */
export function withWaiting(skus: FlagSku[], changes: OnHandsChange[] = []): FlagSku[] {
  const gone = waiting(changes).filter((c) => !skus.some((k) => k.sku === c.sku));
  return [...skus, ...gone.map((c) => ({ sku: c.sku, description: "" }))];
}

export const changedBack = (changes: OnHandsChange[] = []) => changes.filter((c) => c.status === "changed_back").sort(newestFirst);

/** Found SKUs still to pack down. One listed as out again is not. */
export const toPack = (changes: OnHandsChange[] = [], skus: FlagSku[] = []) =>
  changedBack(changes).filter((c) => c.pack_down && !skus.some((k) => k.sku === c.sku));

/** The SKUs still being dealt with: one whose on-hands are corrected drops off the lists. */
export const openSkus = (skus: FlagSku[], changes: OnHandsChange[] = []) => skus.filter((k) => skuChange(changes, k.sku)?.status !== "ok");

export const counts = (c: Pick<OnHandsChange, "was" | "became">) => `${c.was} → ${c.became}`;

/** Every SKU on the item has had its on-hands corrected. A product with only a description cannot be counted. */
export const allCorrected = (skus: FlagSku[], changes: OnHandsChange[]) => {
  const counted = skus.filter((k) => k.sku);
  return counted.length > 0 && counted.every((k) => changes.some((c) => c.sku === k.sku && c.status === "ok"));
};

/** An out of stock item whose SKUs are shown as cards, each to be corrected. */
export const bySku = (issues: string[], skus: FlagSku[] = [], changes: OnHandsChange[] = []) =>
  issues.includes("Out of stock") && (waiting(changes).length > 0 || (skus.some((k) => k.sku) && !allCorrected(skus, changes)));

/** A count as typed. Null when it is not a whole number. */
export function parseCount(value: unknown): number | null {
  const s = String(value ?? "").trim();
  return /^-?\d{1,5}$/.test(s) ? Number(s) : null;
}
