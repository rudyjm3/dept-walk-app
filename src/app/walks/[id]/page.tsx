import { aisleName } from "@/lib/desk";
import { SubmitButton } from "@/components/SubmitButton";
import { Link } from "@/components/Link";
import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { deleteWalk } from "@/app/walk/actions";
import { ClearDraft } from "@/components/ClearDraft";
import { Notice } from "@/components/Notice";
import { DoneList } from "@/components/DoneList";
import { FilteredOpenList } from "@/components/FilteredOpenList";
import { Tags } from "@/components/Tags";
import { tagWords } from "@/lib/bay-walk";
import { AISLE_NOTE, CHECKS, STATUS_LABEL, type Status } from "@/lib/checks";
import { serverNow, shortDate } from "@/lib/dates";
import { inBayOrder, loadBayViewItems, loadDoneItems, loadEarlierOpen, loadOpenItems } from "@/lib/open-items";
import { sortSpots, spotCode, type SpotKind } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

type WalkRow = {
  walked_on: string;
  aisles: { id: string; label: string };
  /** The bays looked at. A walk from the old form has none. */
  walk_spots: { note: string; spots: { id: string; kind: SpotKind; num: number } }[];
  walk_checks: {
    check_key: string;
    status: Status;
    note: string;
    walk_check_spots: { issues: string[]; carried: boolean; spots: { id: string; kind: SpotKind; num: number } }[];
  }[];
};

