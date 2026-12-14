import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReportPage } from "./report";

const [WIDTH, HEIGHT, MARGIN] = [612, 792, 40]; // US Letter, in points
const INK = rgb(0.09, 0.13, 0.17);
const MUTED = rgb(0.31, 0.36, 0.4);
const RED = rgb(0.73, 0.11, 0.11);
const RULE = rgb(0.85, 0.87, 0.84);

type Op = { text?: string; x: number; y: number; size: number; font?: PDFFont; color?: ReturnType<typeof rgb>; box?: { height: number }; line?: number };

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
function layout(page: ReportPage, regular: PDFFont, bold: PDFFont, scale: number) {
  const clean = cleaner(regular);
  const sheets: Op[][] = [[]];
  let y = HEIGHT - MARGIN;
  const room = (need: number) => {
    if (y - need >= MARGIN) return;
    sheets.push([]);
    y = HEIGHT - MARGIN;
  };
  const write = (text: string, size: number, font: PDFFont, color = INK, indent = 0) => {
    for (const line of wrap(clean(text), font, size, WIDTH - 2 * MARGIN - indent)) {
      room(size * 1.35);
      y -= size * 1.35;
      sheets[sheets.length - 1].push({ text: line, x: MARGIN + indent, y, size, font, color });
    }
  };

  write(page.title, 17 * scale, bold);
  write(page.subtitle, 9.5 * scale, regular, MUTED);
  for (const block of page.blocks) {
    y -= 9 * scale;
    room(45 * scale);
    const start = { sheet: sheets.length, y };
    const pad = block.boxed ? 8 : 0;
    write(block.heading, 11.5 * scale, bold, block.danger ? RED : INK, pad);
    for (const line of block.lines) write(line, 10 * scale, regular, block.danger ? RED : INK, pad);
    if (block.boxed && start.sheet === sheets.length) {
      y -= 5;
      sheets[sheets.length - 1].push({ x: MARGIN, y, size: 0, box: { height: start.y - y } });
    }
  }
  if (page.signOff) {
    room(70);
    // Held at the foot of the last sheet so there is space to sign.
    y = Math.min(y - 20, MARGIN + 46);
    for (const label of ["Daily responsibilities done:", "Reviewed with:                                                  Date:"]) {
      sheets[sheets.length - 1].push({ text: label, x: MARGIN, y, size: 10, font: regular, color: INK });
      sheets[sheets.length - 1].push({ x: MARGIN, y: y - 5, size: 0, line: WIDTH - MARGIN });
      y -= 30;
    }
  }
  return sheets;
}

export async function renderReport(pages: ReportPage[]) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const page of pages) {
    // Shrink the text until it fits one sheet; past that, carry on to a second.
    let sheets = layout(page, regular, bold, 1);
    for (const scale of [0.92, 0.85, 0.78]) {
      if (sheets.length === 1) break;
      sheets = layout(page, regular, bold, scale);
    }
    for (const ops of sheets) {
      const sheet: PDFPage = doc.addPage([WIDTH, HEIGHT]);
      for (const op of ops) {
        if (op.box) sheet.drawRectangle({ x: op.x, y: op.y, width: WIDTH - 2 * MARGIN, height: op.box.height, borderColor: MUTED, borderWidth: 1 });
        else if (op.line) sheet.drawLine({ start: { x: op.x, y: op.y }, end: { x: op.line, y: op.y }, color: RULE, thickness: 1 });
        else sheet.drawText(op.text!, { x: op.x, y: op.y, size: op.size, font: op.font, color: op.color });
      }
    }
  }
  return doc.save();
}
