const PATHS = {
  right: "M9 5l7 7-7 7",
  check: "M4 12.5l5.5 5.5L20 6.5",
  warn: "M12 3l10 18H2zM12 10v5M12 18h.01",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
};

export function Icon({ name, size = 24, width = 2 }: { name: keyof typeof PATHS; size?: number; width?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <path d={PATHS[name]} />
    </svg>
  );
}
