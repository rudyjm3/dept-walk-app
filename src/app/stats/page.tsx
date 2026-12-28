import { SubmitButton } from "@/components/SubmitButton";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { pageUser } from "@/lib/supabase/server";
import type { AssocWeek, DeptWeek } from "@/lib/week-stats";
import { saveStats } from "./actions";

type Person = { associate_id: string; associates: { name: string; active: boolean } };

export default async function Stats({ searchParams }: PageProps<"/stats">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const { week: raw, error } = await searchParams;
  const lastWeek = addDays(workWeek(today()).start, -7);
  // The report covers a finished week, so the list starts at last week and goes back half a year.
  const weeks = Array.from({ length: 26 }, (_, i) => addDays(lastWeek, -7 * i));
  const week = typeof raw === "string" && weeks.includes(raw) ? raw : lastWeek;

  let totals: DeptWeek | null = null;
  let rows: AssocWeek[] = [];
  let people: Person[] = [];
  if (current) {
    const [t, r, p] = await Promise.all([
      supabase.from("dept_assist_weeks").select("week_start, scanned, claimed, completed, expired")
        .eq("department_id", current.id).eq("week_start", week).maybeSingle(),
      supabase.from("associate_weeks").select("week_start, associate_id, assists, packdowns")
        .eq("department_id", current.id).eq("week_start", week),
      supabase.from("department_associates").select("associate_id, associates(name, active)").eq("department_id", current.id),
    ]);
    const failed = t.error ?? r.error ?? p.error;
    if (failed) throw new Error(failed.message);
    totals = t.data as DeptWeek | null;
    rows = (r.data ?? []) as AssocWeek[];
    // Anyone active, plus anyone already recorded for this week.
    people = ((p.data ?? []) as unknown as Person[])
      .filter((x) => x.associates.active || rows.some((y) => y.associate_id === x.associate_id))
      .sort((a, b) => a.associates.name.localeCompare(b.associates.name));
  }

  return (
    <main className="page">
      <header className="band">
        <Back />
        <div>
          <h1>Associate stats</h1>
          <p className="muted">Week of {shortDate(week)} to {shortDate(addDays(week, 6))}</p>
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/stats" />}
      </header>
      <Notice error={error} />

      <form className="card" action="/stats">
        <label className="field">Week
          <select key={week} className="input" name="week" defaultValue={week}>
            {weeks.map((w) => (
              <option key={w} value={w}>
                {shortDate(w)} – {shortDate(addDays(w, 6))}{w === lastWeek && " (last week)"}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-light">Show that week</button>
      </form>

      {current && (
        <form key={`${current.id}:${week}`} action={saveStats} className="flex flex-col gap-3">
          <input type="hidden" name="department" value={current.id} />
          <input type="hidden" name="week" value={week} />
          <section className="card">
            <h2>Per associate</h2>
            {people.length === 0 && <p className="muted">Add associates to this department first.</p>}
            {people.map((p) => {
              const row = rows.find((r) => r.associate_id === p.associate_id);
              return (
                <div key={p.associate_id} className="grid grid-cols-[1.3fr_1fr_1fr] items-end gap-2 border-t border-line pt-2">
                  <input type="hidden" name="associate" value={p.associate_id} />
                  <strong className="pb-3 text-lg leading-tight">{p.associates.name}</strong>
                  <label className="field">Assists<input className="input" name={`assists_${p.associate_id}`} inputMode="numeric" defaultValue={row?.assists ?? ""} /></label>
                  <label className="field">Packdowns<input className="input" name={`packdowns_${p.associate_id}`} inputMode="numeric" defaultValue={row?.packdowns ?? ""} /></label>
                </div>
              );
            })}
          </section>
          <section className="card">
            <h2>In-Aisle Assistance, whole report</h2>
            <div className="grid grid-cols-2 gap-2">
              {(["scanned", "claimed", "completed", "expired"] as const).map((k) => (
                <label key={k} className="field capitalize">{k}
                  <input className="input" name={k} inputMode="numeric" defaultValue={totals?.[k] ?? ""} />
                </label>
              ))}
            </div>
            <p className="muted">Enter the totals from the report. Completed minus your associates is shown as the rest of the store.</p>
          </section>
          <SubmitButton className="btn">Save stats</SubmitButton>
        </form>
      )}
    </main>
  );
}
