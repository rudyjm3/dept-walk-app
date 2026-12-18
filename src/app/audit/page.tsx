import { SubmitButton } from "@/components/SubmitButton";
import Link from "next/link";
import { Fragment } from "react";
import { Back } from "@/components/Back";
import { NoteBox, SaveProblem, TagNumber } from "@/components/AuditFields";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Notice } from "@/components/Notice";
import { DoneList } from "@/components/DoneList";
import { OpenList } from "@/components/OpenList";
import { AUDIT_ISSUES, auditOrder, orderSpots } from "@/lib/audit";
import { loadAudit } from "@/lib/audit-data";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadAuditItems, loadDoneItems } from "@/lib/open-items";
import { spotCode } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";
import { markAisle, markSpot } from "./actions";

export default async function Audit({ searchParams }: PageProps<"/audit">) {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  const { aisle: aisleId, spot: spotId, order: orderParam, error } = await searchParams;
  const order = auditOrder(orderParam);
  const o = order === "sides" ? "&order=sides" : "";
  const week = workWeek(today()).start;
  const aisles = current ? await loadAudit(supabase, current.id, week) : [];
  const aisle = aisles.find((a) => a.id === aisleId) ?? aisles.find((a) => a.checked < a.total) ?? aisles[0];
  const walk = aisle ? orderSpots(aisle.spots, order) : [];
  const spot = walk.find((s) => s.id === spotId) ?? walk.find((s) => !aisle!.marks.has(s.id)) ?? walk[0];
  const mark = spot && aisle.marks.get(spot.id);
  const problems = current ? await loadAuditItems(supabase, current.id) : [];
  const completed = current ? await loadDoneItems(supabase, { department: current.id }, true) : null;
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
              <div key={a.id} className="flex flex-col gap-1">
                <div className="flex items-stretch gap-1">
                  <Link href={`/audit?aisle=${a.id}${o}`} scroll={false}
                    className={`flex min-h-11 flex-1 items-center justify-between gap-2 rounded-lg px-2 text-sm font-semibold ${a.id === aisle.id ? "border-2 border-[#17212b]" : "border border-[#d9ddd6]"} ${a.checked === a.total ? "bg-[#dcefe0]" : "bg-white"}`}>
                    <span>Aisle {a.label}</span>
                    <span>
                      {a.checked === a.total ? "Done" : a.checked ? `${a.checked} of ${a.total} checked` : "Not started"}
                      {a.problems ? ` · ${a.fixed} of ${a.problems} fixed` : ""}
                    </span>
                  </Link>
                  {a.checked < a.total && (
                    <form action={markAisle}>
                      <input type="hidden" name="department" value={current!.id} />
                      <input type="hidden" name="aisle" value={a.id} />
                      <input type="hidden" name="order" value={order} />
                      <SubmitButton busy="…" name="what" value="good" confirm={`Mark ${a.total - a.checked} unchecked bays in aisle ${a.label} as correct?`} className="btn-light h-full !min-h-11 !px-2 text-sm">All good</SubmitButton>
                    </form>
                  )}
                </div>
                {a.open.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 px-1 text-sm">
                    <span className="muted">Fix overhead:</span>
                    {a.open.map((s) => (
                      <Link key={s.id} href={`/audit?aisle=${a.id}&spot=${s.id}${o}`} scroll={false}
                        className="chip !min-h-9 !border-[#b91c1c] !px-2 font-semibold text-[#b91c1c]">{s.code}</Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="card">
            <h2>{spotCode(aisle.label, spot.kind, spot.num)}</h2>
            <p className="muted">Scan the bay label in the store system, compare its bear tags with the overhead, then mark it.</p>
            <form key={`${spot.id}:${mark?.issues.join()}`} action={markSpot} className="flex flex-col gap-2">
              <input type="hidden" name="department" value={current!.id} />
              <input type="hidden" name="aisle" value={aisle.id} />
              <input type="hidden" name="spot" value={spot.id} />
              <input type="hidden" name="order" value={order} />
              <SubmitButton className="btn" name="what" value="good">All tags correct</SubmitButton>
              {AUDIT_ISSUES.map((issue) => (
                <label key={issue} className="chip pick text-center">
                  <input type="checkbox" name="issue" value={issue} defaultChecked={mark?.issues.includes(issue)} />{issue}
                </label>
              ))}
              <TagNumber value={mark?.tag_number} />
              <NoteBox value={mark?.note} />
              <SaveProblem />
              {mark && <SubmitButton className="btn-light" name="what" value="clear">Clear this week&apos;s mark</SubmitButton>}
            </form>
          </section>

          <section className="card">
            <h2>Aisle {aisle.label}</h2>
            <div className="grid grid-cols-2 gap-1" role="group" aria-label="Order of the bays">
              {([["bay", "In bay order"], ["sides", "Odd side, then even"]] as const).map(([v, label]) => (
                <Link key={v} href={`/audit?aisle=${aisle.id}&spot=${spot.id}${v === "sides" ? "&order=sides" : ""}`} scroll={false}
                  aria-current={order === v} className={`chip text-center ${order === v ? "!border-[#17212b] !bg-[#17212b] text-white" : ""}`}>
                  {label}
                </Link>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {walk.map((s, i) => {
                const startsEven = order === "sides" && s.kind === "bay" && s.num % 2 === 0 && !(walk[i - 1]?.kind === "bay" && walk[i - 1].num % 2 === 0);
                const m = aisle.marks.get(s.id);
                const color = m ? (m.issues.length ? "!border-[#b91c1c] !bg-[#b91c1c] text-white" : "!border-[#166534] !bg-[#166534] text-white") : "";
                const code = spotCode(aisle.label, s.kind, s.num);
                const gap = startsEven && i > 0 ? <div key={`gap-${s.id}`} className="col-span-4 my-1 border-t border-[#d9ddd6]" /> : null;
                return (
                  <Fragment key={s.id}>
                  {gap}
                  <Link href={`/audit?aisle=${aisle.id}&spot=${s.id}${o}`}
                    aria-label={`${code}, ${m ? (m.issues.length ? "needs a fix" : "checked") : "not checked"}`}
                    className={`chip !px-0 ${color} ${s.id === spot.id ? "outline outline-[3px] outline-[#17212b]" : ""}`}>
                    {code}
                  </Link>
                  </Fragment>
                );
              })}
            </div>
            <form action={markAisle} className="grid grid-cols-2 gap-2">
              <input type="hidden" name="department" value={current!.id} />
              <input type="hidden" name="aisle" value={aisle.id} />
              <input type="hidden" name="order" value={order} />
              {aisle.checked < aisle.total && (
                <SubmitButton busy="Saving…" name="what" value="good" confirm={`Mark the ${aisle.total - aisle.checked} unchecked bays in aisle ${aisle.label} as correct?`} className="btn-light">Mark rest of aisle good</SubmitButton>
              )}
              {aisle.checked > 0 && (
                <SubmitButton busy="Clearing…" name="what" value="clear" confirm={`Clear all ${aisle.checked} marks in aisle ${aisle.label} this week? Problems saved from them will be removed too.`} className="btn-light">Clear whole aisle</SubmitButton>
              )}
            </form>
            <p className="muted">Green is checked, red needs a fix, white is not checked. Bays with no overhead are left out.{order === "sides" && " Odd bays are on the right, even bays on the left."}</p>
          </section>
        </>
      )}

      {problems.length > 0 && (
        <section className="card">
          <h2>Tag problems to fix: {problems.length}</h2>
          <OpenList items={problems} back="/audit" />
        </section>
      )}
      {completed && <DoneList done={completed} back="/audit" />}
    </main>
  );
}
