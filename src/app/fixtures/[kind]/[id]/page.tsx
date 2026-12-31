import { Link } from "@/components/Link";
import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { FlagSkus } from "@/components/FlagSkus";
import { ItemCard } from "@/components/ItemCard";
import { Tags } from "@/components/Tags";
import { serverNow } from "@/lib/dates";
import { issueName } from "@/lib/tags";
import { aisleName, DESK_SIDES, isDesk } from "@/lib/desk";
import { FixtureForm } from "@/components/FixtureForm";
import { StackMark, StripMark } from "@/components/Marks";
import { Notice } from "@/components/Notice";
import { SubmitButton } from "@/components/SubmitButton";
import { loadBay, loadPlaces } from "@/lib/bay-data";
import { FLAG_COLUMNS, stripLabel, type Flag } from "@/lib/fixtures";
import { issuesFor } from "@/lib/issues";
import { flagSkus } from "@/lib/sku";
import { spotCode } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { saveFlag } from "@/app/bays/actions";
import { skuLine, stockText } from "@/lib/open-items";
import { skuStock, stockSkus } from "@/lib/stock-info";

/** One clip strip or wing stack: its details, flagging a problem with it, and removing it. */
export default async function FixturePage({ params, searchParams }: PageProps<"/fixtures/[kind]/[id]">) {
  const { kind, id } = await params;
  if (kind !== "strip" && kind !== "stack") notFound();
  const supabase = await pageUser();
  const { data: row } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks").select("spot_id").eq("id", id).eq("active", true).maybeSingle();
  if (!row) notFound();
  const place = `${kind}:${id}`;
  const [{ spot, strips, stacks, types }, { data, error: loadError }] = await Promise.all([
    loadBay(supabase, row.spot_id),
    supabase.from("flags").select(FLAG_COLUMNS).eq("spot_id", row.spot_id).eq("place", place).is("fixed_at", null),
  ]);
  const strip = kind === "strip" ? strips.find((s) => s.id === id) : undefined;
  const stack = kind === "stack" ? stacks.find((s) => s.id === id) : undefined;
  if (!strip && !stack) notFound();

  if (loadError) throw new Error(loadError.message);
  const current = ((data ?? []) as Flag[])[0];
  const places = await loadPlaces(supabase, spot.aisles.department_id, spot.id);
  const { error } = await searchParams;
  const here = `/fixtures/${kind}/${id}`;
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const desk = isDesk(spot.aisles);
  const title = strip ? `Clip strip ${stripLabel(strip)}` : `${stack?.stand === "stack_out" ? "Stack-out" : "Wing stack"}${stack?.map_code ? ` WS-${stack.map_code}` : ""}`;

  return (
    <main className="page">
      <header className="band">
        <div className="flex flex-wrap justify-between gap-3">
          <Back href={`/bays/${spot.id}`} label={desk ? code : `Bay ${code}`} />
          <Back href={`/aisles/${spot.aisles.id}`} label={`${aisleName(spot.aisles.label)} map`} />
          <Back href="/map" label="Department map" />
        </div>
        <div className="flex items-center gap-3">
          {strip ? <StripMark strip={strip} types={types} size={48} flagged={!!current} />
            : <StackMark type={types.find((t) => t.id === stack?.type_id)} code={stack?.map_code ?? null} department="" out={stack?.stand === "stack_out"} size={48} flagged={!!current} />}
          <div>
            <h1>{title}</h1>
            <p className="muted">{code}{strip ? `, ${strip.post} post` : stack ? `, ${desk ? DESK_SIDES[stack.side].toLowerCase() : `${stack.side} side`}` : ""}</p>
          </div>
        </div>
      </header>
      <Notice error={error} />

      {current && (
        <section className="card !gap-0">
          <ItemCard id={current.id} tags={current.issues.map(issueName)} post stock={current} loaded={serverNow()} label={title}>
            <strong>Open problem</strong>
            <span className="mt-1 flex flex-wrap gap-1.5"><Tags tags={current.issues.map(issueName)} /></span>
            {[...flagSkus(current).map(skuLine), current.note, stockText(current)].some(Boolean) && <p className="mt-1.5 break-words leading-snug">{[...flagSkus(current).map(skuLine), current.note, stockText(current)].filter(Boolean).join(" · ")}</p>}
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
        <FlagSkus initial={stockSkus(current ?? {})} whole={current && skuStock(current)} />
        <label className="field">Note<textarea className="input py-2" name="note" rows={2} maxLength={1000} defaultValue={current?.note} /></label>
        <SubmitButton className="btn">Save flag</SubmitButton>
      </form>

      {strip ? <FixtureForm key={JSON.stringify(strip)} kind="strip" it={strip} types={types} places={places} spot={spot.id} side={strip.post} back={`/bays/${spot.id}`} />
        : stack && <FixtureForm key={JSON.stringify(stack)} kind="stack" it={stack} types={types} places={places} spot={spot.id} side={stack.side} back={`/bays/${spot.id}`} />}
      <Link href={`/bays/${spot.id}/setup`} className="btn-light">{desk ? "Everything along the desk" : "Set up the whole bay"}</Link>
    </main>
  );
}
