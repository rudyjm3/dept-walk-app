import { dayName } from "./dates";
import type { FlagSku } from "./sku";

/** What is said about something out of stock: when more is due, or that no date is known, and a comment. */
export type StockInfo = { due: string; noDue: boolean; comment: string };

export const NO_STOCK_INFO: StockInfo = { due: "", noDue: false, comment: "" };

/** From a form or a request body. "No due date" wins over a date. */
export function readStock(due: unknown, noDue: unknown, comment: unknown): StockInfo {
  const none = !!noDue;
  return {
    due: !none && typeof due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : "",
    noDue: none,
    comment: typeof comment === "string" ? comment.trim().slice(0, 500) : "",
  };
}

export const stockSaid = (s: StockInfo) => !!(s.due || s.noDue || s.comment);

/** As the flags table holds it. */
export const stockRow = (s: StockInfo) => ({ stock_due: s.due || null, stock_no_due: s.noDue, stock_comment: s.comment });

/** The same, as a line of a list. */
export const stockWords = (s: StockInfo) =>
  [s.due && `More due ${dayName(s.due)}`, s.noDue && "No due date for more", s.comment && `“${s.comment}”`].filter(Boolean).join(" · ");

type Flagged = { sku?: string; skus?: FlagSku[]; stock_due?: string | null; stock_no_due?: boolean; stock_comment?: string };

export const hasOwnStock = (k: FlagSku) => k.comment !== undefined;
/** Said about the item as a whole: how it was saved before each SKU had its own. */
const wholeStock = (f: Flagged): StockInfo => ({ due: f.stock_due ?? "", noDue: !!f.stock_no_due, comment: f.stock_comment ?? "" });
export const ownStock = (k: FlagSku): StockInfo => ({ due: k.due ?? "", noDue: !!k.no_due, comment: k.comment ?? "" });
export const withOwnStock = (k: FlagSku, s: StockInfo): FlagSku => ({ ...k, due: s.due || null, no_due: s.noDue, comment: s.comment });

/**
 * The item's SKUs, each with what was said about it. Until one has its own, what was said about the whole
 * item goes for every one of them, so that saving one does not lose it for the rest.
 */
export function stockSkus(f: Flagged): FlagSku[] {
  const list = f.skus?.length ? f.skus : f.sku ? [{ sku: f.sku, description: "" }] : [];
  const whole = wholeStock(f);
  return list.some(hasOwnStock) || !stockSaid(whole) ? list : list.map((k) => withOwnStock(k, whole));
}

/** What to start a form from for one SKU, or for an item with none. */
export const skuStock = (f: Flagged, sku?: string): StockInfo => {
  const list = stockSkus(f);
  const found = list.find((k) => k.sku === sku) ?? list[0];
  if (found && hasOwnStock(found)) return ownStock(found);
  // Once any has its own, what the item says as a whole was said about that one, not this.
  return list.some(hasOwnStock) ? NO_STOCK_INFO : wholeStock(f);
};
