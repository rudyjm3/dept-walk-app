"use client";

import { startTransition, useActionState } from "react";
import { findMyBarcode, findMyDescription, saveNoStock } from "@/app/my/actions";
import { Link } from "@/components/Link";
import { ScanRow } from "@/components/ScanRow";
import { StockFields } from "@/components/StockFields";
import { formatSku } from "@/lib/sku";
import type { StockInfo } from "@/lib/stock-info";

const LOOKUP = { findBarcode: findMyBarcode, findDescription: findMyDescription };

/** What is out of stock, when more is due if that is known, and anything else to say. */
export function StockForm({ id, help, needsSku, adding, stock, edit, cancel }: {
  id: string;
  /** Came from the aisle they support, so go back to that list. */
  help: boolean;
  needsSku: boolean;
  /** Adding to SKUs already listed, so it has to be named. */
  adding?: boolean;
  stock?: StockInfo;
  /** The SKU being changed. Left out to say that something is out. */
  edit?: { sku: string; description: string };
  cancel: string;
}) {
  const [state, action, pending] = useActionState(saveNoStock, { error: "" });

  // Sent by hand, so a refused save does not clear what was typed or scanned.
  return (
    <form onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); startTransition(() => action(form)); }} className="card">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={help ? "help" : ""} />
      {edit ? (
        <>
          <h2>Change SKU {formatSku(edit.sku)}</h2>
          <input type="hidden" name="sku" value={edit.sku} />
          <label className="field">Description
            <input className="input" name="description" maxLength={120} defaultValue={edit.description} />
          </label>
        </>
      ) : (
        <>
          <h2>{adding ? "Which other item is out?" : "Which item is out?"}</h2>
          {adding && <input type="hidden" name="adding" value="1" />}
          <ScanRow keep lookup={LOOKUP}>
            <label className="field">SKU{!needsSku && !adding && " (only if it is not already listed)"}
              <input className="input" name="sku" data-scan="sku" inputMode="numeric" />
            </label>
            <label className="field">Description
              <input className="input" name="description" data-scan="description" maxLength={120} />
            </label>
          </ScanRow>
        </>
      )}
      <StockFields stock={stock} />
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save as Out of stock"}</button>
        <Link href={cancel} className="btn-light">Cancel</Link>
      </div>
    </form>
  );
}
