import Link from "next/link";
import { notFound } from "next/navigation";
import { AisleMap } from "@/components/AisleMap";
import { Back } from "@/components/Back";
import { STACK_COLUMNS, STRIP_COLUMNS, type Flag, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { sortSpots, type Spot } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

export default async function MapPage({ params }: PageProps<"/aisles/[id]">) {
  const { id } = await params;
  const supabase = await requireUser();
  const { data: aisle } = await supabase.from("aisles")
    .select("id, label, bay_count, layout, walkthrough_side, walkthrough_after").eq("id", id).eq("active", true).maybeSingle();
  if (!aisle) notFound();
  const { data: spotRows, error } = await supabase.from("spots")
    .select("id, kind, num, overhead_shelves, selling_shelves").eq("aisle_id", id).eq("active", true);
  if (error) throw new Error(error.message);
  const spots = sortSpots((spotRows ?? []) as Spot[]);
  const ids = spots.map((s) => s.id);
  const [strips, stacks, types, flags] = await Promise.all([
    supabase.from("clip_strips").select(STRIP_COLUMNS).in("spot_id", ids).eq("active", true),
    supabase.from("wing_stacks").select(STACK_COLUMNS).in("spot_id", ids).eq("active", true),
    supabase.from("wing_stack_types").select("id, name, color"),
    supabase.from("flags").select("spot_id, place").in("spot_id", ids).is("fixed_at", null),
  ]);
  const failed = strips.error ?? stacks.error ?? types.error ?? flags.error;
  if (failed) throw new Error(failed.message);
  const wingTypes = (types.data ?? []) as WingType[];

  return (
    <main className="page">
      <Back />
      <div>
        <h1>Aisle {aisle.label} map</h1>
        <p className="muted">Tap a bay or cap. Circles are clip strips, squares are wing stacks.</p>
      </div>
      <AisleMap aisle={aisle} spots={spots} strips={(strips.data ?? []) as Strip[]} stacks={(stacks.data ?? []) as Stack[]}
        types={wingTypes} flags={(flags.data ?? []) as Pick<Flag, "spot_id" | "place">[]}
        mappedColor={wingTypes.find((t) => t.name.startsWith("CMAP"))?.color ?? "#1d4ed8"} />
      <Link href={`/walk/${aisle.id}`} className="btn">Aisle walk form</Link>
    </main>
  );
}
