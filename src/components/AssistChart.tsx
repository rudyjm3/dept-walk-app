"use client";

import { useSyncExternalStore } from "react";
import { MINE, STORE } from "@/lib/assist-colors";
import { shortDate, weekEnds } from "@/lib/dates";


type Week = { week: string; mine: number; store: number };
type Kind = "bar" | "pie";

const LABELS = { bar: "Bar graph", pie: "Pie chart" };
const ICONS = { bar: "M4 20h16M7 20v-7M12 20V5M17 20v-10", pie: "M12 3a9 9 0 1 0 9 9h-9zM15 3.5a9 9 0 0 1 5.5 5.5H15z" };

// The choice is remembered on this device. Storage can be unavailable, so it is also held here.
const KEY = "assist-chart";
const listeners = new Set<() => void>();
let picked: Kind | null = null;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const saved = (): Kind => {
  if (picked) return picked;
  try { return localStorage.getItem(KEY) === "pie" ? "pie" : "bar"; } catch { return "bar"; }
};
const pick = (kind: Kind) => {
  picked = kind;
  try { localStorage.setItem(KEY, kind); } catch {}
  listeners.forEach((l) => l());
};

/**
 * Completed assists, your associates against the rest of the store: bars for each
 * of `weeks`, or a pie of the weeks in the period picked.
 */
export function AssistChart({ weeks, period }: { weeks: Week[]; period: Week[] }) {
  const kind = useSyncExternalStore(subscribe, saved, (): Kind => "bar");
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
        <span className="text-sm font-semibold text-muted">Completed assists</span>
        <div className="flex gap-1" role="group" aria-label="Graph type">
          {(["bar", "pie"] as const).map((k) => (
            <button key={k} type="button" aria-label={LABELS[k]} title={LABELS[k]} aria-pressed={k === kind} onClick={() => pick(k)}
              className={`flex size-11 cursor-pointer items-center justify-center rounded-lg border ${k === kind ? "border-brand bg-brand text-white" : "border-line bg-white text-brand"}`}>
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={ICONS[k]} />
              </svg>
            </button>
          ))}
        </div>
      </div>
      {kind === "bar" ? <Bars weeks={weeks} /> : <Pie weeks={period} />}
    </>
  );
}

function Pie({ weeks }: { weeks: Week[] }) {
  const mine = weeks.reduce((n, w) => n + w.mine, 0);
  const store = weeks.reduce((n, w) => n + w.store, 0);
  if (!mine && !store) return <p className="muted">No completed assists in this period.</p>;
  const share = mine / (mine + store);
  const percent = Math.round(share * 100);
  // A thick stroke on a small circle fills it, so the dash length is the slice.
  const round = 2 * Math.PI * 25;
  const rows = [["Your associates", mine, percent, MINE], ["Rest of store", store, 100 - percent, STORE]] as const;
  return (
    <>
      <svg viewBox="0 0 100 100" className="mx-auto h-auto w-full max-w-[220px]" role="img"
        aria-label={rows.map(([label, n, p]) => `${label}: ${n}, ${p}%`).join(". ")}>
        <g transform="rotate(-90 50 50)" fill="none" strokeWidth="50">
          <circle cx="50" cy="50" r="25" stroke={STORE} />
          {mine > 0 && <circle cx="50" cy="50" r="25" stroke={MINE} strokeDasharray={`${share * round} ${round}`} />}
        </g>
      </svg>
      {rows.map(([label, n, p, color]) => (
        <div key={label} className="flex items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-1"><span className="h-3 w-3" style={{ background: color }} />{label}</span>
          <strong>{n} · {p}%</strong>
        </div>
      ))}
    </>
  );
}

/** Each week as one bar: your associates at the bottom, the rest of the store on top of them. */
function Bars({ weeks }: { weeks: Week[] }) {
  const most = Math.max(5, ...weeks.map((w) => w.mine + w.store));
  // A week never gets narrower than its label: a long period makes the graph wider, to scroll.
  const slot = Math.max(342 / weeks.length, 40);
  const full = Math.max(342, slot * weeks.length);
  const width = Math.min(48, slot - 6);
  const high = (v: number) => (v / most) * 100;
  return (
    <>
      {/* Reversed so that a wide graph opens at the newest week. */}
      <div className="flex flex-row-reverse overflow-x-auto">
        <svg viewBox={`0 0 ${full} 146`} className="h-auto shrink-0" style={{ width: `${(full / 342) * 100}%` }} role="img"
          aria-label={weeks.map((w) => `Week of ${shortDate(w.week)}: yours ${w.mine}, rest of store ${w.store}`).join(". ")}>
          {weeks.map((w, i) => {
            const middle = slot * (i + 0.5);
            const [from, to] = weekEnds(w.week);
            const [mine, store] = [high(w.mine), high(w.store)];
            return (
              <g key={w.week}>
                <rect x={middle - width / 2} y={118 - mine} width={width} height={mine} fill={MINE} />
                {/* A thin gap keeps the two apart without relying on color. */}
                {store > 0 && <rect x={middle - width / 2} y={118 - mine - store} width={width} height={Math.max(0.5, store - (mine > 0 ? 2 : 0))} fill={STORE} />}
                {mine >= 14 && <text x={middle} y={118 - mine / 2 + 4} fontSize="11" fontWeight="600" textAnchor="middle" fill="#fff">{w.mine}</text>}
                <text x={middle} y={118 - mine - store - 5} fontSize="12" fontWeight="600" textAnchor="middle" fill="#12283d">{w.mine + w.store}</text>
                <text x={middle} y="131" fontSize="10.5" textAnchor="middle" fill="#48607a">
                  {/* Several weeks sit too close for one line each. */}
                  {weeks.length === 1 ? `${from} to ${to}` : <><tspan x={middle}>{from}</tspan><tspan x={middle} dy="12">to {to}</tspan></>}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-wrap gap-x-4 text-sm text-muted">
        <span className="flex items-center gap-1.5"><span className="size-3" style={{ background: MINE }} />Your associates</span>
        <span className="flex items-center gap-1.5"><span className="size-3" style={{ background: STORE }} />Rest of the store</span>
      </div>
      {full > 342 && <p className="muted">Swipe to see earlier weeks.</p>}
    </>
  );
}
