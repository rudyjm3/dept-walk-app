import { addDays, shortDate } from "./dates";
import type { OpenItem } from "./open-items";
import { periodLabel, type Kind, type Rank } from "./sales";
import { formatSku } from "./sku";

/** A report is a list of pages; the preview and the PDF draw the same blocks. */
export type Block = { heading: string; lines: string[]; danger?: boolean; boxed?: boolean };
export type ReportPage = { name: string; title: string; subtitle: string; blocks: Block[]; signOff: boolean };

type Figures = { sales: number | null; comp: number | null; units: number | null; unit_comp: number | null };
export type SalesData = {
  kind: Kind; period_start: string; data_as_of: string;
  bays: (Figures & { rank: Rank; position: number; code: string })[];
  skus: (Figures & { rank: Rank; position: number; code: string; sku: string; description: string })[];
};
export type ReportAisle = {
  id: string; label: string; main: string; support: string[];
  items: (OpenItem & { repeat: boolean })[];
  fixed: number; added: number;
  sales: SalesData | null;
};
export type NumberRow = { associate_id: string; assists: number | null; packdowns: number | null };

export function ordinal(n: number) {
  const tail = n % 100;
  const suffix = tail >= 11 && tail <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** "1st of 7", among those with a number entered. Ties share a place. */
export function rank(rows: NumberRow[], id: string, key: "assists" | "packdowns") {
  const mine = rows.find((r) => r.associate_id === id)?.[key];
  if (mine === null || mine === undefined) return null;
  const all = rows.flatMap((r) => (r[key] === null ? [] : [r[key]]));
  return { value: mine, place: `${ordinal(1 + all.filter((v) => v > mine).length)} of ${all.length}` };
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("en-US")}`;
const figures = (f: Figures) => [
  f.sales === null ? null : `sales ${money(f.sales)}`,
  f.comp === null ? null : `comp ${f.comp > 0 ? "+" : ""}${money(f.comp)}`,
  f.units === null ? null : `${f.units.toLocaleString("en-US")} units`,
  f.unit_comp === null ? null : `unit comp ${signed(f.unit_comp)}`,
].filter(Boolean).join(", ");

const itemLine = (i: OpenItem) => `${i.where}: ${i.what}${i.note ? ` (${i.note})` : ""}`;

/** Open items as one line per kind of problem, with every place and note. */
export function toFix(items: OpenItem[]) {
  const groups = new Map<string, OpenItem[]>();
  for (const i of items) groups.set(i.what, [...(groups.get(i.what) ?? []), i]);
  return [...groups].map(([what, list]) => {
    const places = [...new Set(list.map((i) => i.where))].join(", ");
    const notes = [...new Set(list.map((i) => i.note).filter(Boolean))].join("; ");
    return `${what}: ${places}${notes ? ` (${notes})` : ""}`;
  });
}

/** Up to `limit` things to help with: safety, then repeats, then the oldest. */
export function helpFirst(items: (OpenItem & { repeat: boolean })[], limit: number) {
  // Items arrive oldest first, and sorting keeps that order within each group.
  const weight = (i: OpenItem & { repeat: boolean }) => (i.safety ? 0 : i.repeat ? 1 : 2);
  return [...items].sort((a, b) => weight(a) - weight(b)).slice(0, limit);
}

function mainBlocks(a: ReportAisle): Block[] {
  const safety = a.items.filter((i) => i.safety);
  const rest = a.items.filter((i) => !i.safety);
  const repeats = a.items.filter((i) => i.repeat).length;
  const blocks: Block[] = [];
  if (safety.length) blocks.push({ heading: `Aisle ${a.label}: safety`, lines: safety.map(itemLine), danger: true });
  blocks.push({ heading: `Aisle ${a.label}: to fix`, lines: rest.length ? toFix(rest) : ["Nothing open."] });
  blocks.push({ heading: "Progress during the week", lines: [`${a.fixed} fixed, ${a.added} new, ${repeats} repeat still open`] });
  const s = a.sales;
  if (s) {
    const ranks: Rank[] = ["top", "bottom"];
    const sorted = <T extends { position: number; rank: Rank }>(rows: T[], r: Rank) => rows.filter((x) => x.rank === r).sort((x, y) => x.position - y.position);
    blocks.push({
      heading: `Aisle sales, ${periodLabel(s.kind, s.period_start)} (as of ${shortDate(s.data_as_of)})`,
      lines: [
        ...ranks.flatMap((r) => sorted(s.bays, r).map((b) => `${r === "top" ? "Top" : "Bottom"} bay ${b.code}: ${figures(b)}`)),
        ...ranks.flatMap((r) => sorted(s.skus, r).map((k) => `${r === "top" ? "Top" : "Bottom"} SKU ${formatSku(k.sku)} ${k.description} in ${k.code}: ${figures(k)}`)),
      ],
    });
  }
  return blocks;
}

function helpBlock(a: ReportAisle, limit: number): Block {
  const first = helpFirst(a.items, limit);
  const left = a.items.length - first.length;
  return {
    heading: `Also help with aisle ${a.label}`,
    boxed: true,
    lines: [
      a.main ? `Main: ${a.main.replace(/\.$/, "")}. Partner up with them.` : "No main owner yet.",
      ...(first.length ? first.map((i) => `${i.safety ? "SAFETY " : ""}${itemLine(i)}`) : ["Nothing open."]),
      ...(left > 0 ? [`${left} more open.`] : []),
    ],
  };
}

export function buildPage(input: {
  person: { id: string; name: string };
  department: string;
  week: string;
  aisles: ReportAisle[];
  mains: string[];
  supports: string[];
  numbers: NumberRow[];
}): ReportPage {
  const { person, week, numbers } = input;
  const pick = (ids: string[]) => input.aisles.filter((a) => ids.includes(a.id));
  const main = pick(input.mains);
  const support = pick(input.supports);
  const dates = `${shortDate(week)} to ${shortDate(addDays(week, 6))}`;

  const blocks: Block[] = main.flatMap(mainBlocks);
  const mine = [["Assists", rank(numbers, person.id, "assists")], ["SKUs packed down", rank(numbers, person.id, "packdowns")]] as const;
  blocks.push({
    heading: `Your numbers, ${dates}`,
    lines: mine.some(([, r]) => r)
      ? mine.flatMap(([label, r]) => (r ? [`${label}: ${r.value} (${r.place} in the department)`] : []))
      : ["Nothing entered for that week."],
  });
  blocks.push(...support.map((a) => helpBlock(a, support.length > 1 ? 2 : 3)));

  const owns = [
    main.length ? `Main: aisle ${main.map((a) => a.label).join(", ")}` : "",
    support.length ? `Support: aisle ${support.map((a) => a.label).join(", ")}` : "",
  ].filter(Boolean).join(" · ") || "No aisles assigned";
  const helpers = main.filter((a) => a.support.length).map((a) => `Support on ${a.label}: ${a.support.join(", ")}`);
  return {
    name: person.name,
    title: `${person.name}, department ${input.department}`,
    subtitle: [owns, ...helpers, dates].join(" · "),
    blocks,
    signOff: true,
  };
}
