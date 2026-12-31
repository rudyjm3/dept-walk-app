/** An item just deleted, held by the screen so Undo can put it back exactly as it was. */
export type Removed = {
  flag: Record<string, unknown>;
  /** The bear tag audit mark that went with a tag problem. */
  audit?: Record<string, unknown>;
  onhands?: Record<string, unknown>[];
};

const FLAG = ["id", "spot_id", "place", "issues", "sku", "skus", "note", "created_at", "open_since", "absorbed", "stock_due", "stock_no_due", "stock_comment"];
const AUDIT = ["spot_id", "week_start", "issues", "tag_number", "note"];
const ONHANDS = ["id", "flag_id", "sku", "by_associate", "was", "became", "note", "status", "back_to", "back_note", "created_at", "reviewed_at", "pack_down"];
export const ONHANDS_FIELDS = ONHANDS.join(", ");
export const FLAG_FIELDS = FLAG.join(", ");
export const AUDIT_FIELDS = AUDIT.join(", ");

const only = (row: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => k in row).map((k) => [k, row[k]]));

/** Only the columns an item has, so nothing else can be set. The database still checks every value and whose it is. */
export const restorable = (r: Removed): Removed => ({
  flag: only(r.flag ?? {}, FLAG),
  ...(r.audit && { audit: only(r.audit, AUDIT) }),
  // Only ever back onto the item they came off.
  ...(Array.isArray(r.onhands) && { onhands: r.onhands.map((c) => ({ ...only(c, ONHANDS), flag_id: r.flag?.id })) }),
});
