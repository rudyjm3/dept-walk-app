import { Link } from "@/components/Link";
import { notFound } from "next/navigation";
import { AisleMap } from "@/components/AisleMap";
import { BayLinks } from "@/components/BayLinks";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { CarriedCount } from "@/components/CarriedCount";
import { DoneList } from "@/components/DoneList";
import { PaintDesk } from "@/components/PaintDesk";
import { serverNow } from "@/lib/dates";
import { aisleName, isDesk } from "@/lib/desk";
import { aisleNeighbors } from "@/lib/aisle-neighbors";
import { aisleFeet } from "@/lib/dept-map";
import { addCapNumbers } from "@/lib/cap-numbers";
import { SHAPE_COLUMNS, shareWalkthroughs } from "@/lib/layout";
import { loadWalkthroughs } from "@/lib/walkthroughs";
import { QuickEdit } from "@/components/QuickEdit";
import { FilteredOpenList } from "@/components/FilteredOpenList";
import { STACK_COLUMNS, STRIP_COLUMNS, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { AUDIT_PLACE, loadDoneItems, loadOpenItems } from "@/lib/open-items";
import type { MapFlag } from "@/lib/spot-tone";
import { sortSpots, type Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

export default async function MapPage({ params, searchParams }: PageProps<"/aisles/[id]">) {
  const { id } = await params;
  const supabase = await pageUser();
  const [{ data: aisle }, { data: spotRows, error }, types, items, done] = await Promise.all([
    supabase.from("aisles")
      .select(`id, department_id, label, ${SHAPE_COLUMNS}`).eq("id", id).eq("active", true).maybeSingle(),
    supabase.from("spots")
      .select("id, kind, num, overhead_shelves, selling_shelves, other_department").eq("aisle_id", id).eq("active", true),
    supabase.from("wing_stack_types").select("id, name, color"),
    loadOpenItems(supabase, { aisle: id }),
    loadDoneItems(supabase, { aisle: id }),
  ]);
  if (!aisle) notFound();
  if (error) throw new Error(error.message);
  const spots = sortSpots((spotRows ?? []) as Spot[]);
  // The left side of an aisle is the next rack over, so its end caps belong to the next aisle.
  const nextLabel = /^\d+$/.test(aisle.label) ? String(Number(aisle.label) + 1) : null;
  const [all, next] = await Promise.all([
    loadWalkthroughs(supabase, aisle.department_id),
    nextLabel && aisle.layout === "odd_even"
      ? supabase.from("aisles").select("label, spots(id, kind, num, overhead_shelves, selling_shelves, active, other_department)")
          .eq("department_id", aisle.department_id).eq("label", nextLabel).eq("active", true).maybeSingle().then((r) => r.data)
      : null,
  ]);
  const nextCaps = next
    ? (next.spots as (Spot & { active: boolean })[]).filter((s) => s.kind === "end_cap" && s.active)
    : [];

  await addCapNumbers(supabase, [...spots, ...nextCaps]);
  // The next rack's end caps are drawn here too, so their clip strips and wing stacks are needed.
  const ids = [...spots, ...nextCaps].map((s) => s.id);
  const [strips, stacks, flags] = await Promise.all([
    supabase.from("clip_strips").select(STRIP_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
    supabase.from("wing_stacks").select(STACK_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
    supabase.from("flags").select("spot_id, place, issues").in("spot_id", ids).neq("place", AUDIT_PLACE).is("fixed_at", null),
  ]);
  const failed = strips.error ?? stacks.error ?? types.error ?? flags.error;
  if (failed) throw new Error(failed.message);
  const wingTypes = (types.data ?? []) as WingType[];
  // Back to back racks: the odd side backs onto the aisle one lower, the even side onto the next one up.
  const backs = (step: number) => aisle.layout === "odd_even" && /^\d+$/.test(aisle.label)
    ? all.find((a) => a.label === String(Number(aisle.label) + step))?.label : undefined;
  const desk = isDesk(aisle);
  const { error: problem, edit } = await searchParams;

  return (
    <main className="page page-wide">
      <header className="band">
        <Back />
        <div>
          <div className="flex flex-wrap items-center gap-x-4">
            <h1>{aisleName(aisle.label)} map</h1>
            <BayLinks {...aisleNeighbors(all, aisle.id)} base="/aisles" label="Neighbouring aisles" />
          </div>
          <p className="muted">{desk ? "Front of the store on the left. Tap a location, wing stack (WS) or stack-out (SO)." : "Tap a bay or cap. Circles are clip strips, squares are wing stacks."}</p>
        </div>
      </header>
      <Link href="/map" className="btn-light">Department map</Link>
      <div className="cols">
      {desk ? (
        <div className="card">
          <div className="relative mb-24 ml-24 mt-2 h-[460px] w-[calc(100%-6.5rem)] max-w-[300px]">
            <PaintDesk large spots={spots} stacks={(stacks.data ?? []) as Stack[]} types={wingTypes} flags={(flags.data ?? []) as MapFlag[]} />
          </div>
        </div>
      ) : <AisleMap aisle={shareWalkthroughs(aisle, all)} spots={spots} strips={(strips.data ?? []) as Strip[]} stacks={(stacks.data ?? []) as Stack[]}
        feet={aisleFeet(all)} behind={{ odd: backs(-1), even: backs(1) }}
        nextRack={next ? { label: next.label as string, caps: nextCaps } : null}
        types={wingTypes} flags={(flags.data ?? []) as MapFlag[]} floor={all.some(isDesk) ? "Paint desk" : ""} />}
      <div className="flex min-w-0 flex-col gap-3">
      <Notice error={problem} />
      <section className="flex flex-col gap-2.5 pt-2">
        <h2>Open items: {items.length}</h2>
        <CarriedCount items={items} />
        {items.length ? <FilteredOpenList items={items} loaded={serverNow()} /> : <p className="muted">{desk ? "Nothing open at the paint desk." : "Nothing open in this aisle."}</p>}
      </section>
      <DoneList done={done} back={`/aisles/${aisle.id}`} />
      <Link href={`/walk/${aisle.id}`} className="btn">{desk ? "Walk the paint desk" : "Walk this aisle"}</Link>
      </div>
      </div>
      {typeof edit === "string" && <QuickEdit supabase={supabase} edit={edit} map={`/aisles/${aisle.id}`} />}
    </main>
  );
}
