"use client";

import { useState } from "react";
import { FixtureForm, type Side } from "@/components/FixtureForm";
import { StackMark } from "@/components/Marks";
import type { Places } from "@/lib/bay-data";
import { DESK_SIDES, inLine } from "@/lib/desk";
import type { Stack, WingType } from "@/lib/fixtures";
import { formatSku } from "@/lib/sku";

type Open = { id: string } | { side: Side; n: number };

/** What stands along PD-001: a line for the front and one for the right side, over the form for the one picked. */
export function DeskStacks({ spot, stacks, types, places, back }: { spot: string; stacks: Stack[]; types: WingType[]; places: Places; back: string }) {
  const [open, setOpen] = useState<Open | null>(null);
  const line = inLine(stacks);
  const it = open && "id" in open ? line.find((s) => s.id === open.id) : undefined;
  const adding = open && "side" in open ? open : null;
  const jump = () => setTimeout(() => document.getElementById("stack")?.scrollIntoView({ block: "start" }), 0);
  const last = (side: Side) => Math.max(0, ...line.filter((s) => s.side === side).map((s) => s.line_no ?? 0));
  return (
    <>
      <section className="card !gap-4">
        {(["left", "right"] as const).map((side) => (
          <div key={side} className="flex flex-col">
            <h2>{DESK_SIDES[side]}</h2>
            <p className="muted">{side === "left" ? "Left to right as you face the desk" : "From the front toward the back"}</p>
            {line.filter((s) => s.side === side).map((s) => (
              <button key={s.id} type="button" aria-pressed={it?.id === s.id} onClick={() => { setOpen({ id: s.id }); jump(); }}
                className={`flex min-h-14 cursor-pointer items-center gap-3 border-b border-line px-1 py-2 text-left leading-snug ${it?.id === s.id ? "bg-amber-soft" : ""}`}>
                <StackMark type={types.find((t) => t.id === s.type_id)} code={s.map_code} department="" out={s.stand === "stack_out"} size={44} />
                <span className="min-w-0 flex-1">
                  <strong className="block break-words">{s.wing_stack_skus[0] ? s.wing_stack_skus[0].description || formatSku(s.wing_stack_skus[0].sku) : "Details needed"}</strong>
                  <span className="muted">{s.stand === "stack_out" ? "Stack-out" : "Wing stack"}{s.wing_stack_skus.length > 1 ? `, ${s.wing_stack_skus.length} SKUs` : ""}</span>
                </span>
                {s.line_no && <span className="font-display text-xl font-bold text-muted">{s.line_no}</span>}
              </button>
            ))}
            <button type="button" className="btn-light mt-2" onClick={() => { setOpen({ side, n: (adding?.n ?? 0) + 1 }); jump(); }}>
              Add to the {DESK_SIDES[side].toLowerCase()}
            </button>
          </div>
        ))}
      </section>
      {(it || adding) && (
        <FixtureForm key={it ? JSON.stringify(it) : `${adding!.side}:${adding!.n}`} kind="stack" it={it} types={types} places={places} spot={spot}
          side={it?.side ?? adding!.side} line={it ? undefined : last(adding!.side) + 1} back={back} onSaved={(id) => setOpen({ id })} />
      )}
    </>
  );
}
