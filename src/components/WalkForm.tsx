"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveWalk } from "@/app/walk/actions";
import { STATUS_LABEL, STATUSES, type Status } from "@/lib/checks";
import { spotCode, type Spot } from "@/lib/spots";

export type Entry = { status: Status; note: string; spots: string[] };
const EMPTY: Entry = { status: "not_checked", note: "", spots: [] };
const COLORS: Record<string, string> = { ok: "#166534", needs_work: "#9a3412", na: "#4f5b66" };

export const draftKey = (aisleId: string) => `walk-draft:${aisleId}`;

function SaveButton({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return <button className="btn" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Save walk"}</button>;
}

export function WalkForm({ aisle, checks, saved }: {
  aisle: { id: string; label: string; oneRun: boolean };
  checks: { key: string; label: string; spots: Spot[] }[];
  /** A saved walk being corrected. */
  saved?: { id: string; entries: Record<string, Entry> };
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>(saved?.entries ?? {});
  const [loaded, setLoaded] = useState(false);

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

  return (
    <form action={saveWalk} className="flex flex-col gap-3">
      <input type="hidden" name="aisle" value={aisle.id} />
      {saved && <input type="hidden" name="walk" value={saved.id} />}
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />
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
      <SaveButton editing={!!saved} />
      <p className="muted">Checks you skip are saved as Not checked.</p>
    </form>
  );
}
