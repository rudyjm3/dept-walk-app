import { SubmitButton } from "@/components/SubmitButton";
import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { DESK_SPOTS, isDesk } from "@/lib/desk";
import { shareWalkthroughs, type AisleShape } from "@/lib/layout";
import { loadWalkthroughs } from "@/lib/walkthroughs";
import { sortSpots, spotCode, type Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { AisleSides } from "@/components/AisleSides";
import { Link } from "@/components/Link";
import { BulkSetup } from "@/components/BulkSetup";
import { deleteAisle, saveAisle, saveShelves, setAisleActive } from "../../actions";

const SIDE_CAPS = ["front right", "front left", "far right", "far left"];

export default async function EditAisle({ params, searchParams }: PageProps<"/setup/aisles/[id]">) {
  const { id } = await params;
  const supabase = await pageUser();
  const { data: aisle } = await supabase.from("aisles").select("*").eq("id", id).maybeSingle();
  if (!aisle) notFound();
  const { data } = await supabase.from("spots").select("id, kind, num, overhead_shelves, selling_shelves, other_department").eq("aisle_id", id).eq("active", true);
  const spots = sortSpots((data ?? []) as Spot[]);
  const bayIds = spots.filter((s) => s.kind === "bay").map((s) => s.id);
  const [strips, stacks] = await Promise.all([
    supabase.from("clip_strips").select("spot_id, sku").in("spot_id", bayIds).eq("active", true),
    supabase.from("wing_stacks").select("spot_id, type_id, wing_stack_skus(sku)").in("spot_id", bayIds).eq("active", true),
  ]);
  const bays = spots.filter((s) => s.kind === "bay").map((s) => {
    const mine = (strips.data ?? []).filter((c) => c.spot_id === s.id);
    const stack = (stacks.data ?? []).find((w) => w.spot_id === s.id);
    return {
      id: s.id, num: s.num, overhead: s.overhead_shelves, selling: s.selling_shelves, other: s.other_department ?? "",
      strip: mine.length > 0, stripDone: mine.every((c) => c.sku !== ""),
      stack: !!stack, stackDone: !!stack && !!stack.type_id && (stack.wing_stack_skus as unknown[]).length > 0,
    };
  });
  const has = (kind: string, num: number) => spots.some((s) => s.kind === kind && s.num === num);
  const { error } = await searchParams;
  // Walk-throughs of the aisles backing onto this one run through it too.
  const shared = shareWalkthroughs(aisle, await loadWalkthroughs(supabase, aisle.department_id)).shared;
  const through = (["odd", "even"] as const).flatMap((side) =>
    (shared?.[side] ?? []).map((n: number) => ({ side, after: side === "odd" ? n * 2 - 1 : n * 2 })));

  const desk = isDesk(aisle as AisleShape);
  const thing = desk ? "paint desk" : "aisle";
  const ending = (
    <>
      <form action={setAisleActive}>
        <input type="hidden" name="id" value={aisle.id} />
        <input type="hidden" name="active" value={String(!aisle.active)} />
        <SubmitButton className="btn-light w-full">{aisle.active ? `Deactivate ${thing}` : `Reactivate ${thing}`}</SubmitButton>
      </form>
      <form action={deleteAisle}>
        <input type="hidden" name="id" value={aisle.id} />
        <SubmitButton busy="Deleting…" confirm={`Delete ${desk ? "the paint desk" : `Aisle ${aisle.label}`}?`} className="btn-light w-full">Delete {thing}</SubmitButton>
      </form>
    </>
  );
  if (desk) return (
    <main className="page">
      <header className="band">
        <Back href="/setup/aisles" label="Aisles" />
        <div>
          <h1>Paint desk</h1>
          <p className="muted">Its shape is part of the map. Set up what is at each location here.</p>
        </div>
      </header>
      <Notice error={error} />
      {spots.map((s) => (
        <Link key={s.id} href={`/bays/${s.id}/setup`} className="card">
          <strong>{spotCode(aisle.label, s.kind, s.num)}, {DESK_SPOTS[s.num]?.name.toLowerCase()}</strong>
          <span className="muted">{DESK_SPOTS[s.num]?.where}</span>
        </Link>
      ))}
      {ending}
    </main>
  );

  return (
    <main className="page">
      <header className="band">
        <Back href="/setup/aisles" label="Aisles" />
        <h1>Aisle {aisle.label}</h1>
      </header>
      <Notice error={error} />

      {/* The key resets the fields to the saved values after each save. */}
      <form key={JSON.stringify([aisle, spots.map((s) => s.id)])} action={saveAisle} className="card">
        <input type="hidden" name="id" value={aisle.id} />
        <input type="hidden" name="department" value={aisle.department_id} />
        <label className="field">Aisle number<input className="input" name="label" defaultValue={aisle.label} required /></label>
        <label className="field">Note<input className="input" name="note" defaultValue={aisle.note} /></label>
        <AisleSides aisle={aisle as AisleShape} />
        <fieldset>
          <legend className="muted mb-1">End caps (more than 2 means a walk-through)</legend>
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((n) => (
              <label key={n} className="chip pick"><input type="checkbox" name="end_cap" value={n} defaultChecked={has("end_cap", n)} />EC{n}</label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="muted mb-1">Side caps</legend>
          <div className="grid grid-cols-2 gap-1">
            {SIDE_CAPS.map((where, i) => (
              <label key={where} className="chip pick"><input type="checkbox" name="side_cap" value={i + 1} defaultChecked={has("side_cap", i + 1)} />SC{i + 1} · {where}</label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <label className="field">Walk-through cuts
            <select className="input" name="walk_side" defaultValue={aisle.walkthrough_side ?? ""}>
              <option value="">No walk-through</option>
              <option value="odd">Odd side only</option>
              <option value="even">Even side only</option>
              <option value="both">Both sides</option>
            </select>
          </label>
          <label className="field">After bay
            <select className="input" name="walk_after" defaultValue={aisle.walkthrough_after ?? ""}>
              <option value="">Select</option>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{String(n).padStart(3, "0")}</option>)}
            </select>
          </label>
        </div>
        {through.map((t) => (
          <p key={t.side} className="muted">From the next aisle: a walk-through also cuts the {t.side} side after bay {String(t.after).padStart(3, "0")}.</p>
        ))}
        <label className="chip pick"><input type="checkbox" name="clip" defaultChecked={aisle.has_clip_strips} />Has clip strips</label>
        <SubmitButton className="btn">Save aisle</SubmitButton>
      </form>

      {bays.length > 0 && <BulkSetup key={JSON.stringify(bays)} aisle={aisle.id} bays={bays} clipStrips={aisle.has_clip_strips}
        caps={spots.filter((s) => s.kind !== "bay").map((s) => ({ id: s.id, code: spotCode(aisle.label, s.kind, s.num), other: s.other_department ?? "" }))} />}

      <form key={JSON.stringify(spots)} action={saveShelves} className="card">
        <h2>Shelves</h2>
        <p className="muted">0 overhead shelves means no usable overhead, so overhead checks skip that spot.</p>
        <input type="hidden" name="aisle" value={aisle.id} />
        <div className="grid grid-cols-[1fr_5rem_5rem] items-center gap-1">
          <span className="muted">Spot</span><span className="muted">Overhead</span><span className="muted">Selling</span>
          {spots.map((s) => {
            const code = spotCode(aisle.label, s.kind, s.num);
            return (
              <div key={s.id} className="contents">
                <span><input type="hidden" name="spot" value={s.id} />{code}</span>
                {s.kind === "side_cap" ? <span className="muted">none</span> : (
                  <input className="input" type="number" name={`oh_${s.id}`} min={0} max={6} defaultValue={s.overhead_shelves} aria-label={`${code} overhead shelves`} required />
                )}
                <input className="input" type="number" name={`sell_${s.id}`} min={0} max={12} defaultValue={s.selling_shelves} aria-label={`${code} selling shelves`} required />
              </div>
            );
          })}
        </div>
        <SubmitButton className="btn-light">Save shelves</SubmitButton>
      </form>

      {ending}
    </main>
  );
}
