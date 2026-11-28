import type { MenuItem } from "./types";

const PRICE = /\s*(\$\s?\d+(?:[.,]\d{2})?|\d+(?:\.\d{2})?\s?(?:pp|per person)?)\s*$/i;
const PAGE_MARKER = /^--\s*\d+\s+of\s+\d+\s*--$/i;
const NOISE = /^(menu|page \d+|\d+|www\.|https?:\/\/|tel|phone|\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4})/i;

export function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function isHeading(line: string): boolean {
  const letters = line.replace(/[^A-Za-z]/g, "");
  return letters.length >= 3 && letters === letters.toUpperCase() && line.split(/\s+/).length <= 5;
}

const NAME_DESC = /^([A-Z].{1,59}?)\s+[-–—:]\s+(.+)$/;

function looksLikeDescription(line: string): boolean {
  if (/^[a-z]/.test(line)) return true;
  return !NAME_DESC.test(line) && line.split(",").length >= 3;
}

/**
 * Best-effort conversion of menu PDF text into items. Headings (ALL CAPS, short)
 * become categories; lowercase/comma-heavy lines attach as the previous item's
 * description; prices are stripped. Staff review the result before publishing.
 */
export function parseMenuText(text: string): MenuItem[] {
  if (isPackageMenu(text)) return parsePackageMenu(text);
  const items: MenuItem[] = [];
  const seen = new Set<string>();
  let category: string | undefined;

  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/\s+/g, " ").replace(/[·•|]+/g, " ").trim();
    if (!line || PAGE_MARKER.test(line) || NOISE.test(line)) continue;
    line = line.replace(PRICE, "").replace(/[\s.\-–—]+$/, "").trim();
    if (line.length < 2) continue;

    if (isHeading(line)) {
      category = line.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase());
      continue;
    }

    const prev = items[items.length - 1];
    if (prev && looksLikeDescription(line)) {
      prev.description = prev.description ? `${prev.description} ${line}` : line;
      continue;
    }

    // "Name - description" or "Name: description" on one line
    const split = line.match(NAME_DESC);
    const name = (split ? split[1] : line).trim();
    const description = split ? split[2].trim() : undefined;

    let id = slugify(`${category ?? "item"}-${name}`) || `item-${items.length + 1}`;
    while (seen.has(id)) id = `${id}-${items.length + 1}`;
    seen.add(id);
    items.push({ id, name, category, ...(description ? { description } : {}) });
  }
  return items;
}

const COURSE = /^(\d)\s*[-–—]\s*course\b\s*(.*)$/i;
const CHOOSE = /\(?\s*(?:choose|select|pick)\s+(\d+|one|two|three)\s*\)?/i;
const PAGE_COUNT = /^\d+\s+of\s+\d+$/i;
const TABLE_HEADER = /^qty\b.*\btotal$/i;

/** Menus built around course packages and "(Choose N)" sections, like large-party event menus. */
function isPackageMenu(text: string): boolean {
  return text.split(/\r?\n/).some((l) => COURSE.test(l.replace(/^[•·\s]+/, "").trim()) || /\(choose\s+\d+\)/i.test(l));
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, p, c) => p + c.toUpperCase());

/** Splits "Name - desc", "Name -desc" or "Name, desc" into name and description. */
function splitItem(line: string): { name: string; description?: string } {
  const m = line.match(/^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+|,\s+)(.+)$/);
  return m ? { name: m[1].trim(), description: m[2].trim() } : { name: line };
}

/**
 * Package menus: only guest choices become items — the course packages ("Party Size")
 * and bulleted dishes under "(Choose N)" sections or a package's "choice of" list.
 * Fixed items ("served for the table"), package rules, prices and headers are skipped.
 */
function parsePackageMenu(text: string): MenuItem[] {
  const items: MenuItem[] = [];
  const seen = new Set<string>();
  let category: string | undefined;
  let selectable = false;
  let pkg: MenuItem | undefined;

  const add = (item: Omit<MenuItem, "id">) => {
    const id = slugify(`${item.category ?? "item"}-${item.name}`) || `item-${items.length + 1}`;
    if (seen.has(id)) return undefined;
    seen.add(id);
    const full = { id, ...item };
    items.push(full);
    return full;
  };

  for (const raw of text.split(/\r?\n/)) {
    if (PAGE_MARKER.test(raw.trim())) continue;
    const bullet = /^\s*[•·▪●*-]/.test(raw);
    const line = raw.replace(/^[\s•·▪●*-]+/, "").replace(/\s+/g, " ").trim();
    if (!line || PAGE_MARKER.test(line) || PAGE_COUNT.test(line) || TABLE_HEADER.test(line)) continue;

    const course = line.match(COURSE);
    if (course) {
      const name = `${course[1]}-Course ${titleCase(course[2] || "Menu")}`.trim();
      pkg = add({ name, category: "Party Size" });
      selectable = false;
      category = undefined;
      continue;
    }

    if (isHeading(line.replace(CHOOSE, ""))) {
      pkg = undefined;
      const choose = line.match(CHOOSE);
      selectable = !!choose;
      category = titleCase(line.replace(CHOOSE, "").trim()) + (choose ? ` (Choose ${choose[1]})` : "");
      continue;
    }

    if (pkg) {
      // Inside a package block: price and rules describe the package; a "choice of" line opens a choice list.
      pkg.description = pkg.description ? `${pkg.description}; ${line}` : line;
      if (/\bchoice of\b|\bchoose\b/i.test(line) && !bullet) {
        category = `${pkg.name} Add-on (Choose 1)`;
        selectable = true;
        pkg = undefined;
      }
      continue;
    }

    if (!selectable) continue;
    if (bullet) {
      add({ ...splitItem(line), category });
    } else if (/^[a-z]/.test(line) && items.at(-1)?.category === category) {
      const prev = items[items.length - 1];
      prev.description = prev.description ? `${prev.description} ${line}` : line;
    }
  }
  return items;
}

export async function extractPdfText(data: Uint8Array): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data });
  try {
    const result = await parser.getText();
    return result.text;
  } finally {
    await parser.destroy();
  }
}
