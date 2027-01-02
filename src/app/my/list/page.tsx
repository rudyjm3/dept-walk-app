import { MyItemCard } from "@/components/associate/MyItemCard";
import { MyList } from "@/components/associate/MyList";
import { Link } from "@/components/Link";
import { loadMine } from "@/lib/associate/data";
import { aisleName } from "@/lib/desk";
import { inBayOrder } from "@/lib/open-items";

export default async function List({ searchParams }: PageProps<"/my/list">) {
  const help = !!(await searchParams).help;
  const { me, aisles } = await loadMine();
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
      <MyList who={me.id} aisles={shown.map((a) => {
        const byBay = inBayOrder(a.items);
        return {
          id: a.id,
          name: aisleName(a.label),
          summary: `${help ? `Main: ${a.main ?? "nobody"} · ` : ""}${a.open} to fix · ${a.done} done this week`,
          items: a.items.map((i) => ({ key: i.key, tags: i.tags, done: !!i.done, bay: byBay.indexOf(i), card: <MyItemCard item={i} /> })),
        };
      })} />
      {help && shown.length > 0 && <p className="muted">Anything you mark done here shows your name.</p>}
      {other && <Link href={help ? "/my/list" : "/my/list?help=1"} className="btn-light">{help ? "Back to my list" : "Aisle you support"}</Link>}
    </main>
  );
}
