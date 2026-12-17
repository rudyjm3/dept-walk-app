import { sortSpots, type Spot } from "./spots";

export const AUDIT_ISSUES = ["Tag still in system, product gone", "Product with no tag", "Tag on the wrong bay", "Bear tag not located"];

export type Mark = { spot_id: string; issues: string[]; tag_number: string; note: string };

/** Only bays and end caps with overhead shelves have tags to check. */
export const auditable = (spots: Spot[]) => sortSpots(spots.filter((s) => s.kind !== "side_cap" && s.overhead_shelves > 0));

/** "bay" walks 1, 2, 3...; "sides" walks the odd bays (right side) first, then the even bays (left side). */
export type AuditOrder = "bay" | "sides";
export const auditOrder = (v: unknown): AuditOrder => (v === "sides" ? "sides" : "bay");

/** End caps stay at the end of the walk in both orders. */
export function orderSpots(spots: Spot[], order: AuditOrder): Spot[] {
  const items = auditable(spots);
  if (order === "bay") return items;
  const bays = items.filter((s) => s.kind === "bay");
  return [...bays.filter((s) => s.num % 2 === 1), ...bays.filter((s) => s.num % 2 === 0), ...items.filter((s) => s.kind !== "bay")];
}

export function progress(spots: Spot[], marks: Map<string, Mark>) {
  const items = auditable(spots);
  const done = items.filter((s) => marks.has(s.id));
  return { total: items.length, checked: done.length, toFix: done.filter((s) => marks.get(s.id)!.issues.length).length };
}

/** The next spot without a mark, looking past `after` first and then from the start. */
export function nextUnchecked(spots: Spot[], marks: Map<string, Mark>, after: string, order: AuditOrder = "bay"): string | null {
  const items = orderSpots(spots, order);
  const at = items.findIndex((s) => s.id === after);
  return [...items.slice(at + 1), ...items.slice(0, at + 1)].find((s) => s.id !== after && !marks.has(s.id))?.id ?? null;
}
