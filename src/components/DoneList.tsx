import Link from "next/link";
import { Tags } from "@/components/Tags";
import { reopenItem } from "@/app/open/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { stamp } from "@/lib/dates";
import { DONE_LIMIT, type DoneItems } from "@/lib/open-items";

const WHO: Record<string, string> = { associate: "Associate did it", me: "I did it", walk: "Closed by a walk" };

/** What has been completed, closed until tapped. Undo puts an item back on the open list. */
export function DoneList({ done, back }: { done: DoneItems; back: string }) {
  if (!done.total) return null;
  return (
    <details className="card">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Completed items ({done.total})</summary>
      {done.total > done.items.length && <p className="muted">The latest {DONE_LIMIT} are shown.</p>}
      {done.items.map((i) => {
        const body = (
          <>
            <strong>{i.where}</strong>{i.retired && <span className="muted"> · no longer on the aisle</span>}
            <span className="my-1 flex flex-wrap items-center gap-1.5">
              <Tags tags={i.tags} />
              {(i.place || i.note) && <span className="muted">{[i.place, i.note].filter(Boolean).join(" · ")}</span>}
            </span><span className="muted">{WHO[i.by ?? ""] ?? "Marked fixed"} · {stamp(i.at)}</span>
          </>
        );
        return (
          <div key={i.key} className="mt-2 flex flex-col gap-1 border-t border-[#d9ddd6] pt-2">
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
      })}
    </details>
  );
}
