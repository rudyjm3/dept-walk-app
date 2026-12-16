"use client";

import { useSyncExternalStore } from "react";
import { shortDate, weekEnds } from "@/lib/dates";

const MINE = "#ea580c";
const STORE = "#2563eb";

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
      <div className="flex items-center justify-between gap-2 border-t border-[#d9ddd6] pt-2">
        <span className="text-sm font-semibold text-[#4f5b66]">Completed assists</span>
        <div className="flex gap-1" role="group" aria-label="Graph type">
          {(["bar", "pie"] as const).map((k) => (
            <button key={k} type="button" aria-label={LABELS[k]} title={LABELS[k]} aria-pressed={k === kind} onClick={() => pick(k)}
              className={`flex size-11 cursor-pointer items-center justify-center rounded-lg border ${k === kind ? "border-[#0f5f52] bg-[#0f5f52] text-white" : "border-[#d9ddd6] bg-white text-[#0f5f52]"}`}>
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

function Bars({ weeks }: { weeks: Week[] }) {
  const top = Math.max(5, ...weeks.flatMap((w) => [w.mine, w.store]));
  // A week never gets narrower than its label: a long period makes the graph wider, to scroll.
  const slot = Math.max(318 / weeks.length, 40);
  const full = Math.max(342, 24 + slot * weeks.length);
  const x = (i: number) => 21 + slot * (i + 0.5);
  const width = Math.min(34, (slot - 8) / 2);
  const y = (v: number) => 100 - (v / top) * 85;
  return (
    <>
      <div className="flex flex-wrap gap-3 text-xs">
        <span className="flex items-center gap-1"><span className="h-3 w-3" style={{ background: MINE }} />Your associates</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3" style={{ background: STORE }} />Rest of store</span>
      </div>
      {/* Reversed so that a wide graph opens at the newest week. */}
      <div className="flex flex-row-reverse overflow-x-auto">
      <svg viewBox={`0 0 ${full} 130`} className="h-auto shrink-0" style={{ width: `${(full / 342) * 100}%` }} role="img"
        aria-label={weeks.map((w) => `Week of ${shortDate(w.week)}: yours ${w.mine}, rest of store ${w.store}`).join(". ")}>
        {[0, top].map((v) => (
          <g key={v}>
            <line x1="18" x2={full} y1={y(v)} y2={y(v)} stroke="#d9ddd6" />
            <text x="0" y={y(v) + 4} fontSize="10" fill="#4f5b66">{v}</text>
          </g>
        ))}
        {weeks.map((w, i) => (
          <g key={w.week}>
            {([[w.mine, MINE, x(i) - width - 1], [w.store, STORE, x(i) + 1]] as const).map(([v, color, left]) => (
              <g key={color}>
                <rect x={left} y={y(v)} width={width} height={100 - y(v)} rx="2" fill={color} />
                <text x={left + width / 2} y={y(v) - 3} fontSize="9" textAnchor="middle" fill="#4f5b66">{v}</text>
              </g>
            ))}
          </g>
        ))}
        {weeks.map((w, i) => {
          const [from, to] = weekEnds(w.week);
          return (
            <text key={w.week} x={x(i)} y="115" fontSize="10" textAnchor="middle" fill="#4f5b66">
              {/* Several weeks sit too close for one line each. */}
              {weeks.length === 1 ? `${from} – ${to}` : <><tspan x={x(i)}>{from}–</tspan><tspan x={x(i)} dy="11">{to}</tspan></>}
            </text>
          );
        })}
      </svg>
      </div>
      {full > 342 && <p className="muted">Swipe to see earlier weeks.</p>}
    </>
  );
}
