"use client";

import { Link } from "@/components/Link";
import { useSyncExternalStore } from "react";

/** Where the walk form was left to look at a bay. */
export const RETURN_KEY = "back-to-walk";

const read = () => {
  try { return sessionStorage.getItem(RETURN_KEY) ?? ""; } catch { return ""; }
};

export function BackToWalk({ aisleId }: { aisleId: string }) {
  const saved = useSyncExternalStore(() => () => {}, read, () => "");
  const [aisle, path] = saved.split("|");
  if (aisle !== aisleId || !path) return null;
  return <Link href={path} className="btn">Back to the walk form</Link>;
}
