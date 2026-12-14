import { SubmitButton } from "@/components/SubmitButton";
import Link from "next/link";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { OpenList } from "@/components/OpenList";
import { AUDIT_ISSUES } from "@/lib/audit";
import { loadAudit } from "@/lib/audit-data";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadAuditItems } from "@/lib/open-items";
import { spotCode } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";
import { markSpot } from "./actions";

export default async function Audit({ searchParams }: PageProps<"/audit">) {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  const { aisle: aisleId, spot: spotId, error } = await searchParams;
  const week = workWeek(today()).start;
  const aisles = current ? await loadAudit(supabase, current.id, week) : [];
  const aisle = aisles.find((a) => a.id === aisleId) ?? aisles.find((a) => a.checked < a.total) ?? aisles[0];
  const spot = aisle?.spots.find((s) => s.id === spotId) ?? aisle?.spots.find((s) => !aisle.marks.has(s.id)) ?? aisle?.spots[0];
  const mark = spot && aisle.marks.get(spot.id);
  const problems = current ? await loadAuditItems(supabase, current.id) : [];
  const done = aisles.filter((a) => a.checked === a.total).length;

  return (
    <main className="page">
      <Back />
      <div>
        <h1>Bear tag audit</h1>
        <p className="muted">Overheads · week of {shortDate(week)} to {shortDate(addDays(week, 6))}</p>
      </div>
      {current && <DepartmentSwitcher list={list} currentId={current.id} back="/audit" />}
      <Notice error={error} />
      {!aisle && <p className="card muted">No bays with overhead shelves yet. Set them in Aisles.</p>}

      {aisle && spot && (
        <>
          <section className="card">
            <div className="flex justify-between gap-2"><span>Aisles done</span><strong>{done} of {aisles.length}</strong></div>
            {aisles.map((a) => (
              <Link key={a.id} href={`/audit?aisle=${a.id}`} scroll={false}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm font-semibold ${a.id === aisle.id ? "border-2 border-[#17212b]" : "border border-[#d9ddd6]"} ${a.checked === a.total ? "bg-[#dcefe0]" : "bg-white"}`}>
                <span>Aisle {a.label}</span>
                <span>
                  {a.checked === a.total ? "Done" : a.checked ? `${a.checked} of ${a.total} checked` : "Not started"}
                  {a.toFix ? ` · ${a.toFix} to fix` : ""}
                </span>
              </Link>
            ))}
          </section>

          <section className="card">
            <h2>{spotCode(aisle.label, spot.kind, spot.num)}</h2>
            <p className="muted">Scan the bay label in the store system, compare its bear tags with the overhead, then mark it.</p>
            <form key={`${spot.id}:${mark?.issues.join()}`} action={markSpot} className="flex flex-col gap-2">
              <input type="hidden" name="department" value={current!.id} />
              <input type="hidden" name="aisle" value={aisle.id} />
              <input type="hidden" name="spot" value={spot.id} />
              <SubmitButton className="btn" name="what" value="good">All tags correct</SubmitButton>
              {AUDIT_ISSUES.map((issue) => (
                <label key={issue} className="chip pick text-center">
                  <input type="checkbox" name="issue" value={issue} defaultChecked={mark?.issues.includes(issue)} />{issue}
                </label>
              ))}
              <div className="grid grid-cols-2 gap-2">
                <label className="field">Bear tag number<input className="input" name="tag" maxLength={40} defaultValue={mark?.tag_number} /></label>
                <label className="field">Note<input className="input" name="note" maxLength={1000} defaultValue={mark?.note} /></label>
              </div>
              <SubmitButton className="btn-light" name="what" value="problem">Save problem and go to next</SubmitButton>
              {mark && <SubmitButton className="btn-light" name="what" value="clear">Clear this week&apos;s mark</SubmitButton>}
            </form>
          </section>

          <section className="card">
            <h2>Aisle {aisle.label}</h2>
            <div className="grid grid-cols-4 gap-1">
              {aisle.spots.map((s) => {
                const m = aisle.marks.get(s.id);
                const color = m ? (m.issues.length ? "!border-[#b91c1c] !bg-[#b91c1c] text-white" : "!border-[#166534] !bg-[#166534] text-white") : "";
                const code = spotCode(aisle.label, s.kind, s.num);
                return (
                  <Link key={s.id} href={`/audit?aisle=${aisle.id}&spot=${s.id}`}
                    aria-label={`${code}, ${m ? (m.issues.length ? "needs a fix" : "checked") : "not checked"}`}
                    className={`chip !px-0 ${color} ${s.id === spot.id ? "outline outline-[3px] outline-[#17212b]" : ""}`}>
                    {code}
                  </Link>
                );
              })}
            </div>
            <p className="muted">Green is checked, red needs a fix, white is not checked. Bays with no overhead are left out.</p>
          </section>
        </>
      )}

      {problems.length > 0 && (
        <section className="card">
          <h2>Tag problems to fix: {problems.length}</h2>
          <OpenList items={problems} back="/audit" />
        </section>
      )}
    </main>
  );
}
