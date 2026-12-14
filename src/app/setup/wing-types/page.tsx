import { SubmitButton } from "@/components/SubmitButton";
import { addDefaultTypes, saveType } from "@/app/bays/actions";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import type { WingType } from "@/lib/fixtures";
import { requireUser } from "@/lib/supabase/server";

function TypeForm({ t }: { t?: WingType }) {
  return (
    <form action={saveType} className="card !flex-row items-end">
      <input type="hidden" name="id" value={t?.id ?? ""} />
      <label className="field">Color<input type="color" name="color" defaultValue={t?.color ?? "#0f766e"} className="h-11 w-12 rounded-lg border border-[#d9ddd6] bg-white" /></label>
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
  return (
    <main className="page">
      <Back />
      <h1>Wing stack types</h1>
      <p className="muted">The color of the type starting with “CMAP” is also used for mapped clip strips.</p>
      <Notice error={error} />
      {types.length === 0 && <form action={addDefaultTypes}><SubmitButton className="btn w-full">Add the 5 standard types</SubmitButton></form>}
      {types.map((t) => <TypeForm key={`${t.id}${t.name}${t.color}`} t={t} />)}
      <TypeForm key={`new-${types.length}`} />
    </main>
  );
}
