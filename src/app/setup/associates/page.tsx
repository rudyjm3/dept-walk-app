import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { Icon } from "@/components/Icon";
import { Tabs } from "@/components/Tabs";
import { loadOpenItems } from "@/lib/open-items";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { loginSummary, type Login } from "@/components/associate/LoginCard";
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
  const [{ data, error: loadError }, items] = await Promise.all([
    supabase.from("associates")
      .select("id, name, active, department_associates(department_id), assignments(role, end_date, aisles(label, department_id))")
      .order("name"),
    loadOpenItems(supabase, { department: current.id }),
  ]);
  if (loadError) throw new Error(loadError.message);
  const { data: logins, error: loginError } = await supabase.rpc("associate_login_list");
  if (loginError) throw new Error(loginError.message);
  const loginOf = new Map(((logins ?? []) as Login[]).map((l) => [l.associate_id, l]));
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

  const openFor = (p: Person) => {
    const main = aisles(p, "main").split(", ");
    return items.filter((i) => main.includes(i.aisle)).length;
  };

  return (
    <main className="page page-wide">
      <header className="band">
        <Back />
        <div>
          <h1>Associates</h1>
          <p className="muted">{current.name} {current.number}</p>
        </div>
        <DepartmentSwitcher list={list} currentId={current.id} back="/setup/associates" />
      </header>
      <Notice error={error} />
      <Tabs label="Which associates" tabs={[
        { href: "/setup/associates", label: "Active", sub: String(mine.filter((p) => p.active).length), on: !gone },
        { href: "/setup/associates?tab=inactive", label: "Inactive", sub: String(mine.filter((p) => !p.active).length), on: gone },
      ]} />
      {shown.length === 0 && <p className="muted">{gone ? "No inactive associates." : "No active associates."}</p>}
      <div className="cols empty:hidden lg:grid-cols-3">
      {shown.map((p) => (
        <Link key={p.id} href={`/setup/associates/${p.id}`} className="press flex items-center gap-3.5 rounded-xl bg-white p-3.5">
          <span className="min-w-0 flex-1 leading-snug">
            <strong className="text-[19px]">{p.name}</strong>
            {!gone && <span className="block text-muted">Main: {aisles(p, "main") || "none"}<br />Support: {aisles(p, "support") || "none"}<br />{loginSummary(loginOf.get(p.id))}</span>}
          </span>
          {!gone && <span className="text-center text-sm text-muted"><span className="block font-display text-[34px] font-bold leading-none text-ink">{openFor(p)}</span>open</span>}
          <Icon name="right" size={18} />
        </Link>
      ))}
      </div>
      {!gone && shown.length > 0 && <p className="muted">Open items in their main aisles.</p>}
      <Link href="/report" className="btn-light">Associate report (PDF)</Link>
      <Link href="/setup/associates/qr" className="btn-light">Sign-in QR sign</Link>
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
