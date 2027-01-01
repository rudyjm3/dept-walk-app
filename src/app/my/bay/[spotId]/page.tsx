import { notFound } from "next/navigation";
import { BayMarks } from "@/components/associate/BayMarks";
import { MyItemCard } from "@/components/associate/MyItemCard";
import { Back } from "@/components/Back";
import { isId, loadBay } from "@/lib/associate/bay";
import { loadMine } from "@/lib/associate/data";
import { bayItems } from "@/lib/associate/view";
import { aisleName } from "@/lib/desk";
import { spotCode } from "@/lib/spots";

export default async function BayFlags({ params, searchParams }: PageProps<"/my/bay/[spotId]">) {
  const { spotId } = await params;
  const { from } = await searchParams;
  if (!isId(spotId)) notFound();
  const [bay, { me }] = await Promise.all([loadBay(spotId), loadMine()]);
  if (!bay) notFound();
  const items = bayItems(bay, me.id);
  // Numbered in list order; done ones keep their number but come off the drawing.
  const marks = new Map<string, { n: number; safety: boolean }>();
  items.forEach((i, n) => { if (!i.done && i.flagPlace) marks.set(i.flagPlace, { n: n + 1, safety: i.safety }); });
  const open = items.filter((i) => !i.done).length;
  // Back to where this bay was most likely opened from: the map, or the list it is on.
  const toMap = from === "map" || !bay.role;
  const back = toMap ? { href: `/my/map/${bay.spot.aisle_id}`, label: aisleName(bay.spot.aisle) }
    : bay.role === "support" ? { href: "/my/list?help=1", label: "Helping out" } : { href: "/my/list", label: "My list" };

  return (
    <main className="page">
      <header className="band">
        <Back {...back} />
        <div>
          <h1>{spotCode(bay.spot.aisle, bay.spot.kind, bay.spot.num)}</h1>
          <p className="text-[#c6d5e4]">{aisleName(bay.spot.aisle)} · {open} to fix{items.length > open && `, ${items.length - open} done`}</p>
        </div>
      </header>
      <BayMarks overhead={bay.spot.overhead_shelves} selling={bay.spot.selling_shelves} strips={bay.strips} stacks={bay.stacks} marks={marks}
        open={(place) => `/my/map/fixture/${spotId}?id=${place}`} />
      {items.length > 0 ? (
        <div className="card !gap-3">
          {items.map((i, n) => (
            <div key={i.key} className="flex gap-2.5">
              <strong className="w-5 flex-none text-xl">{n + 1}</strong>
              <div className="min-w-0 flex-1"><MyItemCard item={i} bayLink={false} /></div>
            </div>
          ))}
        </div>
      ) : <p className="card muted">Nothing to fix here.</p>}
    </main>
  );
}
