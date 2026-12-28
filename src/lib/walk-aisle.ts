import type { WalkAisle } from "./offline";
import { shareWalkthroughs, type AisleShape } from "./layout";
import type { Spot } from "./spots";
import { walkOrder } from "./walk-order";

export const WALK_AISLE_COLUMNS = "id, label, bay_count, layout, walkthrough_side, walkthrough_after, has_clip_strips";
export type WalkAisleRow = AisleShape & { id: string; label: string; has_clip_strips: boolean };

/** What the walking screen needs to know about an aisle. `spots` are only the ones that are ours. */
export function walkAisle(row: WalkAisleRow, spots: Spot[], all: (AisleShape & { label: string })[]): WalkAisle {
  const { stops, turn } = walkOrder(shareWalkthroughs(row, all), spots);
  const beside = (step: number) => {
    if (row.layout !== "odd_even" || !/^\d+$/.test(row.label)) return null;
    const label = String(Number(row.label) + step);
    return all.some((a) => a.label === label) ? label : null;
  };
  return {
    id: row.id, label: row.label, oneRun: row.layout === "one_run", hasClipStrips: row.has_clip_strips, turn,
    stops: stops.map(({ id, kind, num, overhead_shelves }) => ({ id, kind, num, overhead_shelves })),
    next: beside(1), behind: beside(-1),
  };
}
