import { notFound, redirect } from "next/navigation";
import { BayWalk } from "@/components/BayWalk";
import { Link } from "@/components/Link";
import { Notice } from "@/components/Notice";
import { walkOpen } from "@/lib/bay-walk";
import { shortDate, today } from "@/lib/dates";
import { isDesk } from "@/lib/desk";
import { findDayWalk } from "@/lib/day-walk";
import { loadOpenItems } from "@/lib/open-items";
import type { Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { WALK_AISLE_COLUMNS, walkAisle, type WalkAisleRow } from "@/lib/walk-aisle";
import { loadWalkthroughs } from "@/lib/walkthroughs";

type Row = WalkAisleRow & { department_id: string; assignments: { role: string; end_date: string | null; associates: { name: string } }[] };

export default async function Walk({ params, searchParams }: PageProps<"/walk/[aisleId]">) {
  const { aisleId } = await params;
  const supabase = await pageUser();
  const [{ data }, { data: spots, error: failed }, todays, items, { data: last }] = await Promise.all([
    supabase.from("aisles").select(`${WALK_AISLE_COLUMNS}, department_id, assignments(role, end_date, associates(name))`)
      .eq("id", aisleId).eq("active", true).maybeSingle(),
    supabase.from("spots").select("id, kind, num, overhead_shelves, selling_shelves").eq("aisle_id", aisleId).eq("active", true).eq("other_department", ""),
    findDayWalk(supabase, aisleId, today()),
    loadOpenItems(supabase, { aisle: aisleId }),
    supabase.from("walks").select("id, walked_on").eq("aisle_id", aisleId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!data) notFound();
  if (failed) throw new Error(failed.message);
  // One walk a day: once today's has answers, this opens it for changes.
  if (todays?.answered) redirect(`/walks/${todays.id}/edit`);
  const aisle = data as unknown as Row;
  const all = await loadWalkthroughs(supabase, aisle.department_id);
  const names = (role: string) => aisle.assignments.filter((a) => a.role === role && !a.end_date).map((a) => a.associates.name).join(", ") || "none";
  const { error } = await searchParams;

  return (
    <BayWalk key={aisle.id} aisle={walkAisle(aisle, (spots ?? []) as Spot[], all)} open={walkOpen(items)} bayView error={<Notice error={error} />}>
      <div className="flex flex-col gap-1">
        <p className="text-[15px]">Main: <strong>{names("main")}</strong>, support: <strong>{names("support")}</strong></p>
        <div className="flex gap-5 font-semibold text-brand">
          <Link href={`/aisles/${aisle.id}`} className="flex min-h-11 items-center">{isDesk(aisle) ? "Paint desk map" : "Aisle map"}</Link>
          {last && <Link href={`/walks/${last.id}`} className="flex min-h-11 items-center">Last walk, {shortDate(last.walked_on)}</Link>}
        </div>
      </div>
    </BayWalk>
  );
}
