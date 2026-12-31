import { ONHANDS_COLUMNS } from "./onhands";
import type { FlagSku } from "./sku";

export type WingType = { id: string; name: string; color: string };
export type StackSku = { sku: string; description: string; other_department: string };
export type Strip = {
  id: string; spot_id: string; post: "left" | "right"; type_id: string | null; mapped: boolean; cs_number: number | null;
  location: "home" | "secondary" | "none"; start_date: string | null; end_date: string | null;
  /** The first product. Any more are in more_skus. */
  sku: string; item: string; other_department: string; more_skus: StackSku[];
};
export type Stack = {
  id: string; spot_id: string; type_id: string | null; map_code: number | null; side: "left" | "right";
  /** On the paint desk: a wing stack or a floor stack-out, and its place in the line. */
  stand: "wing" | "stack_out"; line_no: number | null;
  location: "home" | "secondary" | "none"; start_date: string | null; end_date: string | null;
  wing_stack_skus: StackSku[];
};
export type Flag = { id: string; spot_id: string; place: string; issues: string[]; sku: string; skus: FlagSku[]; note: string; created_at: string; open_since: string | null; stock_due: string | null; stock_no_due: boolean; stock_comment: string };

export const DEFAULT_TYPES = [
  { name: "Regional", color: "#c2410c" },
  { name: "CMAP (quarterly)", color: "#1d4ed8" },
  { name: "Divisional buy", color: "#facc15" },
  { name: "Middle racetrack", color: "#7e22ce" },
  { name: "Our choice", color: "#ffffff" },
];

export const STRIP_COLUMNS = "id, spot_id, post, type_id, mapped, cs_number, location, start_date, end_date, sku, item, other_department, more_skus";
export const STACK_COLUMNS = "id, spot_id, type_id, map_code, side, stand, line_no, location, start_date, end_date, wing_stack_skus(sku, description, other_department)";
export const FLAG_COLUMNS = `id, spot_id, place, issues, sku, skus, note, created_at, open_since, stock_due, stock_no_due, stock_comment, ${ONHANDS_COLUMNS}`;

/** Everything on a clip strip. It normally holds one product. */
export const stripSkus = (s: Pick<Strip, "sku" | "item" | "other_department" | "more_skus">): StackSku[] =>
  [{ sku: s.sku, description: s.item, other_department: s.other_department }, ...s.more_skus].filter((k) => k.sku || k.description || k.other_department);

const isMapped = (t: WingType) => /^cmap/i.test(t.name);
/** The type for what the store picks itself, such as "Our choice" or "Store Choice". */
export const choiceType = (types: WingType[]) => types.find((t) => /choice/i.test(t.name));

/**
 * A clip strip's type. One saved before strips had types only says whether it is mapped, and one tagged in
 * bulk with no details yet has none.
 */
export function stripType(s: Pick<Strip, "type_id" | "mapped" | "sku" | "item">, types: WingType[]): WingType | undefined {
  const set = types.find((t) => t.id === s.type_id);
  if (set) return set;
  if (s.mapped) return types.find(isMapped) ?? { id: "", name: "CMAP", color: "#1d4ed8" };
  return s.sku || s.item ? choiceType(types) : undefined;
}

/** Warnings for a post that has two of something where there should be one. */
export function fixtureConflicts(strips: Pick<Strip, "post">[], stacks: Pick<Stack, "side">[]): string[] {
  const crowded = (what: string, sides: string[]) => ["left", "right"].flatMap((p) => {
    const n = sides.filter((s) => s === p).length;
    return n > 1 ? [`${n === 2 ? "Two" : n} ${what} on the ${p} post`] : [];
  });
  return [...crowded("clip strips", strips.map((s) => s.post)), ...crowded("wing stacks", stacks.map((s) => s.side))];
}

export const stripLabel = (s: Pick<Strip, "cs_number">) =>
  s.cs_number ? `CS-${s.cs_number}` : "CS";

/** Black or white, whichever reads better on the given colour. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#17212b" : "#ffffff";
}
