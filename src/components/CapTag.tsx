/** The number from the quarter's map, apart from the end cap's own position number. */
export const CapTag = ({ number }: { number?: number | null }) =>
  number ? <span className="rounded-sm border border-ink bg-white px-1 font-sans text-[11px] font-bold leading-4 text-ink">#{number}</span> : null;
