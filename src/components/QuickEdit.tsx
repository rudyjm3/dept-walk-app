import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBay, loadPlaces } from "@/lib/bay-data";
import { today } from "@/lib/dates";
import { reviewQuarter } from "@/lib/quarter";
import { spotCode } from "@/lib/spots";
import { FixtureForm } from "./FixtureForm";
import { Link } from "./Link";

/** A sheet over a map for changing the clip strip or wing stack that was tapped. */
export async function QuickEdit({ supabase, edit, map }: { supabase: SupabaseClient; edit: string; map: string }) {
  const [kind, id] = edit.split(":");
  if ((kind !== "strip" && kind !== "stack") || !id) return null;
  const { data: row } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks").select("spot_id").eq("id", id).eq("active", true).maybeSingle();
  if (!row) return null;
  const { spot, strips, stacks, types } = await loadBay(supabase, row.spot_id);
  const strip = kind === "strip" ? strips.find((s) => s.id === id) : undefined;
  const stack = kind === "stack" ? stacks.find((s) => s.id === id) : undefined;
  if (!strip && !stack) return null;
  const places = await loadPlaces(supabase, spot.aisles.department_id, spot.id);
  const quarter = reviewQuarter(today()).start;
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-ink/50">
      <Link href={map} scroll={false} aria-label="Close" className="min-h-16 flex-1" />
      <div role="dialog" aria-label="Quick edit" className="mx-auto flex max-h-[85dvh] w-full max-w-xl flex-col gap-2 overflow-y-auto rounded-t-2xl bg-ground p-3 pb-6">
        <div className="flex items-center justify-between gap-2">
          <h2>{spotCode(spot.aisles.label, spot.kind, spot.num)}</h2>
          <Link href={map} scroll={false} className="chip">Close</Link>
        </div>
        <Link href={`/fixtures/${kind}/${id}`} className="btn-light">All details, flag or remove</Link>
        {strip ? <FixtureForm key={JSON.stringify(strip)} kind="strip" it={strip} types={types} places={places} spot={spot.id} side={strip.post} back={map} quarter={quarter} after={map} />
          : stack && <FixtureForm key={JSON.stringify(stack)} kind="stack" it={stack} types={types} places={places} spot={spot.id} side={stack.side} back={map} quarter={quarter} after={map} />}
      </div>
    </div>
  );
}
