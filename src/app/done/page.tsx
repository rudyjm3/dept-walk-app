import { aisleName } from "@/lib/desk";
import { Link } from "@/components/Link";
import { notFound, redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DoneRow } from "@/components/DoneList";
import { Notice } from "@/components/Notice";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { doneWeeks, WEEKS_KEPT } from "@/lib/done-weeks";
import { loadDoneTimes, loadDoneWeek, type DoneScope } from "@/lib/open-items";
import { spotCode, type SpotKind } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/;

/** Completed items week by week, for a department, an aisle, a bay or the bear tag audit. */
export default async function Done({ searchParams }: PageProps<"/done">) {
  const supabase = await pageUser();
  const query = await searchParams;
  const id = (name: "aisle" | "spot") => { const v = query[name]; return typeof v === "string" && UUID.test(v) ? v : null; };
  const [aisle, spot, audit] = [id("aisle"), id("spot"), query.audit === "1"];

  let where: DoneScope;
  let from: { href: string; label: string };
  let title: string;
  let scope = "";
  if (spot) {
    const { data } = await supabase.from("spots").select("kind, num, aisles(label)").eq("id", spot).maybeSingle();
    if (!data) notFound();
    const code = spotCode((data.aisles as unknown as { label: string }).label, data.kind as SpotKind, data.num);
    [where, title, scope, from] = [{ spot }, `${code} completed`, `spot=${spot}`, { href: `/bays/${spot}`, label: code }];
  } else if (aisle) {
    const { data } = await supabase.from("aisles").select("label").eq("id", aisle).maybeSingle();
    if (!data) notFound();
    [where, title, scope, from] = [{ aisle }, `${aisleName(data.label)} completed`, `aisle=${aisle}`, { href: `/aisles/${aisle}`, label: `${aisleName(data.label)} map` }];
  } else {
    const { current } = await getDepartments(supabase);
    if (!current) redirect("/setup");
    where = { department: current.id };
    [title, scope, from] = audit
      ? ["Bear tag audit completed", "audit=1", { href: "/audit", label: "Bear tag audit" }]
      : ["Completed items", "", { href: "/open", label: "Open items" }];
  }

  const weeks = doneWeeks(await loadDoneTimes(supabase, where, audit));
  const shown = weeks.filter((w) => w.canOpen);
  const older = weeks.filter((w) => !w.canOpen);
  const open = shown.find((w) => w.start === query.week) ?? null;
  const items = open ? await loadDoneWeek(supabase, where, open.start, audit) : [];
  const aisles = [...new Set(items.map((i) => i.aisle))];

  const thisWeek = workWeek(today()).start;
  const name = (start: string) => (start === thisWeek ? "This week" : start === addDays(thisWeek, -7) ? "Last week" : "");
  // Without weekdays, so a week fits on one line of a phone.
  const day = (date: string) => shortDate(date).split(", ")[1];
  const dates = (start: string) => `${day(start)} to ${day(addDays(start, 6))}`;
  const link = (week?: string) => { const q = [scope, week && `week=${week}`].filter(Boolean).join("&"); return `/done${q && `?${q}`}`; };

  if (open) {
    return (
      <main className="page">
        <header className="band">
          <Back href={link()} label="All weeks" />
          <div>
            <h1>{name(open.start) || title}</h1>
            <p className="muted">{title} · {dates(open.start)} · {items.length} {items.length === 1 ? "item" : "items"}</p>
          </div>
        </header>
        <Notice error={query.error} />
        {aisles.map((label) => {
          const list = items.filter((i) => i.aisle === label);
          return (
            <section key={label} className="card">
              <h2>{aisleName(label)} <span className="muted">· {list.length} completed</span></h2>
              {list.map((i) => <DoneRow key={i.key} item={i} back={link(open.start)} />)}
            </section>
          );
        })}
      </main>
    );
  }
  return (
    <main className="page">
      <header className="band">
        <Back {...from} />
        <h1>{title}</h1>
      </header>
      <Notice error={query.error} />
      <section className="card !gap-0">
        <h2 className="pb-2">Tap a week to see its items</h2>
        {shown.length === 0 && <p className="muted">Nothing completed in the last {WEEKS_KEPT} weeks.</p>}
        {shown.map((w) => (
          <Link key={w.start} href={link(w.start)} className="flex min-h-14 items-center justify-between gap-3 border-t border-line py-2">
            <span>
              {name(w.start) && <strong className="block">{name(w.start)}</strong>}
              <span className={name(w.start) ? "muted" : "font-semibold"}>{dates(w.start)}</span>
            </span>
            <span className="whitespace-nowrap font-semibold text-brand">{w.count} completed ›</span>
          </Link>
        ))}
      </section>
      {older.length > 0 && (
        <section className="card !gap-0">
          <h2 className="pb-2">Older weeks, count only</h2>
          {older.map((w) => (
            <div key={w.start} className="flex min-h-11 items-center justify-between gap-3 border-t border-line py-2 text-muted">
              <span>{dates(w.start)}</span><span className="whitespace-nowrap">{w.count} completed</span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
