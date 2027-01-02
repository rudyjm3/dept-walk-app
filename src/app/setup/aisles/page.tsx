import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { getDepartments } from "@/lib/department";
import { columns, type AisleShape } from "@/lib/layout";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { aisleName, isDesk } from "@/lib/desk";
import { addAisles, addPaintDesk } from "../actions";

export default async function Aisles({ searchParams }: PageProps<"/setup/aisles">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const { data, error: loadError } = await supabase.from("aisles").select("id, label, bay_count, layout, last_odd, last_even, active").eq("department_id", current.id);
  if (loadError) throw new Error(loadError.message);
  const { error } = await searchParams;
  return (
    <main className="page page-wide">
      <header className="band">
        <Back />
        <h1>Aisles, department {current.number}</h1>
        <DepartmentSwitcher list={list} currentId={current.id} back="/setup/aisles" />
      </header>
      <Notice error={error} />
      <div className="grid gap-3 empty:hidden md:grid-cols-3 lg:grid-cols-4">
      {sortAisles((data ?? []) as unknown as (AisleShape & { id: string; label: string; active: boolean })[]).map((a) => (
        <Link key={a.id} href={`/setup/aisles/${a.id}`} className="card">
          <strong>{aisleName(a.label)}</strong>
          <span className="muted">{isDesk(a) ? "PD-001 to PD-003" : `${columns(a).flatMap((c) => c.sections.flat()).length} bays`}{a.active ? "" : " · deactivated"}</span>
        </Link>
      ))}
      </div>
      {/paint/i.test(current.name) && !(data ?? []).some(isDesk) && (
        <form action={addPaintDesk} className="card">
          <h2>Paint desk</h2>
          <p className="muted">Its own stop on the walk, with PD-001, PD-002 and PD-003, drawn on the map in front of the aisles that start back.</p>
          <input type="hidden" name="department" value={current.id} />
          <SubmitButton className="btn-light">Add the paint desk</SubmitButton>
        </form>
      )}
      <form action={addAisles} className="card">
        <h2>Add aisles</h2>
        <input type="hidden" name="department" value={current.id} />
        <label className="field">Aisle numbers, separated by commas
          <input className="input" name="labels" placeholder="10, 11, 12" required />
        </label>
        <p className="muted">Each starts with 20 bays and 2 end caps. Tap an aisle to change it.</p>
        <SubmitButton className="btn">Add</SubmitButton>
      </form>
    </main>
  );
}
