import { spotCode, type SpotKind } from "./spots";

type Walkable = { id: string; kind: SpotKind; num: number; other_department?: string };
export type Neighbor = { id: string; code: string };

/**
 * The order you walk one aisle in: the first end cap, bays lowest first, then the last end cap.
 * Side caps and another department's spots are left out. A lone end cap goes at the start.
 */
export function aisleOrder<T extends Walkable>(spots: T[]): T[] {
  const ours = spots.filter((s) => !s.other_department);
  const caps = ours.filter((s) => s.kind === "end_cap").sort((a, b) => a.num - b.num);
  const bays = ours.filter((s) => s.kind === "bay").sort((a, b) => a.num - b.num);
  return [...caps.slice(0, 1), ...bays, ...caps.slice(1).slice(-1)];
}

/** The spots either side of this one in walking order, or null at an end. Side caps have none. */
export function bayNeighbors(aisle: string, spots: Walkable[], currentId: string): { prev: Neighbor | null; next: Neighbor | null } {
  const order = aisleOrder(spots);
  const at = order.findIndex((s) => s.id === currentId);
  const link = (s: Walkable | undefined) => (s ? { id: s.id, code: spotCode(aisle, s.kind, s.num) } : null);
  if (at < 0) return { prev: null, next: null };
  return { prev: link(order[at - 1]), next: link(order[at + 1]) };
}
