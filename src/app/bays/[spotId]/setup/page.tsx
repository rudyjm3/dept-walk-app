import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { Back } from "@/components/Back";
import { StripMark } from "@/components/Marks";
import { fixtureConflicts } from "@/lib/fixtures";
import { StackForm, StripForm } from "@/components/FixtureForms";
import { Notice } from "@/components/Notice";
import { ScanRow } from "@/components/ScanRow";
import { loadBay } from "@/lib/bay-data";
import { spotCode } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { addStrip, removeFixture, saveBayShelves } from "../../actions";

export default async function BaySetup({ params, searchParams }: PageProps<"/bays/[spotId]/setup">) {
  const { spotId } = await params;
  const supabase = await pageUser();
  const { spot, strips, stacks, types, mappedColor } = await loadBay(supabase, spotId);
  const { error } = await searchParams;
  const code = spotCode(spot.aisles.label, spot.kind, spot.num);
  const taken = (post: string) => strips.some((s) => s.post === post);
  const posts = [
    ...(taken("left") ? [] : [{ value: "left", label: "Left (standard)" }]),
    ...(taken("right") ? [] : [{ value: "right", label: "Right" }]),
  ];

  return (
    <main className="page">
      <header className="band">
        <Back href={`/bays/${spot.id}`} label={code} />
        <h1>Set up {code}</h1>
      </header>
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
            <div key={s.id} className="flex flex-col gap-2 border-t border-line pt-2">
              <div className="flex items-center gap-3">
                <StripMark strip={s} color={mappedColor} size={36} />
                <span className="flex-1 font-semibold">{s.post === "left" ? "Left" : "Right"} post{!s.sku && <span className="muted"> · details needed</span>}</span>
              </div>
              <StripForm strip={s} spot={spot.id} />
              <form action={removeFixture}>
                <input type="hidden" name="spot" value={spot.id} />
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="kind" value="strip" />
                <SubmitButton busy="Removing…" confirm="Remove this clip strip?" className="btn-light w-full">Remove clip strip</SubmitButton>
              </form>
            </div>
          ))}
          {posts.length > 0 ? (
            <form key={strips.length} action={addStrip} className="flex flex-col gap-2 border-t border-line pt-2">
              <input type="hidden" name="spot" value={spot.id} />
              <div className="grid grid-cols-2 gap-2">
                <label className="field">Post<select className="input" name="post">{posts.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
                <label className="field">Type<select className="input" name="kind"><option value="own">Our choice</option><option value="mapped">CMAP (quarterly)</option></select></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="field">CS number (mapped)<input className="input" type="number" name="cs_number" min={1} max={999} /></label>
                <label className="field">Other department<input className="input" name="department" inputMode="numeric" maxLength={6} /></label>
              </div>
              <ScanRow>
                <label className="field">SKU<input className="input" name="sku" data-scan="sku" inputMode="numeric" /></label>
                <label className="field">Item<input className="input" name="item" data-scan="description" maxLength={120} /></label>
              </ScanRow>
              <SubmitButton className="btn">Add clip strip</SubmitButton>
            </form>
          ) : <p className="muted">Both usable posts are taken.</p>}
        </section>
      )}

      {spot.kind !== "side_cap" && (types.length === 0 ? (
        <Link href="/setup/wing-types" className="card muted">Add wing stack types first →</Link>
      ) : (
        <section className="card">
          <h2>Wing stack</h2>
          {fixtureConflicts(strips, stacks).map((w) => <p key={w} role="alert" className="font-semibold text-danger">⚠ {w}.</p>)}
          {(stacks.length ? stacks : [undefined]).map((stack, i) => (
            <div key={stack?.id ?? "new"} className={`flex flex-col gap-2 ${i ? "border-t border-line pt-2" : ""}`}>
              <StackForm stack={stack} types={types} spot={spot.id} />
              {stack && (
                <form action={removeFixture}>
                  <input type="hidden" name="spot" value={spot.id} />
                  <input type="hidden" name="id" value={stack.id} />
                  <input type="hidden" name="kind" value="stack" />
                  <SubmitButton busy="Removing…" confirm="Remove this wing stack?" className="btn-light w-full">Remove wing stack</SubmitButton>
                </form>
              )}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
