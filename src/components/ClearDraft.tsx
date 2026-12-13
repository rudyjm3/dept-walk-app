"use client";

import { useEffect } from "react";
import { draftKey } from "./WalkForm";

export function ClearDraft({ aisleId }: { aisleId: string }) {
  useEffect(() => {
    try { localStorage.removeItem(draftKey(aisleId)); } catch {}
  }, [aisleId]);
  return null;
}
