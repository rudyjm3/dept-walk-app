import { aisleName } from "./desk";
import { sortAisles } from "./spots";
import type { Neighbor } from "./bay-neighbors";

/** The aisles before and after this one in its department, by number, or null at an end. */
export function aisleNeighbors(aisles: { id: string; label: string }[], id: string): { prev: Neighbor | null; next: Neighbor | null } {
  const order = sortAisles(aisles);
  const at = order.findIndex((a) => a.id === id);
  const link = (a?: { id: string; label: string }) => (a ? { id: a.id, code: aisleName(a.label) } : null);
  return at < 0 ? { prev: null, next: null } : { prev: link(order[at - 1]), next: link(order[at + 1]) };
}
