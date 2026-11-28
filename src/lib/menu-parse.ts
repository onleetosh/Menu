import { DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";
import type { MenuItem } from "./types";

Object.assign(globalThis, {
  DOMMatrix: globalThis.DOMMatrix ?? DOMMatrix,
  ImageData: globalThis.ImageData ?? ImageData,
  Path2D: globalThis.Path2D ?? Path2D,
});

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
const CHOOSE = /\(?\s*(?:choose|select|pick)\s+(\d+|one|two|three|four)\s*\)?/i;
const CHOICE_OF = /\bchoice of\b(?:\s+(\d+|one|two|three|four)\b)?|\bchoose (\d+|one|two|three|four)\b/i;
const DISH_NOTE = /^served\b|\bwith (?:your |a )?choice\b/i;
/** Sentence-like instructions ("All proteins served with sauce", "Each entrée comes with a side"). */
const isSectionNote = (line: string) => {
  const head = splitItem(line).name; // ignore a dish's own "- served with ..." description
  return (
    /^(?:available|ask|please|upon|each|subject|per(?:-(?:person|guest))?)(?![\w-])/i.test(head) ||
    (head.split(/\s+/).length >= 5 && /\b(?:served|comes?|includes?|are|is|available|ordered)\b/i.test(head))
  );
};
const DISH_PRICE = /\s+\$?\d+(?:\.\d{2})?\s*(?:pp|per person)?$/i;
const PAGE_COUNT = /^\d+\s+of\s+\d+$/i;
const TABLE_HEADER = /^qty\b.*\btotal$/i;
const WORDS: Record<string, string> = { one: "1", two: "2", three: "3", four: "4" };
const count = (n?: string) => (n ? (WORDS[n.toLowerCase()] ?? n) : "1");

/** "STARTERS (Choose 3)" or "Starters (Choose 3)": a short heading carrying a choice count. */
function isChoiceHeading(line: string): boolean {
  const rest = line.replace(CHOOSE, "").trim().replace(/:$/, "").trim();
  return CHOOSE.test(line) && rest.length > 0 && rest.split(/\s+/).length <= 5 && /^[A-Z]/.test(rest) && !/[.,:]/.test(rest);
}

/** Menus built around course packages and "(Choose N)" section headings, like large-party event menus. */
function isPackageMenu(text: string): boolean {
  return text.split(/\r?\n/).some((raw) => {
    const l = raw.replace(/^[•·\s]+/, "").trim();
    return COURSE.test(l) || (!/^\s*[•·▪●*]/.test(raw) && isChoiceHeading(l));
  });
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, p, c) => p + c.toUpperCase());

/** Splits "Name - desc", "Name -desc" or "Name, desc" into name and description. */
function splitItem(line: string): { name: string; description?: string } {
  const m = line.match(/^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+|,\s+)(.+)$/);
  return m ? { name: m[1].trim(), description: m[2].trim() } : { name: line };
}

/**
 * Package menus: only guest choices become items — the course packages ("Party Size")
 * and bulleted dishes under "(Choose N)" sections or a package's "choice of" lists.
 * Fixed items ("served for the table"), package rules, prices and headers are skipped.
 */
