import { tagColor } from "@/lib/tags";

/** Issue names as pills. `plain` draws the outline only, as a black and white print does. */
export function Tags({ tags, plain }: { tags: string[]; plain?: boolean }) {
  return tags.map((t) => {
    const c = tagColor(t);
    return (
      <span key={t} className="inline-block rounded-full border px-2.5 py-0.5 text-sm font-semibold"
        style={plain ? { borderColor: "#333", color: "#17212b" } : { background: c.fill, color: c.ink, borderColor: c.edge }}>
        {t}
      </span>
    );
  });
}
