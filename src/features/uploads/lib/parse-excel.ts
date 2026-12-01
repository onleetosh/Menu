import * as XLSX from "xlsx";
import type { MenuItem } from "../../../types/menu";

const MAX_ROWS_PER_SHEET = 1000;
const PLACEHOLDER = /^(?:[-–—]+|n\/a|none)$/i;
const PACKAGE_CATEGORY = /^\d+\s*-?\s*course\s+family\s+style$/i;
const ADD_ON_CATEGORY = "4 course additions";
const ADD_ON_QUESTION = "4-Course Family Style Add-on (Choose 1)";

type HeaderMap = {
  category: number;
  item: number;
  description: number[];
  additionalPrice: number[];
  tripleseatId: number[];
  other: { index: number; label: string }[];
};

type WorkbookRow = {
  category: string;
  name: string;
  description: string;
  additionalPrice: string;
  tripleseatItemId?: string;
};

function cellText(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function headerName(value: unknown): string {
  return cellText(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findHeaderIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((header) => aliases.includes(header));
}

function getHeaderMap(row: unknown[]): HeaderMap | null {
  const headers = row.map(headerName);
  const category = findHeaderIndex(headers, ["category", "catergory", "course", "section"]);
  const item = findHeaderIndex(headers, ["menuitem", "item", "name", "dish"]);
  if (category < 0 || item < 0) return null;

  const description: number[] = [];
  const additionalPrice: number[] = [];
  const tripleseatId: number[] = [];
  const other: HeaderMap["other"] = [];
  headers.forEach((header, index) => {
    if (index === category || index === item || !header) return;
    if (["description", "pricedescription", "priceperperson"].includes(header)) {
      description.push(index);
    } else if (["additionalprice", "upcharge"].includes(header)) {
      additionalPrice.push(index);
    } else if (["tripleseatid", "tripleseatitemid", "itemid"].includes(header)) {
      tripleseatId.push(index);
    } else {
      other.push({ index, label: cellText(row[index]) });
    }
  });

  return { category, item, description, additionalPrice, tripleseatId, other };
}

function isPlaceholder(value: string): boolean {
  return !value || PLACEHOLDER.test(value);
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function toWorkbookRows(data: Uint8Array): WorkbookRow[] {
  const workbook = XLSX.read(data, { type: "array", sheetRows: MAX_ROWS_PER_SHEET + 1 });
  const rows: WorkbookRow[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const fullRange = sheet["!fullref"] ?? sheet["!ref"];
    if (fullRange && XLSX.utils.decode_range(fullRange).e.r + 1 > MAX_ROWS_PER_SHEET) {
      throw new Error(`Worksheet "${sheetName}" has more than ${MAX_ROWS_PER_SHEET} rows`);
    }

    const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: false,
    });
    let columns: HeaderMap | null = null;
    let currentCategory = "";

    for (const row of sheetRows) {
      const nextHeaders = getHeaderMap(row);
      if (nextHeaders) {
        columns = nextHeaders;
        currentCategory = "";
        continue;
      }
      if (!columns) continue;

      const rowCategory = cellText(row[columns.category]);
      if (!isPlaceholder(rowCategory)) currentCategory = rowCategory;
      const name = cellText(row[columns.item]);
      if (isPlaceholder(name)) continue;

      const descriptions = columns.description
        .map((index) => cellText(row[index]))
        .filter((value) => !isPlaceholder(value));
      for (const column of columns.other) {
        const value = cellText(row[column.index]);
        if (!isPlaceholder(value)) descriptions.push(`${column.label}: ${value}`);
      }

      const additionalPrice = columns.additionalPrice
        .map((index) => cellText(row[index]))
        .find((value) => !isPlaceholder(value)) ?? "";
      const tripleseatItemId = columns.tripleseatId
        .map((index) => cellText(row[index]))
        .find((value) => /^\d+$/.test(value));

      rows.push({
        category: currentCategory || "Menu",
        name,
        description: descriptions.join("; "),
        additionalPrice,
        ...(tripleseatItemId ? { tripleseatItemId } : {}),
      });
    }
  }

  return rows;
}

function normalizeCategory(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function sectionCategory(value: string): string | undefined {
  switch (normalizeCategory(value)) {
    case "starters":
      return "Starters";
    case "mains":
      return "Mains";
    case "sides":
    case "shared sides":
      return "Shared Sides";
    case "desserts":
      return "Desserts";
    default:
      return normalizeCategory(value) === "to begin" ? undefined : value.trim() || undefined;
  }
}

function appendPrice(description: string, value: string): string {
  const normalizedDescription = description ? `${description[0].toLowerCase()}${description.slice(1)}` : "";
  if (isPlaceholder(value)) return normalizedDescription;
  const amount = value.replace(/^\+/, "");
  const formatted = amount.startsWith("$") ? amount : `$${amount}`;
  const price = `(+${formatted})`;
  return normalizedDescription ? `${normalizedDescription} ${price}` : price;
}

function makeItem(
  name: string,
  category: string,
  description: string | undefined,
  usedIds: Set<string>,
  tripleseatItemId?: string,
): MenuItem {
  const baseId = slugify(`${category}-${name}`) || `item-${usedIds.size + 1}`;
  let id = baseId;
  let duplicate = 2;
  while (usedIds.has(id)) id = `${baseId}-${duplicate++}`;
  usedIds.add(id);
  return {
    id,
    name,
    category,
    ...(description ? { description } : {}),
    ...(tripleseatItemId ? { tripleseatItemId } : {}),
  };
}

function makeFormItems(rows: WorkbookRow[]): MenuItem[] {
  const packageRows = rows.filter((row) => PACKAGE_CATEGORY.test(row.category));
  const addOnRows = rows.filter((row) => normalizeCategory(row.category) === ADD_ON_CATEGORY);
  const usedIds = new Set<string>();
  const items: MenuItem[] = [];
  const packages = new Map<string, WorkbookRow[]>();

  for (const row of packageRows) {
    packages.set(row.category, [...(packages.get(row.category) ?? []), row]);
  }

  for (const [packageName, packageItems] of packages) {
    const details: string[] = [];
    const additionalSelection = packageItems.find((row) => normalizeCategory(row.name) === "additional selection");
    const includes = packageItems.find((row) => normalizeCategory(row.name) === "includes");
    if (packageItems.some((row) => normalizeCategory(row.name) === "package price")) {
      const price = packageItems.find((row) => normalizeCategory(row.name) === "package price")?.description;
      if (price) details.push(price);
    }
    if (includes?.description) {
      const includedMenu = `Includes ${includes.description[0].toLowerCase()}${includes.description.slice(1)}`;
      const begins = additionalSelection && addOnRows.some((item) => /choice of one to begin/i.test(item.description));
      const additional = additionalSelection
        ? `, plus your choice of one of the following${begins ? " to begin" : ""}`
        : "";
      details.push(`${includedMenu}${additional}`);
    } else if (additionalSelection) {
      const begins = addOnRows.some((item) => /choice of one to begin/i.test(item.description));
      details.push(`plus your choice of one of the following${begins ? " to begin" : ""}`);
    }
    for (const row of packageItems) {
      const key = normalizeCategory(row.name);
      if (!["package price", "includes", "additional selection"].includes(key) && row.description) {
        const count = row.description.match(/\bselect\s+\d+\b/i);
        details.push(count ? `${count[0]} ${row.name}` : `${row.name} ${row.description}`);
      }
    }
    items.push(
      makeItem(
        packageName,
        "Party Size",
        details.join("; ") || undefined,
        usedIds,
        packageItems.find((row) => row.tripleseatItemId)?.tripleseatItemId,
      ),
    );
  }

  for (const row of addOnRows) {
    items.push(makeItem(row.name, ADD_ON_QUESTION, undefined, usedIds, row.tripleseatItemId));
  }

  const choiceCounts = new Map<string, number>();
  for (const row of packageRows) {
    const category = sectionCategory(row.name);
    const count = row.description.match(/\bselect\s+(\d+)\b/i);
    if (category && count) {
      choiceCounts.set(category, Math.max(choiceCounts.get(category) ?? 0, Number(count[1])));
    }
  }

  for (const row of rows) {
    if (PACKAGE_CATEGORY.test(row.category) || normalizeCategory(row.category) === ADD_ON_CATEGORY) continue;
    const category = sectionCategory(row.category);
    if (!category || /^served for the table\b/i.test(row.description)) continue;

    const count = choiceCounts.get(category);
    const questionCategory = count ? `${category} (Choose ${count})` : category;
    const description = appendPrice(row.description, row.additionalPrice);
    items.push(makeItem(row.name, questionCategory, description || undefined, usedIds, row.tripleseatItemId));
  }

  if (items.length === 0) {
    throw new Error("No menu rows found. Add header rows with Category and Menu Item columns.");
  }
  return items;
}

export function parseMenuWorkbook(data: Uint8Array): MenuItem[] {
  return makeFormItems(toWorkbookRows(data));
}
