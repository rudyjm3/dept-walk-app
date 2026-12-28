import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { getDepartments } from "@/lib/department";
import { isFormer } from "@/lib/associates";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { addAssociate } from "../actions";

type Person = {
  id: string;
  name: string;
  active: boolean;
  department_associates: { department_id: string }[];
  assignments: { role: string; end_date: string | null; aisles: { label: string; department_id: string } }[];
};

export default async function Associates({ searchParams }: PageProps<"/setup/associates">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const { data, error: loadError } = await supabase
    .from("associates")
    .select("id, name, active, department_associates(department_id), assignments(role, end_date, aisles(label, department_id))")
    .order("name");
  if (loadError) throw new Error(loadError.message);
  const people = ((data ?? []) as unknown as Person[]).filter((p) => !isFormer(p.name));
  const inDept = (p: Person) => p.department_associates.some((d) => d.department_id === current.id);
  const others = people.filter((p) => !inDept(p) && p.active);
  const { error, tab } = await searchParams;
  const gone = tab === "inactive";
  const mine = people.filter(inDept);
  const shown = mine.filter((p) => p.active !== gone);

  const aisles = (p: Person, role: string) =>
    sortAisles(p.assignments.filter((a) => !a.end_date && a.role === role && a.aisles.department_id === current.id).map((a) => a.aisles))
      .map((a) => a.label).join(", ");

  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Associates, department {current.number}</h1>
        <DepartmentSwitcher list={list} currentId={current.id} back="/setup/associates" />
      </header>
      <Notice error={error} />
      <Link href="/report" className="btn-light">Associate report (PDF)</Link>
      <nav className="grid grid-cols-2 gap-1" aria-label="Which associates">
        {([["Active", "/setup/associates", !gone, mine.filter((p) => p.active).length], ["Inactive", "/setup/associates?tab=inactive", gone, mine.filter((p) => !p.active).length]] as const).map(([label, href, on, count]) => (
          <Link key={label} href={href} scroll={false} aria-current={on ? "page" : undefined}
            className={`chip ${on ? "!border-ink !bg-ink text-white" : ""}`}>
            {label} ({count})
          </Link>
        ))}
      </nav>
      {shown.length === 0 && <p className="muted">{gone ? "No inactive associates." : "No active associates."}</p>}
      {shown.map((p) => (
        <Link key={p.id} href={`/setup/associates/${p.id}`} className="card">
          <strong>{p.name}</strong>
          {!gone && <span className="muted">Main: {aisles(p, "main") || "none"} · Support: {aisles(p, "support") || "none"}</span>}
        </Link>
      ))}
      {!gone && (
        <form key={people.length} action={addAssociate} className="card">
          <h2>Add an associate</h2>
          <input type="hidden" name="department" value={current.id} />
          <label className="field">Name<input className="input" name="name" maxLength={80} required /></label>
          <SubmitButton className="btn">Add</SubmitButton>
        </form>
      )}
      {!gone && others.length > 0 && (
        <form action={addAssociate} className="card">
          <h2>From another department</h2>
          <input type="hidden" name="department" value={current.id} />
          <select className="input" name="existing" aria-label="Associate">
            {others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <SubmitButton className="btn-light">Add to this department</SubmitButton>
        </form>
      )}
    </main>
  );
}
