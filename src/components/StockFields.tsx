"use client";

import type { ChangeEvent } from "react";
import { NO_STOCK_INFO, type StockInfo } from "@/lib/stock-info";

const inForm = (e: ChangeEvent<HTMLInputElement>, name: string) =>
  e.target.closest("[data-stock]")!.querySelector<HTMLInputElement>(`input[name=${name}]`)!;

/**
 * When more is due and a comment, for something out of stock. `whenTicked` keeps them out of sight until
 * "Out of stock" is ticked in the same form. Starts over whenever what is saved changes.
 */
export function StockFields({ stock = NO_STOCK_INFO, whenTicked }: { stock?: StockInfo; whenTicked?: boolean }) {
  return (
    <div key={JSON.stringify(stock)} data-stock className={`flex-col gap-2 ${whenTicked ? "hidden [form:has(input[value='Out_of_stock']:checked)_&]:flex" : "flex"}`}>
      <label className="field">Date more is due (optional)
        <input className="input" type="date" name="due" defaultValue={stock.due} onChange={(e) => { inForm(e, "no_due").checked = false; }} />
      </label>
      <label className="chip pick">
        <input type="checkbox" name="no_due" value="1" defaultChecked={stock.noDue} onChange={(e) => { if (e.target.checked) inForm(e, "due").value = ""; }} />
        No due date for more product
      </label>
      <label className="field">Comment (optional)
        <textarea className="input py-2" name="comment" rows={2} maxLength={500} defaultValue={stock.comment} />
      </label>
    </div>
  );
}
