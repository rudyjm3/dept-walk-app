"use client";

import { startTransition, useActionState, useState } from "react";
import { findMyBarcode, findMyDescription, saveNoStock } from "@/app/my/actions";
import { ScanRow } from "@/components/ScanRow";

const LOOKUP = { findBarcode: findMyBarcode, findDescription: findMyDescription };

/** What is out of stock, when more is due if that is known, and anything else to say. */
export function StockForm({ id, help, needsSku, due, noDue, comment }: {
  id: string;
  /** Came from the aisle they support, so go back to that list. */
  help: boolean;
  needsSku: boolean;
  due: string;
  noDue: boolean;
  comment: string;
}) {
  const [state, action, pending] = useActionState(saveNoStock, { error: "" });
  const [date, setDate] = useState(due);
  const [none, setNone] = useState(noDue);
  // Held in state, so nothing typed is lost if saving fails.
  const [text, setText] = useState(comment);

  // Sent by hand, so a refused save does not clear what was typed or scanned.
  return (
    <form onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); startTransition(() => action(form)); }} className="card">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={help ? "help" : ""} />
      <input type="hidden" name="no_due" value={none ? "1" : ""} />
      <h2>Which item is out?</h2>
      <ScanRow keep lookup={LOOKUP}>
        <label className="field">SKU{!needsSku && " (only if it is not already listed)"}
          <input className="input" name="sku" data-scan="sku" inputMode="numeric" />
        </label>
        <label className="field">Description
          <input className="input" name="description" data-scan="description" maxLength={120} />
        </label>
      </ScanRow>
      <label className="field">Date more is due (optional)
        <input className="input" type="date" name="due" value={date} onChange={(e) => { setDate(e.target.value); setNone(false); }} />
      </label>
      <button type="button" aria-pressed={none} className={none ? "btn-light !border-ink !bg-ink !text-white" : "btn-light"}
        onClick={() => { setNone(!none); setDate(""); }}>
        {none ? "✓ No due date for more product" : "No due date for more product"}
      </button>
      <label className="field">Comment (optional)
        <textarea className="input py-2.5" name="comment" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Anything your supervisor should know" />
      </label>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save as Out of stock"}</button>
    </form>
  );
}
