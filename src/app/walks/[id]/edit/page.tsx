import { notFound } from "next/navigation";
import { BayWalk } from "@/components/BayWalk";
import { Notice } from "@/components/Notice";
import { savedWalk, WALK_COLUMNS, type WalkRow } from "@/lib/saved-walk";
import { walkOpen } from "@/lib/bay-walk";
import { loadFixedOnWalk, loadOpenItems } from "@/lib/open-items";
import type { Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { WALK_AISLE_COLUMNS, walkAisle, type WalkAisleRow } from "@/lib/walk-aisle";
import { loadWalkthroughs } from "@/lib/walkthroughs";

export default async function EditWalk({ params, searchParams }: PageProps<"/walks/[id]/edit">) {
  const { id } = await params;
  const supabase = await pageUser();
  const { data } = await supabase.from("walks").select(`${WALK_COLUMNS}, aisles(${WALK_AISLE_COLUMNS}, department_id)`).eq("id", id).maybeSingle();
  if (!data) notFound();
  const row = data as unknown as WalkRow & { aisles: WalkAisleRow & { department_id: string } };
  const aisle = row.aisles;
  const [{ data: spots, error: failed }, items, fixed, all] = await Promise.all([
    supabase.from("spots").select("id, kind, num, overhead_shelves, selling_shelves").eq("aisle_id", aisle.id).eq("active", true).eq("other_department", ""),
    loadOpenItems(supabase, { aisle: aisle.id }),
    loadFixedOnWalk(supabase, aisle.id, row.created_at),
    loadWalkthroughs(supabase, aisle.department_id),
  ]);
  if (failed) throw new Error(failed.message);
  const walk = { ...savedWalk(row), fixed: fixed.flatMap((i) => i.flagId ?? []) };
  // What this walk tagged itself shows as its tags, not as something found open.
  const own = (i: { flagPlace?: string; spotId: string | null }) => !!i.spotId && !!i.flagPlace?.startsWith("walk:") && i.flagPlace.slice(5) in (walk.tags[i.spotId] ?? {});
  const others = items.filter((i) => !own(i) && !(walk.note && i.key === `${aisle.id}:aisle`));
  const { error } = await searchParams;

  return (
    <BayWalk key={id} aisle={walkAisle(aisle, (spots ?? []) as Spot[], all)} open={walkOpen([...others, ...fixed])}
      saved={{ id, walk, on: row.walked_on }} bayView error={<Notice error={error} />} />
  );
}
