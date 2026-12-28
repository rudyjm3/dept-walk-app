import { Link } from "@/components/Link";
import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { FlagSkus } from "@/components/FlagSkus";
import { ItemCard } from "@/components/ItemCard";
import { Tags } from "@/components/Tags";
import { serverNow } from "@/lib/dates";
import { issueName } from "@/lib/tags";
import { StackForm, StripForm } from "@/components/FixtureForms";
import { StackMark, StripMark } from "@/components/Marks";
import { Notice } from "@/components/Notice";
import { MoveFixture } from "@/components/MoveFixture";
import { SubmitButton } from "@/components/SubmitButton";
import { loadBay } from "@/lib/bay-data";
import { FLAG_COLUMNS, stripLabel, type Flag } from "@/lib/fixtures";
import { issuesFor } from "@/lib/issues";
import { flagSkus } from "@/lib/sku";
import { sortAisles, sortSpots, spotCode, type Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { removeFixture, saveFlag } from "@/app/bays/actions";

/** One clip strip or wing stack: its details, flagging a problem with it, and removing it. */
export default async function FixturePage({ params, searchParams }: PageProps<"/fixtures/[kind]/[id]">) {
  const { kind, id } = await params;
  if (kind !== "strip" && kind !== "stack") notFound();
  const supabase = await pageUser();
  const { data: row } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks").select("spot_id").eq("id", id).eq("active", true).maybeSingle();
  if (!row) notFound();
  const place = `${kind}:${id}`;
  const [{ spot, strips, stacks, types, mappedColor }, { data, error: loadError }] = await Promise.all([
    loadBay(supabase, row.spot_id),
    supabase.from("flags").select(FLAG_COLUMNS).eq("spot_id", row.spot_id).eq("place", place).is("fixed_at", null),
  ]);
  const strip = kind === "strip" ? strips.find((s) => s.id === id) : undefined;
  const stack = kind === "stack" ? stacks.find((s) => s.id === id) : undefined;
  if (!strip && !stack) notFound();

  if (loadError) throw new Error(loadError.message);
  const current = ((data ?? []) as Flag[])[0];
  const { data: aisleRows } = await supabase.from("aisles").select("id, label, spots(id, kind, num, active, other_department)")
    .eq("department_id", spot.aisles.department_id).eq("active", true);
  const aisles = sortAisles((aisleRows ?? []) as { id: string; label: string; spots: (Spot & { active: boolean })[] }[]).map((a) => ({
    id: a.id, label: a.label,
    spots: sortSpots(a.spots.filter((s) => s.active && !s.other_department && (s.kind === "bay" || s.kind === "end_cap")))
      .map((s) => ({ id: s.id, code: spotCode(a.label, s.kind, s.num) })),
  })).filter((a) => a.spots.length);
  const { error } = await searchParams;
  const here = `/fixtures/${kind}/${id}`;
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const title = strip ? `Clip strip ${stripLabel(strip)}` : `Wing stack${stack?.map_code ? ` WS-${stack.map_code}` : ""}`;

  return (
    <main className="page">
      <header className="band">
        <div className="flex flex-wrap justify-between gap-3">
          <Back href={`/bays/${spot.id}`} label={`Bay ${code}`} />
          <Back href={`/aisles/${spot.aisles.id}`} label={`Aisle ${spot.aisles.label} map`} />
          <Back href="/map" label="Department map" />
        </div>
        <div className="flex items-center gap-3">
          {strip ? <StripMark strip={strip} color={mappedColor} size={48} flagged={!!current} />
            : <StackMark type={types.find((t) => t.id === stack?.type_id)} code={stack?.map_code ?? null} department="" size={48} flagged={!!current} />}
          <div>
            <h1>{title}</h1>
            <p className="muted">{code}{strip ? `, ${strip.post} post` : stack ? `, ${stack.side} side` : ""}</p>
          </div>
        </div>
      </header>
      <Notice error={error} />

      {current && (
        <section className="card !gap-0">
          <ItemCard id={current.id} loaded={serverNow()} label={title}>
            <strong>Open problem</strong>
            <span className="mt-1 flex flex-wrap gap-1.5"><Tags tags={current.issues.map(issueName)} /></span>
            {current.note && <p className="mt-1.5 break-words leading-snug">{current.note}</p>}
          </ItemCard>
        </section>
      )}

      <form key={current?.id ?? "new"} action={saveFlag} className="card">
        <h2>{current ? "Change the problem" : "Flag a problem"}</h2>
        <input type="hidden" name="spot" value={spot.id} />
        <input type="hidden" name="place" value={place} />
        <input type="hidden" name="id" value={current?.id ?? ""} />
        <input type="hidden" name="back" value={here} />
        <div className="grid grid-cols-2 gap-1">
          {[...new Set([...issuesFor(place), ...(current?.issues ?? []).map(issueName)])].map((issue) => (
            <label key={issue} className="chip pick text-center">
              <input type="checkbox" name="issue" value={issue} defaultChecked={current?.issues.includes(issue)} />{issue}
            </label>
          ))}
        </div>
        <p className="muted">Only add a SKU if it is different from the item.</p>
        <FlagSkus initial={flagSkus(current ?? {})} />
        <label className="field">Note<textarea className="input py-2" name="note" rows={2} maxLength={1000} defaultValue={current?.note} /></label>
        <SubmitButton className="btn">Save flag</SubmitButton>
      </form>

      <section className="card">
        <h2>Details</h2>
        {strip ? <StripForm strip={strip} spot={spot.id} back={here} /> : <StackForm stack={stack} types={types} spot={spot.id} back={here} />}
      </section>

      <MoveFixture kind={kind} id={id} aisles={aisles} here={spot.id} side={strip?.post ?? stack?.side ?? "left"} />

      <form action={removeFixture} className="card">
        <input type="hidden" name="spot" value={spot.id} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="back" value={`/bays/${spot.id}`} />
        <SubmitButton busy="Removing…" confirm={`Remove this ${strip ? "clip strip" : "wing stack"} from ${code}?`} className="btn-light w-full">
          Remove from this bay
        </SubmitButton>
      </form>
      <Link href={`/bays/${spot.id}/setup`} className="btn-light">Set up the whole bay</Link>
    </main>
  );
}
