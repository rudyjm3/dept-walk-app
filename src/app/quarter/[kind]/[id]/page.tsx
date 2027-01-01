import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { CapSkus } from "@/components/CapSkus";
import { FixtureForm } from "@/components/FixtureForm";
import { Link } from "@/components/Link";
import { Notice } from "@/components/Notice";
import { SubmitButton } from "@/components/SubmitButton";
import { loadBay, loadPlaces } from "@/lib/bay-data";
import { today } from "@/lib/dates";
import { fiscalMonth } from "@/lib/fiscal";
import { reviewQuarter } from "@/lib/quarter";
import { spotCode } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { noChange, saveCap } from "../../actions";

/** One quarterly mapped item: what has changed this quarter, or that nothing has. */
export default async function QuarterItem({ params, searchParams }: PageProps<"/quarter/[kind]/[id]">) {
  const { kind, id } = await params;
  if (kind !== "strip" && kind !== "stack" && kind !== "cap") notFound();
  const supabase = await pageUser();
  const table = { strip: "clip_strips", stack: "wing_stacks", cap: "spots" }[kind];
  const { data: row } = await supabase.from(table).select(kind === "cap" ? "id" : "spot_id").eq("id", id).eq("active", true).maybeSingle();
  if (!row) notFound();
  const spotId = kind === "cap" ? id : (row as unknown as { spot_id: string }).spot_id;
  const { spot, strips, stacks, types } = await loadBay(supabase, spotId);
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const quarter = reviewQuarter(today()).start;
  const { error } = await searchParams;

  const unchanged = (
    <form action={noChange} className="grid">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="quarter" value={quarter} />
      <SubmitButton className="btn-light">No change</SubmitButton>
    </form>
  );

  let body;
  if (kind === "cap") {
    if (spot.kind !== "end_cap") notFound();
    const { data: cap, error: missing } = await supabase.from("spots").select("quarterly, cap_skus").eq("id", id).single();
    const { data: numbered } = await supabase.from("spots").select("cap_number").eq("id", id).maybeSingle();
    body = missing ? <p className="card">This needs a database update that has not been applied yet.</p> : (
      <>
        <form action={saveCap} className="card">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="quarter" value={quarter} />
          <label className="chip pick !justify-start gap-2 !px-3"><input type="checkbox" name="quarterly" defaultChecked />Quarterly mapped (CMAP)</label>
          {numbered && (
            <label className="field"><span>EC number<span className="font-medium text-muted"> from the Q{fiscalMonth(quarter).quarter} map, if it has one</span></span>
              <input className="input" type="number" name="code" min={1} max={999} defaultValue={numbered.cap_number ?? ""} /></label>
          )}
          <CapSkus initial={cap.cap_skus as { sku: string; description: string }[]} />
          <SubmitButton className="btn">Save and mark reviewed</SubmitButton>
        </form>
        {cap.quarterly && unchanged}
      </>
    );
  } else {
    const strip = kind === "strip" ? strips.find((s) => s.id === id) : undefined;
    const stack = kind === "stack" ? stacks.find((s) => s.id === id) : undefined;
    const places = await loadPlaces(supabase, spot.aisles.department_id, spot.id);
    body = (
      <>
        {unchanged}
        {strip ? <FixtureForm key={JSON.stringify(strip)} kind="strip" it={strip} types={types} places={places} spot={spot.id} side={strip.post} back="/quarter" quarter={quarter} after="/quarter" />
          : stack ? <FixtureForm key={JSON.stringify(stack)} kind="stack" it={stack} types={types} places={places} spot={spot.id} side={stack.side} back="/quarter" quarter={quarter} after="/quarter" />
            : notFound()}
      </>
    );
  }

  return (
    <main className="page">
      <header className="band">
        <Back href="/quarter" label="Quarterly list" />
        <h1>{kind === "cap" ? "End cap" : kind === "strip" ? "Clip strip" : "Wing stack"} at {code}</h1>
      </header>
      <Notice error={error} />
      {body}
      <Link href={`/bays/${spot.id}`} className="btn-light">Open {code}</Link>
    </main>
  );
}
