"use client";

import type { ChangeEvent } from "react";
import { NO_STOCK_INFO, type StockInfo } from "@/lib/stock-info";

const inFields = (e: ChangeEvent<HTMLInputElement>, name: string) =>
  e.target.closest("[data-stock]")!.querySelector<HTMLInputElement>(`input[name^=${name}]`)!;

/**
 * When more is due and a comment, for something out of stock: the same for associates and the supervisor.
 * `whenTicked` keeps them out of sight until "Out of stock" is ticked in the same form. `suffix` tells the
 * inputs of several SKUs in one form apart. Starts over whenever what is saved changes.
 */
export function StockFields({ stock = NO_STOCK_INFO, whenTicked, suffix = "" }: { stock?: StockInfo; whenTicked?: boolean; suffix?: string }) {
  return (
    <div key={JSON.stringify(stock)} data-stock className={`flex-col gap-2 ${whenTicked ? "hidden [form:has(input[value='Out_of_stock']:checked)_&]:flex" : "flex"}`}>
      <label className="field">Date more is due (optional)
        <input className="input" type="date" name={`due${suffix}`} defaultValue={stock.due} onChange={(e) => { inFields(e, "no_due").checked = false; }} />
      </label>
      <label className="btn-light group relative has-[:checked]:!border-ink has-[:checked]:!bg-ink has-[:checked]:!text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-amber">
        <input type="checkbox" className="sr-only" name={`no_due${suffix}`} value="1" defaultChecked={stock.noDue} onChange={(e) => { if (e.target.checked) inFields(e, "due").value = ""; }} />
        <span aria-hidden className="hidden group-has-[:checked]:inline">✓&nbsp;</span>No due date for more product
      </label>
      <label className="field">Comment (optional)
        <textarea className="input py-2.5" name={`comment${suffix}`} rows={3} maxLength={500} defaultValue={stock.comment} placeholder="Anything to know about it" />
      </label>
    </div>
  );
}
