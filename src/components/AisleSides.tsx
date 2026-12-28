"use client";

import { useState } from "react";
import type { AisleShape } from "@/lib/layout";

type Side = "odd" | "even";
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** How the bays are numbered and, for an aisle with two sides, where each side starts and ends. */
export function AisleSides({ aisle }: { aisle: AisleShape }) {
  const [layout, setLayout] = useState(aisle.layout);
  const [start, setStart] = useState({ odd: aisle.odd_start ?? 0, even: aisle.even_start ?? 0 });
  const count = aisle.bay_count;
  const last = { odd: aisle.last_odd ?? (count % 2 ? count : count - 1), even: aisle.last_even ?? (count % 2 ? count - 1 : count) };

  const side = (name: Side) => (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-lg bg-ground p-3">
      <legend className="sr-only">{name === "odd" ? "Right side" : "Left side"}</legend>
      <span aria-hidden className="font-bold">{name === "odd" ? "Right side (odd)" : "Left side (even)"}</span>
      <label className="field">Last bay
        <select className="input" name={`last_${name}`} defaultValue={last[name]}>
          <option value={0}>No bays</option>
          {(name === "odd" ? range(1, 19, 2) : range(2, 20, 2)).map((n) => <option key={n} value={n}>{String(n).padStart(3, "0")}</option>)}
        </select>
      </label>
      <label className="field">Starts
        <select className="input" name={`${name}_start`} value={start[name]} onChange={(e) => setStart({ ...start, [name]: Number(e.target.value) })}>
          <option value={0}>At the front</option>
          {range(1, 9, 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "bay" : "bays"} back</option>)}
        </select>
      </label>
      {start[name] > 0 && (
        <label className="field"><span>In that space<span className="font-medium text-muted"> if it is part of the rack</span></span>
          <input className="input" name={`${name}_space`} maxLength={24} placeholder="Color wall" defaultValue={aisle[`${name}_space`] ?? ""} />
        </label>
      )}
    </fieldset>
  );

  return (
    <>
      <label className="field">Bay layout
        <select className="input" name="layout" value={layout} onChange={(e) => setLayout(e.target.value as AisleShape["layout"])}>
          <option value="odd_even">Odd right, even left</option>
          <option value="one_run">One run</option>
        </select>
      </label>
      {layout === "one_run"
        ? <label className="field">Number of bays<input className="input" name="bay_count" type="number" min={1} max={20} defaultValue={count} required /></label>
        : (
          <>
            <div className="grid grid-cols-2 items-start gap-2">{side("even")}{side("odd")}</div>
            {(start.odd > 0 || start.even > 0) && <p className="muted">Leave the space blank for open floor. A name, such as Color wall, shows on the maps but is not walked.</p>}
          </>
        )}
    </>
  );
}
