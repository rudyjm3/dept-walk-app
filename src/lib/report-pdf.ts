import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { progressText, type Block, type Entry, type Progress, type ReportPage, type Row, type Stat } from "./report";
import { tagColor } from "./tags";

const [WIDTH, HEIGHT, MARGIN] = [612, 792, 40]; // US Letter, in points
const INK = rgb(0.07, 0.16, 0.24);
const MUTED = rgb(0.28, 0.38, 0.48);
const RED = rgb(0.75, 0.15, 0.12);
const RULE = rgb(0.76, 0.81, 0.85);
const ACCENT = rgb(0.1, 0.34, 0.77);
const BAND = rgb(0.91, 0.93, 0.95);
const RED_BAND = rgb(0.98, 0.91, 0.91);

const hex = (h: string) => rgb(...([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]));

type Color = ReturnType<typeof rgb>;
type Op =
  | { text: string; x: number; y: number; size: number; font: PDFFont; color: Color }
  | { x: number; y: number; width: number; height: number; fill?: Color; border?: Color }
  | { x: number; y: number; to: number; color: Color; thickness: number }
  | { pill: string; x: number; y: number; fill?: Color; border: Color };
/** A word run or a pill, placed across one line of a row. */
type Piece = { kind: "tag" | "text" | "note"; str: string; at: number; width: number };

