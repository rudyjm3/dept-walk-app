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
