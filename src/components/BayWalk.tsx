"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveWalk } from "@/app/walk/actions";
import {
  counts, EMPTY_WALK, isAisleNote, looked, stillOpen, stopName, tagged, taggedStops, tagWords, tidy, toSend, type BayWalk as Walk, type WalkOpen,
} from "@/lib/bay-walk";
import { aisleName, DESK_SPOTS, DESK_STACKS, inAisle } from "@/lib/desk";
import { shortDate, today } from "@/lib/dates";
import { dequeue, enqueue, sendWalk, type QueuedWalk, type WalkAisle } from "@/lib/offline";
import { inBayOrder } from "@/lib/open-items";
import { spotCode } from "@/lib/spots";
import { AislePlan } from "./AislePlan";
import { RETURN_KEY } from "./BackToWalk";
import { BayPanel } from "./BayPanel";
import { Link } from "./Link";
import { toast } from "./OfflineSync";
import { SubmitButton } from "./SubmitButton";

export const draftKey = (aisleId: string) => `bay-walk:${aisleId}`;

type View = "aisle" | "bay" | "end";
type Draft = { on: string; walk: Walk; view: View; at: string };

const read = (store: () => Storage, key: string): Draft | null => {
  try { return JSON.parse(store().getItem(key) ?? "null"); } catch { return null; }
};

/**
 * Walking an aisle bay by bay: tap what is wrong at each stop, one note for it, then the next, up the
 * right side and back down the left. On a tablet the aisle and the bay sit side by side.
 */
