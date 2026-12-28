"use client";

import { useEffect } from "react";
import { draftKey } from "./BayWalk";

export function ClearDraft({ aisleId }: { aisleId: string }) {
  useEffect(() => {
    try { localStorage.removeItem(draftKey(aisleId)); } catch {}
  }, [aisleId]);
  return null;
}
