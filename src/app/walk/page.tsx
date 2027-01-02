import { aisleName } from "@/lib/desk";
import { redirect } from "next/navigation";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Icon } from "@/components/Icon";
import { Link } from "@/components/Link";
import { getDepartments } from "@/lib/department";
import { loadOpenItems } from "@/lib/open-items";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { walkedThisWeek } from "@/lib/week-walks";

export default async function PickAisle() {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  if (!current) redirect("/setup");
  const [{ data, error }, walked, items] = await Promise.all([
    supabase.from("aisles").select("id, label").eq("department_id", current.id).eq("active", true),
    walkedThisWeek(supabase, current.id),
    loadOpenItems(supabase, { department: current.id }),
  ]);
  if (error) throw new Error(error.message);
  const aisles = sortAisles((data ?? []) as { id: string; label: string }[]).reverse();
  return (
    <main className="page page-wide">
      <header className="band">
        <div>
          <h1>Which aisle?</h1>
          <p className="muted">{aisles.filter((a) => walked.has(a.id)).length} of {aisles.length} walked since Monday</p>
        </div>
        <DepartmentSwitcher list={list} currentId={current.id} back="/walk" />
      </header>
      <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {aisles.map((a) => {
          const done = walked.has(a.id);
          return (
            <Link key={a.id} href={`/walk/${a.id}`}
              className={`press flex min-h-[134px] flex-col justify-between rounded-xl border-[1.5px] p-3.5 leading-snug ${done ? "border-ink bg-ink text-white" : "border-edge bg-white"}`}>
              <span className="flex items-center justify-between font-display text-[52px] font-bold leading-none">
                <span className="sr-only">{aisleName(a.label)}</span><span aria-hidden>{a.label}</span>{done && <Icon name="check" size={30} width={3} />}
              </span>
              <span><strong>{done ? "Walked" : "To walk"}</strong><br />{items.filter((i) => i.aisleId === a.id).length} open</span>
            </Link>
          );
        })}
        <Link href="/map" className="press flex min-h-[134px] flex-col justify-between rounded-xl bg-brand p-3.5 text-[17px] font-bold text-white">
          <Icon name="map" size={34} />Department map
        </Link>
      </div>
    </main>
  );
}
