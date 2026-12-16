import type { Spot } from "./spots";

export const STATUSES = ["ok", "needs_work", "na"] as const;
export type Status = (typeof STATUSES)[number] | "not_checked";

export const STATUS_LABEL: Record<Status, string> = {
  ok: "OK", needs_work: "Needs work", na: "N/A", not_checked: "Not checked",
};

type Check = { key: string; label: string; applies: (spot: Spot) => boolean };

const all = () => true;
const overhead = (s: Spot) => s.kind !== "side_cap" && s.overhead_shelves > 0;
const bays = (s: Spot) => s.kind === "bay";

export const CHECKS: Check[] = [
  { key: "overhead_tags", label: "Overhead: tags missing", applies: overhead },
  { key: "overhead_mismatch", label: "Overhead: different product behind", applies: overhead },
  { key: "overhead_condition", label: "Overhead condition", applies: overhead },
  { key: "shelf_maintenance", label: "Shelf maintenance", applies: all },
  { key: "signage", label: "Signage", applies: all },
  { key: "stock", label: "In stock / needs filling", applies: all },
  { key: "locations", label: "Home and secondary locations", applies: all },
  { key: "wing_stacks", label: "Wing stacks", applies: bays },
  { key: "clip_strips", label: "Clip strips", applies: bays },
  { key: "caps", label: "Side caps and end caps", applies: (s) => s.kind !== "bay" },
  { key: "clean", label: "Clean and clear", applies: all },
  { key: "safety", label: "Safety issue", applies: all },
];

/** The checks that make sense for an aisle, given what it has. */
export function checksFor(spots: Spot[], hasClipStrips: boolean): Check[] {
  return CHECKS.filter((c) => (c.key !== "clip_strips" || hasClipStrips) && spots.some(c.applies));
}
