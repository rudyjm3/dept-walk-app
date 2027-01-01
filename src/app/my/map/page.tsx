import { Link } from "@/components/Link";
import { AssociateDeptMap } from "@/components/associate/AssociateDeptMap";
import { loadMap } from "@/lib/associate/map";

export default async function Map({ searchParams }: PageProps<"/my/map">) {
  const { dept } = await searchParams;
  const map = await loadMap();
  // Theirs first: the department of their main aisle.
  const main = map.mine.find((m) => m.role === "main") ?? map.mine[0];
  const current = map.departments.find((d) => d.id === dept)
    ?? map.departments.find((d) => d.id === map.aisles.find((a) => a.id === main?.aisle_id)?.department_id)
    ?? map.departments[0];
  const aisles = map.aisles.filter((a) => a.department_id === current?.id);

  return (
    <main className="page">
      <header className="band">
        <div>
          <h1>Department map</h1>
          {current && <p className="text-[#c6d5e4]">{current.name} {current.number} · front of store at the bottom</p>}
        </div>
      </header>
      {map.departments.length > 1 && (
        <nav aria-label="Department" className="grid grid-cols-2 gap-2">
          {map.departments.map((d) => (
            <Link key={d.id} href={`/my/map?dept=${d.id}`} aria-current={d.id === current?.id ? "page" : undefined}
              className={d.id === current?.id ? "btn" : "btn-light"}>{d.name} {d.number}</Link>
          ))}
        </nav>
      )}
      {aisles.length === 0 ? <p className="card">No aisles set up yet.</p>
        : <AssociateDeptMap aisles={aisles} mine={map.mine} flags={map.flags} />}
    </main>
  );
}
