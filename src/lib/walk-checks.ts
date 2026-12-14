import { CHECKS, STATUSES, type Status } from "./checks";

type Entry = { status?: string; note?: string; spots?: string[] };

/** Tidies what the walk form sent into what the database saves. */
export function walkChecks(keys: unknown[], entries: Record<string, Entry>) {
  const wanted = new Set(keys.map(String));
  return CHECKS.filter((c) => wanted.has(c.key)).map((c) => {
    const e = entries[c.key] ?? {};
    const status: Status = STATUSES.find((s) => s === e.status) ?? "not_checked";
    return {
      key: c.key, label: c.label, status,
      note: String(e.note ?? "").slice(0, 1000),
      spots: status === "needs_work" && Array.isArray(e.spots) ? e.spots : [],
    };
  });
}
