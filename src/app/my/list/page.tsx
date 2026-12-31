import { MyItemCard } from "@/components/associate/MyItemCard";
import { Link } from "@/components/Link";
import { loadMine } from "@/lib/associate/data";
import { aisleName } from "@/lib/desk";

export default async function List({ searchParams }: PageProps<"/my/list">) {
  const help = !!(await searchParams).help;
  const { aisles } = await loadMine();
  const shown = aisles.filter((a) => (a.role === "support") === help);
  const other = aisles.some((a) => (a.role === "support") !== help);
  return (
    <main className="page">
      <header className="band">
        <div>
          <h1>{help ? "Helping out" : "My list"}</h1>
          <p className="text-[#c6d5e4]">Safety first, then bay order</p>
        </div>
      </header>
      {shown.length === 0 && <p className="card">{help ? "You are not supporting an aisle." : "No aisle is assigned to you as main."}</p>}
      {shown.map((a) => (
        <section key={a.id} className="flex flex-col gap-2">
          <h2>{aisleName(a.label)}</h2>
          <p className="muted">{help && `Main: ${a.main ?? "nobody"} · `}{a.open} to fix · {a.done} done this week</p>
          {a.items.length === 0 ? <p className="card">Nothing to fix.</p> : (
            <div className="card !gap-3">{a.items.map((i) => <MyItemCard key={i.key} item={i} help={help} />)}</div>
          )}
        </section>
      ))}
      {help && shown.length > 0 && <p className="muted">Anything you mark done here shows your name.</p>}
      {other && <Link href={help ? "/my/list" : "/my/list?help=1"} className="btn-light">{help ? "Back to my list" : "Aisle you support"}</Link>}
    </main>
  );
}
