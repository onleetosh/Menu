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
