"use client";

import { useEffect } from "react";
import { salesDraftKey } from "./SalesForm";

/** What was just saved no longer needs to be kept on this device as unsaved typing. */
export function ClearSalesDraft({ saved }: { saved: string }) {
  useEffect(() => {
    const [aisle, kind, start] = saved.split(":");
    try { localStorage.removeItem(salesDraftKey(aisle, kind, start)); } catch {}
    // Once only: coming back to this address later must not throw away typing done since.
    window.history.replaceState(null, "", window.location.pathname);
  }, [saved]);
  return null;
}
