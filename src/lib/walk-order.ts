import { columns, type AisleShape } from "./layout";
import type { Spot, SpotKind } from "./spots";

/** The bays and caps of an aisle in the order they are walked. `turn` is how many come before walking back. */
export type WalkOrder<T> = { stops: T[]; turn: number };

/**
 * Up the right side and back down the left: EC1, SC1, odd bays rising, SC3, EC2, then SC4, even bays
 * falling, SC2. Where a walk-through cuts the right side, the two end caps beside it come in their place.
 * The left side's end caps belong to the next aisle up and are walked with it.
 */
export function walkOrder<T extends Pick<Spot, "kind" | "num">>(aisle: AisleShape, spots: T[]): WalkOrder<T> {
  const left = [...spots];
  const take = (kind: SpotKind, num: number) => {
    const at = left.findIndex((s) => s.kind === kind && s.num === num);
    return at < 0 ? [] : left.splice(at, 1);
  };
  const ends = Math.max(0, ...spots.filter((s) => s.kind === "end_cap").map((s) => s.num));
  const side = columns(aisle).find((c) => c.side !== "even");
  const up = [...take("end_cap", 1), ...take("side_cap", 1)];
  (side?.sections ?? []).forEach((bays, i) => {
    if (i > 0 && ends > 2) up.push(...take("end_cap", 2), ...take("end_cap", 3));
    up.push(...bays.flatMap((n) => take("bay", n)));
  });
  // Caps beside a walk-through that is not set up still come before the back of the aisle.
  if (ends > 2) up.push(...take("end_cap", 2), ...take("end_cap", 3));
  up.push(...take("side_cap", 3), ...take("end_cap", ends > 2 ? 4 : 2));
  const down = take("side_cap", 4);
  const bays = left.filter((s) => s.kind === "bay").sort((a, b) => b.num - a.num);
  down.push(...bays.flatMap((s) => take("bay", s.num)), ...take("side_cap", 2), ...left);
  return { stops: [...up, ...down], turn: up.length };
}
