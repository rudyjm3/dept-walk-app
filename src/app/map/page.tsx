import { loadOpenItems, mapFlags } from "@/lib/open-items";
import { walkedThisWeek } from "@/lib/week-walks";
import { redirect } from "next/navigation";
import { addCapNumbers } from "@/lib/cap-numbers";
import { DepartmentMap } from "@/components/DepartmentMap";
import { QuickEdit } from "@/components/QuickEdit";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { getDepartments } from "@/lib/department";
import { isDesk } from "@/lib/desk";
import { departmentMap, type MapAisle } from "@/lib/dept-map";
import { STACK_COLUMNS, STRIP_COLUMNS, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import type { Spot } from "@/lib/spots";
import { SHAPE_COLUMNS, shareWalkthroughs } from "@/lib/layout";
import { pageUser } from "@/lib/supabase/server";

export default async function WideMap({ searchParams }: PageProps<"/map">) {
  const { edit } = await searchParams;
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const [{ data, error }, types, items, walked] = await Promise.all([
    supabase.from("aisles")
      .select(`id, label, ${SHAPE_COLUMNS}, spots(id, kind, num, overhead_shelves, selling_shelves, active, other_department)`)
      .eq("department_id", current.id).eq("active", true),
    supabase.from("wing_stack_types").select("id, name, color"),
    loadOpenItems(supabase, { department: current.id }),
    walkedThisWeek(supabase, current.id),
  ]);
  if (error) throw new Error(error.message);
  const aisles = ((data ?? []) as unknown as (Omit<MapAisle, "spots"> & { spots: (Spot & { active: boolean })[] })[])
    .map((a) => ({ ...a, spots: a.spots.filter((s) => s.active) }));
  await addCapNumbers(supabase, aisles.flatMap((a) => a.spots));
  const ids = aisles.flatMap((a) => a.spots.map((s) => s.id));
  const [strips, stacks] = await Promise.all([
    supabase.from("clip_strips").select(STRIP_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
    supabase.from("wing_stacks").select(STACK_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
  ]);
  const failed = strips.error ?? stacks.error ?? types.error;
  if (failed) throw new Error(failed.message);
  const wingTypes = (types.data ?? []) as WingType[];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 pb-5">
      <header className="band">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1>Department map</h1>
            <p className="muted">{current.name} {current.number}, front of the aisles on the left</p>
          </div>
          <div className="w-full sm:w-[280px]"><DepartmentSwitcher list={list} currentId={current.id} back="/map" /></div>
        </div>
      </header>
      {aisles.length === 0
        ? <p className="muted">No aisles set up yet.</p>
        : <DepartmentMap blocks={departmentMap(aisles.map((a) => shareWalkthroughs(a, aisles)))} desk={aisles.find(isDesk)} strips={(strips.data ?? []) as Strip[]} stacks={(stacks.data ?? []) as Stack[]}
            types={wingTypes} flags={mapFlags(items)}
            status={Object.fromEntries(aisles.map((a) => [a.id, `${walked.has(a.id) ? "Walked" : "Not walked"}, ${items.filter((i) => i.aisleId === a.id).length} open`]))} />}
      {typeof edit === "string" && <QuickEdit supabase={supabase} edit={edit} map="/map" />}
    </main>
  );
}
