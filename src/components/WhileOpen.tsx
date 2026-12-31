"use client";

import type { ReactNode } from "react";
import { useGone } from "@/lib/handled";

/** Shows `children` while the item is open, and `gone` once it is finished or deleted from the list below. */
export function WhileOpen({ id, loaded, gone, children }: { id?: string; loaded: number; gone: ReactNode; children: ReactNode }) {
  const isGone = useGone(loaded);
  return id && isGone(id) ? gone : children;
}
