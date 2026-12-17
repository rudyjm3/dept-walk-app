"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { SubmitButton } from "./SubmitButton";

/** Enter, which a scanner also sends, would press the form's first button: "All tags correct". */
const stayPut = (e: KeyboardEvent) => e.key === "Enter" && e.preventDefault();

export function TagNumber({ value }: { value?: string }) {
  return <label className="field">Bear tag number<input className="input" name="tag" maxLength={40} defaultValue={value} onKeyDown={stayPut} /></label>;
}

/** A note box with its own drag bar, since touch screens cannot drag a text box's corner. */
export function NoteBox({ value }: { value?: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const start = useRef<{ y: number; height: number } | null>(null);
  const resize = (height: number) => {
    if (box.current) box.current.style.height = `${Math.max(96, height)}px`;
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, height: box.current?.offsetHeight ?? 96 };
  };
  const move = (e: PointerEvent) => {
    if (start.current) resize(start.current.height + e.clientY - start.current.y);
  };
  const stop = () => (start.current = null);

  return (
    <div>
      <label className="field">Note
        <textarea ref={box} className="input h-32 resize-none py-2" name="note" maxLength={1000} defaultValue={value} />
      </label>
      <button type="button" aria-label="Drag to resize the note box, or use the up and down arrow keys"
        className="flex h-8 w-full cursor-ns-resize touch-none items-center justify-center"
        onPointerDown={down} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          resize((box.current?.offsetHeight ?? 96) + (e.key === "ArrowDown" ? 32 : -32));
        }}>
        <span aria-hidden className="h-1.5 w-16 rounded-full bg-[#a9b0aa]" />
      </button>
    </div>
  );
}

/** Checks for a picked problem before sending, so what was typed stays on the screen. */
export function SaveProblem() {
  const [missing, setMissing] = useState(false);
  return (
    <>
      {missing && <p role="alert" className="card !border-[#b91c1c] text-[#b91c1c] [form:has(input[name=issue]:checked)_&]:hidden">Pick what is wrong first.</p>}
      <SubmitButton className="btn-light" name="what" value="problem"
        onClick={(e) => {
          const none = !e.currentTarget.form?.querySelector('input[name="issue"]:checked');
          setMissing(none);
          if (none) e.preventDefault();
        }}>Save problem and go to next</SubmitButton>
    </>
  );
}
