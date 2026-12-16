"use client";

import { useEffect } from "react";
import { SAVED_EVENT } from "@/components/Toast";

/** Tells the navigation bar to reload when `on` changes on a screen that stays open. */
export function RefreshNav({ on }: { on: string }) {
  useEffect(() => { window.dispatchEvent(new Event(SAVED_EVENT)); }, [on]);
  return null;
}
