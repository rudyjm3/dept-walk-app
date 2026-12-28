"use client";

import { useState } from "react";
import { FixtureForm, type Side } from "@/components/FixtureForm";
import { StackMark, StripMark } from "@/components/Marks";
import type { Places } from "@/lib/bay-data";
import { stripLabel, type Stack, type Strip, type WingType } from "@/lib/fixtures";

type Props = {
  spot: { id: string; overhead: number; selling: number };
  /** Null where the aisle has no clip strips. */
  strips: Strip[] | null;
  stacks: Stack[]; types: WingType[]; places: Places; back: string;
};
/** What a form is open on: one that is saved, or a new one for a post. */
type Open = { id: string } | { side: Side; n: number };

/** The post for a new one: the free one, or left when neither or both are. */
const freePost = (taken: Side[]): Side => (taken.includes("left") && !taken.includes("right") ? "right" : "left");

/** A bay's posts drawn from the front, over the clip strip form and the wing stack form. */
export function FixtureSetup({ spot, strips, stacks, types, places, back }: Props) {
  const [openStrip, setOpenStrip] = useState<Open | null>(null);
  const [openStack, setOpenStack] = useState<Open | null>(null);

  const pick = <T extends { id: string }>(list: T[], open: Open | null, sideOf: (x: T) => Side) => {
    const it = open && "id" in open ? list.find((x) => x.id === open.id) : open ? undefined : list[0];
    // The one that was open has gone, moved or removed: show another, or start a new one.
    const shown = it ?? (open && "id" in open ? list[0] : undefined);
    const side = shown ? sideOf(shown) : open && "side" in open ? open.side : freePost(list.map(sideOf));
    return { it: shown, side, n: open && "n" in open ? open.n : 0 };
  };
  const strip = pick(strips ?? [], openStrip, (s) => s.post);
  const stack = pick(stacks, openStack, (s) => s.side);

  const jump = (kind: string) => document.getElementById(kind)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const start = (set: typeof setOpenStrip, side: Side) => set((was) => ({ side, n: (was && "n" in was ? was.n : 0) + 1 }));

  const ring = (on: boolean) => (on ? "shadow-[0_0_0_3px_#fff,0_0_0_7px_#f5b301]" : "");
  const plus = "flex cursor-pointer items-center justify-center border-2 border-dashed border-brand bg-white text-[28px] font-bold leading-none text-brand";
  const post = (side: Side) => {
    const hung = (strips ?? []).filter((s) => s.post === side);
    const standing = stacks.filter((s) => s.side === side);
    return (
      <div className="relative flex w-[92px] flex-none flex-col items-center justify-end gap-6 pt-14">
        <span aria-hidden className="absolute inset-y-0 left-1/2 -ml-[5px] w-2.5 bg-edge" />
        {strips && (
          <div className="relative flex min-h-[60px] flex-wrap items-center justify-center gap-2.5">
            {hung.map((s) => (
              <button key={s.id} type="button" aria-pressed={strip.it?.id === s.id} aria-label={`Clip strip ${stripLabel(s)}, ${side} post`}
                className={`cursor-pointer rounded-full ${ring(strip.it?.id === s.id)}`} onClick={() => { setOpenStrip({ id: s.id }); jump("strip"); }}>
                <StripMark strip={s} types={types} size={hung.length > 1 ? 44 : 60} />
              </button>
            ))}
            {!hung.length && (
              <button type="button" aria-pressed={!strip.it && strip.side === side} aria-label={`Add a clip strip, ${side} post`}
                className={`size-[60px] rounded-full ${plus} ${ring(!strip.it && strip.side === side)}`} onClick={() => { start(setOpenStrip, side); jump("strip"); }}>+</button>
            )}
          </div>
        )}
        <div className="relative flex min-h-[76px] flex-wrap items-center justify-center gap-2.5">
          {standing.map((s) => (
            <button key={s.id} type="button" aria-pressed={stack.it?.id === s.id} aria-label={`Wing stack${s.map_code ? ` WS-${s.map_code}` : ""}, ${side} post`}
              className={`cursor-pointer rounded ${ring(stack.it?.id === s.id)}`} onClick={() => { setOpenStack({ id: s.id }); jump("stack"); }}>
              <StackMark type={types.find((t) => t.id === s.type_id)} code={s.map_code} department={s.wing_stack_skus.find((k) => k.other_department)?.other_department ?? ""} size={standing.length > 1 ? 44 : 64} />
            </button>
          ))}
          {!standing.length && (
            <button type="button" aria-pressed={!stack.it && stack.side === side} aria-label={`Add a wing stack, ${side} post`}
              className={`h-[76px] w-16 rounded ${plus} ${ring(!stack.it && stack.side === side)}`} onClick={() => { start(setOpenStack, side); jump("stack"); }}>+</button>
          )}
        </div>
      </div>
    );
  };

  /** Starting another keeps both posts to choose from, with the emptier one picked. */
  const another = (what: string, sides: Side[], set: typeof setOpenStrip) => (
    <button type="button" className="btn-light mt-3" onClick={() => { start(set, freePost(sides)); jump(what === "clip strip" ? "strip" : "stack"); }}>Add another {what}</button>
  );
  const saved = (set: typeof setOpenStrip, kind: string) => (id: string, moved: boolean) => { set({ id }); if (moved) jump(kind); };

  return (
    <>
      <section aria-label="What is on each post" className="card !gap-3 items-center">
        <p className="text-center">Tap a place on a post to fill in what goes there.</p>
        <div className="flex w-full max-w-md">
          {post("left")}
          <div aria-hidden className="flex min-w-0 flex-1 flex-col">
            {Array.from({ length: Math.max(1, spot.overhead + spot.selling) }, (_, i) => (
              <span key={i} className={`flex-1 border-b-[5px] border-ink ${i < spot.overhead ? "bg-[#dfe8f1]" : ""}`} />
            ))}
          </div>
          {post("right")}
        </div>
        <div className="flex w-full max-w-md justify-between text-sm font-semibold">
          {(["left", "right"] as const).map((s) => <span key={s} className="w-[92px] text-center">{s === "left" ? "Left" : "Right"} post</span>)}
        </div>
        <p className="muted flex gap-5">
          {strips && <span className="flex items-center gap-1.5"><span className="size-3.5 rounded-full border-2 border-muted" />Clip strip</span>}
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-3 rounded-sm border-2 border-muted" />Wing stack</span>
        </p>
      </section>
      {strips && (
        <FixtureForm key={`strip:${strip.it ? JSON.stringify(strip.it) : `${strip.side}:${strip.n}`}`} kind="strip" it={strip.it} types={types} places={places}
          spot={spot.id} side={strip.side} back={back} onSaved={saved(setOpenStrip, "strip")}>
          {strip.it && another("clip strip", strips.map((s) => s.post), setOpenStrip)}
        </FixtureForm>
      )}
      <FixtureForm key={`stack:${stack.it ? JSON.stringify(stack.it) : `${stack.side}:${stack.n}`}`} kind="stack" it={stack.it} types={types} places={places}
        spot={spot.id} side={stack.side} back={back} onSaved={saved(setOpenStack, "stack")}>
        {stack.it && another("wing stack", stacks.map((s) => s.side), setOpenStack)}
      </FixtureForm>
    </>
  );
}
