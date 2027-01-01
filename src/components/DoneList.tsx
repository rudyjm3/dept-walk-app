import { Link } from "@/components/Link";
import { Tags } from "@/components/Tags";
import { reopenItem } from "@/app/open/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { groupByBay } from "@/lib/bay-order";
import { stamp } from "@/lib/dates";
import { DONE_LIMIT, type DoneItem, type DoneItems } from "@/lib/open-items";

const WHO: Record<string, string> = { associate: "Associate did it", me: "I did it", walk: "Closed by a walk" };

/**
 * What was completed this work week, closed until tapped, with a link to the weeks before.
 * It starts empty each Monday. Undo puts an item back on the open list.
 */
export function DoneList({ done, back }: { done: DoneItems; back: string }) {
  if (!done.total && !done.earlier) return null;
  return (
    <section className="card">
      {done.total ? (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Completed this week ({done.total})</summary>
          {done.total > done.items.length && (
            <p className="muted">Only the latest {DONE_LIMIT} are here. <Link href={done.history} className="font-semibold text-brand underline">See all {done.total}</Link></p>
          )}
          <DoneRows items={done.items} back={back} />
        </details>
      ) : <p className="font-semibold">Nothing completed yet this week</p>}
      {done.earlier > 0 && (
        <Link href={done.history} className="flex min-h-11 items-center self-start font-semibold text-brand underline underline-offset-4">
          {done.lastWeek ? `${done.lastWeek} completed last week` : "Completed in earlier weeks"} ›
        </Link>
      )}
    </section>
  );
}

/** Completed items with each bay's together, lowest bay first. */
export function DoneRows({ items, back }: { items: DoneItem[]; back: string }) {
  return groupByBay(items).map((g) => (
    <section key={g.where} className="mt-2 border-t border-line pt-2">
      <h3 className="font-display text-xl font-bold leading-tight">{g.where}</h3>
      {g.items.map((i) => <DoneRow key={i.key} item={i} back={back} />)}
    </section>
  ));
}

function DoneRow({ item: i, back }: { item: DoneItem; back: string }) {
  const body = (
    <>
      {i.retired && <span className="muted">No longer on the aisle</span>}
      <span className="my-1 flex flex-wrap items-center gap-1.5">
        <Tags tags={i.tags} />
        {(i.place || i.note) && <span className="muted">{[i.place, i.note].filter(Boolean).join(" · ")}</span>}
      </span><span className="muted">{i.byName ? `Done by ${i.byName}${i.approved ? ", approved by you" : ""}` : WHO[i.by ?? ""] ?? "Marked fixed"} · {stamp(i.at)}</span>
    </>
  );
  return (
    <div className="flex flex-col gap-1 pt-1.5 [&+&]:mt-2 [&+&]:border-t [&+&]:border-dashed [&+&]:border-line">
      {i.retired ? <div>{body}</div> : <Link href={i.href ?? `/bays/${i.spotId}`}>{body}</Link>}
      {i.canUndo && (
        <form action={reopenItem}>
          <input type="hidden" name="id" value={i.key} />
          <input type="hidden" name="back" value={back} />
          <SubmitButton busy="Undoing…" className="chip w-full">Undo, not done yet</SubmitButton>
        </form>
      )}
    </div>
  );
}
