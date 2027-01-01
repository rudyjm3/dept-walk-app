import { fiscalMonthOf, previousFiscalMonth } from "./fiscal";
import { addDays, dayName, monthName, shortDate, workWeek } from "./dates";
import { formatSku, parseSku } from "./sku";

export type Kind = "monthly" | "weekly";
export type Rank = "top" | "bottom";
export const RANKS: Rank[] = ["top", "bottom"];
export const NUMBERS = ["sales", "comp", "units", "unit_comp"] as const;
export type Figures = Record<(typeof NUMBERS)[number], string>;
export type BayLine = Figures & { spot: string };
export type SkuLine = BayLine & { sku: string; description: string };
export type Draft = { asOf: string; bays: Record<Rank, BayLine[]>; skus: Record<Rank, SkuLine[]> };

export const EMPTY_BAY: BayLine = { spot: "", sales: "", comp: "", units: "", unit_comp: "" };
export const EMPTY_SKU: SkuLine = { ...EMPTY_BAY, sku: "", description: "" };

export const periodLabel = (kind: Kind, start: string) =>
  kind === "monthly" ? monthName(start) : `${shortDate(start)} to ${shortDate(addDays(start, 6))}`;

/** "December 2026 (Nov 30 to Jan 3)": a fiscal month rarely matches the calendar, so its dates are shown. */
export function periodTitle(kind: Kind, start: string) {
  if (kind === "weekly") return periodLabel(kind, start);
  const { start: from, end } = fiscalMonthOf(start);
  return `${monthName(start)} (${dayName(from)} to ${dayName(end)})`;
}

/** Adds commas as you type: 32698 shows as 32,698. A leading minus stays. */
export function commas(input: string): string {
  const clean = input.replace(/[^\d.-]/g, "");
  const minus = clean.startsWith("-") ? "-" : "";
  const [whole, ...rest] = clean.replace(/-/g, "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return minus + grouped + (rest.length ? `.${rest.join("").slice(0, 2)}` : "");
}

const toNumber = (text: string) => {
  const raw = text.replace(/,/g, "").trim();
  if (!raw || raw === "-" || raw === ".") return null;
  const n = Number(raw);
  return Number.isFinite(n) && Math.abs(n) < 1e9 ? n : NaN;
};

const FIGURE_NAMES = { sales: "Sales $", comp: "Comp $", units: "Units", unit_comp: "Unit comp" };
const title = (rank: Rank) => (rank === "top" ? "Top" : "Bottom");
const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/**
 * Turns what was typed into rows to save, or says what needs fixing. Whole sections (top bays, bottom bays,
 * top SKUs, bottom SKUs) can be left for later, but a line that has been started has to be finished.
 */
export function checkDraft(draft: Draft) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.asOf)) return { error: "Enter the date the data is as of." };
  const bays: Record<string, unknown>[] = [];
  const skus: Record<string, unknown>[] = [];
  const figures = (line: BayLine) => Object.fromEntries(NUMBERS.map((k) => [k, toNumber(line[k])]));
  const bad = (row: object) => Object.values(row).some((v) => v === null || Number.isNaN(v)); // "-" or "." alone is no figure
  const blank = (line: BayLine) => NUMBERS.filter((k) => !line[k].trim()).map((k) => FIGURE_NAMES[k]);
  const partial = (section: string, add: string[]) =>
    ({ error: `${section} is only partly filled in. Add ${listed(add)}, or clear what you started.` });

  for (const rank of RANKS) {
    const typed = draft.bays[rank].filter((b) => b.spot || NUMBERS.some((k) => b[k].trim())).slice(0, 3);
    for (const [i, b] of typed.entries()) {
      const add = [...(b.spot ? [] : ["the bay"]), ...blank(b)];
      if (add.length) return partial(`${title(rank)} bay ${i + 1}`, add);
      const row = figures(b);
      if (bad(row)) return { error: `Check the numbers on ${rank} bay ${i + 1}.` };
      bays.push({ rank, position: i + 1, spot: b.spot, ...row });
    }
    if (new Set(typed.map((b) => b.spot)).size !== typed.length) return { error: `A ${rank} bay is listed twice.` };
  }
  const chosen = new Set(bays.map((b) => b.spot));
  for (const rank of RANKS) {
    const typed = draft.skus[rank]
      .filter((s) => s.spot || s.sku.trim() || s.description.trim() || NUMBERS.some((k) => s[k].trim())).slice(0, 3);
    for (const [i, s] of typed.entries()) {
      const add = [...(s.sku.trim() ? [] : ["the SKU"]), ...(s.spot ? [] : ["the bay it is in"]), ...blank(s)];
      if (add.length) return partial(`${title(rank)} SKU ${i + 1}`, add);
      const sku = parseSku(s.sku);
      if (!sku) return { error: `${title(rank)} SKU ${i + 1} needs 6 or 10 digits.` };
      if (!chosen.has(s.spot)) return { error: `Pick which of your bays ${rank} SKU ${i + 1} is in.` };
      const row = figures(s);
      if (bad(row)) return { error: `Check the numbers on ${rank} SKU ${i + 1}.` };
      skus.push({ rank, position: i + 1, spot: s.spot, sku, description: s.description.trim().slice(0, 120), ...row });
    }
  }
  if (!bays.length && !skus.length) return { error: "Fill in at least one bay or SKU before saving." };
  return { bays, skus };
}

