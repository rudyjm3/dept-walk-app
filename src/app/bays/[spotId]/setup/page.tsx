import { SubmitButton } from "@/components/SubmitButton";
import Link from "next/link";
import { Back } from "@/components/Back";
import { StackMark, StripMark } from "@/components/Marks";
import { Notice } from "@/components/Notice";
import { loadBay } from "@/lib/bay-data";
import { formatSku } from "@/lib/sku";
import { spotCode } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";
import { addStrip, removeFixture, saveBayShelves, saveStack, updateStrip } from "../../actions";

export default async function BaySetup({ params, searchParams }: PageProps<"/bays/[spotId]/setup">) {
  const { spotId } = await params;
  const supabase = await requireUser();
  const { spot, strips, stack, types, mappedColor } = await loadBay(supabase, spotId);
  const { error } = await searchParams;
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const isBay = spot.kind === "bay";
  const taken = (post: string) => strips.some((s) => s.post === post);
  const posts = [
    ...(taken("left") ? [] : [{ value: "left", label: "Left (standard)" }]),
    ...(taken("right") ? [] : [{ value: "right", label: "Right" }]),
  ];
  // One blank row is always offered, so SKUs are added one save at a time.
  const rows = [...(stack?.wing_stack_skus ?? []), { sku: "", description: "", other_department: "" }];
  if (!stack) rows.push({ sku: "", description: "", other_department: "" });

  return (
    <main className="page">
      <Back href={`/bays/${spot.id}`} label={code} />
      <h1>Set up {code}</h1>
      <Notice error={error} />

      <form key={`${spot.overhead_shelves}:${spot.selling_shelves}`} action={saveBayShelves} className="card">
        <h2>Shelves</h2>
        <input type="hidden" name="spot" value={spot.id} />
        <div className="grid grid-cols-2 gap-2">
          {spot.kind !== "side_cap" && (
            <label className="field">Overhead<input className="input" type="number" name="overhead" min={0} max={6} defaultValue={spot.overhead_shelves} required /></label>
          )}
          <label className="field">Selling<input className="input" type="number" name="selling" min={0} max={12} defaultValue={spot.selling_shelves} required /></label>
        </div>
        <SubmitButton className="btn-light">Save shelves</SubmitButton>
      </form>

      {spot.aisles.has_clip_strips && (
        <section className="card">
          <h2>Clip strips</h2>
          {strips.map((s) => (
            <div key={s.id} className="flex flex-col gap-2 border-t border-[#d9ddd6] pt-2">
              <div className="flex items-center gap-3">
                <StripMark strip={s} color={mappedColor} size={36} />
                <span className="flex-1 font-semibold">{s.post === "left" ? "Left" : "Right"} post{!s.sku && <span className="muted"> · details needed</span>}</span>
              </div>
              <form key={JSON.stringify(s)} action={updateStrip} className="flex flex-col gap-2">
                <input type="hidden" name="spot" value={spot.id} />
                <input type="hidden" name="id" value={s.id} />
                <div className="grid grid-cols-2 gap-2">
                  <label className="field">Type<select className="input" name="kind" defaultValue={s.mapped ? "mapped" : "own"}><option value="own">Our choice</option><option value="mapped">CMAP (quarterly)</option></select></label>
                  <label className="field">CS number (mapped)<input className="input" type="number" name="cs_number" min={1} max={999} defaultValue={s.cs_number ?? ""} /></label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="field">SKU<input className="input" name="sku" inputMode="numeric" defaultValue={formatSku(s.sku)} /></label>
                  <label className="field">Other department<input className="input" name="department" inputMode="numeric" maxLength={6} defaultValue={s.other_department} /></label>
                </div>
                <label className="field">Item<input className="input" name="item" maxLength={120} defaultValue={s.item} /></label>
                <SubmitButton className="btn-light">Save clip strip</SubmitButton>
              </form>
              <form action={removeFixture}>
                <input type="hidden" name="spot" value={spot.id} />
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="kind" value="strip" />
                <SubmitButton busy="Removing…" confirm="Remove this clip strip?" className="btn-light w-full">Remove clip strip</SubmitButton>
              </form>
            </div>
          ))}
          {posts.length > 0 ? (
            <form key={strips.length} action={addStrip} className="flex flex-col gap-2 border-t border-[#d9ddd6] pt-2">
              <input type="hidden" name="spot" value={spot.id} />
              <div className="grid grid-cols-2 gap-2">
                <label className="field">Post<select className="input" name="post">{posts.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
                <label className="field">Type<select className="input" name="kind"><option value="own">Our choice</option><option value="mapped">CMAP (quarterly)</option></select></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="field">CS number (mapped)<input className="input" type="number" name="cs_number" min={1} max={999} /></label>
                <label className="field">Other department<input className="input" name="department" inputMode="numeric" maxLength={6} /></label>
              </div>
              <label className="field">SKU<input className="input" name="sku" inputMode="numeric" /></label>
              <label className="field">Item<input className="input" name="item" maxLength={120} /></label>
              <SubmitButton className="btn">Add clip strip</SubmitButton>
            </form>
          ) : <p className="muted">Both usable posts are taken.</p>}
        </section>
      )}

      {isBay && (types.length === 0 ? (
        <Link href="/setup/wing-types" className="card muted">Add wing stack types first →</Link>
      ) : (
        <section className="card">
          <h2>Wing stack</h2>
          <form key={JSON.stringify(stack ?? null)} action={saveStack} className="flex flex-col gap-2">
            <input type="hidden" name="spot" value={spot.id} />
            <div className="flex items-end gap-2">
              {stack && <StackMark type={types.find((t) => t.id === stack.type_id)} code={stack.map_code} department="" size={44} />}
              <label className="field flex-1">Type
                <select className="input" name="type" defaultValue={stack ? (stack.type_id ?? "") : types[0]?.id}>
                  {stack && !stack.type_id && <option value="">Not set yet</option>}
                  {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label className="field w-24">Map WS-<input className="input" type="number" name="code" min={1} max={999} defaultValue={stack?.map_code ?? ""} /></label>
            </div>
            <label className="field">Post
              <select className="input" name="side" defaultValue={stack?.side ?? "left"}>
                <option value="left">Left (standard)</option><option value="right">Right</option>
              </select>
            </label>
            <label className="field">Location in system
              <select className="input" name="location" defaultValue={stack?.location ?? "none"}>
                <option value="home">Home location</option><option value="secondary">Secondary location</option><option value="none">None yet</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="field">Start<input className="input" type="date" name="start" defaultValue={stack?.start_date ?? ""} /></label>
              <label className="field">End<input className="input" type="date" name="end" defaultValue={stack?.end_date ?? ""} /></label>
            </div>
            {rows.map((k, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_4rem] gap-1">
                <input className="input" name="sku" inputMode="numeric" placeholder="SKU" aria-label={`SKU ${i + 1}`} defaultValue={formatSku(k.sku)} />
                <input className="input" name="description" placeholder="Description" aria-label={`Description ${i + 1}`} defaultValue={k.description} />
                <input className="input !px-1" name="department" placeholder="Dept" aria-label={`Other department ${i + 1}`} defaultValue={k.other_department} />
              </div>
            ))}
            <p className="muted">Save to get another blank SKU row. Clear a SKU to remove it.</p>
            <SubmitButton className="btn">Save wing stack</SubmitButton>
          </form>
          {stack && (
            <form action={removeFixture}>
              <input type="hidden" name="spot" value={spot.id} />
              <input type="hidden" name="id" value={stack.id} />
              <input type="hidden" name="kind" value="stack" />
              <SubmitButton busy="Removing…" confirm="Remove this wing stack?" className="btn-light w-full">Remove wing stack</SubmitButton>
            </form>
          )}
        </section>
      ))}
    </main>
  );
}
