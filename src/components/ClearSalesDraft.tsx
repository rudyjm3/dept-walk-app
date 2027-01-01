"use client";

import { useEffect } from "react";
import { salesDraftKey } from "./SalesForm";

/** What was just saved no longer needs to be kept on this device as unsaved typing. */
export function ClearSalesDraft({ saved }: { saved: string }) {
  useEffect(() => {
    const [aisle, kind, start] = saved.split(":");
    try { localStorage.removeItem(salesDraftKey(aisle, kind, start)); } catch {}
  }, [saved]);
  return null;
}