/** The four parts of a review and how many lines of each are saved (or about to be). */
export function sections(bays: { rank?: unknown }[] = [], skus: { rank?: unknown }[] = []) {
  const count = (rows: { rank?: unknown }[], rank: Rank) => rows.filter((r) => r.rank === rank).length;
  return [
    ...RANKS.map((rank) => ({ name: `${title(rank)} bays`, count: count(bays, rank) })),
    ...RANKS.map((rank) => ({ name: `${title(rank)} SKUs`, count: count(skus, rank) })),
  ];
}
export const sectionsDone = (bays?: { rank?: unknown }[], skus?: { rank?: unknown }[]) =>
  sections(bays, skus).filter((s) => s.count > 0).length;

export type ReviewLine = { rank: Rank; position: number; spot_id: string; sku?: string } & Record<(typeof NUMBERS)[number], number | null>;
export type SavedReview = { data_as_of: string; sales_bays: ReviewLine[]; sales_skus: ReviewLine[] };

/** The form as it starts: what was saved, or one empty line of each. `known` is SKU digits to description. */
export function draftFrom(found: SavedReview | null, known: Record<string, string>, asOf: string): Draft {
  const figures = (l: ReviewLine) => Object.fromEntries(NUMBERS.map((k) => [k, l[k] === null ? "" : commas(String(l[k]))])) as Figures;
  const of = (lines: ReviewLine[], rank: Rank) => lines.filter((l) => l.rank === rank).sort((a, b) => a.position - b.position);
  const bayLines = (rank: Rank) => {
    const lines = of(found?.sales_bays ?? [], rank).map((l) => ({ spot: l.spot_id, ...figures(l) }));
    return lines.length ? lines : [EMPTY_BAY];
  };
  const skuLines = (rank: Rank) => {
    const lines = of(found?.sales_skus ?? [], rank)
      .map((l) => ({ spot: l.spot_id, sku: formatSku(l.sku!), description: known[l.sku!] ?? "", ...figures(l) }));
    return lines.length ? lines : [EMPTY_SKU];
  };
  return {
    asOf: found?.data_as_of ?? asOf,
    bays: { top: bayLines("top"), bottom: bayLines("bottom") },
    skus: { top: skuLines("top"), bottom: skuLines("bottom") },
  };
}

/** Months from before this are not chased: it is when saving a section at a time began. */
const FIRST_MONTH = "2026-12-01";

/**
 * Months older than last month, newest first, going back at most a year. Only last month is ever due or
 * overdue; anything here that is not finished is caught up on whenever there is time.
 */
export function pastMonths(today: string): string[] {
  const months: string[] = [];
  let month = previousFiscalMonth(previousFiscalMonth(today).start);
  while (month.key >= FIRST_MONTH && months.length < 12) {
    months.push(month.key);
    month = previousFiscalMonth(month.start);
  }
  return months;
}

/** "January 2027" */
export const monthTitle = (key: string) => `${monthName(key)} ${key.slice(0, 4)}`;

/** "Jan 4 to Jan 31" */
export function monthDates(key: string) {
  const { start, end } = fiscalMonthOf(key);
  return `${dayName(start)} to ${dayName(end)}`;
}

/** The month or week being asked for, and the two that are due: last month, and last week. */
export function reviewPeriod(query: { kind?: string | string[]; start?: string | string[] }, now: string) {
  const kind: Kind = query.kind === "weekly" ? "weekly" : "monthly";
  const choices = [
    { kind: "monthly" as Kind, start: previousFiscalMonth(now).key, note: "required" },
    { kind: "weekly" as Kind, start: addDays(workWeek(now).start, -7), note: "optional" },
  ];
  const asked = typeof query.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.start) ? query.start : choices[kind === "weekly" ? 1 : 0].start;
  const start = kind === "weekly" ? workWeek(asked).start : `${asked.slice(0, 7)}-01`;
  return { kind, start, choices };
}
