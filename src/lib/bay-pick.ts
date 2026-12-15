/** "1, 3-6, 9" as bay numbers within 1..max; null when something in it is not a bay. */
export function parseBays(input: string, max: number): number[] | null {
  const picked = new Set<number>();
  for (const part of input.split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = Number(m[2] ?? m[1]);
    if (from < 1 || to < from || to > max) return null;
    for (let n = from; n <= to; n++) picked.add(n);
  }
  return [...picked].sort((a, b) => a - b);
}
