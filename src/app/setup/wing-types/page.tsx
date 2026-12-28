import { SubmitButton } from "@/components/SubmitButton";
import { addDefaultTypes, saveType } from "@/app/bays/actions";
import { Back } from "@/components/Back";
import { StripMark } from "@/components/Marks";
import { Notice } from "@/components/Notice";
import type { Strip, WingType } from "@/lib/fixtures";
import { requireUser } from "@/lib/supabase/server";

const SAMPLE: Strip = { id: "", spot_id: "", post: "left", mapped: false, cs_number: null, sku: "", item: "", other_department: "" };

function TypeForm({ t }: { t?: WingType }) {
  return (
    <form action={saveType} className="card !flex-row items-end">
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <label className="field">Color<input type="color" name="color" defaultValue={t?.color ?? "#0f766e"} className="h-11 w-12 rounded-lg border border-line bg-white" /></label>
      <label className="field flex-1">{t ? "Type" : "New type"}<input className="input" name="name" defaultValue={t?.name} maxLength={40} required /></label>
      <SubmitButton className="btn-light">{t ? "Save" : "Add"}</SubmitButton>
    </form>
  );
}

export default async function WingTypes({ searchParams }: PageProps<"/setup/wing-types">) {
  const supabase = await requireUser();
  const { data, error: loadError } = await supabase.from("wing_stack_types").select("id, name, color").order("name");
  if (loadError) throw new Error(loadError.message);
  const types = (data ?? []) as WingType[];
  const { error } = await searchParams;
  const mappedColor = types.find((t) => t.name.startsWith("CMAP"))?.color ?? "#1d4ed8";
  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Wing stack and clip strip types</h1>
      </header>
      <Notice error={error} />
      <h2>Wing stacks</h2>
      <p className="muted">The color of the type starting with “CMAP” is also used for mapped clip strips.</p>
      {types.length === 0 && <form action={addDefaultTypes}><SubmitButton className="btn w-full">Add the 5 standard types</SubmitButton></form>}
      {types.map((t) => <TypeForm key={`${t.id}${t.name}${t.color}`} t={t} />)}
      <TypeForm key={`new-${types.length}`} />
      <h2>Clip strips</h2>
      <section className="card">
        <p className="flex items-center gap-3"><StripMark strip={SAMPLE} color={mappedColor} /> Our choice (store choice)</p>
        <p className="flex items-center gap-3"><StripMark strip={{ ...SAMPLE, mapped: true }} color={mappedColor} /> CMAP (quarterly), with its CS number</p>
        <p className="muted">Set a strip’s type in its details: tap it on a map, or open the bay’s setup. Strips tagged in bulk start as Our choice.</p>
      </section>
    </main>
  );
}
