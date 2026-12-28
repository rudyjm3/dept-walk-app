import type { CSSProperties } from "react";
import { WalkFigure } from "./WalkFigure";

const PATH = "M390 14H45V78H345V144H45V210H345V276H30";
const LENGTH = 1822;
/** Seconds the walk takes. */
const TIME = 4.2;

/** Racks as [top, height, whether two rows of bays stand back to back]. */
const RACKS: [number, number, boolean][] = [[36, 26, false], [94, 34, true], [160, 34, true], [226, 34, true], [292, 26, false]];
/** Bays that light up as [x, top, height, how far along the path they are passed]. */
const BAYS: [number, number, number, number][] = [
  [256, 36, 26, 118], [194, 94, 17, 573], [132, 111, 17, 972], [101, 177, 17, 1212], [256, 226, 17, 1367], [163, 243, 17, 1673],
];

/** The sign-in picture: the department from above, with someone walking it. For decoration only. */
export function WalkScene() {
  return (
    <svg aria-hidden viewBox="0 0 390 330" className="mx-auto block w-full max-w-[520px]" style={{ "--walk-time": `${TIME}s` } as CSSProperties}>
      <defs>
        <mask id="walk-trail" maskUnits="userSpaceOnUse" x="0" y="0" width="390" height="330">
          <path className="walk-trail" d={PATH} pathLength={1000} fill="none" stroke="#fff" strokeWidth="12" strokeDasharray="1000" />
        </mask>
      </defs>
      {BAYS.map(([x, y, h, at]) => (
        <rect key={at} className="walk-bay" x={x} y={y} width="31" height={h} fill="#f5b301"
          style={{ animationDelay: `${Math.max(0, (at / LENGTH) * TIME - 0.35).toFixed(2)}s` }} />
      ))}
      <g fill="none" stroke="#5d7f9f" strokeWidth="1.5">
        {RACKS.map(([y, h, double]) => (
          <path key={y} d={`M70 ${y}H320V${y + h}H70Z${[101, 132, 163, 194, 225, 256, 287].map((x) => `M${x} ${y}V${y + h}`).join("")}${double ? `M70 ${y + h / 2}H320` : ""}`} />
        ))}
      </g>
      <path d={PATH} mask="url(#walk-trail)" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" strokeLinejoin="round" />
      <g className="walk-figure" style={{ offsetPath: `path("${PATH}")`, offsetRotate: "0deg", offsetDistance: "100%" }}><WalkFigure /></g>
    </svg>
  );
}
