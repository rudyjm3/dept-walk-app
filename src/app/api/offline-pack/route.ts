import { checksFor } from "@/lib/checks";
import type { Pack } from "@/lib/offline";
import { sortAisles, sortSpots, type Spot } from "@/lib/spots";
import { createClient } from "@/lib/supabase/server";

/** Aisles and their spots, for the tablet to keep. */
export async function GET() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return new Response(null, { status: 401 });
  const { data: locked } = await supabase.rpc("session_locked");
  if (locked !== false) return new Response(null, { status: 423 });

  const [departments, aisles] = await Promise.all([
    supabase.from("departments").select("id, number, name").order("number"),
    supabase.from("aisles")
      .select("id, label, layout, has_clip_strips, department_id, spots(id, kind, num, overhead_shelves, selling_shelves, active)")
      .eq("active", true),
  ]);
  if (departments.error ?? aisles.error) return new Response(null, { status: 503 });

  const pack: Pack = {
    savedAt: Date.now(),
    departments: departments.data ?? [],
    aisles: sortAisles(aisles.data ?? []).map((a) => {
      const spots = sortSpots((a.spots as (Spot & { active: boolean })[]).filter((s) => s.active));
      return {
        id: a.id, label: a.label, oneRun: a.layout === "one_run", departmentId: a.department_id,
        checks: checksFor(spots, a.has_clip_strips).map((c) => ({ key: c.key, label: c.label, spots: spots.filter(c.applies) })),
      };
    }),
  };
  return Response.json(pack, { headers: { "Cache-Control": "no-store" } });
}
