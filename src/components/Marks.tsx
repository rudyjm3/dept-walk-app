import { stripLabel, textOn, type Strip, type WingType } from "@/lib/fixtures";

export function Dept({ number }: { number: string }) {
  return number ? (
    <span aria-label={`From department ${number}`} className="absolute -right-2 -top-2 rounded bg-[#17212b] px-1 text-[9px] font-bold leading-3 text-white">{number}</span>
  ) : null;
}

/** Clip strips are circles. Mapped ones take the quarterly colour. */
export function StripMark({ strip, color, flagged, size = 28 }: { strip: Strip; color: string; flagged?: boolean; size?: number }) {
  const bg = strip.mapped ? color : "#ffffff";
  return (
    <span className="relative inline-flex flex-none items-center justify-center rounded-full border-2 text-[9px] font-bold"
      style={{ width: size, height: size, background: bg, color: textOn(bg), borderColor: strip.mapped ? color : "#4f5b66", boxShadow: flagged ? "0 0 0 3px #b91c1c" : undefined }}>
      {stripLabel(strip)}<Dept number={strip.other_department} />
    </span>
  );
}

/** Wing stacks are squares in their type's colour. */
export function StackMark({ type, code, department, flagged, size = 30 }: {
  type?: WingType; code: number | null; department: string; flagged?: boolean; size?: number;
}) {
  const bg = type?.color ?? "#ffffff";
  return (
    <span className="relative inline-flex flex-none items-center justify-center rounded border-2 text-[10px] font-bold"
      style={{ width: size, height: size, background: bg, color: textOn(bg), borderColor: bg === "#ffffff" ? "#4f5b66" : bg, boxShadow: flagged ? "0 0 0 3px #b91c1c" : undefined }}>
      {code ? `WS-${code}` : "WS"}<Dept number={department} />
    </span>
  );
}
