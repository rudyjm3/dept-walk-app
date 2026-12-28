import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { Fragment } from "react";
import { Back } from "@/components/Back";
import { NoteBox, SaveProblem, TagNumber } from "@/components/AuditFields";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Icon } from "@/components/Icon";
import { Notice } from "@/components/Notice";
import { DoneList } from "@/components/DoneList";
import { OpenList } from "@/components/OpenList";
import { AUDIT_ISSUES, auditOrder, nextUnchecked, orderSpots } from "@/lib/audit";
import { loadAudit } from "@/lib/audit-data";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { inAisleBayOrder, loadAuditItems, loadDoneItems } from "@/lib/open-items";
import { spotCode } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { markAisle, markSpot } from "./actions";

export default async function Audit({ searchParams }: PageProps<"/audit">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const { aisle: aisleId, spot: spotId, order: orderParam, error } = await searchParams;
  const order = auditOrder(orderParam);
  const o = order === "sides" ? "&order=sides" : "";
  const week = workWeek(today()).start;
  const [aisles, problems, completed] = current ? await Promise.all([
    loadAudit(supabase, current.id, week),
    loadAuditItems(supabase, current.id),
    loadDoneItems(supabase, { department: current.id }, true),
  ]) : [[], [], null];
  const aisle = aisles.find((a) => a.id === aisleId) ?? aisles.find((a) => a.checked < a.total) ?? aisles[0];
  const walk = aisle ? orderSpots(aisle.spots, order) : [];
  const spot = walk.find((s) => s.id === spotId) ?? walk.find((s) => !aisle!.marks.has(s.id)) ?? walk[0];
  const mark = spot && aisle.marks.get(spot.id);
  const done = aisles.filter((a) => a.checked === a.total).length;
  const nextId = spot && nextUnchecked(aisle.spots, aisle.marks, spot.id, order);
  const after = walk.find((s) => s.id === nextId);

  return (
    <main className="page">
      <header className="band">
        <Back />
        <div>
          <h1>Bear tag audit</h1>
          <p className="muted">{done} of {aisles.length} aisles done, week of {shortDate(week)} to {shortDate(addDays(week, 6))}</p>
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/audit" />}
      </header>
      <Notice error={error} />
      {!aisle && <p className="card muted">No bays with overhead shelves yet. Set them in Aisles.</p>}

      {aisle && spot && (
        <>
          <section aria-label="Aisles" className="tabs !flex-col">
            {[...aisles].reverse().map((a) => {
              const full = a.checked === a.total;
              return (
                <div key={a.id} className={`border-b border-line px-0 py-1.5 last:border-b-0 ${a.id === aisle.id ? "shadow-[inset_4px_0_0_var(--color-brand)] !pl-3 -ml-3" : ""}`}>
                  <div className="flex items-center gap-3">
                    <Link href={`/audit?aisle=${a.id}${o}`} scroll={false} aria-current={a.id === aisle.id ? "true" : undefined} className="press flex min-h-12 min-w-0 flex-1 items-center gap-3">
                      <span className="w-[30px] flex-none font-display text-[28px] font-bold leading-none"><span className="sr-only">Aisle </span>{a.label}</span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span aria-hidden className="h-2 bg-shade"><span className={`block h-2 ${full ? "bg-ink" : "bg-brand"}`} style={{ width: `${(100 * a.checked) / a.total}%` }} /></span>
                        <span className={`text-[15px] leading-none ${full ? "font-semibold" : "text-muted"}`}>
                          {full ? "Done" : a.checked ? `${a.checked} of ${a.total} checked` : "Not started"}{a.problems ? `, ${a.fixed} of ${a.problems} fixed` : ""}
                        </span>
                      </span>
                      {full && <Icon name="check" size={26} width={3} />}
                    </Link>
                    {!full && (
                      <form action={markAisle}>
                        <input type="hidden" name="department" value={current!.id} />
                        <input type="hidden" name="aisle" value={a.id} />
                        <input type="hidden" name="order" value={order} />
                        <SubmitButton busy="…" name="what" value="good" confirm={`Mark ${a.total - a.checked} unchecked bays in aisle ${a.label} as correct?`} className="btn-light !min-h-11 text-[15px]">All good</SubmitButton>
                      </form>
                    )}
                  </div>
                  {a.open.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-1 pl-[42px] pt-1 text-sm">
                      <span className="muted">Fix overhead:</span>
                      {a.open.map((s) => (
                        <Link key={s.id} href={`/audit?aisle=${a.id}&spot=${s.id}${o}`} scroll={false}
                          className="chip !border-danger !px-2.5 font-semibold text-danger">{s.code}</Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          <section className="card">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="!text-[34px] !leading-none">{spotCode(aisle.label, spot.kind, spot.num)}</h2>
              {after && <span className="muted">Next: {spotCode(aisle.label, after.kind, after.num)}</span>}
            </div>
            <p className="muted">Scan the bay label in the store system, compare its bear tags with the overhead, then mark it.</p>
            <form key={`${spot.id}:${mark?.issues.join()}`} action={markSpot} className="flex flex-col gap-2">
              <input type="hidden" name="department" value={current!.id} />
              <input type="hidden" name="aisle" value={aisle.id} />
              <input type="hidden" name="spot" value={spot.id} />
              <input type="hidden" name="order" value={order} />
              <SubmitButton className="btn" name="what" value="good">All tags correct</SubmitButton>
              <div className="grid grid-cols-2 gap-2">
                {AUDIT_ISSUES.map((issue) => (
                  <label key={issue} className="chip pick text-center leading-tight">
                    <input type="checkbox" name="issue" value={issue} defaultChecked={mark?.issues.includes(issue)} />{issue}
                  </label>
                ))}
              </div>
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
                  aria-current={order === v} className={`chip text-center ${order === v ? "!border-ink !bg-ink text-white" : ""}`}>
                  {label}
                </Link>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {walk.map((s, i) => {
                const startsEven = order === "sides" && s.kind === "bay" && s.num % 2 === 0 && !(walk[i - 1]?.kind === "bay" && walk[i - 1].num % 2 === 0);
                const m = aisle.marks.get(s.id);
                const color = m ? (m.issues.length ? "!border-danger !bg-danger text-white" : "!border-ink !bg-ink text-white") : "";
                const code = spotCode(aisle.label, s.kind, s.num);
                const gap = startsEven && i > 0 ? <div key={`gap-${s.id}`} className="col-span-4 my-1 border-t border-line" /> : null;
                return (
                  <Fragment key={s.id}>
                  {gap}
                  <Link href={`/audit?aisle=${aisle.id}&spot=${s.id}${o}`}
                    aria-label={`${code}, ${m ? (m.issues.length ? "needs a fix" : "checked") : "not checked"}`}
                    className={`chip !px-0 ${color} ${s.id === spot.id ? "outline outline-[3px] outline-ink" : ""}`}>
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
            <p className="muted">Navy is checked, red needs a fix, white is not checked. Bays with no overhead are left out.{order === "sides" && " Odd bays are on the right, even bays on the left."}</p>
          </section>
        </>
      )}

      {problems.length > 0 && (
        <section className="flex flex-col gap-2.5 pt-2">
          <h2>Tag problems to fix: {problems.length}</h2>
          <OpenList items={inAisleBayOrder(problems)} byBay />
        </section>
      )}
      {completed && <DoneList done={completed} back="/audit" />}
    </main>
  );
}
