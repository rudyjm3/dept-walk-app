"use client";

import { useState } from "react";

/** A small number with minus and plus buttons beside it. It can still be typed. */
export function CountField({ label, name, value, max }: { label: string; name: string; value: number; max: number }) {
  const [text, setText] = useState(String(value));
  const step = (by: number) => setText(String(Math.min(max, Math.max(0, (Number(text) || 0) + by))));
  const button = "w-12 flex-none cursor-pointer text-[26px] font-bold leading-none text-brand";
  return (
    <div className="field min-w-0">
      <label htmlFor={`count-${name}`}>{label}</label>
      <div className="flex min-h-12 overflow-hidden rounded-lg border-[1.5px] border-edge bg-white">
        <button type="button" aria-label={`One less, ${label.toLowerCase()}`} className={button} onClick={() => step(-1)}>−</button>
        <input id={`count-${name}`} name={name} type="number" min={0} max={max} required value={text} onChange={(e) => setText(e.target.value)}
          className="w-full min-w-0 text-center font-display text-2xl font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <button type="button" aria-label={`One more, ${label.toLowerCase()}`} className={button} onClick={() => step(1)}>+</button>
      </div>
    </div>
  );
}
