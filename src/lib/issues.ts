export const SHELF_ISSUES = [
  "Missing inventory tag", "Pull forward to show SKU", "Not striped",
  "Safety issue", "Out of stock", "Shelf maintenance", "Signage",
];
export const STRIP_ISSUES = [
  "Needs filling", "Needs fixing", "Not located", "Wrong item", "Price sign missing", "Needs to be removed",
];
export const STACK_ISSUES = [
  "No location", "Needs filling", "Needs to be removed", "Wrong location",
  "Old secondary location", "Not where mapped", "Sign missing", "Not found on floor",
];

export function issuesFor(place: string): string[] {
  if (place.startsWith("strip:")) return STRIP_ISSUES;
  if (place.startsWith("stack:")) return STACK_ISSUES;
  return SHELF_ISSUES;
}

/** 'oh2' is the second overhead shelf, 's1' the bottom selling shelf. */
export const levelName = (level: string) =>
  level.startsWith("oh") ? `Overhead ${level.slice(2)}` : `Shelf ${level.slice(1)}`;

export const ZONES = ["Left", "Mid left", "Mid right", "Right"];

/** Stands in for a spot number when the mark covers the whole shelf or overhead. */
export const WHOLE = "all";

/** "whole overhead", "mid left" and so on; empty for a spot that does not exist. */
export const zoneName = (level: string, zone: string) =>
  zone === WHOLE ? `whole ${level.startsWith("oh") ? "overhead" : "shelf"}` : (ZONES[Number(zone)] ?? "").toLowerCase();

/** Levels from the top of the bay down. */
export function levels(overhead: number, selling: number): string[] {
  return [
    ...Array.from({ length: overhead }, (_, i) => `oh${overhead - i}`),
    ...Array.from({ length: selling }, (_, i) => `s${selling - i}`),
  ];
}
