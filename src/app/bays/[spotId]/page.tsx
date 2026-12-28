import { SubmitButton } from "@/components/SubmitButton";
import { RemoveItem } from "@/components/RemoveItem";
import Link from "next/link";
import { Back } from "@/components/Back";
import { BackToWalk } from "@/components/BackToWalk";
import { BayLinks } from "@/components/BayLinks";
import { bayNeighbors } from "@/lib/bay-neighbors";
import { DoneList } from "@/components/DoneList";
import { BayDiagram } from "@/components/BayDiagram";
import { EditIcon } from "@/components/EditIcon";
import { Tags } from "@/components/Tags";
import { Notice } from "@/components/Notice";
import { finishItem } from "@/app/open/actions";
import { loadBay } from "@/lib/bay-data";
import { FLAG_COLUMNS, fixtureConflicts, stripLabel, type Flag } from "@/lib/fixtures";
import { issueName } from "@/lib/tags";
import { issuesFor, levelName, zoneName } from "@/lib/issues";
import { AUDIT_PLACE, carriedAt, loadDoneItems } from "@/lib/open-items";
import { formatSku } from "@/lib/sku";
import { spotCode } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";
import { fixFlag, saveFlag } from "../actions";

export default async function BayView({ params, searchParams }: PageProps<"/bays/[spotId]">) {
  const { spotId } = await params;
  const supabase = await requireUser();
  const { spot, strips, stacks, types, mappedColor } = await loadBay(supabase, spotId);
  const { data, error: loadError } = await supabase.from("flags").select(FLAG_COLUMNS)
    .eq("spot_id", spotId).neq("place", AUDIT_PLACE).is("fixed_at", null).order("created_at");
  if (loadError) throw new Error(loadError.message);
  const flags = (data ?? []) as Flag[];
  const { data: aisleSpots, error: spotsError } = await supabase.from("spots")
    .select("id, kind, num, other_department").eq("aisle_id", spot.aisles.id).eq("active", true);
  if (spotsError) throw new Error(spotsError.message);
  const done = await loadDoneItems(supabase, { spot: spotId });
  const { place: raw, error } = await searchParams;
  const place = typeof raw === "string" ? raw : "";

  const describe = (p: string): { where: string; info: string } | null => {
    const [kind, a, b] = p.split(":");
    if (kind === "shelf" && zoneName(a, b)) return { where: `${levelName(a)}, ${zoneName(a, b)}`, info: "" };
    if (kind === "strip") {
      const s = strips.find((x) => x.id === a);
      return s ? { where: `Clip strip ${stripLabel(s)}, ${s.post} post`, info: [s.item, formatSku(s.sku)].filter(Boolean).join(" · ") } : null;
    }
    const stack = kind === "stack" ? stacks.find((x) => x.id === a) : undefined;
    if (stack) {
      return { where: "Wing stack", info: stack.wing_stack_skus.map((k) => [k.description, formatSku(k.sku)].filter(Boolean).join(" ")).join(" · ") };
    }
    return kind === "walk" ? { where: "From walk", info: "" } : null;
  };
  const selected = place.startsWith("walk:") || place === AUDIT_PLACE ? null : describe(place);
  const current = flags.find((f) => f.place === place);
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const { prev, next } = bayNeighbors(spot.aisles.label, aisleSpots ?? [], spot.id, spot.aisles.walkthrough_after);
  // Bay 001 is at the front: facing an even (left side) bay it is on your left, otherwise on your right.
  const front = spot.aisles.layout !== "one_run" && spot.num % 2 === 0 ? "left" : "right";

  return (
    <main className="page">
      <header className="band">
        <div className="flex justify-between gap-3">
          <Back href={`/aisles/${spot.aisles.id}`} label={`Aisle ${spot.aisles.label} map`} />
          <Back href="/map" label="Department map" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-x-4">
            <h1>{code}</h1>
            <BayLinks prev={prev} next={next} />
          </div>
          <p className="muted">Tap a shelf spot, clip strip or wing stack.</p>
        </div>
        <BackToWalk aisleId={spot.aisles.id} />
      </header>
      <Notice error={error} />
      {fixtureConflicts(strips, stacks).map((w) => (
        <p key={w} role="alert" className="rounded-lg border-2 border-danger bg-danger-soft px-3 py-2 font-semibold text-danger">
          ⚠ {w}. Open one to move or remove it.
        </p>
      ))}
      <BayDiagram spot={spot} strips={strips} stacks={stacks} types={types} flags={flags} mappedColor={mappedColor} selected={place} front={front} />

      {selected && (
        <form id="edit" key={`${place}:${current?.id}`} action={saveFlag} className="card scroll-mt-2 !border-2 !border-ink">
          <h2>{selected.where}</h2>
          {selected.info && <p className="muted">{selected.info}</p>}
          {/^(strip|stack):/.test(place) && <Link href={`/fixtures/${place.replace(":", "/")}`} className="btn-light">Edit details or remove</Link>}
          <input type="hidden" name="spot" value={spot.id} />
          <input type="hidden" name="place" value={place} />
          <input type="hidden" name="id" value={current?.id ?? ""} />
          <div className="grid grid-cols-2 gap-1">
            {issuesFor(place).map((issue) => (
              <label key={issue} className="chip pick text-center">
                <input type="checkbox" name="issue" value={issue} defaultChecked={current?.issues.map(issueName).includes(issue)} />{issue}
              </label>
            ))}
          </div>
          <label className="field">SKU<input className="input" name="sku" inputMode="numeric" defaultValue={formatSku(current?.sku ?? "")} /></label>
          <label className="field">Note<textarea className="input py-2" name="note" rows={2} maxLength={1000} defaultValue={current?.note} /></label>
          <SubmitButton className="btn">Save flag</SubmitButton>
          {current && <SubmitButton className="btn-light" formAction={fixFlag}>Fixed</SubmitButton>}
        </form>
      )}

      {flags.length > 0 && (
        <section className="card">
          <h2>Still open here</h2>
          {flags.map((f) => (
            <div key={f.id} className="flex flex-col gap-1 border-t border-line pt-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <strong>{describe(f.place)?.where ?? "Removed item"}</strong>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Tags tags={[carriedAt(f.created_at), ...new Set(f.issues.map(issueName))].filter((t) => t !== undefined)} />
                    {f.note && <span className="muted">{f.note}</span>}
                  </span>
                </div>
                {!f.place.startsWith("walk:") && describe(f.place) && (
                  <EditIcon href={`/bays/${spot.id}?place=${encodeURIComponent(f.place)}#edit`}
                    label={`Edit ${describe(f.place)!.where}`} />
                )}
              </div>
              <form action={finishItem} className="grid grid-cols-2 gap-1">
                <input type="hidden" name="id" value={f.id} />
                <input type="hidden" name="back" value={`/bays/${spot.id}`} />
                <SubmitButton name="by" value="associate" className="chip">Associate did it</SubmitButton>
                <SubmitButton name="by" value="me" className="chip">I did it</SubmitButton>
                <RemoveItem />
              </form>
            </div>
          ))}
        </section>
      )}
      <DoneList done={done} back={`/bays/${spot.id}`} />
      <Link href={`/bays/${spot.id}/setup`} className="btn-light">Set up shelves, clip strips and wing stack</Link>
    </main>
  );
}
