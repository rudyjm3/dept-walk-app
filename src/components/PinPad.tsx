"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

const key = "h-[68px] cursor-pointer rounded-lg";

/**
 * Four digits, tapped or typed. The form is sent as soon as the fourth one is in.
 * `light` draws it for a white page, and leaves the cursor in the box above.
 */
export function PinPad({ light = false }: { light?: boolean }) {
  const ink = light ? "text-ink" : "text-white";
  const digit = `${key} ${ink} border-[1.5px] ${light ? "border-edge bg-white" : "border-[#5d7f9f]"} font-display text-[32px] font-bold`;
  const [pin, setPin] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { pending } = useFormStatus();
  // A wrong PIN comes back to this same screen, so start over once the check is done.
  const [wasPending, setWasPending] = useState(pending);
  if (wasPending !== pending) {
    setWasPending(pending);
    if (!pending) setPin("");
  }
  useEffect(() => {
    if (pin.length === 4) input.current?.form?.requestSubmit();
  }, [pin]);

  const add = (digit: string) => setPin((p) => (p.length < 4 ? p + digit : p));
  return (
    <div className="flex w-full flex-col items-center gap-7">
      <div className="relative flex gap-5 rounded-lg p-2 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-amber">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} aria-hidden className={`size-5 rounded-md border-2 ${light ? "border-ink" : "border-white"} ${i < pin.length ? (light ? "bg-ink" : "bg-white") : ""}`} />
        ))}
        {/* Takes a real keyboard; the tablet's own keyboard stays down because the pad is on screen. */}
        <input ref={input} name="pin" type="password" inputMode="none" autoComplete="off" autoFocus={!light} required pattern="[0-9]{4}"
          aria-label="4-digit PIN" value={pin} readOnly={pending} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          className="absolute inset-0 cursor-pointer opacity-0" />
      </div>
      <div className="grid w-full max-w-[340px] grid-cols-3 gap-2.5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
          <button key={n} type="button" disabled={pending} onClick={() => add(n)} className={digit}>{n}</button>
        ))}
        <span />
        <button type="button" disabled={pending} onClick={() => add("0")} className={digit}>0</button>
        <button type="button" disabled={pending} onClick={() => setPin((p) => p.slice(0, -1))} className={`${key} ${ink} text-[17px] font-semibold`}>Delete</button>
      </div>
      <p role="status" className="min-h-6 font-semibold">{pending ? (light ? "Signing in…" : "Unlocking…") : ""}</p>
    </div>
  );
}
