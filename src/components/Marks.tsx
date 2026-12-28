import { stripLabel, stripSkus, stripType, textOn, type Strip, type WingType } from "@/lib/fixtures";

export function Dept({ number }: { number: string }) {
  return number ? (
    <span aria-label={`From department ${number}`} className="absolute -right-2 -top-2 rounded bg-ink px-1 text-[9px] font-bold leading-3 text-white">{number}</span>
  ) : null;
}

/** Clip strips are circles in their type's colour. */
export function StripMark({ strip, types, flagged, size = 28 }: { strip: Strip; types: WingType[]; flagged?: boolean; size?: number }) {
  const bg = stripType(strip, types)?.color ?? "#ffffff";
  return (
    <span className="relative inline-flex flex-none items-center justify-center rounded-full border-2 font-bold"
      style={{ width: size, height: size, fontSize: size >= 52 ? 14 : size >= 44 ? 11 : 9, background: bg, color: textOn(bg), borderColor: bg === "#ffffff" ? "#48607a" : bg, boxShadow: flagged ? "0 0 0 3px #c0271f" : undefined }}>
      {stripLabel(strip)}<Dept number={stripSkus(strip).find((k) => k.other_department)?.other_department ?? ""} />
    </span>
  );
}

/** Wing stacks are squares in their type's colour. */
export function StackMark({ type, code, department, flagged, out = false, size = 30 }: {
  type?: WingType; code: number | null; department: string; flagged?: boolean; size?: number;
  /** A stack-out: product stacked on the floor, drawn twice as long. */
  out?: boolean;
}) {
  const bg = type?.color ?? "#ffffff";
  return (
    <span className="relative inline-flex flex-none items-center justify-center whitespace-nowrap rounded border-2 font-bold"
      style={{ width: size, height: out ? size * 1.7 : size, fontSize: size >= 52 ? 14 : size >= 44 ? 11 : size >= 24 ? 9 : 8, background: bg, color: textOn(bg), borderColor: bg === "#ffffff" ? "#48607a" : bg, boxShadow: flagged ? "0 0 0 3px #c0271f" : undefined }}>
      {out ? "SO" : code ? `WS-${code}` : "WS"}<Dept number={department} />
    </span>
  );
}

/**
 * The bay view's wing stack: a tall box in front of the beam, turned toward the front
 * of the aisle. `front` is the side the front of the aisle is on as you face the bay.
 */
export function StackBox({ type, code, department, flagged, front }: {
  type?: WingType; code: number | null; department: string; flagged?: boolean; front: "left" | "right";
}) {
  const bg = type?.color ?? "#ffffff";
  const edge = bg === "#ffffff" ? "#48607a" : "#12283d";
  // Drawn facing right, then mirrored. The text is placed separately so it stays readable.
  const flip = front === "left" ? "translate(42 0) scale(-1 1)" : undefined;
  return (
    <span className="relative inline-flex flex-none">
      <svg width="42" height="70" viewBox="0 0 42 70" aria-hidden>
        <rect x="16" y="0" width="9" height="70" fill="#8598ab" />
        <g transform={flip} strokeLinejoin="round">
          {flagged && <path d="M2 11 L11 4 L40 10 L40 60 L11 66 L2 59 Z" fill="none" stroke="#c0271f" strokeWidth="5" />}
          <path d="M2 11 L11 4 L11 66 L2 59 Z" fill={bg} />
          <path d="M2 11 L11 4 L11 66 L2 59 Z" fill="#000000" fillOpacity="0.35" stroke={edge} />
          <path d="M11 4 L40 10 L40 60 L11 66 Z" fill={bg} stroke={edge} />
        </g>
        <text x={front === "left" ? 16.5 : 25.5} y="38.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={textOn(bg)}>
          {code ? `WS-${code}` : "WS"}
        </text>
      </svg>
      <Dept number={department} />
    </span>
  );
}
