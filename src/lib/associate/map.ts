import { cache } from "react";
import type { MapAisle } from "@/lib/dept-map";
import type { Stack, Strip, WingType } from "@/lib/fixtures";
import type { MapFlag } from "@/lib/spot-tone";
import { mine } from "./session";

export type AssociateMap = {
  departments: { id: string; number: string; name: string }[];
  mine: { aisle_id: string; role: "main" | "support" }[];
  aisles: (MapAisle & { department_id: string })[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: MapFlag[];
};

/** The departments they work in, as the maps draw them. */
export const loadMap = cache(() => mine<AssociateMap>("associate_map"));

/** Where the maps send an associate, in place of the supervisor's edit pages. */
export const mapHrefs = {
  bay: (spot: string) => `/my/bay/${spot}?from=map`,
  strip: (id: string, spot: string) => `/my/map/fixture/${spot}?id=strip:${id}`,
  stack: (id: string, spot: string) => `/my/map/fixture/${spot}?id=stack:${id}`,
};