export function BayWalk({ aisle, open, saved, bayView = false, error, children }: {
  aisle: WalkAisle; open: WalkOpen[];
  /** A saved walk being corrected. */
  saved?: { id: string; walk: Walk; on: string };
  /** Whether bay view can be opened, which needs signal. */
  bayView?: boolean;
  error?: React.ReactNode;
  /** Shown above the aisle. */
  children?: React.ReactNode;
}) {
  const stops = aisle.stops;
  const [walk, setWalk] = useState<Walk>(saved?.walk ?? EMPTY_WALK);
  const [view, setView] = useState<View>("aisle");
  const [at, setAt] = useState(stops[0]?.id ?? "");
  const [loaded, setLoaded] = useState(false);
  const [old, setOld] = useState<Draft | null>(null);
  const [sending, setSending] = useState(false);
  const [held, setHeld] = useState<"" | "offline" | "locked">("");
  const [problem, setProblem] = useState("");
  const top = useRef<HTMLDivElement>(null);
  // One id per walk, so sending it twice stores it once.
  const walkId = useRef("");
  const router = useRouter();

  const editKey = saved ? `walk-edit:${saved.id}` : "";
  const resume = (d: Draft) => {
    setWalk(tidy({ ...EMPTY_WALK, ...d.walk }, stops, open));
    if (stops.some((s) => s.id === d.at)) { setAt(d.at); setView(d.view); }
  };

  // The walk is kept on this device as it goes, so a locked screen, lost signal or a look at bay view loses nothing.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- read once, after the server render */
    try { sessionStorage.removeItem(RETURN_KEY); } catch {}
    if (editKey) {
      const left = read(() => sessionStorage, editKey);
      try { sessionStorage.removeItem(editKey); } catch {}
      if (left) resume(left);
    } else {
      const draft = read(() => localStorage, draftKey(aisle.id));
      if (draft?.on === today()) resume(draft);
      else if (draft) setOld(draft);
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the aisle or walk changes
  }, [aisle.id, editKey]);

  const draft = (): Draft => ({ on: today(), walk, view, at });
  const started = walk.seen.length > 0 || Object.keys(walk.tags).length > 0 || walk.fixed.length > 0 || !!walk.note || Object.values(walk.notes).some(Boolean);
  useEffect(() => {
    if (!loaded || saved || old || !started) return;
    try { localStorage.setItem(draftKey(aisle.id), JSON.stringify(draft())); } catch {}
  });

  const clear = () => {
    try { localStorage.removeItem(draftKey(aisle.id)); } catch {}
    setWalk(EMPTY_WALK); setOld(null); setView("aisle"); setAt(stops[0]?.id ?? "");
  };
  const leave = () => {
    try {
      if (editKey) sessionStorage.setItem(editKey, JSON.stringify(draft()));
      sessionStorage.setItem(RETURN_KEY, `${aisle.id}|${location.pathname}`);
    } catch {}
  };

  const change = (patch: Partial<Walk>) => setWalk((w) => ({ ...w, ...patch }));
  const go = (next: View, id = at) => {
    setView(next); setAt(id);
    // Each bay starts from its top, just under the header that stays put.
    requestAnimationFrame(() => { if (top.current && top.current.getBoundingClientRect().top < 0) window.scrollTo({ top: 0 }); });
  };

  const i = Math.max(0, stops.findIndex((s) => s.id === at));
  const stop = stops[i];
  const following = stops[i + 1];
  const code = (s = stop) => spotCode(aisle.label, s.kind, s.num);
  const n = useMemo(() => counts(walk, stops, open), [walk, stops, open]);
  const unseen = stops.filter((s) => !looked(walk, s.id));
  const first = unseen[0];
  const right = stops.slice(0, aisle.turn);
  const onRight = right.some((s) => !looked(walk, s.id));
  const rest = (onRight ? right : stops.slice(aisle.turn)).filter((s) => !looked(walk, s.id));
  const notes = open.filter(isAisleNote);

  const see = (ids: string[]) => [...new Set([...walk.seen, ...ids])];
  const next = () => {
    change({ seen: see([stop.id]) });
    if (following) go("bay", following.id); else go("end");
  };
  const restGood = () => {
    const seen = see(rest.map((s) => s.id));
    change({ seen });
    const then = stops.find((s) => !seen.includes(s.id) && !tagged(walk, s.id).length);
    if (then) setAt(then.id);
  };

  // A new walk is stored on the tablet first, then sent. With no signal it waits there.
  const submit = async () => {
    if (sending) return;
    setSending(true);
    setProblem("");
    walkId.current ||= crypto.randomUUID();
    const queued: QueuedWalk = { id: walkId.current, aisle: aisle.id, label: aisle.label, on: today(), at: new Date().toISOString(), ...toSend(walk, stops, open) };
    try {
      enqueue(queued);
    } catch {
      setProblem("This tablet could not store the walk. Everything you marked is still here.");
      setSending(false);
      return;
    }
    const result = await sendWalk(queued);
    if (result.status === "rejected") {
      dequeue(queued.id);
      setProblem("The walk did not save. Everything you marked is still here; try again.");
      setSending(false);
      return;
    }
    setLoaded(false);
    try { localStorage.removeItem(draftKey(aisle.id)); } catch {}
    if (result.status === "saved") {
      dequeue(queued.id);
      toast("Walk saved.");
      router.push(`/walks/${result.walk}?saved=${aisle.id}`);
      router.refresh();
      return;
    }
    setHeld(result.status);
    setSending(false);
  };

  if (!stop) return <main className="page"><header className="band"><h1>{aisleName(aisle.label)}</h1></header><p className="card">This has no bays to walk yet.</p></main>;
  if (held) return (
    <main className="page">
      <header className="band"><h1>{aisleName(aisle.label)}</h1></header>
      <div role="status" className="card !border-2 !border-amber">
        <h2>Saved on this tablet</h2>
        <p>{held === "locked" ? "It sends after you unlock the app." : "No signal. It sends on its own when the signal is back."}</p>
        {/* A full load, so it works whether or not there is signal. */}
        <a href={held === "locked" ? "/unlock" : "/walk"} className="btn">{held === "locked" ? "Unlock" : "Walk another aisle"}</a>
      </div>
    </main>
  );

  const tags = tagged(walk, stop.id).length;
  const good = tags ? `Save ${tags} ${tags === 1 ? "tag" : "tags"}` : stillOpen(open, walk, stop.id).length ? "Still open" : "Good";
  const where = stop.kind === "end_cap" ? "End cap" : stop.kind === "side_cap" ? "Side cap" : aisle.desk ? DESK_SPOTS[stop.num]?.name : aisle.oneRun ? "Bay" : i < aisle.turn ? "Walking up" : "Walking back";
  const progress = `${stops.length - unseen.length} of ${stops.length} looked at`;
  const headButton = "press min-h-11 cursor-pointer rounded-lg border-[1.5px] border-[#6f8ba6] px-3.5 font-semibold text-white";
  const foot = "sticky bottom-0 z-10 mt-auto flex flex-none gap-2 border-t border-line bg-white px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3.5";
  const second = "press min-h-14 w-24 flex-none cursor-pointer rounded-lg border-[1.5px] border-edge bg-white px-2 font-semibold leading-tight";
  const main = "btn min-h-14 flex-1 !px-2 text-center leading-tight";
  const lists = [["good", n.good], ["tagged now", n.tagged], ["still open", n.open], ["not seen", n.left]] as const;

  return (
    <main className="flex min-h-dvh flex-col bg-white">
      <div ref={top} />
      <header className="sticky top-0 z-20 flex flex-col gap-3 bg-ink px-4 pb-3.5 pt-3 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="!text-[32px] !leading-none">
              {view === "end" ? "Check and save" : view === "bay" ? <><span className="md:hidden">{code()}</span><span className="hidden md:inline">{aisle.desk ? code() : `Aisle ${aisle.label}, ${code()}`}</span></> : aisleName(aisle.label)}
            </h1>
            <p className="mt-1 text-[15px] text-[#c6d5e4]">{view === "bay" ? `${where}, ${i + 1} of ${stops.length}` : saved ? `Walked ${shortDate(saved.on)}. ${progress}` : progress}</p>
          </div>
          <div className="flex flex-none gap-2">
            {view === "bay" && <button type="button" className={`${headButton} md:hidden`} onClick={() => go("aisle")}>{aisle.desk ? "Desk" : "Aisle"}</button>}
            {view === "aisle" && (saved
              ? <Link href={`/walks/${saved.id}`} className={`${headButton} flex items-center`}>Close</Link>
              // A full load with no signal, since the other pages are not on the tablet.
              : bayView ? <Link href="/walk" className={`${headButton} flex items-center`}>Aisles</Link> : null)}
            {view !== "end" && <button type="button" className={headButton} onClick={() => go("end")}>Finish</button>}
          </div>
        </div>
        <div aria-hidden className="mx-auto flex w-full max-w-5xl gap-[3px]">
          {stops.map((s) => (
            <span key={s.id} className={`h-[7px] flex-1 rounded-[2px] ${tagged(walk, s.id).length ? "bg-amber" : walk.seen.includes(s.id) ? "bg-[#8fb0f0]" : view === "bay" && s.id === at ? "bg-white" : "bg-[#3d5873]"}`} />
          ))}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col md:flex-row">
        <div className={`${view === "aisle" ? "flex" : "hidden"} flex-1 flex-col md:flex md:w-[390px] md:flex-none md:border-r md:border-line`}>
          <div className="flex flex-col gap-3 px-4 pb-4 pt-3.5">
            {error}
            {old && (
              <div className="flex flex-col gap-2 rounded-lg bg-amber-soft p-3">
                <p><strong>Unfinished walk from {shortDate(old.on)}.</strong> It was never saved.</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" className="btn-light" onClick={() => { resume(old); setOld(null); }}>Carry on with it</button>
                  <button type="button" className="btn-light" onClick={clear}>Start over</button>
                </div>
              </div>
            )}
            {children}
            <AislePlan aisle={aisle} walk={walk} open={open} current={at} showCurrent={view === "bay"} onPick={(id) => go("bay", id)} />
            {started && !saved && !old && (
              <button type="button" className="min-h-11 cursor-pointer self-start font-semibold text-muted underline"
                onClick={() => { if (window.confirm("Clear everything marked on this walk and start over?")) clear(); }}>Start this walk over</button>
            )}
          </div>
          <div className={foot}>
            <button type="button" className={`${second} !w-[132px]`} disabled={!rest.length} onClick={restGood}>
              {rest.length ? (aisle.desk ? "Rest of desk good" : aisle.oneRun ? "Rest of aisle good" : `Rest of ${onRight ? "right" : "left"} side good`) : (aisle.desk ? "All done" : "All bays done")}
            </button>
            <button type="button" className={main} onClick={() => (first ? go("bay", first.id) : go("end"))}>
              {first ? `${first === stops[0] ? "Start" : "Continue"} at ${stopName(first)}` : "Check and save"}
            </button>
          </div>
        </div>

        {/* Beside the aisle on a tablet, even before the first bay is picked. */}
        <div className={`${view === "bay" ? "flex" : view === "aisle" ? "hidden md:flex" : "hidden"} min-w-0 flex-1 flex-col`}>
          <div className={view === "aisle" ? "hidden px-4 pt-3.5 md:block" : "hidden"}><h2 className="!text-[28px]">{code()}</h2></div>
          <BayPanel key={stop.id} stop={stop} code={code()} hasClipStrips={aisle.hasClipStrips} wingStacks={!aisle.desk || stop.num === DESK_STACKS} walk={walk} open={open} change={change} onBayView={bayView ? leave : undefined} />
          <div className={foot}>
            <button type="button" className={second} onClick={() => (i ? go("bay", stops[i - 1].id) : go("aisle"))}>{i ? stopName(stops[i - 1]) : aisle.desk ? "Desk" : "Aisle"}</button>
            <button type="button" className={main} onClick={next}>{good}{following ? `, next ${stopName(following)}` : ", finish"}</button>
          </div>
        </div>

        {view === "end" && (
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-col gap-4 px-4 pb-5 pt-4">
              <dl className="grid grid-cols-4 gap-2">
                {lists.map(([name, value]) => (
                  <div key={name} className="flex flex-col-reverse justify-end rounded-lg bg-ground p-2.5">
                    <dt className="text-[15px] leading-tight text-muted">{name}</dt><dd className="font-display text-[36px] font-bold leading-none">{value}</dd>
                  </div>
                ))}
              </dl>
              {n.left > 0 && (
                <div className="flex items-center gap-2.5">
                  <p className="min-w-0 flex-1 leading-snug">Not looked at: {inBayOrder(unseen).map(stopName).join(", ")}</p>
                  <button type="button" className="btn-light !min-h-11 flex-none" onClick={() => change({ seen: see(unseen.map((s) => s.id)) })}>Mark them good</button>
                </div>
              )}
              {n.tagged > 0 && (
                <div>
                  {taggedStops(walk, stops).map((s) => (
                    <button key={s.id} type="button" onClick={() => go("bay", s.id)} className="flex w-full cursor-pointer gap-3.5 border-t border-line py-3 text-left leading-snug">
                      <strong className="w-[72px] flex-none font-display text-[23px] leading-none">{code(s)}</strong>
                      <span className="min-w-0 flex-1"><strong className="font-semibold">{tagWords(walk.tags[s.id])}</strong>
                        {walk.notes[s.id] && <span className="block break-words text-muted">{walk.notes[s.id]}</span>}</span>
                    </button>
                  ))}
                </div>
              )}
              {notes.map((o) => {
                const fixed = walk.fixed.includes(o.id);
                return (
                  <div key={o.id} className="flex items-center gap-2.5 rounded-lg bg-ground px-3 py-2">
                    <p className="min-w-0 flex-1 leading-snug"><strong>{o.tags.join(", ")}</strong> <span className="text-sm font-semibold text-[#7a2e0e]">{o.since || "Still open"}</span>
                      {o.detail && <span className="block break-words">{o.detail}</span>}</p>
                    <button type="button" aria-pressed={fixed} onClick={() => change({ fixed: fixed ? walk.fixed.filter((id) => id !== o.id) : [...walk.fixed, o.id] })}
                      className={`min-h-11 flex-none cursor-pointer rounded-lg border-[1.5px] px-3.5 font-semibold ${fixed ? "border-ink bg-ink text-white" : "border-edge bg-white"}`}>{fixed ? "✓ Fixed" : "Fixed?"}</button>
                  </div>
                );
              })}
              <label className="field">Note for {aisle.desk ? inAisle(aisle.label) : "the whole aisle"}
                <textarea className="input py-2.5" rows={2} maxLength={1000} value={walk.note} onChange={(e) => change({ note: e.target.value })} />
              </label>
              {problem && <p role="alert" className="error">{problem}</p>}
            </div>
            <div className={foot}>
              <button type="button" className={second} onClick={() => go("aisle")}>Back</button>
              {saved ? (
                <form action={saveWalk} className="flex flex-1">
                  <input type="hidden" name="walk" value={saved.id} />
                  <input type="hidden" name="sent" value={JSON.stringify(toSend(walk, stops, open))} />
                  <SubmitButton className={main}>Save changes</SubmitButton>
                </form>
              ) : (
                <button type="button" className={main} disabled={sending || !started} onClick={submit}>{sending ? "Saving…" : started ? "Save walk" : "Nothing marked yet"}</button>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
