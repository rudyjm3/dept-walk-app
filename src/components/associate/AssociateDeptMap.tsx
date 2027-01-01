import { Link } from "@/components/Link";
import { Fragment } from "react";
import { CUT_FEET, departmentMap, FEET, rackCaps, rackFeet, sectionFeet, type Block, type MapAisle, type Row } from "@/lib/dept-map";
import type { AssociateMap } from "@/lib/associate/map";
import { aisleName, isDesk } from "@/lib/desk";
import { shareWalkthroughs } from "@/lib/layout";
import { spotCode, type Spot } from "@/lib/spots";
import { spotTone, type MapFlag } from "@/lib/spot-tone";

type Props = { aisles: MapAisle[]; mine: AssociateMap["mine"]; flags: MapFlag[] };

/** Screen pixels to a foot of store, down the screen. */
const PX = 4.6;
type Rack = Extract<Block, { type: "rack" }>;

/**
 * The department turned upright to fit a phone: front of the store at the bottom, the highest aisle
 * on the left. A bay or aisle is a tap away; editing is not.
 */
export function AssociateDeptMap({ aisles, mine, flags }: Props) {
  const blocks = departmentMap(aisles.map((a) => shareWalkthroughs(a, aisles)));
  const desk = aisles.find(isDesk);
  const length = rackFeet(blocks);
  const role = (id: string) => mine.find((m) => m.aisle_id === id)?.role;
  const px = (feet: number) => feet * PX;

  const tile = (spot: Spot, aisle: MapAisle, className: string, text: string) => {
    const label = spotCode(aisle.label, spot.kind, spot.num);
    if (spot.other_department) {
      return <span key={spot.id} role="img" aria-label={`${label}, belongs to ${spot.other_department}`}
        className={`flex items-center justify-center border border-dashed border-edge bg-shade font-display text-[13px] font-bold text-muted ${className}`}>{text}</span>;
    }
    const { open, tile: tone } = spotTone(flags, spot);
    // Open items win over the color for whose aisle it is.
    const theirs = role(aisle.id);
    const look = open || spot.kind !== "bay" ? tone : theirs === "main" ? "border-brand bg-brand text-white" : theirs === "support" ? "border-2 border-brand bg-white text-brand" : tone;
    return (
      <Link key={spot.id} href={`/my/bay/${spot.id}?from=map`} aria-label={`${label}${open ? `, ${open} open` : ""}`}
        className={`press flex items-center justify-center border font-display text-[13px] font-bold leading-none ${look} ${className}`}>{text}</Link>
    );
  };

  // Bays of one section, lowest at the bottom.
  const bays = (r: Row, n: number) => (r.sections[n] ?? []).flatMap((num) => {
    const spot = r.aisle.spots.find((s) => s.kind === "bay" && s.num === num);
    return spot ? [tile(spot, r.aisle, "min-h-0 w-full flex-1 basis-0", String(num))] : [];
  });

  const rack = (b: Rack, i: number) => {
    const ends = rackCaps(b.caps);
    const sections = Math.max(...b.rows.map((r) => r.sections.length));
    const cap = (spot: Spot | undefined) => (
      <div className="flex flex-none flex-col" style={{ height: px(FEET.cap) + 6 }}>
        {spot && b.caps ? tile(spot, b.caps, "w-full flex-1", `EC${spot.num}`) : <span className="flex-1 border border-dashed border-edge bg-shade" />}
      </div>
    );
    const side = (r: Row, at: "front" | "back") => {
      const spot = r[at];
      return spot ? tile(spot, r.aisle, "h-5 w-full flex-none !text-[10px]", `S${spot.num}`) : <span className="h-5 flex-none" />;
    };
    return (
      <div key={i} role="group" aria-label={`Rack ${b.label}`} className="flex flex-none flex-col-reverse gap-px" style={{ width: b.rows.length * 23 }}>
        {b.indent > 0 && <span style={{ height: px(b.indent * FEET.bay) }} />}
        {cap(ends.front)}
        <div className="flex gap-px">{b.rows.map((r) => <div key={r.side + r.aisle.id} className="flex flex-1 flex-col">{side(r, "front")}</div>)}</div>
        {Array.from({ length: sections }, (_, n) => (
          <Fragment key={n}>
            {n > 0 && (
              <div className="flex flex-none flex-col-reverse" style={{ height: px(CUT_FEET) + 12 }}>
                {cap(ends.beforeCut)}
                <span className="flex-1 border-y-2 border-dashed border-[#9db4c9]"><span className="sr-only">Walk-through</span></span>
                {cap(ends.afterCut)}
              </div>
            )}
            <div className="flex gap-px" style={n === sections - 1
              ? { height: Math.max(px(FEET.bay), px(length - b.indent * FEET.bay - 2 * FEET.cap - (sections - 1) * CUT_FEET - Array.from({ length: n }, (_, k) => sectionFeet(b, k)).reduce((x, y) => x + y, 0))) }
              : { height: px(sectionFeet(b, n)) }}>
              {b.rows.map((r) => (
                <div key={r.side + r.aisle.id} className="flex min-w-0 flex-1 flex-col-reverse gap-px">
                  {/* The space before a row's first bay, with its landmark (the color wall). */}
                  {n === 0 && r.gap > 0 && (
                    <span style={{ flexGrow: r.gap }} className={`flex min-h-0 basis-0 items-center justify-center overflow-hidden ${r.space ? "border border-edge bg-shade" : ""}`}>
                      {r.space && <span className="rotate-180 whitespace-nowrap font-display text-[12px] font-semibold [writing-mode:vertical-rl]">{r.space}</span>}
                    </span>
                  )}
                  {bays(r, n)}
                </div>
              ))}
            </div>
          </Fragment>
        ))}
        <div className="flex gap-px">{b.rows.map((r) => <div key={r.side + r.aisle.id} className="flex flex-1 flex-col">{side(r, "back")}</div>)}</div>
        {cap(ends.back)}
      </div>
    );
  };

  return (
    <>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] font-semibold">
        {[["bg-brand", "Your aisle"], ["border-2 border-brand", "You support"], ["bg-amber", "To fix"], ["bg-danger", "Safety"]].map(([look, name]) => (
          <span key={name} className="flex items-center gap-1.5"><span className={`size-3 ${look}`} />{name}</span>
        ))}
      </p>
      <div className="card !block min-w-0 overflow-x-auto !px-1">
        <div className="mx-auto flex w-max min-w-full items-end justify-center gap-px">
          {blocks.map((b, i) => {
            if (b.type === "rack") return rack(b, i);
            const theirs = role(b.aisle.id);
            const open = flags.filter((f) => b.aisle.spots.some((s) => s.id === f.spot_id)).length;
            return (
              <Link key={i} href={`/my/map/${b.aisle.id}`} aria-label={`${aisleName(b.aisle.label)}, ${open} to fix`}
                className={`press flex w-6 flex-none items-center justify-center self-stretch rounded-sm ${theirs ? "bg-ground text-brand" : "text-muted"}`}>
                <span className="whitespace-nowrap font-display text-[18px] font-bold [writing-mode:vertical-rl] rotate-180">{aisleName(b.aisle.label)}</span>
              </Link>
            );
          })}
        </div>
      </div>
      {desk && <Link href={`/my/map/${desk.id}`} className="btn-light">Paint desk</Link>}
      <p className="muted">Tap an aisle name to open it, or tap a bay.</p>
    </>
  );
}
