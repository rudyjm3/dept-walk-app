import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { WalkForm, type Entry } from "@/components/WalkForm";
import { checksFor } from "@/lib/checks";
import { shortDate } from "@/lib/dates";
import { sortSpots, spotCode, type Spot } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

type WalkRow = {
  walked_on: string;
  aisles: { id: string; label: string; layout: string; has_clip_strips: boolean };
  walk_checks: (Omit<Entry, "spots"> & { check_key: string; walk_check_spots: { spot_id: string }[] })[];
};

export default async function EditWalk({ params, searchParams }: PageProps<"/walks/[id]/edit">) {
  const { id } = await params;
  const supabase = await requireUser();
  const { data } = await supabase
    .from("walks")
    .select("walked_on, aisles(id, label, layout, has_clip_strips), walk_checks(check_key, status, note, walk_check_spots(spot_id))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const walk = data as unknown as WalkRow;
  const aisle = walk.aisles;
  const { data: rows } = await supabase.from("spots").select("id, kind, num, overhead_shelves, selling_shelves").eq("aisle_id", aisle.id).eq("active", true).eq("other_department", "");
  const spots = sortSpots((rows ?? []) as Spot[]);
  const entries = Object.fromEntries(walk.walk_checks.map((c) =>
    [c.check_key, { status: c.status, note: c.note, spots: c.walk_check_spots.map((s) => s.spot_id) }]));
  const { error } = await searchParams;

  return (
    <main className="page">
      <header className="band">
        <Back href={`/walks/${id}`} label="Back to walk" />
        <div>
          <h1>Edit Aisle {aisle.label} walk</h1>
          <p className="muted">Walked {shortDate(walk.walked_on)}</p>
        </div>
      </header>
      <Notice error={error} />
      <WalkForm
        aisle={{ id: aisle.id, label: aisle.label, oneRun: aisle.layout === "one_run" }}
        bays={spots.map((s) => ({ id: s.id, code: spotCode(aisle.label, s.kind, s.num) }))}
        checks={checksFor(spots, aisle.has_clip_strips).map((c) => ({ key: c.key, label: c.label, spots: spots.filter(c.applies) }))}
        saved={{ id, entries }}
      />
    </main>
  );
}
