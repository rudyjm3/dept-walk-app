import { notFound } from "next/navigation";
import { AisleMap } from "@/components/AisleMap";
import { Back } from "@/components/Back";
import { BayLinks } from "@/components/BayLinks";
import { PaintDesk } from "@/components/PaintDesk";
import { aisleNeighbors } from "@/lib/aisle-neighbors";
import { loadMap, mapHrefs } from "@/lib/associate/map";
import { aisleFeet } from "@/lib/dept-map";
import { aisleName, isDesk } from "@/lib/desk";
import { shareWalkthroughs } from "@/lib/layout";
import { sortSpots } from "@/lib/spots";

export default async function MyAisleMap({ params }: PageProps<"/my/map/[aisleId]">) {
  const { aisleId } = await params;
  const map = await loadMap();
  const aisle = map.aisles.find((a) => a.id === aisleId);
  if (!aisle) notFound();
  const all = map.aisles.filter((a) => a.department_id === aisle.department_id);
  const spots = sortSpots(aisle.spots);
  // The left side of an aisle is the next rack over, so its end caps belong to the next aisle.
  const at = (step: number) => aisle.layout === "odd_even" && /^\d+$/.test(aisle.label)
    ? all.find((a) => a.label === String(Number(aisle.label) + step)) : undefined;
  const next = at(1);
  const nextCaps = next?.spots.filter((s) => s.kind === "end_cap") ?? [];
  const role = map.mine.find((m) => m.aisle_id === aisle.id)?.role;
  const open = new Set(map.flags.filter((f) => spots.some((s) => s.id === f.spot_id)).map((f) => f.spot_id)).size;
  const desk = isDesk(aisle);

  return (
    <main className="page">
      <header className="band">
        <Back href={`/my/map?dept=${aisle.department_id}`} label="Department map" />
        <div>
          <div className="flex flex-wrap items-center gap-x-4">
            <h1>{aisleName(aisle.label)}</h1>
            <BayLinks {...aisleNeighbors(all, aisle.id)} base="/my/map" label="Neighbouring aisles" />
          </div>
          <p className="text-[#c6d5e4]">{role === "main" ? "Your aisle · " : role === "support" ? "You support · " : ""}{open} to fix</p>
        </div>
      </header>
      {desk ? (
        <div className="card">
          <div className="relative mb-24 ml-24 mt-2 h-[460px] w-[calc(100%-6.5rem)] max-w-[300px]">
            <PaintDesk large spots={spots} stacks={map.stacks} types={map.types} flags={map.flags} hrefs={mapHrefs} />
          </div>
        </div>
      ) : <AisleMap aisle={shareWalkthroughs(aisle, all)} spots={spots} strips={map.strips} stacks={map.stacks} types={map.types} flags={map.flags}
        feet={aisleFeet(all)} behind={{ odd: at(-1)?.label, even: next?.label }} hrefs={mapHrefs}
        nextRack={next ? { label: next.label, caps: nextCaps } : null} floor={all.some(isDesk) ? "Paint desk" : ""} />}
      <p className="muted">Tap a bay or cap to see what to fix. Circles are clip strips, squares are wing stacks.</p>
    </main>
  );
}
