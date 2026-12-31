"use client";

import { useEffect } from "react";
import { associateSignOut, stillHere } from "@/app/my/actions";

const IDLE = 5 * 60_000;

/**
 * On a shared device: signs out after 5 idle minutes, even with the screen left alone, and lets the server
 * know someone is still there while they type, so a long form does not run out under them.
 */
export function IdleGuard() {
  useEffect(() => {
    let last = Date.now();
    let told = Date.now();
    const touched = () => {
      // Coming back to a screen that slept past the limit counts as idle, not as activity.
      if (Date.now() - last > IDLE) return void associateSignOut();
      last = Date.now();
      if (last - told > 60_000) {
        told = last;
        stillHere().catch(() => {});
      }
    };
    const check = () => { if (Date.now() - last > IDLE) associateSignOut(); };
    const events = ["pointerdown", "keydown", "input", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, touched, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touched, { capture: true }));
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, []);
  return null;
}
