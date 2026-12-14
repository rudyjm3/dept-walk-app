"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { saveWalk } from "@/app/walk/actions";
import { STATUS_LABEL, STATUSES, type Status } from "@/lib/checks";
import { today } from "@/lib/dates";
import { dequeue, enqueue, sendWalk } from "@/lib/offline";
import { spotCode, type Spot } from "@/lib/spots";
import { RETURN_KEY } from "./BackToWalk";
import { toast } from "./OfflineSync";
import { SubmitButton } from "./SubmitButton";

export type Entry = { status: Status; note: string; spots: string[] };
const EMPTY: Entry = { status: "not_checked", note: "", spots: [] };
const COLORS: Record<string, string> = { ok: "#166534", needs_work: "#9a3412", na: "#4f5b66" };

export const draftKey = (aisleId: string) => `walk-draft:${aisleId}`;

export function WalkForm({ aisle, checks, saved, bays }: {
  aisle: { id: string; label: string; oneRun: boolean };
  checks: { key: string; label: string; spots: Spot[] }[];
  /** A saved walk being corrected. */
  saved?: { id: string; entries: Record<string, Entry> };
  /** Spots that can be opened in bay view. Left out with no signal. */
  bays?: { id: string; code: string }[];
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>(saved?.entries ?? {});
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const [held, setHeld] = useState<"" | "offline" | "locked">("");
  const [problem, setProblem] = useState("");
  // One id per walk, so sending it twice stores it once.
  const walkId = useRef("");
  const router = useRouter();

  // Keep a draft on this device so a locked screen or lost signal does not lose the walk.
  // Drafts are for new walks only.
  useEffect(() => {
    if (saved) return;
    try {
      const draft = localStorage.getItem(draftKey(aisle.id));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once, after the server render
      if (draft) setEntries(JSON.parse(draft));
    } catch {}
    setLoaded(true);
  }, [aisle.id, saved]);

  useEffect(() => {
    if (!loaded || saved) return;
    try {
      if (Object.keys(entries).length) localStorage.setItem(draftKey(aisle.id), JSON.stringify(entries));
    } catch {}
  }, [aisle.id, entries, loaded, saved]);

  // Back from bay view: put unsaved corrections back.
  const editKey = saved ? `walk-edit:${saved.id}` : "";
  useEffect(() => {
    try {
      sessionStorage.removeItem(RETURN_KEY);
      const held = editKey && sessionStorage.getItem(editKey);
      if (!held) return;
      sessionStorage.removeItem(editKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once, after the server render
      setEntries(JSON.parse(held));
    } catch {}
  }, [editKey]);

  const leave = () => {
    try {
      if (editKey) sessionStorage.setItem(editKey, JSON.stringify(entries));
      sessionStorage.setItem(RETURN_KEY, `${aisle.id}|${location.pathname}`);
    } catch {}
  };

  const update = (key: string, patch: Partial<Entry>) =>
    setEntries((all) => ({ ...all, [key]: { ...EMPTY, ...all[key], ...patch } }));

  const groups = (spots: Spot[]) => {
    const bays = spots.filter((s) => s.kind === "bay");
    return [
      ...(aisle.oneRun
        ? [{ title: "Bays", items: bays }]
        : [
            { title: "Left side (even)", items: bays.filter((s) => s.num % 2 === 0) },
            { title: "Right side (odd)", items: bays.filter((s) => s.num % 2 === 1) },
          ]),
      { title: "End caps", items: spots.filter((s) => s.kind === "end_cap") },
      { title: "Side caps", items: spots.filter((s) => s.kind === "side_cap") },
    ].filter((g) => g.items.length);
  };

  // A new walk is stored on the tablet first, then sent. With no signal it waits there.
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setProblem("");
    walkId.current ||= crypto.randomUUID();
    const walk = { id: walkId.current, aisle: aisle.id, label: aisle.label, on: today(), at: new Date().toISOString(), keys: checks.map((c) => c.key), entries };
    try {
      enqueue(walk);
    } catch {
      setProblem("This tablet could not store the walk. Your entries are still here.");
      setSending(false);
      return;
    }
    const result = await sendWalk(walk);
    if (result.status === "rejected") {
      dequeue(walk.id);
      setProblem("The walk did not save. Your entries are still here; try again.");
      setSending(false);
      return;
    }
    try { localStorage.removeItem(draftKey(aisle.id)); } catch {}
    if (result.status === "saved") {
      dequeue(walk.id);
      toast("Walk saved.");
      router.push(`/walks/${result.walk}?saved=${aisle.id}`);
      router.refresh();
      return;
    }
    setHeld(result.status);
    setSending(false);
  };

  if (held) return (
    <div role="status" className="card !border-2 !border-[#9a3412]">
      <h2>Saved on this tablet</h2>
      <p>{held === "locked" ? "It sends after you unlock the app." : "No signal. It sends on its own when the signal is back."}</p>
      {/* A full load, so it works whether or not there is signal. */}
      <a href={held === "locked" ? "/unlock" : "/walk"} className="btn">{held === "locked" ? "Unlock" : "Walk another aisle"}</a>
    </div>
  );

  return (
    <form {...(saved ? { action: saveWalk } : { onSubmit: submit })} className="flex flex-col gap-3">
      <input type="hidden" name="aisle" value={aisle.id} />
      {saved && <input type="hidden" name="walk" value={saved.id} />}
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />
      {bays && bays.length > 0 && (
        <details className="card">
          <summary className="min-h-11 cursor-pointer font-semibold">Mark a bay in detail</summary>
          <p className="muted mb-2">Shelf spots, clip strips and wing stacks. Your answers here are kept.</p>
          <div className="grid grid-cols-4 gap-1">
            {bays.map((b) => <Link key={b.id} href={`/bays/${b.id}`} onClick={leave} className="chip !px-0">{b.code}</Link>)}
          </div>
        </details>
      )}
      {checks.map((c) => {
        const entry = entries[c.key] ?? EMPTY;
        return (
          <fieldset key={c.key} className={`card ${c.key === "safety" ? "!border-2 !border-[#9a3412]" : ""}`}>
            <legend className="sr-only">{c.label}</legend>
            <input type="hidden" name="key" value={c.key} />
            <h2 aria-hidden>{c.label}</h2>
            <div className="grid grid-cols-3 gap-1">
              {STATUSES.map((s) => {
                const on = entry.status === s;
                return (
                  <button key={s} type="button" aria-pressed={on} className="chip"
                    style={on ? { background: COLORS[s], borderColor: COLORS[s], color: "#fff" } : undefined}
                    onClick={() => update(c.key, { status: on ? "not_checked" : s })}>
                    {STATUS_LABEL[s]}
                  </button>
                );
              })}
            </div>
            {entry.status === "needs_work" && (
              <>
                {groups(c.spots).map((g) => (
                  <div key={g.title}>
                    <p className="muted mb-1">{g.title}</p>
                    <div className="grid grid-cols-4 gap-1">
                      {g.items.map((s) => {
                        const on = entry.spots.includes(s.id);
                        return (
                          <button key={s.id} type="button" aria-pressed={on}
                            className={`chip !px-0 ${on ? "!border-[#9a3412] !bg-[#9a3412] text-white" : ""}`}
                            onClick={() => update(c.key, { spots: on ? entry.spots.filter((x) => x !== s.id) : [...entry.spots, s.id] })}>
                            {spotCode(aisle.label, s.kind, s.num)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <label className="field">Note
                  <textarea className="input py-2" rows={2} maxLength={1000} value={entry.note}
                    onChange={(e) => update(c.key, { note: e.target.value })} />
                </label>
              </>
            )}
          </fieldset>
        );
      })}
      {problem && <p role="alert" className="error">{problem}</p>}
      {saved
        ? <SubmitButton className="btn">Save changes</SubmitButton>
        : <button className="btn" disabled={sending}>{sending ? "Saving…" : "Save walk"}</button>}
      <p className="muted">Checks you skip are saved as Not checked.</p>
    </form>
  );
}
