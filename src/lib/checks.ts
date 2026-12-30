import { WALK_TAGS } from "./walk-tags";

export const STATUSES = ["ok", "needs_work", "na"] as const;
export type Status = (typeof STATUSES)[number] | "not_checked";

export const STATUS_LABEL: Record<Status, string> = {
  ok: "OK", needs_work: "Needs work", na: "N/A", not_checked: "Not checked",
};

/** The check a note for the whole aisle is kept on. It stays open until a walk marks it fixed. */
export const AISLE_NOTE = "aisle";

/** Everything a walk can have recorded: today's tags, the aisle note, and questions only the old form asked. */
export const CHECKS: { key: string; label: string }[] = [
  ...WALK_TAGS.map(({ key, label }) => ({ key, label })),
  { key: "overhead_tags", label: "Missing inventory tag" },
  { key: "stock", label: "Needs pack down" },
  { key: "not_striped", label: "Shelf maintenance" },
  { key: "caps", label: "Side caps and end caps" },
  { key: AISLE_NOTE, label: "Aisle note" },
];
