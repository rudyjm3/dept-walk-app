"use client";

import { useState } from "react";
import { formatSku, type FlagSku } from "@/lib/sku";
import { ownStock, hasOwnStock, type StockInfo } from "@/lib/stock-info";
import { ScanRow } from "./ScanRow";
import { StockFields } from "./StockFields";

const MOST = 20;

/** The products a mark is about: one to start, more with the plus button. The first always stays. */
export function FlagSkus(props: Parameters<typeof SkuRows>[0]) {
  // The rows are held here once shown, so they start over when what is saved changes.
  return <SkuRows key={JSON.stringify([props.initial, props.whole])} {...props} />;
}

function SkuRows({ initial, whole }: {
  /** From `stockSkus`, so each has what was said about it. */
  initial: FlagSku[];
  /** What was said about an item with no SKU. */
  whole?: StockInfo;
}) {
  const [rows, setRows] = useState(() => (initial.length ? initial : [{ sku: "", description: "" }]).map((k, id) => ({ ...k, id })));
  const [nextId, setNextId] = useState(rows.length);
  return (
    <div className="flex flex-col gap-3">
      {rows.map((k, i) => (
        <fieldset key={k.id} className="flex min-w-0 flex-col gap-2 rounded-lg bg-ground p-3">
          <legend className="sr-only">SKU {i + 1}</legend>
          <div className="flex min-h-11 items-center justify-between">
            <h3 aria-hidden className="font-display text-xl font-bold">SKU {i + 1}</h3>
            {i > 0 && (
              <button type="button" aria-label={`Delete SKU ${i + 1}`} onClick={() => setRows(rows.filter((r) => r.id !== k.id))}
                className="-mr-2 flex min-h-11 cursor-pointer items-center gap-2 px-2 font-semibold text-danger">
                <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
                Delete
              </button>
            )}
          </div>
          <ScanRow>
            <label className="field">SKU<input className="input" name="sku" data-scan="sku" inputMode="numeric" autoComplete="off" defaultValue={formatSku(k.sku)} /></label>
            <label className="field">Description<input className="input" name="description" data-scan="description" maxLength={120} defaultValue={k.description} /></label>
          </ScanRow>
          <input type="hidden" name="row" value={k.id} />
          <StockFields whenTicked suffix={`_${k.id}`} stock={hasOwnStock(k) ? ownStock(k) : i === 0 ? whole : undefined} />
        </fieldset>
      ))}
      {rows.length < MOST && (
        <button type="button" onClick={() => { setRows([...rows, { sku: "", description: "", id: nextId }]); setNextId(nextId + 1); }}
          className="flex cursor-pointer items-center gap-3 self-start font-semibold">
          <span className="flex size-[52px] flex-none items-center justify-center rounded-full bg-brand text-white">
            <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          Add another SKU
        </button>
      )}
    </div>
  );
}
