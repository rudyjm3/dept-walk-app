import { monthName, shortDate } from "@/lib/dates";
import { Link } from "./Link";

/** What is left of last month's top and bottom numbers. Due in the first week of the new fiscal month. */
export function TopBottomCard({ month, due, late, parts, href, aisle }: {
  month: string;
  due: string;
  late: boolean;
  parts: { name: string; count: number }[];
  href: string;
  aisle: string;
}) {
  const done = parts.filter((p) => p.count > 0).length;
  const name = monthName(month);
  return (
    <section className={`card border-t-[6px] ${late ? "border-danger" : "border-amber"}`}>
      <p className={`self-start rounded-md px-2 py-0.5 text-sm font-bold ${late ? "bg-danger text-white" : "bg-amber-soft"}`}>
        {late ? `Overdue · was due ${shortDate(due)}` : `Due by ${shortDate(due)}`}
      </p>
      <h2>{late ? `${name} top and bottom is overdue` : `${done ? "Finish" : "Enter"} ${name} top and bottom`}</h2>
      <p className="muted">{aisle} · {late ? "Needs to be reviewed and updated soon" : done ? `${done} of 4 done` : "At least 1 in each, up to 3"}</p>
      <ul>
        {parts.map((p) => (
          <li key={p.name} className="flex justify-between gap-2 border-t border-line py-2">
            <span className="font-semibold">{p.name}</span>
            <span className={p.count ? "text-muted" : late ? "font-bold text-danger" : "font-bold text-warn"}>
              {p.count ? `✓ Done (${p.count} of 3)` : late ? "Overdue" : "Needed"}
            </span>
          </li>
        ))}
      </ul>
      <Link href={href} className="btn">{late ? "Review and update now" : `${done ? "Finish" : "Enter"} sales numbers`}</Link>
    </section>
  );
}
