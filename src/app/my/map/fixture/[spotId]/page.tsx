import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { Link } from "@/components/Link";
import { Tags } from "@/components/Tags";
import { isId, loadBay } from "@/lib/associate/bay";
import { loadMine } from "@/lib/associate/data";
import { bayItems } from "@/lib/associate/view";
import { stripSkus, stripType } from "@/lib/fixtures";
import { formatSku } from "@/lib/sku";
import { spotCode } from "@/lib/spots";

/** What one clip strip or wing stack is and holds. Looking only; its items are worked on the bay. */
export default async function Fixture({ params, searchParams }: PageProps<"/my/map/fixture/[spotId]">) {
  const { spotId } = await params;
  const { id } = await searchParams;
  if (!isId(spotId) || typeof id !== "string") notFound();
  const [bay, { me }] = await Promise.all([loadBay(spotId), loadMine()]);
  const [kind, fixtureId] = id.split(":");
  const strip = kind === "strip" ? bay?.strips.find((s) => s.id === fixtureId) : undefined;
  const stack = kind === "stack" ? bay?.stacks.find((s) => s.id === fixtureId) : undefined;
  if (!bay || (!strip && !stack)) notFound();
  const type = strip ? stripType(strip, bay.types) : bay.types.find((t) => t.id === stack!.type_id);
  const name = strip ? "Clip strip" : stack!.stand === "stack_out" ? "Stack-out" : "Wing stack";
  const post = strip ? strip.post : stack!.side;
  const number = strip ? strip.cs_number : stack!.map_code;
  const products = strip ? stripSkus(strip) : stack!.wing_stack_skus;
  const open = bayItems(bay, me.id).filter((i) => !i.done && i.flagPlace === id);
  const code = spotCode(bay.spot.aisle, bay.spot.kind, bay.spot.num);
  const bayHref = `/my/bay/${spotId}?from=map`;

  return (
    <main className="page">
      <header className="band">
        <Back href={bayHref} label={code} />
        <div>
          <h1>{name}</h1>
          <p className="text-[#c6d5e4]">{code} · {post} post</p>
        </div>
      </header>
      <section className="card">
        <h2>Details</h2>
        <p className="flex justify-between border-t border-line pt-2"><span className="muted">Type</span><strong>{type?.name ?? "Not set"}</strong></p>
        <p className="flex justify-between border-t border-line pt-2"><span className="muted">Map number</span><strong>{number || "None"}</strong></p>
      </section>
      <section className="card">
        <h2>Products</h2>
        {products.length === 0 && <p className="muted">None entered yet.</p>}
        {products.map((k, n) => (
          <div key={n} className="border-t border-line pt-2">
            {k.sku && <p className="font-display text-xl font-bold">{formatSku(k.sku)}</p>}
            {k.description && <p className="break-words">{k.description}</p>}
            {k.other_department && <p className="muted">Dept {k.other_department}</p>}
          </div>
        ))}
      </section>
      <section className="card">
        <h2>To fix</h2>
        {open.length === 0 && <p className="muted">Nothing to fix here.</p>}
        {open.map((i) => <div key={i.key} className="flex flex-wrap gap-1.5 border-t border-line pt-2"><Tags tags={i.tags} /></div>)}
        {open.length > 0 && <Link href={bayHref} className="btn">Work it on the bay</Link>}
      </section>
    </main>
  );
}
