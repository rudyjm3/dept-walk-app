/** Cookies that remember the "Group by bay" switch, one per screen. */
export const BAY_ORDER_COOKIES = { map: "bays-map", report: "bays-report" } as const;
export type BayOrderScreen = keyof typeof BAY_ORDER_COOKIES;

/** 9-010 before 10-002, numbered bays before caps, notes not tied to a bay last. */
export const byPlace = (a: string, b: string) => a.localeCompare(b, "en-US", { numeric: true });

/** Items gathered by bay, lowest bay first. Within a bay they keep the order they came in. */
export function groupByBay<T extends { where: string }>(items: T[]): { where: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.where, [...(groups.get(item.where) ?? []), item]);
  return [...groups].sort(([a], [b]) => byPlace(a, b)).map(([where, list]) => ({ where, items: list }));
}
