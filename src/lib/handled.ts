import { useSyncExternalStore } from "react";
import type { Removed } from "./removed";

export type Handled = { text: string; at: number; removed?: Removed };

// Kept while the app is open, so going back to a list does not offer something already done.
const handled = new Map<string, Handled>();
const listeners = new Set<() => void>();
let version = 0;

export const handledItem = (id: string) => handled.get(id) ?? null;

export function setHandled(id: string, next: Handled | null) {
  if (next) handled.set(id, next); else handled.delete(id);
  version++;
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
};

/**
 * Says whether an item was finished or deleted since the page was drawn at `loaded`. Whatever else on the
 * page shows that item redraws when this changes, and again on Undo.
 */
export function useGone(loaded: number) {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return (id: string) => (handled.get(id)?.at ?? 0) > loaded;
}
