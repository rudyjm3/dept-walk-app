import Link from "next/link";
import { rackCaps, type Block, type MapAisle, type Row } from "@/lib/dept-map";
import { textOn, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { spotCode, type Spot } from "@/lib/spots";

type Props = {
  blocks: Block[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: { spot_id: string }[];
  mappedColor: string;
};

/** The whole department at once, laid out for a tablet. */
export function DepartmentMap({ blocks, strips, stacks, types, flags, mappedColor }: Props) {
  const tile = (spot: Spot, aisle: MapAisle, className: string, text: string) => {
    const open = flags.filter((f) => f.spot_id === spot.id).length;
    const mine = strips.filter((s) => s.spot_id === spot.id);
    const stack = stacks.find((s) => s.spot_id === spot.id);
    const color = types.find((t) => t.id === stack?.type_id)?.color ?? "#ffffff";
    // Items from another department carry its number.
    const others = [...new Set([...mine.map((s) => s.other_department), ...(stack?.wing_stack_skus.map((k) => k.other_department) ?? [])].filter(Boolean))];
    return (
      <Link key={spot.id} href={`/bays/${spot.id}`}
        aria-label={`${spotCode(aisle.label, spot.kind, spot.num)}${open ? `, ${open} open` : ""}${mine.length ? `, ${mine.length} clip strips` : ""}${stack ? ", wing stack" : ""}`}
        className={`relative flex min-h-14 flex-none flex-col items-center justify-center gap-0.5 rounded-md border text-xs font-bold ${open ? "!border-2 !border-[#9a3412]" : "border-[#d9ddd6]"} ${className}`}>
        <span>{text}</span>
        {(mine.length > 0 || stack) && (
          <span className="flex gap-0.5" aria-hidden>
            {mine.map((s) => <span key={s.id} className="size-2.5 rounded-full border" style={{ background: s.mapped ? mappedColor : "#ffffff", borderColor: s.mapped ? mappedColor : "#4f5b66" }} />)}
            {stack && <span className="size-2.5 border" style={{ background: color, borderColor: color === "#ffffff" ? "#4f5b66" : color }} />}
          </span>
        )}
        {others.length > 0 && <span className="rounded px-0.5 text-[9px] leading-3" style={{ background: "#17212b", color: textOn("#17212b") }} aria-hidden>{others.join(" ")}</span>}
        {open > 0 && <span className="absolute -right-1 -top-1 rounded bg-[#9a3412] px-1 text-[10px] text-white">{open}</span>}
      </Link>
    );
  };

  const cap = (spot: Spot | undefined, aisle: MapAisle) =>
    spot ? tile(spot, aisle, "w-14 bg-[#17212b] text-white !border-[#17212b]", `EC${spot.num}`) : <span className="w-14 flex-none" />;
  const sideCap = (spot: Spot | undefined, aisle: MapAisle) =>
    spot ? tile(spot, aisle, "w-9 bg-white", `SC${spot.num}`) : <span className="w-9 flex-none" />;

  const bayRow = (r: Row, caps: MapAisle | null) => {
    const ends = rackCaps(caps);
    return (
      <div key={`${r.aisle.id}:${r.side}`} className="flex flex-1 items-stretch gap-1">
        {sideCap(r.front, r.aisle)}
        {r.sections.map((section, i) => (
          <div key={i} className="flex items-stretch gap-1">
            {i > 0 && (
              <div className="flex items-stretch gap-1 border-x-2 border-dashed border-[#4f5b66] px-1">
                {caps && ends.beforeCut && tile(ends.beforeCut, caps, "w-11 bg-[#17212b] text-white", `EC${ends.beforeCut.num}`)}
                {caps && ends.afterCut && tile(ends.afterCut, caps, "w-11 bg-[#17212b] text-white", `EC${ends.afterCut.num}`)}
                <span className="sr-only">Walk-through</span>
              </div>
            )}
            {section.map((num) => {
              const spot = r.aisle.spots.find((s) => s.kind === "bay" && s.num === num);
              return spot ? tile(spot, r.aisle, "w-12 bg-white", String(num)) : null;
            })}
          </div>
        ))}
        <span className="flex-1" />
        {sideCap(r.back, r.aisle)}
      </div>
    );
  };

  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex min-w-max flex-col gap-1">
        {blocks.map((b, i) => b.type === "walkway" ? (
          <div key={i} className="flex items-center gap-3 rounded bg-[#e6e8e3] px-3 py-2">
            <Link href={`/aisles/${b.aisle.id}`} className="font-bold underline">Aisle {b.aisle.label}</Link>
            <span className="h-px flex-1 border-t-2 border-dashed border-[#c3c8bf]" />
          </div>
        ) : (
          <div key={i} className="flex items-stretch gap-1 rounded-lg border border-[#d9ddd6] bg-white p-1" aria-label={`Rack ${b.label}`} role="group">
            {cap(rackCaps(b.caps).front, b.caps!)}
            <div className="flex flex-1 flex-col gap-1">{b.rows.map((r) => bayRow(r, b.caps))}</div>
            {cap(rackCaps(b.caps).back, b.caps!)}
          </div>
        ))}
      </div>
    </div>
  );
}
