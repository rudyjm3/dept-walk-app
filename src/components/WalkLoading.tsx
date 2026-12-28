import { WalkFigure } from "./WalkFigure";

const BAYS = [0, 1, 2, 3, 4, 5, 6, 7];
/** When the walker, crossing in 2.6 seconds, passes the middle of a bay. */
const passes = (bay: number) => ({ animationDelay: `${(((23 + bay * 30) / 256) * 2.6).toFixed(2)}s` });

/** One aisle with someone walking it, over the page being left. It waits a moment before it shows, so quick pages never flash it. */
export function WalkLoading({ label }: { label: string }) {
  return (
    <div role="status" className="page-loading fixed inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-ground px-6">
      <svg aria-hidden viewBox="0 0 300 130" className="w-full max-w-[340px]">
        {BAYS.map((i) => (
          <g key={i} fill="#fff" stroke="#8ba0b5" strokeWidth="1.5">
            <rect className={i === 2 || i === 5 ? "aisle-bay" : undefined} x={30 + i * 30} y="8" width="30" height="26" style={passes(i)} />
            <rect className={i === 4 ? "aisle-bay" : undefined} x={30 + i * 30} y="96" width="30" height="26" style={passes(i)} />
          </g>
        ))}
        <path d="M22 65H278" stroke="#8ba0b5" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
        <g className="aisle-walker" transform="translate(150 65)"><WalkFigure /></g>
      </svg>
      <p className="font-display text-[22px] font-bold">{label}</p>
    </div>
  );
}
