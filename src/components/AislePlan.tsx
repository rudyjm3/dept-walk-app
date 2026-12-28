"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { looked, stillOpen, stopName, tagged, type BayWalk, type WalkOpen, type WalkStop } from "@/lib/bay-walk";
import type { WalkAisle } from "@/lib/offline";
import { DESK_SPOTS } from "@/lib/desk";
import { spotCode } from "@/lib/spots";
import { DeskShape } from "./PaintDesk";
import { WalkFigure } from "./WalkFigure";

type Props = { aisle: WalkAisle; walk: BayWalk; open: WalkOpen[]; current: string; showCurrent: boolean; onPick: (id: string) => void };

/** The aisle as you stand in it, front at the bottom: tap any bay or cap to go to it. */
export function AislePlan({ aisle, walk, open, current, showCurrent, onPick }: Props) {
  const plan = useRef<HTMLDivElement>(null);
  const [me, setMe] = useState<{ x: number; y: number } | null>(null);
  const up = aisle.stops.slice(0, aisle.turn);
  const down = aisle.stops.slice(aisle.turn);
  const onLeft = down.some((s) => s.id === current);
  const now = aisle.stops.find((s) => s.id === current);
  const ends = Math.max(0, ...aisle.stops.filter((s) => s.kind === "end_cap").map((s) => s.num));
  const cap = now && now.kind !== "bay" ? now.kind : null;
  // End caps beside a walk-through are passed like bays.
  const atEnd = now?.kind === "side_cap" || now?.num === 1 || now?.num === (ends > 2 ? 4 : 2);

  // The walker stands in the walkway beside the current stop, wherever that is drawn.
  useEffect(() => {
    const place = () => {
      const box = plan.current?.getBoundingClientRect();
      const at = plan.current?.querySelector(`[data-stop="${current}"]`)?.getBoundingClientRect();
      if (!box?.height || !at) return;
      const [top, bottom] = [at.top - box.top, at.bottom - box.top];
      // Off the end of the aisle for its end cap, and just inside the walkway for a side cap, so neither is covered.
      if (cap && atEnd) return setMe({ x: box.width / 2, y: (cap === "end_cap") === (top > box.height / 2) ? bottom + 14 : top - 14 });
      setMe({ x: box.width / 2 + (onLeft ? -20 : 20), y: top + at.height / 2 });
    };
    place();
    const watch = new ResizeObserver(place);
    if (plan.current) watch.observe(plan.current);
    return () => watch.disconnect();
  }, [current, onLeft, cap, atEnd]);

  const tile = (s: WalkStop, className = "") => {
    const tags = tagged(walk, s.id).length;
    const still = stillOpen(open, walk, s.id).length;
    const seen = looked(walk, s.id);
    const side = s.kind === "side_cap";
    const word = tags ? `${tags} ${tags === 1 ? "tag" : "tags"}` : still ? `${still} open` : seen ? "✓" : "";
    const look = tags ? "border-amber bg-amber text-ink" : seen && still ? "border-amber bg-amber-soft text-ink"
      : seen ? "border-ink bg-ink text-white" : "border-edge bg-white text-ink";
    return (
      <button key={s.id} type="button" data-stop={s.id} onClick={() => onPick(s.id)}
        aria-label={`${spotCode(aisle.label, s.kind, s.num)}${word && `, ${word === "✓" ? "good" : word}`}`} aria-current={showCurrent && s.id === current ? "step" : undefined}
        className={`relative z-[1] flex min-w-0 cursor-pointer items-center gap-1 overflow-hidden whitespace-nowrap rounded-md border-[1.5px] font-display text-[20px] font-bold leading-none ${look} ${showCurrent && s.id === current ? "outline-[3px] outline-offset-1 outline-brand outline-solid" : ""} ${side ? "w-[30px] flex-none flex-col justify-center !gap-0 text-[16px]" : "px-2"} ${className}`}>
        {side ? <><span>SC</span><span>{s.num}</span></> : <><span>{stopName(s)}</span><span aria-hidden className="ml-auto truncate font-sans text-sm font-semibold">{word}</span></>}
      </button>
    );
  };

  const find = (kind: WalkStop["kind"], num: number) => aisle.stops.find((s) => s.kind === kind && s.num === num);
  const other = (
    <span className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-md border-[1.5px] border-dashed border-edge bg-shade text-center font-display text-[17px] font-bold leading-none text-muted">
      {aisle.next && <>End cap<span className="font-sans text-[13px] font-medium">walk with {aisle.next}</span></>}
    </span>
  );
  // End caps span their whole rack; side caps stand round the corner in the walkway.
  const capRow = (left: number, right: number, end: number) => {
    const [l, r, e] = [find("side_cap", left), find("side_cap", right), find("end_cap", end)];
    return (
      <div className="flex h-12 gap-1">
        {aisle.oneRun ? <span className="flex-1" /> : other}
        <span className="flex w-[78px] flex-none justify-between">{l ? tile(l) : <span />}{r && tile(r)}</span>
        {e ? tile(e, "flex-1 !justify-center") : <span className="flex-1 rounded-md border-[1.5px] border-dashed border-edge bg-shade" />}
      </div>
    );
  };
  const back = (label: string | null) => (
    <span className="flex w-[26px] flex-none items-center justify-center rounded-md bg-shade text-[13px] font-semibold text-muted">
      {label && <span className="whitespace-nowrap [writing-mode:vertical-rl]">Aisle {label} side</span>}
    </span>
  );
  // Bays from the front of the aisle at the bottom to the back at the top.
  const column = (stops: WalkStop[], side: "left" | "right") => {
    const gap = aisle.gaps?.[side];
    const middle = stops.filter((s) => s.kind === "bay" || (s.kind === "end_cap" && ends > 2 && (s.num === 2 || s.num === 3)));
    const rising = side === "right" ? middle : [...middle].reverse();
    return (
      <div className="flex min-w-0 flex-1 flex-col-reverse gap-1">
        {gap && gap.bays > 0 && (
          <span style={{ flexGrow: gap.bays, minHeight: gap.bays * 52 - 4 }} className={`flex items-center justify-center rounded-md text-center font-display text-[18px] font-bold text-muted ${gap.name ? "border-[1.5px] border-edge bg-shade" : ""}`}>{gap.name}</span>
        )}
        {rising.map((s) => (
          <Fragment key={s.id}>
            {s.kind === "end_cap" && s.num === 3 && <span className="flex h-7 flex-none items-center justify-center text-[13px] font-semibold text-muted">Walk-through</span>}
            {tile(s, `min-h-12 flex-1 ${s.kind === "end_cap" ? "!justify-center" : ""}`)}
          </Fragment>
        ))}
      </div>
    );
  };

  if (aisle.desk) return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] font-semibold">Front of the store is on the left</p>
      <div className="relative h-[380px] w-full max-w-[280px]">
        <DeskShape tile={(num, arm, className, style) => {
          const s = find("bay", num);
          if (!s) return null;
          const [tags, still, seen] = [tagged(walk, s.id).length, stillOpen(open, walk, s.id).length, looked(walk, s.id)];
          const look = tags ? "border-amber bg-amber" : seen && still ? "border-amber bg-amber-soft" : seen ? "border-ink bg-ink text-white" : "border-brand bg-[#cfe0f7]";
          const picked = showCurrent && s.id === current;
          return (
            <button key={`${num}${arm}`} type="button" onClick={() => onPick(s.id)} style={style} aria-hidden={arm || undefined} tabIndex={arm ? -1 : undefined}
              aria-label={arm ? undefined : `${spotCode(aisle.label, s.kind, num)}${tags ? `, ${tags} tags` : still ? `, ${still} open` : seen ? ", good" : ""}`} aria-current={picked ? "step" : undefined}
              className={`cursor-pointer border-[1.5px] font-display text-[19px] font-bold leading-none ${look} ${picked && !arm ? "z-[1] outline-[3px] outline-offset-1 outline-brand outline-solid" : ""} ${className}`}>
              {!arm && spotCode(aisle.label, s.kind, num)}
            </button>
          );
        }} />
      </div>
      <ul className="text-[15px] leading-snug">
        {aisle.stops.map((s) => <li key={s.id}><strong>{spotCode(aisle.label, s.kind, s.num)}</strong> {DESK_SPOTS[s.num]?.name}{stillOpen(open, walk, s.id).length > 0 && `, ${stillOpen(open, walk, s.id).length} open`}</li>)}
      </ul>
    </div>
  );

  return (
    <div className="flex flex-col gap-1.5">
      {!aisle.oneRun && <p className="flex justify-between text-[15px] text-muted"><span>Left side, walk back</span><span>Right side, walk up</span></p>}
      <p className="text-[15px] font-semibold">Back of aisle</p>
      <div ref={plan} className="relative flex flex-col gap-1">
        {capRow(4, 3, ends > 2 ? 4 : 2)}
        <div className="flex gap-1">
          {aisle.oneRun ? <span className="flex-1" /> : <>{back(aisle.next)}{column(down, "left")}</>}
          <span aria-hidden className="relative w-[78px] flex-none">
            <span className="absolute inset-y-1 left-[18px] border-l-[3px] border-dotted border-edge" />
            <span className="absolute inset-y-1 right-[18px] border-l-[3px] border-dotted border-brand" />
          </span>
          {column(up, "right")}
          {!aisle.oneRun && back(aisle.behind)}
        </div>
        {capRow(2, 1, 1)}
        {me && (
          <svg aria-hidden width="32" height="32" viewBox="-16 -16 32 32" className="pointer-events-none absolute left-0 top-0 z-[2] -ml-4 -mt-4 transition-transform duration-500 ease-in-out motion-reduce:transition-none"
            style={{ transform: `translate(${me.x}px, ${me.y}px)` }}><WalkFigure /></svg>
        )}
      </div>
      <p className="text-[15px] font-semibold">Front of aisle</p>
    </div>
  );
}
