import { WALK_TAGS, walkTag } from "./walk-tags";

const group = (name: string) => WALK_TAGS.filter((t) => t.group === name).map((t) => t.label);
/** The same tags as on a walk, so a mark in bay view adds the exact spot to what a walk found. */
export const OVERHEAD_ISSUES = [...group("Overhead"), "Safety issue"];
export const SHELF_ISSUES = [...group("Shelves"), "Clean-up needed", "Safety issue"];
export const STRIP_ISSUES = walkTag("clip_strips")!.issues!;
export const STACK_ISSUES = [
  "No location", "Needs filling", "Needs to be removed", "Wrong location",
  "Old secondary location", "Not where mapped", "Sign missing", "Not found on floor",
];

export function issuesFor(place: string): string[] {
  if (place.startsWith("strip:")) return STRIP_ISSUES;
  if (place.startsWith("stack:")) return STACK_ISSUES;
  return place.startsWith("shelf:oh") ? OVERHEAD_ISSUES : SHELF_ISSUES;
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
