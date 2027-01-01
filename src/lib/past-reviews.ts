import type { SupabaseClient } from "@supabase/supabase-js";
import { pastMonths, sectionsDone } from "./sales";
import { sortAisles } from "./spots";

type Row = { id: string; label: string; sales_reviews: { period_start: string; sales_bays: { rank: string }[]; sales_skus: { rank: string }[] }[] };

/** The department's unfinished past months, aisle by aisle, newest month first. */
export async function loadPastReviews(supabase: SupabaseClient, departmentId: string, today: string) {
  const months = pastMonths(today);
  if (!months.length) return [];
  const { data, error } = await supabase.from("aisles")
    .select("id, label, sales_reviews(period_start, sales_bays(rank), sales_skus(rank))")
    .eq("department_id", departmentId).eq("active", true)
    .eq("sales_reviews.kind", "monthly").in("sales_reviews.period_start", months);
  if (error) throw new Error(error.message);
  return sortAisles((data ?? []) as unknown as Row[]).flatMap((a) => {
    const left = months.flatMap((month) => {
      const review = a.sales_reviews.find((r) => r.period_start === month);
      const done = sectionsDone(review?.sales_bays, review?.sales_skus);
      return done < 4 ? [{ month, done }] : [];
    });
    return left.length ? [{ id: a.id, label: a.label, months: left }] : [];
  });
}