/** The built-in fonts only cover Latin text, so anything else is swapped out. */
function cleaner(font: PDFFont) {
  const known = new Set(font.getCharacterSet());
  return (text: string) => Array.from(text.replace(/→/g, ">").replace(/\s+/g, " "), (c) => (known.has(c.codePointAt(0)!) ? c : "?")).join("");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
    if (line) lines.push(line);
    // A single word longer than the line is cut.
    while (font.widthOfTextAtSize(word, size) > width) {
      let n = word.length - 1;
      while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  return line ? [...lines, line] : lines;
}

/** Positions everything for one person at one text size, as a list of sheets. */
function layout(page: ReportPage, regular: PDFFont, bold: PDFFont, scale: number, colors: boolean) {
  const clean = cleaner(regular);
  const sheets: Op[][] = [[]];
  let y = HEIGHT - MARGIN;
  const room = (need: number) => {
    if (y - need >= MARGIN) return;
    sheets.push([]);
    y = HEIGHT - MARGIN;
  };
  const full = WIDTH - 2 * MARGIN;
  const tall = (size: number) => size * 1.35;
  const push = (op: Op) => sheets[sheets.length - 1].push(op);
  const put = (text: string, x: number, size: number, font: PDFFont, color: Color) => push({ text, x, y, size, font, color });
  const write = (text: string, size: number, font: PDFFont, color = INK, indent = 0) => {
    for (const line of wrap(clean(text), font, size, full - indent)) {
      room(tall(size));
      y -= tall(size);
      put(line, MARGIN + indent, size, font, color);
    }
  };

  const text = 10 * scale;
  const small = 9 * scale;
  /** How far in the rows of a block start: the width of its widest bay number. */
  const column = (entries: Entry[]) => {
    const leads = entries.flatMap((e) => (e.lead ? [bold.widthOfTextAtSize(clean(`${e.lead}:`), text)] : []));
    return leads.length ? Math.max(...leads) + 8 : 0;
  };
  const tagSize = 8.5 * scale;
  /** A rounded pill's outline, drawn down and right from its top left corner. */
  const capsule = (width: number, height: number) => {
    const r = height / 2;
    return `M ${r} 0 H ${width - r} A ${r} ${r} 0 0 1 ${width - r} ${height} H ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
  };
  const pillHeight = 12.5 * scale;
  const pillWidth = (label: string) => bold.widthOfTextAtSize(label, tagSize) + 11 * scale;

  // A row runs pills, then its text. A short note goes beside them to save height; a longer one goes underneath.
  const rowLines = (row: Row, width: number) => {
    const lines: Piece[][] = [];
    let line: Piece[] = [];
    let used = 0;
    const next = () => {
      if (line.length) lines.push(line);
      line = [];
      used = 0;
    };
    const place = (kind: Piece["kind"], str: string, w: number, gap: number) => {
      if (line.length && used + gap + w > width) next();
      const at = line.length ? used + gap : 0;
      line.push({ kind, str, at, width: w });
      used = at + w;
    };
    for (const tag of row.tags ?? []) place("tag", clean(tag), pillWidth(clean(tag)), 4);
    const words = (kind: "text" | "note", str: string, font: PDFFont, size: number, gap: number) => {
      wrap(str, font, size, width - (line.length ? used + gap : 0)).forEach((part, i) => {
        // Text that does not fit beside the pills starts its own lines at full width.
        if (i) next();
        place(kind, part, font.widthOfTextAtSize(part, size), gap);
      });
    };
    if (row.text) {
      const t = clean(row.text);
      if (line.length && used + 6 + regular.widthOfTextAtSize(t, text) > width) next();
      words("text", t, regular, text, 6);
    }
    if (row.note) {
      const n = clean(row.note);
      if (line.length && used + 10 + regular.widthOfTextAtSize(n, small) > width) next();
      words("note", n, regular, small, 10);
    }
    next();
    return lines;
  };
  const lineHeight = (line: Piece[]) =>
    line.some((p) => p.kind === "tag") ? pillHeight + 3 : line.some((p) => p.kind === "text") ? tall(text) : tall(small);
  const rowsOf = (entry: Entry, width: number) => entry.rows.map((r) => rowLines(r, width));
  const heightOf = (rows: ReturnType<typeof rowsOf>) => rows.flat().reduce((n, line) => n + lineHeight(line), 0);

  const draw = (block: Block) => {
    const pad = block.boxed ? 8 : 0;
    const lead = column(block.entries);
    const color = block.danger ? RED : INK;
    const inner = (entry: Entry) => full - 2 * pad - (entry.lead ? lead : 0);
    const bar = block.heading ? 17 * scale : 0;
    y -= (block.group ? 12 : 7) * scale;
    // A title never sits alone at the foot of a sheet.
    const statHeight = block.stats?.length ? 62 * scale : 0;
    const progressHeight = (p: Progress) => (p.label ? 66 : 48) * scale;
    const first = statHeight || (block.progress?.length ? progressHeight(block.progress[0]) : 0) || (block.entries[0] ? heightOf(rowsOf(block.entries[0], inner(block.entries[0]))) : 0);
    room((block.group ? 22 * scale : 0) + bar + first + 6);
    if (block.group) {
      write(block.group, 13 * scale, bold, ACCENT);
      y -= 4;
      push({ x: MARGIN, y, to: WIDTH - MARGIN, color: ACCENT, thickness: 1.5 });
      y -= 5 * scale;
    }
    const start = { sheet: sheets.length, y };
    y -= bar;
    if (block.heading) {
      push({ x: MARGIN, y, width: full, height: bar, fill: block.danger ? RED_BAND : BAND });
      push({ x: MARGIN, y, width: 3, height: bar, fill: block.danger ? RED : ACCENT });
      y += 5 * scale;
      put(clean(block.heading), MARGIN + 9, 11 * scale, bold, color);
      y -= 5 * scale;
    }
    if (block.stats?.length) {
      // Side by side tiles, each with its number large at the top.
      const gap = 10;
      const wide = (full - gap) / 2;
      block.stats.forEach((_, i) => push({ x: MARGIN + i * (wide + gap), y: y - statHeight, width: wide, height: statHeight, fill: BAND }));
      const at = (size: number, down: number, pick: (s: Stat) => string, font: PDFFont, color: Color) =>
        block.stats!.forEach((s, i) => push({ text: clean(pick(s)), x: MARGIN + 10 + i * (wide + gap), y: y - down * scale, size: size * scale, font, color }));
      at(26, 27, (s) => s.value, bold, INK);
      at(10.5, 42, (s) => s.label, bold, INK);
      at(9, 54, (s) => s.place, regular, MUTED);
      y -= statHeight;
    }
    for (const p of block.progress ?? []) {
      const height = progressHeight(p);
      room(height + 6);
      push({ x: MARGIN, y: y - height, width: full, height, fill: BAND });
      let line = y - (p.label ? 14 : 4) * scale;
      if (p.label) push({ text: clean(p.label), x: MARGIN + 10, y: line, size: text, font: bold, color: INK });
      line -= (p.label ? 18 : 14) * scale;
      push({ text: progressText(p), x: MARGIN + 10, y: line, size: 14 * scale, font: bold, color: INK });
      if (p.total) {
        const wide = full - 20;
        push({ x: MARGIN + 10, y: line - 13 * scale, width: wide, height: 7 * scale, fill: rgb(1, 1, 1), border: INK });
        if (p.done) push({ x: MARGIN + 10, y: line - 13 * scale, width: (wide * p.done) / p.total, height: 7 * scale, fill: INK });
      }
      push({ text: clean(p.note), x: MARGIN + 10, y: line - 24 * scale, size: small, font: regular, color: INK });
      y -= height + 6;
    }
    block.entries.forEach((entry, n) => {
      const rows = rowsOf(entry, inner(entry));
      room(heightOf(rows) + 4);
      if (n) push({ x: MARGIN + pad, y: y - 3, to: WIDTH - MARGIN - pad, color: RULE, thickness: 0.75 });
      y -= 3;
      const x = MARGIN + pad + (entry.lead ? lead : 0);
      rows.flat().forEach((line, i) => {
        const height = lineHeight(line);
        room(height);
        y -= height;
        // The words sit on one baseline, with any pills centred on it.
        const base = line.some((p) => p.kind === "tag") ? y + 4 * scale : y;
        if (entry.lead && !i) push({ text: clean(`${entry.lead}:`), x: MARGIN + pad, y: base, size: text, font: bold, color });
        for (const p of line) {
          if (p.kind === "tag") {
            const c = tagColor(p.str);
            const ink = colors ? hex(c.ink) : INK;
            push({ pill: capsule(p.width, pillHeight), x: x + p.at, y: base + tagSize * 0.36 + pillHeight / 2, border: colors ? hex(c.edge) : INK, ...(colors && { fill: hex(c.fill) }) });
            push({ text: p.str, x: x + p.at + 5.5 * scale, y: base, size: tagSize, font: bold, color: ink });
          } else {
            const note = p.kind === "note";
            push({ text: p.str, x: x + p.at, y: base, size: note ? small : text, font: regular, color: note ? (block.danger ? RED : MUTED) : color });
          }
        }
      });
      y -= 2;
    });
    if (block.boxed && start.sheet === sheets.length) {
      y -= 3;
      push({ x: MARGIN, y, width: full, height: start.y - y, border: MUTED });
    }
  };

  write(page.title, 18 * scale, bold);
  write(page.subtitle, 10 * scale, regular, MUTED);
  y -= 7 * scale;
  push({ x: MARGIN, y, to: WIDTH - MARGIN, color: RULE, thickness: 0.75 });
  y -= 2 * scale;
  // Small muted labels down the left, what they say large and bold beside them.
  const label = Math.max(...page.facts.map((f) => regular.widthOfTextAtSize(clean(f.label), text))) + 14;
  for (const f of page.facts) {
    wrap(clean(f.value), bold, 13 * scale, full - label).forEach((line, i) => {
      y -= tall(13 * scale);
      if (!i) put(clean(f.label), MARGIN, text, regular, MUTED);
      put(line, MARGIN + label, 13 * scale, bold, INK);
    });
  }
  y -= 7 * scale;
  push({ x: MARGIN, y, to: WIDTH - MARGIN, color: RULE, thickness: 0.75 });
  page.blocks.forEach(draw);
  if (page.signOff) {
    room(70);
    // Held at the foot of the last sheet so there is space to sign.
    y = Math.min(y - 20, MARGIN + 46);
    for (const label of ["Daily responsibilities done:", "Reviewed with:                                                  Date:"]) {
      push({ text: label, x: MARGIN, y, size: 10, font: regular, color: INK });
      push({ x: MARGIN, y: y - 5, to: WIDTH - MARGIN, color: RULE, thickness: 1 });
      y -= 30;
    }
  }
  return sheets;
}

export async function renderReport(pages: ReportPage[], colors = false) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const page of pages) {
    // Shrink the text a little to fit one sheet. If it still will not, keep it full size over two or more.
    const full = layout(page, regular, bold, 1, colors);
    let sheets = full;
    for (const scale of [0.92, 0.85]) {
      if (sheets.length === 1) break;
      sheets = layout(page, regular, bold, scale, colors);
    }
    if (sheets.length > 1) sheets = full;
    for (const ops of sheets) {
      const sheet: PDFPage = doc.addPage([WIDTH, HEIGHT]);
      for (const op of ops) {
        if ("pill" in op) sheet.drawSvgPath(op.pill, { x: op.x, y: op.y, color: op.fill, borderColor: op.border, borderWidth: 0.75 });
        else if ("text" in op) sheet.drawText(op.text, { x: op.x, y: op.y, size: op.size, font: op.font, color: op.color });
        else if ("to" in op) sheet.drawLine({ start: { x: op.x, y: op.y }, end: { x: op.to, y: op.y }, color: op.color, thickness: op.thickness });
        else sheet.drawRectangle({ x: op.x, y: op.y, width: op.width, height: op.height, color: op.fill, borderColor: op.border, borderWidth: op.border ? 1 : 0 });
      }
    }
  }
  return doc.save();
}
