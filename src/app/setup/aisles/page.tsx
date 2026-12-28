import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { getDepartments } from "@/lib/department";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { addAisles } from "../actions";

export default async function Aisles({ searchParams }: PageProps<"/setup/aisles">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const { data, error: loadError } = await supabase.from("aisles").select("id, label, bay_count, active").eq("department_id", current.id);
  if (loadError) throw new Error(loadError.message);
  const { error } = await searchParams;
  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Aisles, department {current.number}</h1>
        <DepartmentSwitcher list={list} currentId={current.id} back="/setup/aisles" />
      </header>
      <Notice error={error} />
      {sortAisles(data ?? []).map((a) => (
        <Link key={a.id} href={`/setup/aisles/${a.id}`} className="card">
          <strong>Aisle {a.label}</strong>
          <span className="muted">{a.bay_count} bays{a.active ? "" : " · deactivated"}</span>
        </Link>
      ))}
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
