import { cookies } from "next/headers";
import { Back } from "@/components/Back";
import { Switch } from "@/components/Switch";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { ReportView } from "@/components/ReportView";
import { SharePdf } from "@/components/SharePdf";
import { SWITCHES } from "@/lib/switches";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadReport, reportPeople } from "@/lib/report-data";
import { pageUser } from "@/lib/supabase/server";

export default async function Report({ searchParams }: PageProps<"/report">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const query = await searchParams;
  const thisWeek = workWeek(today()).start;
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (i + 1))).concat(thisWeek).sort().reverse();
  const week = typeof query.week === "string" && weeks.includes(query.week) ? query.week : thisWeek;
  const who = typeof query.who === "string" ? query.who : "";
  const people = current ? await reportPeople(supabase, current.id) : [];
  const chosen = who === "all" || people.some((p) => p.id === who) ? who : "";
  const jar = await cookies();
  const byBay = jar.get(SWITCHES["report-bays"])?.value === "1";
  const colors = jar.get(SWITCHES["report-colors"])?.value === "1";
  const pages = current && chosen ? await loadReport(supabase, current, week, chosen, byBay) : [];
  const url = `/report/pdf?who=${chosen}&week=${week}${byBay ? "&bays=1" : ""}${colors ? "&colors=1" : ""}`;

  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Associate report</h1>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/report" />}
      </header>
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
          <div className="card">
            <Switch name="report-bays" on={byBay} label="Group by bay, lowest first" />
            <Switch name="report-colors" on={colors} label="Color tags (off for black and white)" />
          </div>
          <p className="muted">Open items are as they stand now. Sales are from the latest review saved.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <SharePdf url={url} name={`${pages.length === 1 ? pages[0].name : `Department ${current!.number}`} ${week}`} />
            <a href={url} className="btn-light !min-h-[52px]" download>Download PDF</a>
          </div>
          {pages.map((p, n) => <ReportView key={n} page={p} colors={colors} />)}
        </>
      )}
      {current && people.length === 0 && <p className="muted">Add associates first.</p>}
    </main>
  );
}
