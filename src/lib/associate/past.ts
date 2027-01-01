import { pastMonths, sections, type SavedReview } from "@/lib/sales";
import { mine } from "./session";
import type { MyAisle } from "./view";

/** Each past month of the associate's own aisles that still has a section with nothing in it. */
export async function loadMyPast(aisles: MyAisle[], today: string) {
  const all = aisles.flatMap((aisle) => pastMonths(today).map((month) => ({ aisle, month })));
  const found = await Promise.all(all.map(async ({ aisle, month }) => {
    const data = await mine<{ review: SavedReview | null } | null>("associate_review", { p_aisle: aisle.id, p_kind: "monthly", p_start: month });
    const parts = sections(data?.review?.sales_bays, data?.review?.sales_skus);
    return data && parts.some((p) => !p.count) ? { aisle, month, parts } : null;
  }));
  return found.filter((x) => x !== null);
}
