import { mine } from "@/lib/associate/session";
import { addDays, dayName } from "@/lib/dates";
import { thisMonday } from "@/lib/done-weeks";

type Week = {
  week_start: string; department: string;
  assists: number | null; assist_rank: number; assist_of: number;
  packdowns: number | null; packdown_rank: number; packdown_of: number;
};

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const span = (start: string) => `${dayName(start)} to ${dayName(addDays(start, 6))}`;

function Stat({ name, weeks }: { name: string; weeks: { week: Week; value: number; rank: number; of: number }[] }) {
  const [latest, ...earlier] = weeks;
  return (
    <section className="card">
      <h2>{name}</h2>
      {!latest ? <p className="muted">Nothing entered yet.</p> : (
        <>
          <p className="muted">{span(latest.week.week_start)}</p>
          <div className="flex items-end justify-between gap-2">
            <strong className="font-display text-[64px] leading-none">{latest.value}</strong>
            <span className="rounded-md bg-amber-soft px-2.5 py-1 text-xl font-bold">{ordinal(latest.rank)} of {latest.of}</span>
          </div>
          {earlier.map(({ week, value, rank, of }) => (
            <p key={`${week.department}:${week.week_start}`} className="flex justify-between gap-2 border-t border-line pt-2">
              <span>{span(week.week_start)}</span><span><strong>{value}</strong> · {ordinal(rank)} of {of}</span>
            </p>
          ))}
        </>
      )}
    </section>
  );
}

export default async function Numbers() {
  // Only finished weeks, as in the supervisor's report.
  const weeks = await mine<Week[]>("associate_numbers", { p_before: thisMonday() });
  return (
    <main className="page">
      <header className="band"><div><h1>My numbers</h1><p className="text-[#c6d5e4]">By week</p></div></header>
      <Stat name="Aisle assist" weeks={weeks.flatMap((w) => (w.assists === null ? [] : [{ week: w, value: w.assists, rank: w.assist_rank, of: w.assist_of }]))} />
      <Stat name="SKU pack down logged" weeks={weeks.flatMap((w) => (w.packdowns === null ? [] : [{ week: w, value: w.packdowns, rank: w.packdown_rank, of: w.packdown_of }]))} />
      <p className="muted">Entered by your supervisor. Coworkers&apos; names are never shown.</p>
    </main>
  );
}
