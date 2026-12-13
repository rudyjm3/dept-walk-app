import Link from "next/link";
import { lockNow } from "@/app/actions";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { sortAisles } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

type Row = {
  id: string;
  label: string;
  assignments: { role: string; end_date: string | null; associates: { name: string } }[];
  walks: { id: string; walked_on: string }[];
};

export default async function Home() {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  const { data: hasPin } = await supabase.rpc("has_pin");

  let aisles: Row[] = [];
  if (current) {
    const { data, error } = await supabase
      .from("aisles")
      .select("id, label, assignments(role, end_date, associates(name)), walks(id, walked_on)")
      .eq("department_id", current.id)
      .eq("active", true)
      .order("walked_on", { referencedTable: "walks", ascending: false })
      .order("created_at", { referencedTable: "walks", ascending: false })
      .limit(1, { referencedTable: "walks" });
    if (error) throw new Error(error.message);
    aisles = sortAisles((data ?? []) as unknown as Row[]);
  }
  const week = workWeek(today());
  const walked = aisles.filter((a) => a.walks[0] && a.walks[0].walked_on >= week.start).length;

  return (
    <main className="page">
      <div>
        <h1>Aisle Walk</h1>
        <p className="muted">{shortDate(today())}</p>
      </div>
      {current && <DepartmentSwitcher list={list} currentId={current.id} back="/" />}
      {!hasPin && <Link href="/settings" className="card muted">Set a 4-digit PIN for quicker sign-in →</Link>}

      {aisles.length > 0 ? (
        <>
          <section className="card">
            <h2>Department walk, week of {shortDate(week.start)}</h2>
            <p>{walked} of {aisles.length} aisles walked</p>
            <p className="muted">Due {shortDate(week.due)}</p>
            <Link href="/walk" className="btn">Start walk</Link>
          </section>
          <section className="card">
            <h2>Aisles</h2>
            {aisles.map((a) => {
              const main = a.assignments.find((x) => x.role === "main" && !x.end_date);
              const last = a.walks[0];
              return (
                <div key={a.id} className="flex items-center justify-between gap-2 border-t border-[#d9ddd6] pt-2">
                  <Link href={`/walk/${a.id}`}>
                    <strong>Aisle {a.label}</strong> · {main?.associates.name ?? "No main"}
                  </Link>
                  <span className="flex items-center gap-3">
                    {last ? <Link href={`/walks/${last.id}`} className="muted underline">{shortDate(last.walked_on)}</Link> : <span className="muted">Not walked</span>}
                    <Link href={`/aisles/${a.id}`} className="btn-light !min-h-9 text-sm">Map</Link>
                  </span>
                </div>
              );
            })}
          </section>
        </>
      ) : (
        <section className="card">
          <h2>Start with setup</h2>
          <p className="muted">{current ? "Add this department's aisles, then your associates." : "Add your departments first."}</p>
          <Link href={current ? "/setup/aisles" : "/setup"} className="btn">{current ? "Add aisles" : "Add a department"}</Link>
        </section>
      )}

      <nav className="grid grid-cols-2 gap-2">
        <Link href="/setup/associates" className="btn-light">Associates</Link>
        <Link href="/setup/aisles" className="btn-light">Aisles</Link>
        <Link href="/setup" className="btn-light">Departments</Link>
        <Link href="/setup/wing-types" className="btn-light">Wing stack types</Link>
        <Link href="/settings" className="btn-light">Sign-in and PIN</Link>
      </nav>
      {hasPin && <form action={lockNow}><button className="btn-light w-full">Lock</button></form>}
    </main>
  );
}
