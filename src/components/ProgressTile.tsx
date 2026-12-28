import { Link } from "@/components/Link";

/** "2 of 5" with a bar in that many parts, for something done aisle by aisle. */
export function ProgressTile({ href, title, done, total, note }: { href: string; title: string; done: number; total: number; note: string }) {
  return (
    <Link href={href} className="press flex min-w-0 flex-1 flex-col gap-2 rounded-xl bg-white p-3.5">
      <strong className="leading-tight">{title}</strong>
      <span className="font-display text-[30px] font-bold leading-none">{done} of {total}</span>
      <span aria-hidden className="flex gap-[3px]">
        {Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 flex-1 ${i < done ? "bg-brand" : "bg-line"}`} />)}
      </span>
      <span className="text-sm leading-snug text-muted">{note}</span>
    </Link>
  );
}
