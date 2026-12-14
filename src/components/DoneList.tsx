import Link from "next/link";
import { stamp } from "@/lib/dates";
import { DONE_LIMIT, type DoneItems } from "@/lib/open-items";

const WHO: Record<string, string> = { associate: "Associate did it", me: "I did it", walk: "Closed by a walk" };

/** What has been completed, closed until tapped. */
export function DoneList({ done }: { done: DoneItems }) {
  if (!done.total) return null;
  return (
    <details className="card">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Completed items ({done.total})</summary>
      {done.total > done.items.length && <p className="muted">The latest {DONE_LIMIT} are shown.</p>}
      {done.items.map((i) => {
        const style = "mt-2 block border-t border-[#d9ddd6] pt-2";
        const body = (
          <>
            <strong>{i.where}</strong>{i.retired && <span className="muted"> · no longer on the aisle</span>}
            <br />{i.what}
            {i.note && <span className="muted"> · {i.note}</span>}
            <br /><span className="muted">{WHO[i.by ?? ""] ?? "Marked fixed"} · {stamp(i.at)}</span>
          </>
        );
        return i.retired
          ? <div key={i.key} className={style}>{body}</div>
          : <Link key={i.key} href={`/bays/${i.spotId}`} className={style}>{body}</Link>;
      })}
    </details>
  );
}
