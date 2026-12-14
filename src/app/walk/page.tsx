import Link from "next/link";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { getDepartments } from "@/lib/department";
import { sortAisles } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

export default async function PickAisle() {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const { data } = await supabase.from("aisles").select("id, label").eq("department_id", current.id).eq("active", true);
  return (
    <main className="page">
      <Back />
      <h1>Which aisle?</h1>
      <DepartmentSwitcher list={list} currentId={current.id} back="/walk" />
      <div className="grid grid-cols-4 gap-2">
        {sortAisles(data ?? []).map((a) => (
          <Link key={a.id} href={`/walk/${a.id}`} className="btn !min-h-16 text-xl">{a.label}</Link>
        ))}
      </div>
      <Link href="/map" className="btn-light">Department map</Link>
    </main>
  );
}
