import { Link } from "@/components/Link";
import { SubmitButton } from "@/components/SubmitButton";
import { Tags } from "@/components/Tags";
import { loadMine } from "@/lib/associate/data";
import type { MyAisle } from "@/lib/associate/view";
import { aisleName } from "@/lib/desk";
import { associateSignOut } from "./actions";

const HANDFUL = 3;

function AisleCard({ aisle: a }: { aisle: MyAisle }) {
  const help = a.role === "support";
  const open = a.items.filter((i) => !i.done);
  return (
    <section className="card">
      <p className="muted">{help ? `You support · Main: ${a.main ?? "nobody"}` : "Your aisle"}</p>
      <h2>{aisleName(a.label)}</h2>
      <p className="text-lg font-bold">{open.length} to fix{!help && a.items.length > 0 && <span className="muted font-normal"> · {a.done} of {a.items.length} done this week</span>}</p>
      {open.slice(0, HANDFUL).map((i) => (
        <div key={i.key} className="flex flex-col gap-1 border-t border-line pt-2">
          <p><strong>{i.where}</strong>{i.place && ` · ${i.place}`}</p>
          <div className="flex flex-wrap gap-1.5"><Tags tags={i.tags} /></div>
        </div>
      ))}
      <Link href={help ? "/my/list?help=1" : "/my/list"} className={help ? "btn-light" : "btn"}>
        {help ? `View full list (${open.length}) and help out` : `View full list (${open.length})`}
      </Link>
    </section>
  );
}

export default async function Home() {
  const { me, aisles } = await loadMine();
  const main = aisles.filter((a) => a.role === "main");
  const support = aisles.filter((a) => a.role === "support");
  const helpers = [...new Set(main.flatMap((a) => a.supports))];
  const department = aisles[0]?.department;
  return (
    <main className="page">
      <header className="band">
        <div>
          <h1>Hi {me.name.split(" ")[0]}</h1>
          {department && <p className="text-[#c6d5e4]">{department.name} {department.number}</p>}
        </div>
      </header>
      {aisles.length === 0 && <p className="card">No aisle is assigned to you yet. Ask your supervisor.</p>}
      {main.map((a) => <AisleCard key={a.id} aisle={a} />)}
      {main.length > 0 && (
        <section className="card">
          <p className="muted">Your support</p>
          <h2>{helpers.join(", ") || "Nobody assigned"}</h2>
        </section>
      )}
      {support.map((a) => <AisleCard key={a.id} aisle={a} />)}
      <Link href="/my/pin" className="btn-light">Change my PIN</Link>
      <form action={associateSignOut} className="grid">
        <SubmitButton busy="Signing out…" className="btn-light">Sign out</SubmitButton>
      </form>
    </main>
  );
}
