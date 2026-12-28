import type { FlagSku } from "./sku";

export type WingType = { id: string; name: string; color: string };
export type Strip = {
  id: string; spot_id: string; post: "left" | "right"; mapped: boolean; cs_number: number | null;
  sku: string; item: string; other_department: string;
};
export type StackSku = { sku: string; description: string; other_department: string };
export type Stack = {
  id: string; spot_id: string; type_id: string | null; map_code: number | null; side: "left" | "right";
  location: "home" | "secondary" | "none"; start_date: string | null; end_date: string | null;
  wing_stack_skus: StackSku[];
};
export type Flag = { id: string; spot_id: string; place: string; issues: string[]; sku: string; skus: FlagSku[]; note: string; created_at: string; open_since: string | null };

export const DEFAULT_TYPES = [
  { name: "Regional", color: "#c2410c" },
  { name: "CMAP (quarterly)", color: "#1d4ed8" },
  { name: "Divisional buy", color: "#facc15" },
  { name: "Middle racetrack", color: "#7e22ce" },
  { name: "Our choice", color: "#ffffff" },
];

export const STRIP_COLUMNS = "id, spot_id, post, mapped, cs_number, sku, item, other_department";
export const STACK_COLUMNS = "id, spot_id, type_id, map_code, side, location, start_date, end_date, wing_stack_skus(sku, description, other_department)";
export const FLAG_COLUMNS = "id, spot_id, place, issues, sku, skus, note, created_at, open_since";

/** Warnings for a bay that has two of something where there should be one. */
export function fixtureConflicts(strips: Pick<Strip, "post">[], stacks: unknown[]): string[] {
  return [
    ...(["left", "right"] as const).filter((p) => strips.filter((s) => s.post === p).length > 1).map((p) => `Two clip strips on the ${p} post`),
    ...(stacks.length > 1 ? ["Two wing stacks in this bay"] : []),
  ];
}

export const stripLabel = (s: Pick<Strip, "mapped" | "cs_number">) =>
  s.mapped && s.cs_number ? `CS-${s.cs_number}` : "CS";

/** Black or white, whichever reads better on the given colour. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#17212b" : "#ffffff";
}
