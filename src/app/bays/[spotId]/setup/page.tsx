import { Back } from "@/components/Back";
import { CountField } from "@/components/CountField";
import { DeskStacks } from "@/components/DeskStacks";
import { FixtureSetup } from "@/components/FixtureSetup";
import { Link } from "@/components/Link";
import { Notice } from "@/components/Notice";
import { SubmitButton } from "@/components/SubmitButton";
import { loadBay, loadPlaces } from "@/lib/bay-data";
import { DESK_SPOTS, DESK_STACKS, isDesk } from "@/lib/desk";
import { fixtureConflicts } from "@/lib/fixtures";
import { spotCode } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { saveBayShelves } from "../../actions";

export default async function BaySetup({ params, searchParams }: PageProps<"/bays/[spotId]/setup">) {
  const { spotId } = await params;
  const supabase = await pageUser();
  const { spot, strips, stacks, types } = await loadBay(supabase, spotId);
  const cap = spot.kind === "side_cap";
  const desk = isDesk(spot.aisles);
  const stands = desk ? spot.num === DESK_STACKS : !cap;
  const places = !stands ? null : await loadPlaces(supabase, spot.aisles.department_id, spot.id);
  const { error } = await searchParams;
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);

  return (
    <main className="page">
      <header className="band">
        <Back href={`/bays/${spot.id}`} label={code} />
        <div>
          <h1>Set up {code}</h1>
          {desk ? <p className="muted">{DESK_SPOTS[spot.num]?.where}</p> : !cap && <p className="muted">{spot.aisles.has_clip_strips ? "Clip strips, wing stacks and shelves" : "Wing stacks and shelves"}</p>}
        </div>
      </header>
      <Notice error={error} />
      {!desk && fixtureConflicts(strips, stacks).map((w) => (
        <p key={w} role="alert" className="rounded-lg border-2 border-danger bg-danger-soft px-3 py-2 font-semibold text-danger">⚠ {w}. There should only be one.</p>
      ))}

      {places && desk && <DeskStacks spot={spot.id} stacks={stacks} types={types} places={places} back={`/bays/${spot.id}/setup`} />}
      {spot.kind === "end_cap" && !desk && (
        <Link href={`/quarter/cap/${spot.id}`} className="btn-light">EC number and quarterly products</Link>
      )}

      {places && !desk && (
        <FixtureSetup spot={{ id: spot.id, overhead: spot.overhead_shelves, selling: spot.selling_shelves }}
          strips={spot.aisles.has_clip_strips || strips.length ? strips : null} stacks={stacks} types={types} places={places} back={`/bays/${spot.id}/setup`} />
      )}

      {!(desk && stands) && <form key={`${spot.overhead_shelves}:${spot.selling_shelves}`} action={saveBayShelves} className="card !gap-3">
        <h2>Shelves</h2>
        <input type="hidden" name="spot" value={spot.id} />
        <div className="grid grid-cols-2 gap-2.5">
          {!cap && !desk && <CountField label="Overhead" name="overhead" value={spot.overhead_shelves} max={6} />}
          <CountField label="Selling" name="selling" value={spot.selling_shelves} max={12} />
        </div>
        {desk && DESK_SPOTS[spot.num]?.shelves && <p className="muted">{DESK_SPOTS[spot.num].shelves}</p>}
        <SubmitButton className="btn-light">Save shelves</SubmitButton>
      </form>}
    </main>
  );
}
