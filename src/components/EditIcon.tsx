import { Link } from "@/components/Link";

/** The one way into editing an open item, so the item's own text is not a hidden button. */
export function EditIcon({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} title="Edit"
      className="flex size-11 flex-none items-center justify-center rounded-lg border border-brand bg-white text-brand">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
      </svg>
    </Link>
  );
}
