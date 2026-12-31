import { aisleName } from "@/lib/desk";
import { SubmitButton } from "@/components/SubmitButton";
import { notFound } from "next/navigation";
import { AssignForm } from "@/components/AssignForm";
import { Back } from "@/components/Back";
import { Notice } from "@/components/Notice";
import { LoginCard, type Login } from "@/components/associate/LoginCard";
import { getDepartments } from "@/lib/department";
import { FORMER, isFormer } from "@/lib/associates";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { deactivateAssociate, deleteAssociate, endAssignment, reactivateAssociate, renameAssociate } from "../../actions";

type Aisle = {
  id: string;
  label: string;
  department_id: string;
  assignments: { id: string; associate_id: string; role: string; end_date: string | null; associates: { name: string } }[];
};

export default async function Associate({ params, searchParams }: PageProps<"/setup/associates/[id]">) {
  const { id } = await params;
  const supabase = await pageUser();
  const [{ list, current }, { data: person }, { data, error: loadError }, { data: others }] = await Promise.all([
    getDepartments(supabase),
    supabase.from("associates").select("id, name, active").eq("id", id).maybeSingle(),
    supabase.from("aisles")
      .select("id, label, department_id, assignments(id, associate_id, role, end_date, associates(name))")
      .eq("active", true),
    supabase.from("associates").select("id, name").eq("active", true).neq("id", id).order("name"),
  ]);
  const { data: logins, error: loginError } = await supabase.rpc("associate_login_list");
  if (loginError) throw new Error(loginError.message);
  const login = ((logins ?? []) as Login[]).find((l) => l.associate_id === id);
  if (!person || isFormer(person.name)) notFound();
  if (loadError) throw new Error(loadError.message);
  const aisles = sortAisles((data ?? []) as unknown as Aisle[]);
  const dept = (deptId: string) => list.find((d) => d.id === deptId)?.number ?? "";

  const mine = aisles.flatMap((a) => a.assignments
    .filter((x) => x.associate_id === id && !x.end_date)
    .map((x) => ({ assignment: x.id, role: x.role, aisle: a })));
  const mains = mine.filter((m) => m.role === "main");
  const choices = aisles.filter((a) => a.department_id === current?.id).map((a) => ({
    id: a.id,
    label: a.label,
    main: a.assignments.find((x) => x.role === "main" && !x.end_date && x.associate_id !== id)?.associates.name ?? null,
  }));
  const { error } = await searchParams;

  return (
    <main className="page">
      <header className="band">
        <Back href="/setup/associates" label="Associates" />
        <h1>{person.name}</h1>
      </header>
      <Notice error={error} />

      <section className="card">
        <h2>Aisles</h2>
        {mine.length === 0 && <p className="muted">None yet.</p>}
        {mine.map((m) => (
          <form key={m.assignment} action={endAssignment} className="flex items-center justify-between gap-2">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="assignment" value={m.assignment} />
            <span>{aisleName(m.aisle.label)} · {m.role === "main" ? "Main" : "Support"} <span className="muted">(dept {dept(m.aisle.department_id)})</span></span>
            <SubmitButton busy="Removing…" className="btn-light">Remove</SubmitButton>
          </form>
        ))}
      </section>

      {person.active && choices.length > 0 && <AssignForm key={mine.length} associateId={id} aisles={choices} />}

      {person.active && <LoginCard key={`${login?.ldap}:${login?.temporary}:${login?.locked}`} id={id} login={login} />}

      <form key={person.name} action={renameAssociate} className="card">
        <input type="hidden" name="id" value={id} />
        <label className="field">Name<input className="input" name="name" defaultValue={person.name} maxLength={80} required /></label>
        <SubmitButton className="btn-light">Save name</SubmitButton>
      </form>

      {person.active ? (
        <form action={deactivateAssociate} className="card">
          <h2>Make inactive</h2>
          <input type="hidden" name="id" value={id} />
          {mains.map((m) => (
            <label key={m.aisle.id} className="field">Who takes over {aisleName(m.aisle.label)}?
              <select className="input" name={`takeover_${m.aisle.id}`}>
                <option value="">No one yet</option>
                {(others ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          ))}
          <SubmitButton confirm={`Make ${person.name} inactive?`} className="btn-light">Make {person.name} inactive</SubmitButton>
        </form>
      ) : (
        <form action={reactivateAssociate}><input type="hidden" name="id" value={id} /><SubmitButton className="btn w-full">Make active</SubmitButton></form>
      )}

      <form action={deleteAssociate}>
        <input type="hidden" name="id" value={id} />
        <SubmitButton busy="Deleting…" confirm={`Permanently delete ${person.name}? Their name is erased and their aisles are ended. Past records stay, shown as "${FORMER}". This cannot be undone.`}
          className="min-h-11 w-full cursor-pointer rounded-lg border border-danger bg-white font-semibold text-danger">Delete permanently</SubmitButton>
      </form>
    </main>
  );
}