function parsePackageMenu(text: string): MenuItem[] {
  const items: MenuItem[] = [];
  const keys = new Set<string>();
  const unbulleted = new Set<string>();
  let afterItem = false; // lowercase wrap lines only continue a dish, never a skipped note
  let sectionBulleted = false; // once a section uses bullets, its unbulleted lines are notes
  let category: string | undefined;
  let selectable = false;
  let pkg: MenuItem | undefined; // package whose rules are being read
  let lastPkg: MenuItem | undefined; // package that owns the current "choice of" lists
  let choiceLists = 0;

  const add = (item: Omit<MenuItem, "id">) => {
    const key = [item.category, item.name, item.description].join("|").toLowerCase();
    if (keys.has(key)) return undefined;
    keys.add(key);
    let id = slugify(`${item.category ?? "item"}-${item.name}`) || `item-${items.length + 1}`;
    while (items.some((i) => i.id === id)) id = `${id}-${items.length + 1}`;
    const full = { id, ...item };
    items.push(full);
    return full;
  };
  const openChoiceList = (owner: MenuItem, line: string) => {
    const m = line.match(CHOICE_OF) ?? line.match(CHOOSE);
    choiceLists += 1;
    sectionBulleted = false;
    category = `${owner.name} Add-on${choiceLists > 1 ? ` ${choiceLists}` : ""} (Choose ${count(m?.[1] ?? m?.[2])})`;
    selectable = true;
  };

  for (const raw of text.split(/\r?\n/)) {
    if (PAGE_MARKER.test(raw.trim())) continue;
    if (/^[-–—_=*·•\s]{3,}$/.test(raw.trim())) {
      afterItem = false; // divider line ends the previous dish
      continue;
    }
    const bullet = /^\s*[•·▪●*-]/.test(raw);
    const line = raw.replace(/^[\s•·▪●*-]+/, "").replace(/\s+/g, " ").trim();
    if (!line || PAGE_COUNT.test(line) || TABLE_HEADER.test(line)) continue;
    const continuesItem = afterItem;
    afterItem = false;

    const course = line.match(COURSE);
    if (course) {
      pkg = lastPkg = add({ name: `${course[1]}-Course ${titleCase(course[2] || "Menu")}`.trim(), category: "Party Size" });
      choiceLists = 0;
      selectable = false;
      category = undefined;
      continue;
    }

    if (!bullet) {
      const onlyChoose = line.replace(CHOOSE, "").trim() === "" && CHOOSE.test(line);
      if (onlyChoose && lastPkg) {
        if (pkg) pkg.description = pkg.description ? `${pkg.description}; ${line}` : line;
        pkg = undefined;
        openChoiceList(lastPkg, line);
        continue;
      }
      if (onlyChoose && category && !selectable) {
        category = `${category} (Choose ${count(line.match(CHOOSE)![1])})`;
        selectable = true;
        continue;
      }
      if (isChoiceHeading(line) || isHeading(line)) {
        pkg = lastPkg = undefined;
        const choose = line.match(CHOOSE);
        selectable = !!choose;
        sectionBulleted = false;
        category = titleCase(line.replace(CHOOSE, "").trim().replace(/:$/, "").trim()) + (choose ? ` (Choose ${count(choose[1])})` : "");
        continue;
      }
      const continuation = /^[a-z]/.test(line) && selectable && items.at(-1)?.category === category;
      const listIntro = continuation
        ? /:$/.test(line) && !DISH_NOTE.test(line)
        : /:$/.test(line) || !DISH_NOTE.test(line);
      if (lastPkg && listIntro && CHOICE_OF.test(line)) {
        if (pkg) pkg.description = pkg.description ? `${pkg.description}; ${line}` : line;
        pkg = undefined;
        openChoiceList(lastPkg, line);
        continue;
      }
    }

    if (pkg) {
      pkg.description = pkg.description ? `${pkg.description}; ${line}` : line;
      continue;
    }

    if (!selectable) continue;
    if (bullet && !sectionBulleted) {
      sectionBulleted = true;
      // Unbulleted lines seen before the section's first bullet were instructions, not dishes.
      for (let i = items.length - 1; i >= 0 && items[i].category === category; i--) {
        if (!unbulleted.has(items[i].id)) continue;
        const [gone] = items.splice(i, 1);
        keys.delete([gone.category, gone.name, gone.description].join("|").toLowerCase());
      }
    }
    if (bullet || (!sectionBulleted && /^[A-Z]/.test(line) && !isSectionNote(line))) {
      const { name, description } = splitItem(line.replace(DISH_PRICE, "").replace(/[\s.\-–—]+$/, ""));
      const added = name ? add({ name, category, ...(description ? { description } : {}) }) : undefined;
      if (added && !bullet) unbulleted.add(added.id);
      afterItem = !!added;
    } else if (/^[a-z]/.test(line) && continuesItem && items.at(-1)?.category === category) {
      const prev = items[items.length - 1];
      prev.description = prev.description ? `${prev.description} ${line}` : line;
      afterItem = true;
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
