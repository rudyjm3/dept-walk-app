import { notFound } from "next/navigation";
import { BayMarks } from "@/components/associate/BayMarks";
import { MyItemCard } from "@/components/associate/MyItemCard";
import { Back } from "@/components/Back";
import { loadMine } from "@/lib/associate/data";
import { mine } from "@/lib/associate/session";
import { aisleName } from "@/lib/desk";
import { spotCode, type SpotKind } from "@/lib/spots";

type Bay = {
  spot: { id: string; kind: SpotKind; num: number; overhead_shelves: number; selling_shelves: number; aisle: string };
  strips: { id: string; post: "left" | "right" }[];
  stacks: { id: string; side: "left" | "right" }[];
};

export default async function BayFlags({ params }: PageProps<"/my/bay/[spotId]">) {
  const { spotId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(spotId)) notFound();
  const [bay, { aisles }] = await Promise.all([mine<Bay | null>("associate_bay", { p_spot: spotId }), loadMine()]);
  if (!bay) notFound();
  const items = aisles.flatMap((a) => a.items).filter((i) => i.spotId === spotId && i.flagId);
  // Numbered in list order; done ones keep their number but come off the drawing.
  const marks = new Map<string, { n: number; safety: boolean }>();
  items.forEach((i, n) => { if (!i.done && i.flagPlace) marks.set(i.flagPlace, { n: n + 1, safety: i.safety }); });
  const open = items.filter((i) => !i.done).length;
  // A bay of the aisle they support goes back to that list.
  const support = aisles.some((a) => a.role === "support" && a.items.some((i) => i.spotId === spotId));

  return (
    <main className="page">
      <header className="band">
        <Back href={support ? "/my/list?help=1" : "/my/list"} label={support ? "Helping out" : "My list"} />
        <div>
          <h1>{spotCode(bay.spot.aisle, bay.spot.kind, bay.spot.num)}</h1>
          <p className="text-[#c6d5e4]">{aisleName(bay.spot.aisle)} · {open} {open === 1 ? "flag" : "flags"}</p>
        </div>
      </header>
      <BayMarks overhead={bay.spot.overhead_shelves} selling={bay.spot.selling_shelves} strips={bay.strips} stacks={bay.stacks} marks={marks} />
      {items.length > 0 && (
        <div className="card !gap-3">
          {items.map((i, n) => (
            <div key={i.key} className="flex gap-2.5">
              <strong className="w-5 flex-none text-xl">{n + 1}</strong>
              <div className="min-w-0 flex-1"><MyItemCard item={i} bayLink={false} /></div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
