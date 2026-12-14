import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { SharePdf } from "@/components/SharePdf";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadReport, reportPeople } from "@/lib/report-data";
import { requireUser } from "@/lib/supabase/server";

export default async function Report({ searchParams }: PageProps<"/report">) {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  const query = await searchParams;
  const thisWeek = workWeek(today()).start;
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (i + 1))).concat(thisWeek).sort().reverse();
  const week = typeof query.week === "string" && weeks.includes(query.week) ? query.week : addDays(thisWeek, -7);
  const who = typeof query.who === "string" ? query.who : "";
  const people = current ? await reportPeople(supabase, current.id) : [];
  const chosen = who === "all" || people.some((p) => p.id === who) ? who : "";
  const pages = current && chosen ? await loadReport(supabase, current, week, chosen) : [];
  const url = `/report/pdf?who=${chosen}&week=${week}`;

  return (
    <main className="page">
      <Back />
      <h1>Associate report</h1>
      {current && <DepartmentSwitcher list={list} currentId={current.id} back="/report" />}
      <form className="card">
        <label className="field">Associate
          <select className="input" name="who" defaultValue={chosen || "all"} key={`who:${chosen}`}>
            <option value="all">Everyone, a page each</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="field">Week
          <select className="input" name="week" defaultValue={week} key={`week:${week}`}>
            {weeks.map((w) => <option key={w} value={w}>{shortDate(w)} to {shortDate(addDays(w, 6))}{w === thisWeek ? " (this week)" : ""}</option>)}
          </select>
        </label>
        <button className="btn-light">Preview</button>
      </form>
      {pages.length > 0 && (
        <>
          <p className="muted">Open items are as they stand now. Sales are from the latest review saved.</p>
          <SharePdf url={url} name={`${pages.length === 1 ? pages[0].name : `Department ${current!.number}`} ${week}`} />
          <a href={url} className="btn-light" download>Download PDF</a>
          {pages.map((p, n) => (
            <article key={n} className="card !gap-3">
              <div>
                <h2 className="text-lg">{p.title}</h2>
                <p className="muted">{p.subtitle}</p>
              </div>
              {p.blocks.map((b, i) => (
                <section key={i} className={`${b.boxed ? "rounded-lg border border-[#4f5b66] p-2" : ""} ${b.danger ? "text-[#b91c1c]" : ""}`}>
                  <h3 className="font-bold">{b.heading}</h3>
                  {b.lines.map((line, n) => <p key={n} className="text-sm">{line}</p>)}
                </section>
              ))}
              <p className="muted border-t border-[#d9ddd6] pt-2">Sign-off: daily responsibilities, reviewed with, date</p>
            </article>
          ))}
        </>
      )}
      {current && people.length === 0 && <p className="muted">Add associates first.</p>}
    </main>
  );
}
