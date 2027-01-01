"use client";

import { useActionState, useEffect, useState } from "react";
import { saveReview } from "@/app/sales/actions";
import { commas, EMPTY_BAY, EMPTY_SKU, NUMBERS, RANKS, type BayLine, type Draft, type Kind, type Rank, type SkuLine } from "@/lib/sales";
import { formatSku } from "@/lib/sku";

const LABEL = { sales: "Sales $", comp: "Comp $", units: "Units", unit_comp: "Unit comp" };
export const salesDraftKey = (aisle: string, kind: string, start: string) => `sales-draft:${aisle}:${kind}:${start}`;

const Required = () => <small className="whitespace-nowrap font-sans text-[13px] font-normal normal-case text-muted">*Need at least one</small>;

function Figures({ line, set }: { line: BayLine; set: (patch: Partial<BayLine>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {NUMBERS.map((k) => (
        <label key={k} className="field">{LABEL[k]}
          {/* Comp columns need a minus sign, which the number keypad lacks. */}
          <input className="input" inputMode={k === "sales" || k === "units" ? "decimal" : "text"} value={line[k]}
            onChange={(e) => set({ [k]: commas(e.target.value) })} />
        </label>
      ))}
    </div>
  );
}

export function SalesForm({ aisle, kind, start, bays, known, initial, saved, save = saveReview }: {
  /** An associate saves through their own sign-in. */
  save?: typeof saveReview;
  aisle: { id: string; label: string };
  kind: Kind;
  start: string;
  bays: { id: string; code: string }[];
  /** SKU digits to description, from earlier reviews. */
  known: Record<string, string>;
  initial: Draft;
  saved: boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const [changed, setChanged] = useState(false);
  const [state, action, pending] = useActionState(save, { error: "" });
  const key = salesDraftKey(aisle.id, kind, start);

  // Unsaved typing is kept on this device in case the screen locks.
  useEffect(() => {
    try {
      if (saved) localStorage.removeItem(key);
      const kept = localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once, after the server render
      if (kept) { setDraft(JSON.parse(kept)); setChanged(true); }
    } catch {}
  }, [key, saved]);
  useEffect(() => {
    if (!changed) return;
    try { localStorage.setItem(key, JSON.stringify(draft)); } catch {}
  }, [key, draft, changed]);

  const update = (next: (d: Draft) => Draft) => { setChanged(true); setDraft(next); };
  const setBay = (rank: Rank, i: number, patch: Partial<BayLine>) =>
    update((d) => ({ ...d, bays: { ...d.bays, [rank]: d.bays[rank].map((b, n) => (n === i ? { ...b, ...patch } : b)) } }));
  const setSku = (rank: Rank, i: number, patch: Partial<SkuLine>) =>
    update((d) => ({ ...d, skus: { ...d.skus, [rank]: d.skus[rank].map((s, n) => (n === i ? { ...s, ...patch } : s)) } }));

  const picked = new Set(RANKS.flatMap((r) => draft.bays[r].map((b) => b.spot)).filter(Boolean));
  const title = (rank: Rank) => (rank === "top" ? "Top" : "Bottom");

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="aisle" value={aisle.id} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="start" value={start} />
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      <section className="card">
        <label className="field">Data as of
          <input className="input" type="date" value={draft.asOf} onChange={(e) => update((d) => ({ ...d, asOf: e.target.value }))} />
        </label>
      </section>

      {RANKS.map((rank) => (
        <section key={rank} className="card">
          <h2>{title(rank)} bays (up to 3)* <Required /></h2>
          {draft.bays[rank].map((line, i) => (
            <div key={i} className="flex flex-col gap-2 border-t border-line pt-2">
              <label className="field">Bay
                <select className="input" value={line.spot} onChange={(e) => setBay(rank, i, { spot: e.target.value })}>
                  <option value="">Pick a bay</option>
                  {bays.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
                </select>
              </label>
              <Figures line={line} set={(patch) => setBay(rank, i, patch)} />
              {draft.bays[rank].length > 1 && (
                <button type="button" className="chip self-end" onClick={() => update((d) => ({ ...d, bays: { ...d.bays, [rank]: d.bays[rank].filter((_, n) => n !== i) } }))}>
                  Remove this bay
                </button>
              )}
            </div>
          ))}
          {draft.bays[rank].length < 3 && (
            <button type="button" className="btn-light" onClick={() => update((d) => ({ ...d, bays: { ...d.bays, [rank]: [...d.bays[rank], EMPTY_BAY] } }))}>
              + Add {rank} bay
            </button>
          )}
        </section>
      ))}

      {RANKS.map((rank) => (
        <section key={rank} className="card">
          <h2>{title(rank)} SKUs (up to 3)* <Required /></h2>
          {draft.skus[rank].map((line, i) => (
            <div key={i} className="flex flex-col gap-2 border-t border-line pt-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="field">SKU
                  <input className="input" inputMode="numeric" value={line.sku}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                      const full = digits.length === 6 || digits.length === 10;
                      setSku(rank, i, { sku: e.target.value, ...(full && known[digits] ? { description: known[digits] } : {}) });
                    }}
                    onBlur={(e) => setSku(rank, i, { sku: formatSku(e.target.value.replace(/[\s-]/g, "")) })} />
                </label>
                <label className="field">In bay
                  <select className="input" value={line.spot} onChange={(e) => setSku(rank, i, { spot: e.target.value })}>
                    <option value="">Pick</option>
                    {bays.filter((b) => picked.has(b.id)).map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">Description (fills in once saved)
                <input className="input" maxLength={120} value={line.description} onChange={(e) => setSku(rank, i, { description: e.target.value })} />
              </label>
              <Figures line={line} set={(patch) => setSku(rank, i, patch)} />
            </div>
          ))}
          {draft.skus[rank].length < 3 && (
            <button type="button" className="btn-light" onClick={() => update((d) => ({ ...d, skus: { ...d.skus, [rank]: [...d.skus[rank], EMPTY_SKU] } }))}>
              + Add SKU
            </button>
          )}
        </section>
      ))}

      <p className="muted">You can save now and fill in a whole section later.</p>
      {state.error && <p role="alert" className="card !border-2 !border-danger">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save review"}</button>
    </form>
  );
}
