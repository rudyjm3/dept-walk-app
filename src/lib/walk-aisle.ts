import type { WalkAisle } from "./offline";
import { isDesk } from "./desk";
import { indentOf, SHAPE_COLUMNS, shareWalkthroughs, spaceOf, startOf, type AisleShape } from "./layout";
import type { Spot } from "./spots";
import { walkOrder } from "./walk-order";

export const WALK_AISLE_COLUMNS = `id, label, ${SHAPE_COLUMNS}, has_clip_strips` as const;
export type WalkAisleRow = AisleShape & { id: string; label: string; has_clip_strips: boolean };

/** What the walking screen needs to know about an aisle. `spots` are only the ones that are ours. */
export function walkAisle(row: WalkAisleRow, spots: Spot[], all: (AisleShape & { label: string })[]): WalkAisle {
  const shape = shareWalkthroughs(row, all);
  const { stops, turn } = walkOrder(shape, spots);
  // Only the space that is seen from this aisle: nothing is drawn in front of two sides that both start back.
  const front = Math.min(indentOf(shape, "odd"), indentOf(shape, "even"));
  const gap = (side: "odd" | "even") => ({ bays: startOf(shape, side) - front, name: spaceOf(shape, side) });
  const beside = (step: number) => {
    if (row.layout !== "odd_even" || !/^\d+$/.test(row.label)) return null;
    const label = String(Number(row.label) + step);
    return all.some((a) => a.label === label) ? label : null;
  };
  return {
    id: row.id, label: row.label, oneRun: row.layout !== "odd_even", ...(isDesk(row) && { desk: true }), hasClipStrips: row.has_clip_strips, turn,
    stops: stops.map(({ id, kind, num, overhead_shelves }) => ({ id, kind, num, overhead_shelves })),
    next: beside(1), behind: beside(-1),
    ...((gap("odd").bays > 0 || gap("even").bays > 0) && { gaps: { right: gap("odd"), left: gap("even") } }),
  };
}
