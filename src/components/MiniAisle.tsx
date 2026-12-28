import { Link } from "@/components/Link";
import { isSafety, type MapFlag } from "@/lib/spot-tone";
import { DeskShape } from "@/components/PaintDesk";
import { aisleName, isDesk } from "@/lib/desk";
import type { Spot } from "@/lib/spots";

type Props = {
  aisle: { id: string; label: string; layout: string; odd_start: number; even_start: number };
  bays: Spot[];
  flags: MapFlag[];
  /** Everything open in the aisle, caps and notes included. */
  open: number;
  walked: boolean;
};

/** One aisle on the home screen: its two sides as rows of small bays, as on the department map. The paint desk is its own shape. */
export function MiniAisle({ aisle, bays, flags, open, walked }: Props) {
  const rows = aisle.layout !== "odd_even" ? [bays] : [bays.filter((b) => b.num % 2 === 0), bays.filter((b) => b.num % 2 === 1)];
  const color = (bay: Spot) => {
    if (bay.other_department) return "bg-shade";
    const mine = flags.filter((f) => f.spot_id === bay.id);
    if (mine.length) return mine.some(isSafety) ? "bg-danger" : "bg-amber";
    return walked ? "bg-[#9db4c9]" : "bg-white shadow-[inset_0_0_0_1px_#9db4c9]";
  };
  return (
    <Link href={`/walk/${aisle.id}`} aria-label={`${aisleName(aisle.label)}, ${walked ? "walked" : "to walk"}, ${open} open`} className="press flex min-h-[50px] items-center gap-3">
      <span className="min-w-[30px] font-display text-[28px] font-bold leading-none">{aisle.label}</span>
      {isDesk(aisle) ? (
        <span aria-hidden className="flex min-w-0 flex-1 items-center gap-3.5 py-1.5">
          <span className="relative h-[92px] w-[62px] flex-none">
            <DeskShape tile={(num, arm, className, style) => {
              const bay = bays.find((b) => b.num === num);
              return bay && <span key={`${num}${arm}`} style={style} className={`${className} ${color(bay)}`} />;
            }} />
          </span>
          <span className="text-[17px] font-semibold leading-tight">Paint desk</span>
        </span>
      ) : <span aria-hidden className="flex min-w-0 flex-1 flex-col gap-0.5">
        {rows.map((row, i) => (
          <span key={i} className="flex gap-0.5">
            {/* A side that starts back lines up with the bays across from it. */}
            {rows.length === 2 && Array.from({ length: i ? aisle.odd_start : aisle.even_start }, (_, n) => <span key={n} className="min-w-0 flex-1" />)}
            {row.map((bay) => <span key={bay.id} className={`h-[15px] min-w-0 flex-1 ${color(bay)}`} />)}</span>
        ))}
      </span>}
      <span className="w-[62px] text-sm font-semibold leading-tight">
        <span className={walked ? "" : "text-brand"}>{walked ? "Walked" : "To walk"}</span><br />
        <span className="font-medium text-muted">{open} open</span>
      </span>
    </Link>
  );
}
