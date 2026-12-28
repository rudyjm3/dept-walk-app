import { SubmitButton } from "@/components/SubmitButton";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { getDepartments, type Department } from "@/lib/department";
import { requireUser } from "@/lib/supabase/server";
import { saveDepartment } from "./actions";

function DepartmentForm({ d }: { d?: Department }) {
  return (
    <form action={saveDepartment} className="card">
      <h2>{d ? `Department ${d.number}` : "Add a department"}</h2>
      <input type="hidden" name="id" value={d?.id ?? ""} />
      <div className="grid grid-cols-[6rem_1fr] gap-2">
        <label className="field">Number<input className="input" name="number" inputMode="numeric" defaultValue={d?.number} maxLength={6} required /></label>
        <label className="field">Name<input className="input" name="name" defaultValue={d?.name} maxLength={60} required /></label>
      </div>
      <SubmitButton className={d ? "btn-light" : "btn"}>{d ? "Save" : "Add department"}</SubmitButton>
    </form>
  );
}

export default async function Departments({ searchParams }: PageProps<"/setup">) {
  const supabase = await requireUser();
  const { list } = await getDepartments(supabase);
  const { error } = await searchParams;
  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Departments</h1>
      </header>
      <Notice error={error} />
      {list.map((d) => <DepartmentForm key={d.id} d={d} />)}
      <DepartmentForm key={`new-${list.length}`} />
    </main>
  );
}
