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

/** Levels from the top of the bay down. */
export function levels(overhead: number, selling: number): string[] {
  return [
    ...Array.from({ length: overhead }, (_, i) => `oh${overhead - i}`),
    ...Array.from({ length: selling }, (_, i) => `s${selling - i}`),
  ];
}
