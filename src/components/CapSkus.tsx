"use client";

import { useState } from "react";
import { formatSku } from "@/lib/sku";

/** The products on an end cap, with a button for one more. */
export function CapSkus({ initial }: { initial: { sku: string; description: string }[] }) {
  const [rows, setRows] = useState(() => (initial.length ? initial : [{ sku: "", description: "" }]).map((k, id) => ({ ...k, id })));
  const [next, setNext] = useState(rows.length);
  return (
    <>
      {rows.map((k, i) => (
        <fieldset key={k.id} className="flex min-w-0 flex-col gap-2 rounded-lg bg-ground p-3">
          <legend className="sr-only">SKU {i + 1}</legend>
          <div className="flex min-h-11 items-center justify-between">
            <span aria-hidden className="font-bold">SKU {i + 1}</span>
            {i > 0 && <button type="button" className="min-h-11 cursor-pointer px-2 font-semibold text-danger" onClick={() => setRows(rows.filter((r) => r.id !== k.id))}>Delete</button>}
          </div>
          <label className="field">SKU<input className="input" name="sku" inputMode="numeric" autoComplete="off" defaultValue={formatSku(k.sku)} /></label>
          <label className="field">Description<input className="input" name="description" maxLength={120} defaultValue={k.description} /></label>
        </fieldset>
      ))}
      {rows.length < 20 && (
        <button type="button" className="btn-light" onClick={() => { setRows([...rows, { sku: "", description: "", id: next }]); setNext(next + 1); }}>+ Add another SKU</button>
      )}
    </>
  );
}
