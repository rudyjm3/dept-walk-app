import Link from "next/link";

export function Back({ href = "/", label = "Home" }: { href?: string; label?: string }) {
  return <Link href={href} className="text-sm font-semibold text-[#0f5f52]">← {label}</Link>;
}
