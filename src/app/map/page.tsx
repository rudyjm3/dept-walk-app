import { AUDIT_PLACE } from "@/lib/open-items";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DepartmentMap } from "@/components/DepartmentMap";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { getDepartments } from "@/lib/department";
import { departmentMap, type MapAisle } from "@/lib/dept-map";
import { STACK_COLUMNS, STRIP_COLUMNS, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import type { Spot } from "@/lib/spots";
import { shareWalkthroughs } from "@/lib/layout";
import { loadWalkthroughs } from "@/lib/walkthroughs";
import { requireUser } from "@/lib/supabase/server";

export default async function WideMap() {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const { data, error } = await supabase.from("aisles")
    .select("id, label, bay_count, layout, walkthrough_side, walkthrough_after, spots(id, kind, num, overhead_shelves, selling_shelves, active, other_department)")
    .eq("department_id", current.id).eq("active", true);
  if (error) throw new Error(error.message);
  const aisles = ((data ?? []) as unknown as (Omit<MapAisle, "spots"> & { spots: (Spot & { active: boolean })[] })[])
    .map((a) => ({ ...a, spots: a.spots.filter((s) => s.active) }));
  const all = await loadWalkthroughs(supabase, current.id);
  const ids = aisles.flatMap((a) => a.spots.map((s) => s.id));
  const [strips, stacks, types, flags] = await Promise.all([
    supabase.from("clip_strips").select(STRIP_COLUMNS).in("spot_id", ids).eq("active", true),
    supabase.from("wing_stacks").select(STACK_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
    supabase.from("wing_stack_types").select("id, name, color"),
    supabase.from("flags").select("spot_id, place").in("spot_id", ids).neq("place", AUDIT_PLACE).is("fixed_at", null),
  ]);
  const failed = strips.error ?? stacks.error ?? types.error ?? flags.error;
  if (failed) throw new Error(failed.message);
  const wingTypes = (types.data ?? []) as WingType[];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 pb-5">
      <header className="band">
        <Back />
        <div>
          <h1>Department {current.number} map</h1>
          <p className="muted">Front of the aisles is on the left. Tap a bay or cap. Circles are clip strips, squares are wing stacks. Turn the tablet sideways or swipe to see it all.</p>
        </div>
        <div className="max-w-xl"><DepartmentSwitcher list={list} currentId={current.id} back="/map" /></div>
      </header>
      {aisles.length === 0
        ? <p className="muted">No aisles set up yet.</p>
        : <DepartmentMap blocks={departmentMap(aisles.map((a) => shareWalkthroughs(a, all)))} strips={(strips.data ?? []) as Strip[]} stacks={(stacks.data ?? []) as Stack[]}
            types={wingTypes} flags={(flags.data ?? []) as { spot_id: string; place: string }[]}
            mappedColor={wingTypes.find((t) => t.name.startsWith("CMAP"))?.color ?? "#1d4ed8"} />}
    </main>
  );
}
