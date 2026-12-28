import { walkOpen } from "@/lib/bay-walk";
import { PACK_VERSION, type Pack } from "@/lib/offline";
import { loadOpenItems } from "@/lib/open-items";
import { sortAisles, type Spot } from "@/lib/spots";
import { apiAccess } from "@/lib/supabase/api";
import { WALK_AISLE_COLUMNS, walkAisle, type WalkAisleRow } from "@/lib/walk-aisle";

type Row = WalkAisleRow & { department_id: string; spots: (Spot & { active: boolean })[] };

/** Aisles, their bays in walking order and what is open there, for the tablet to keep. */
export async function GET() {
  const access = await apiAccess();
  if (access.status !== 200) return new Response(null, { status: access.status });
  const { supabase } = access;

  const [departments, aisles] = await Promise.all([
    supabase.from("departments").select("id, number, name").order("number"),
    supabase.from("aisles")
      .select(`${WALK_AISLE_COLUMNS}, department_id, spots(id, kind, num, overhead_shelves, selling_shelves, active, other_department)`)
      .eq("active", true),
  ]);
  if (departments.error ?? aisles.error) return new Response(null, { status: 503 });
  const rows = sortAisles((aisles.data ?? []) as unknown as Row[]);
  const list = departments.data ?? [];
  const items = (await Promise.all(list.map((d) => loadOpenItems(supabase, { department: d.id })))).flat();

  const pack: Pack = {
    version: PACK_VERSION, savedAt: Date.now(), departments: list,
    aisles: rows.map((a) => ({
      ...walkAisle(a, a.spots.filter((s) => s.active && !s.other_department), rows.filter((r) => r.department_id === a.department_id)),
      departmentId: a.department_id, open: walkOpen(items.filter((i) => i.aisleId === a.id), false),
    })),
  };
  return Response.json(pack, { headers: { "Cache-Control": "no-store" } });
}
