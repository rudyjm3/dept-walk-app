import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { WalkForm } from "@/components/WalkForm";
import { checksFor } from "@/lib/checks";
import { shortDate, today } from "@/lib/dates";
import { findDayWalk } from "@/lib/day-walk";
import { loadOpenItems } from "@/lib/open-items";
import { sortSpots, spotCode, type Spot } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

export default async function Walk({ params, searchParams }: PageProps<"/walk/[aisleId]">) {
  const { aisleId } = await params;
  const supabase = await requireUser();
  const { data: aisle } = await supabase
    .from("aisles")
    .select("id, label, layout, has_clip_strips, assignments(role, end_date, associates(name))")
    .eq("id", aisleId)
    .eq("active", true)
    .maybeSingle();
  if (!aisle) notFound();
  const { data } = await supabase.from("spots").select("id, kind, num, overhead_shelves, selling_shelves").eq("aisle_id", aisleId).eq("active", true).eq("other_department", "");
  const spots = sortSpots((data ?? []) as Spot[]);
  const open = (aisle.assignments as unknown as { role: string; end_date: string | null; associates: { name: string } }[])
    .filter((a) => !a.end_date);
  // One walk a day: once today's has answers, this opens it for changes.
  const todays = await findDayWalk(supabase, aisle.id, today());
  if (todays?.answered) redirect(`/walks/${todays.id}/edit`);
  const names = (role: string) => open.filter((a) => a.role === role).map((a) => a.associates.name).join(", ") || "none";
  const openCount = (await loadOpenItems(supabase, { aisle: aisle.id })).length;
  const { data: last } = await supabase.from("walks").select("id, walked_on").eq("aisle_id", aisle.id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { error } = await searchParams;

  return (
    <main className="page">
      <header className="band">
        <Back href="/walk" label="Aisles" />
        <div>
          <h1>Aisle {aisle.label} walk</h1>
          <p className="muted">Main: {names("main")} · Support: {names("support")}</p>
        </div>
      </header>
      <Notice error={error} />
      <Link href={`/aisles/${aisle.id}`} className="btn-light">Aisle map and bay view{openCount ? ` · ${openCount} open` : ""}</Link>
      {last && <Link href={`/walks/${last.id}/edit`} className="btn-light">Edit last walk ({shortDate(last.walked_on)})</Link>}
      <WalkForm
        aisle={{ id: aisle.id, label: aisle.label, oneRun: aisle.layout === "one_run" }}
        bays={spots.map((s) => ({ id: s.id, code: spotCode(aisle.label, s.kind, s.num) }))}
        checks={checksFor(spots, aisle.has_clip_strips).map((c) => ({ key: c.key, label: c.label, spots: spots.filter(c.applies) }))}
      />
    </main>
  );
}
