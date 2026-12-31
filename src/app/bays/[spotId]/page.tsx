import { SubmitButton } from "@/components/SubmitButton";
import { ItemCard } from "@/components/ItemCard";
import { serverNow } from "@/lib/dates";
import { Link } from "@/components/Link";
import { Back } from "@/components/Back";
import { BackToWalk } from "@/components/BackToWalk";
import { BayLinks } from "@/components/BayLinks";
import { aisleName, DESK_SIDES, DESK_SPOTS, DESK_STACKS, inLine, isDesk } from "@/lib/desk";
import { StackMark } from "@/components/Marks";
import { bayNeighbors } from "@/lib/bay-neighbors";
import { DoneList } from "@/components/DoneList";
import { WhileOpen } from "@/components/WhileOpen";
import { BaySpots } from "@/components/BaySpots";
import { Tags } from "@/components/Tags";
import { Notice } from "@/components/Notice";
import { loadBay } from "@/lib/bay-data";
import { FLAG_COLUMNS, fixtureConflicts, stripLabel, stripSkus, type Flag, type StackSku } from "@/lib/fixtures";
import { issueName } from "@/lib/tags";
import { issuesFor, levelName, zoneName } from "@/lib/issues";
import { AUDIT_PLACE, carriedAt, loadDoneItems, stockOf, stockText } from "@/lib/open-items";
import { flagSkus, formatSku, skuText } from "@/lib/sku";
import { FlagSkus } from "@/components/FlagSkus";
import { StockFields } from "@/components/StockFields";
import { spotCode } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { fixFlag, saveFlag } from "../actions";

