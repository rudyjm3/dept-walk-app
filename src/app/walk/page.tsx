import { Link } from "@/components/Link";
import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

export default async function PickAisle() {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const [{ data }, walks] = await Promise.all([
    supabase.from("aisles").select("id, label").eq("department_id", current.id).eq("active", true),
    supabase.from("walks").select("aisle_id, aisles!inner(department_id)")
      .eq("aisles.department_id", current.id).gte("walked_on", workWeek(today()).start),
  ]);
  if (walks.error) throw new Error(walks.error.message);
  const walked = new Set((walks.data ?? []).map((w) => w.aisle_id as string));
  return (
    <main className="page">
      <header className="band">
        <Back />
        <h1>Which aisle?</h1>
        <DepartmentSwitcher list={list} currentId={current.id} back="/walk" />
      </header>
      <div className="grid grid-cols-4 gap-2">
        {sortAisles(data ?? []).map((a) => (
          <Link key={a.id} href={`/walk/${a.id}`} aria-label={`Aisle ${a.label}, ${walked.has(a.id) ? "walked this week" : "not walked this week"}`}
            className={`${walked.has(a.id) ? "btn !border-ink !bg-ink" : "btn-light !border-2 !border-edge !text-ink"} !min-h-16 gap-1 text-xl`}>
            {a.label}
            {walked.has(a.id) && <span aria-hidden>✓</span>}
          </Link>
        ))}
      </div>
      <p className="muted">Navy with ✓ means walked since Monday.</p>
      <Link href="/map" className="btn-light">Department map</Link>
    </main>
  );
}
