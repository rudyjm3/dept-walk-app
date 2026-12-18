import { spotCode, type SpotKind } from "./spots";

type Walkable = { id: string; kind: SpotKind; num: number; other_department?: string };
export type Neighbor = { id: string; code: string };

/**
 * The order you walk one aisle in: the first end cap, bays lowest first, then the last end cap.
 * An aisle with a walk-through has four end caps; the two in the middle go where the walk-through
 * cuts the bays (after bay `cutAfter`), or just before the last end cap if no cut is set.
 * Side caps and another department's spots are left out. A lone end cap goes at the start.
 */
export function aisleOrder<T extends Walkable>(spots: T[], cutAfter?: number | null): T[] {
  const ours = spots.filter((s) => !s.other_department);
  const caps = ours.filter((s) => s.kind === "end_cap").sort((a, b) => a.num - b.num);
  const bays = ours.filter((s) => s.kind === "bay").sort((a, b) => a.num - b.num);
  const last = caps.length > 1 ? caps.slice(-1) : [];
  const middle = caps.slice(1, -1);
  const cut = cutAfter ? bays.filter((b) => b.num <= cutAfter).length : bays.length;
  return [...caps.slice(0, 1), ...bays.slice(0, cut), ...middle, ...bays.slice(cut), ...last];
}

/** The spots either side of this one in walking order, or null at an end. Side caps have none. */
export function bayNeighbors(aisle: string, spots: Walkable[], currentId: string, cutAfter?: number | null): { prev: Neighbor | null; next: Neighbor | null } {
  const order = aisleOrder(spots, cutAfter);
  const at = order.findIndex((s) => s.id === currentId);
  const link = (s: Walkable | undefined) => (s ? { id: s.id, code: spotCode(aisle, s.kind, s.num) } : null);
  if (at < 0) return { prev: null, next: null };
  return { prev: link(order[at - 1]), next: link(order[at + 1]) };
}