export default async function BayView({ params, searchParams }: PageProps<"/bays/[spotId]">) {
  const { spotId } = await params;
  const supabase = await pageUser();
  const [{ spot, strips, stacks, types, aisleSpots }, { data, error: loadError }, done] = await Promise.all([
    loadBay(supabase, spotId),
    supabase.from("flags").select(FLAG_COLUMNS)
      .eq("spot_id", spotId).neq("place", AUDIT_PLACE).is("fixed_at", null).order("created_at"),
    loadDoneItems(supabase, { spot: spotId }),
  ]);
  if (loadError) throw new Error(loadError.message);
  const flags = (data ?? []) as Flag[];
  const loaded = serverNow();
  const { place: raw, error, saved, edit } = await searchParams;
  const place = typeof raw === "string" ? raw : "";

  const desk = isDesk(spot.aisles);
  const stands = desk && spot.num === DESK_STACKS;

  const products = (list: StackSku[]) => list.map((k) => [k.description, formatSku(k.sku)].filter(Boolean).join(" ")).join(" · ");
  const describe = (p: string): { where: string; info: string } | null => {
    const [kind, a, b] = p.split(":");
    if (kind === "shelf" && zoneName(a, b)) return { where: `${levelName(a)}, ${zoneName(a, b)}`, info: "" };
    if (kind === "strip") {
      const s = strips.find((x) => x.id === a);
      return s ? { where: `Clip strip ${stripLabel(s)}, ${s.post} post`, info: products(stripSkus(s)) } : null;
    }
    const stack = kind === "stack" ? stacks.find((x) => x.id === a) : undefined;
    if (stack) {
      return { where: desk ? `${stack.stand === "stack_out" ? "Stack-out" : "Wing stack"}, ${DESK_SIDES[stack.side].toLowerCase()}` : "Wing stack", info: products(stack.wing_stack_skus) };
    }
    return kind === "walk" ? { where: "From walk", info: "" } : null;
  };
  const selected = place.startsWith("walk:") || place === AUDIT_PLACE ? null : describe(place);
  const current = flags.find((f) => f.place === place);
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const { prev, next } = bayNeighbors(spot.aisles.label, aisleSpots, spot.id, spot.aisles.walkthrough_after);
  // Bay 001 is at the front: facing an even (left side) bay it is on your left, otherwise on your right.
  const front = spot.aisles.layout !== "one_run" && spot.num % 2 === 0 ? "left" : "right";

  // Clip strips and wing stacks are flagged one at a time. Shelf spots have their own form.
  const fixtureForm = (item: Flag | undefined) => selected && (
        <form id="edit" key={`${place}:${item?.id}`} action={saveFlag} className="card scroll-mt-2 !border-2 !border-ink">
          <h2>{selected.where}</h2>
          {selected.info && <p className="muted">{selected.info}</p>}
          <Link href={`/fixtures/${place.replace(":", "/")}`} className="btn-light">Edit details or remove</Link>
          <input type="hidden" name="spot" value={spot.id} />
          <input type="hidden" name="place" value={place} />
          <input type="hidden" name="id" value={item?.id ?? ""} />
          <div className="grid grid-cols-2 gap-1">
            {[...new Set([...issuesFor(place), ...(item?.issues ?? []).map(issueName)])].map((issue) => (
              <label key={issue} className="chip pick text-center">
                <input type="checkbox" name="issue" value={issue} defaultChecked={item?.issues.map(issueName).includes(issue)} />{issue}
              </label>
            ))}
          </div>
          <FlagSkus initial={flagSkus(item ?? {})} />
          <label className="field">Note<textarea className="input py-2" name="note" rows={2} maxLength={1000} defaultValue={item?.note} /></label>
          <StockFields whenTicked stock={item && stockOf(item)} />
          <SubmitButton className="btn">Save flag</SubmitButton>
          {item && <SubmitButton className="btn-light" formAction={fixFlag}>Fixed</SubmitButton>}
        </form>
  );
  // Deleting or finishing its item from the list empties the form, and Undo fills it again.
  const editor = selected && /^(strip|stack):/.test(place)
    ? <WhileOpen id={current?.id} loaded={loaded} gone={fixtureForm(undefined)}>{fixtureForm(current)}</WhileOpen>
    : null;

  return (
    <main className="page">
      <header className="band">
        <div className="flex justify-between gap-3">
          <Back href={`/aisles/${spot.aisles.id}`} label={`${aisleName(spot.aisles.label)} map`} />
          <Back href="/map" label="Department map" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-x-4">
            <h1>{code}</h1>
            <BayLinks prev={prev} next={next} />
          </div>
          <p className="muted">{desk ? DESK_SPOTS[spot.num]?.where : "Tap one or more shelf spots, or a clip strip or wing stack."}</p>
        </div>
        <BackToWalk aisleId={spot.aisles.id} />
      </header>
      <Notice error={error} />
      {!desk && fixtureConflicts(strips, stacks).map((w) => (
        <p key={w} role="alert" className="rounded-lg border-2 border-danger bg-danger-soft px-3 py-2 font-semibold text-danger">
          ⚠ {w}. Open one to move or remove it.
        </p>
      ))}
      {stands ? (
        <section className="card !gap-4">
          {stacks.length === 0 && <p className="muted">Nothing is set up here yet. Add the stack-outs and wing stacks below.</p>}
          {(["left", "right"] as const).map((side) => {
            const line = inLine(stacks).filter((s) => s.side === side);
            return line.length > 0 && (
              <div key={side} className="flex flex-col gap-2">
                <h2>{DESK_SIDES[side]}</h2>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {line.map((s) => {
                    const at = `stack:${s.id}`;
                    const tile = (flagged: boolean) => (
                      <Link scroll={false} href={`/bays/${spot.id}?place=${encodeURIComponent(at)}`} aria-current={place === at ? "true" : undefined}
                        className={`flex min-h-16 items-center gap-2.5 rounded-lg border-[1.5px] px-2.5 py-2 font-semibold leading-tight ${flagged ? "border-amber bg-amber-soft" : "border-edge bg-white"} ${place === at ? "outline outline-[3px] outline-offset-2 outline-ink" : ""}`}>
                        <StackMark type={types.find((t) => t.id === s.type_id)} code={s.map_code} department="" out={s.stand === "stack_out"} size={34} />
                        <span className="min-w-0 break-words">{products(s.wing_stack_skus) || "Details needed"}</span>
                      </Link>
                    );
                    const flag = flags.find((f) => f.place === at);
                    return <WhileOpen key={s.id} id={flag?.id} loaded={loaded} gone={tile(false)}>{tile(!!flag)}</WhileOpen>;
                  })}
                </div>
              </div>
            );
          })}
        </section>
      ) : null}
      {stands ? editor : (
        <BaySpots key={`${spot.id}:${place}:${saved ?? ""}:${edit ?? ""}`} spot={spot} strips={strips} stacks={stacks} types={types} flags={flags} loaded={loaded} place={place} front={front}>
          {editor}
        </BaySpots>
      )}
      {DESK_SPOTS[spot.num]?.shelves && desk && <p className="muted">{DESK_SPOTS[spot.num].shelves}</p>}

      {flags.length > 0 && (
        <section className="card">
          <h2>Still open here</h2>
          {flags.map((f) => (
            <ItemCard key={f.id} tags={f.issues.map(issueName)} post={/^(strip|stack):|^walk:(clip_strips|wing_stacks)$/.test(f.place)} id={f.id} stock={stockOf(f)} loaded={loaded} label={describe(f.place)?.where ?? "Removed item"}
              edit={!f.place.startsWith("walk:") && describe(f.place) ? `/bays/${spot.id}?place=${encodeURIComponent(f.place)}&edit=${encodeURIComponent(String(loaded))}#edit` : undefined}>
              <strong>{describe(f.place)?.where ?? "Removed item"}</strong>
              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                <Tags tags={[carriedAt(f.open_since ?? f.created_at), ...new Set(f.issues.map(issueName))].filter((t) => t !== undefined)} />
              </span>
              {[...flagSkus(f).map(skuText), f.note, stockText(f)].some(Boolean) && <p className="mt-1.5 break-words leading-snug">{[...flagSkus(f).map(skuText), f.note, stockText(f)].filter(Boolean).join(" · ")}</p>}
            </ItemCard>
          ))}
        </section>
      )}
      <DoneList done={done} back={`/bays/${spot.id}`} />
      <Link href={`/bays/${spot.id}/setup`} className="btn-light">{stands ? "Set up wing stacks and stack-outs" : desk ? "Set up shelves" : "Set up shelves, clip strips and wing stacks"}</Link>
    </main>
  );
}