export default async function WalkSummary({ params, searchParams }: PageProps<"/walks/[id]">) {
  const { id } = await params;
  const supabase = await pageUser();
  const { data } = await supabase
    .from("walks")
    .select("walked_on, aisles(id, label), walk_spots(note, spots(id, kind, num)), walk_checks(check_key, status, note, walk_check_spots(issues, carried, spots(id, kind, num)))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const walk = data as unknown as WalkRow;
  const { saved, error } = await searchParams;
  // Everything still open in the aisle, however it was flagged, as under the map.
  const [items, done, marks, earlier] = await Promise.all([
    loadOpenItems(supabase, { aisle: walk.aisles.id }),
    loadDoneItems(supabase, { aisle: walk.aisles.id }),
    loadBayViewItems(supabase, walk.aisles.id, walk.walked_on),
    loadEarlierOpen(supabase, walk.aisles.id),
  ]);
  const marked = inBayOrder(marks);
  const found = CHECKS.flatMap((c) => {
    const row = walk.walk_checks.find((r) => r.check_key === c.key);
    return row ? [{ ...row, label: c.label }] : [];
  });
  // Bays still open for a question from other walks, not repeated where this walk marked them itself.
  const stillOpen = (checkKey: string, own: { spots: { id: string } }[]) => {
    const mine = new Set(own.map((s) => s.spots.id));
    const groups = new Map<string, typeof earlier>();
    for (const e of sortSpots(earlier.filter((e) => e.checkKey === checkKey && !mine.has(e.spotId)))) {
      groups.set(e.walkedOn ?? "", [...(groups.get(e.walkedOn ?? "") ?? []), e]);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([walkedOn, spots]) => ({ walkedOn, spots }));
  };

  // A walk done bay by bay reads the same way it was walked: what was tagged at each bay.
  const looked = walk.walk_spots;
  const byBay = looked.length > 0 || (walk.walk_checks.length > 0 && walk.walk_checks.every((c) => c.check_key === AISLE_NOTE));
  const at = (id: string, carried: boolean) => Object.fromEntries(CHECKS.flatMap((c) => {
    const mark = walk.walk_checks.find((r) => r.check_key === c.key)?.walk_check_spots.find((s) => s.spots.id === id && s.carried === carried);
    return mark ? [[c.key, mark.issues]] : [];
  }));
  const seen = looked.map((s) => ({ ...s.spots, note: s.note, tags: at(s.spots.id, false), open: at(s.spots.id, true) }));
  const tagged = sortSpots(seen.filter((s) => Object.keys(s.tags).length || s.note));
  const still = seen.filter((s) => !Object.keys(s.tags).length && Object.keys(s.open).length).length;
  const fine = seen.filter((s) => !Object.keys(s.tags).length && !Object.keys(s.open).length).length;
  const aisleNote = walk.walk_checks.find((c) => c.check_key === AISLE_NOTE)?.note;

  return (
    <main className="page">
      <header className="band">
        <Back />
        {saved && <ClearDraft aisleId={String(saved)} />}
        <div>
          <h1>{aisleName(walk.aisles.label)}</h1>
          <p className="muted">Walked {shortDate(walk.walked_on)}</p>
        </div>
      </header>
      <div className="flex gap-2">
        <Link href={`/walks/${id}/edit`} className="btn-light flex-1">Edit this walk</Link>
        <form action={deleteWalk} className="flex">
          <input type="hidden" name="walk" value={id} />
          <input type="hidden" name="label" value={walk.aisles.label} />
          <SubmitButton busy="Deleting…" confirm={`Delete the ${aisleName(walk.aisles.label)} walk from ${shortDate(walk.walked_on)}? What you marked in bay view in this aisle that day is removed too. This cannot be undone.`}
            className="w-24 cursor-pointer rounded-lg border border-danger bg-white font-semibold text-danger">
            Delete
          </SubmitButton>
        </form>
      </div>
      <Notice error={error} />
      <section className="flex flex-col gap-2.5 pt-1">
        <h2>Open in this aisle now: {items.length}</h2>
        <p className="muted">From this walk, earlier walks and bay view.</p>
        {items.length > 0 && <FilteredOpenList items={items} loaded={serverNow()} />}
      </section>
      <DoneList done={done} back={`/walks/${id}`} />
      <h2>What this walk recorded</h2>
      {byBay && (
        <section className="card">
          <p>{looked.length} bays and caps looked at: <strong>{fine} good</strong>, {tagged.filter((s) => Object.keys(s.tags).length).length} tagged{still ? `, ${still} still open from before` : ""}.</p>
          {tagged.map((s) => (
            <Link key={s.id} href={`/bays/${s.id}`} className="press flex gap-3.5 border-t border-line py-2 leading-snug">
              <strong className="w-[72px] flex-none font-display text-[23px] leading-none">{spotCode(walk.aisles.label, s.kind, s.num)}</strong>
              <span className="min-w-0 flex-1"><strong className="font-semibold">{tagWords(s.tags) || "Good"}</strong>{s.note && <span className="block break-words text-muted">{s.note}</span>}</span>
            </Link>
          ))}
          {aisleNote && <p className="border-t border-line pt-2"><strong>Whole aisle:</strong> {aisleNote}</p>}
        </section>
      )}
      {!byBay && found.every((r) => r.status === "not_checked") && <p className="muted">Only bay view marks so far.</p>}
      {!byBay && found.map((r) => (
        <section key={r.check_key} className="card">
          <div className="flex justify-between gap-2">
            <h2>{r.label}</h2>
            <strong className={r.status === "needs_work" ? "text-warn" : "muted"}>{STATUS_LABEL[r.status]}</strong>
          </div>
          {r.walk_check_spots.length > 0 && (
            <p>{sortSpots(r.walk_check_spots.map((s) => s.spots)).map((s) => spotCode(walk.aisles.label, s.kind, s.num)).join(", ")}</p>
          )}
          {r.note && <p className="muted">{r.note}</p>}
          {stillOpen(r.check_key, r.walk_check_spots).map((g) => (
            <div key={g.walkedOn} className="flex flex-col gap-2 rounded-lg bg-ground p-3">
              <span className="muted">
                {r.status === "needs_work" ? "Also still open" : "Still open"} from {g.walkedOn ? `the walk on ${shortDate(g.walkedOn)}` : "an earlier walk"}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {g.spots.map((e) => (
                  <Link key={e.spotId} href={`/bays/${e.spotId}`} className="chip px-3">{spotCode(walk.aisles.label, e.kind, e.num)}</Link>
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
      {marked.length > 0 && (
        <section className="card">
          <h2>Marked in bay view that day</h2>
          {marked.map((i) => (
            <Link key={i.key} href={`/bays/${i.spotId}`} className="border-t border-line pt-2">
              <strong>{i.where}</strong>{i.done && <span className="muted"> · done</span>}
              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                <Tags tags={i.tags} />
                {(i.place || i.note) && <span className="muted">{[i.place, i.note].filter(Boolean).join(" · ")}</span>}
              </span>
            </Link>
          ))}
        </section>
      )}
      <Link href="/walk" className="btn">Walk another aisle</Link>
    </main>
  );
}
