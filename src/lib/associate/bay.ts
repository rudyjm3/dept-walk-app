import { cache } from "react";
import { dayStart, thisMonday } from "@/lib/done-weeks";
import type { Stack, Strip, WingType } from "@/lib/fixtures";
import type { SpotKind } from "@/lib/spots";
import { mine } from "./session";
import type { Data } from "./view";

export type Bay = {
  spot: { id: string; kind: SpotKind; num: number; overhead_shelves: number; selling_shelves: number; aisle: string; aisle_id: string };
  /** Their part in this aisle; null for any other aisle of the department. */
  role: "main" | "support" | null;
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: Data["flags"];
};

export const isId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** A bay or cap of their department, or null if they cannot open it. */
export const loadBay = cache((spot: string) => mine<Bay | null>("associate_bay_view", { p_spot: spot, p_since: dayStart(thisMonday()) }));
