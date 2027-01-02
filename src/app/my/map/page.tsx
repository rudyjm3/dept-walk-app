import { Link } from "@/components/Link";
import { DepartmentMap } from "@/components/DepartmentMap";
import { loadMap, mapHrefs } from "@/lib/associate/map";
import { departmentMap } from "@/lib/dept-map";
import { isDesk } from "@/lib/desk";
import { shareWalkthroughs } from "@/lib/layout";

export default async function Map({ searchParams }: PageProps<"/my/map">) {
  const { dept } = await searchParams;
  const map = await loadMap();
  // Theirs first: the department of their main aisle.
  const main = map.mine.find((m) => m.role === "main") ?? map.mine[0];
  const current = map.departments.find((d) => d.id === dept)
    ?? map.departments.find((d) => d.id === map.aisles.find((a) => a.id === main?.aisle_id)?.department_id)
    ?? map.departments[0];
  const aisles = map.aisles.filter((a) => a.department_id === current?.id);
  const ids = (role: "main" | "support") => map.mine.filter((m) => m.role === role).map((m) => m.aisle_id);
  const status = Object.fromEntries(aisles.map((a) => {
    const role = map.mine.find((m) => m.aisle_id === a.id)?.role;
    const open = map.flags.filter((f) => a.spots.some((s) => s.id === f.spot_id)).length;
    return [a.id, `${role === "main" ? "Your aisle, " : role === "support" ? "You support, " : ""}${open} to fix`];
  }));

  return (
    <main className="page max-w-none">
      <header className="band">
        <div>
          <h1>Department map</h1>
          {current && <p className="text-[#c6d5e4]">{current.name} {current.number}, front of the aisles on the left</p>}
        </div>
      </header>
      {map.departments.length > 1 && (
        <nav aria-label="Department" className="grid w-full max-w-xl grid-cols-2 gap-2">
          {map.departments.map((d) => (
            <Link key={d.id} href={`/my/map?dept=${d.id}`} aria-current={d.id === current?.id ? "page" : undefined}
              className={d.id === current?.id ? "btn" : "btn-light"}>{d.name} {d.number}</Link>
          ))}
        </nav>
      )}
      {aisles.length === 0 ? <p className="card">No aisles set up yet.</p> : (
        <div className="min-w-0">
          <DepartmentMap blocks={departmentMap(aisles.map((a) => shareWalkthroughs(a, aisles)))} desk={aisles.find(isDesk)}
            strips={map.strips} stacks={map.stacks} types={map.types} flags={map.flags} status={status}
            view={{ hrefs: mapHrefs, aisle: (id) => `/my/map/${id}`, mine: ids("main"), support: ids("support") }} />
        </div>
      )}
    </main>
  );
}
