import type { MenuItem } from "../../../../types/menu.ts";
import { groupByCategory } from "../../../menus/lib/group-by-category.ts";

export const BLOCK_START = "--- Guest menu selections ---";
export const BLOCK_END = "--- End guest menu selections ---";

const stripMarkers = (s: string) => s.replaceAll(BLOCK_START, "").replaceAll(BLOCK_END, "");

export function formatMenuBlock(items: MenuItem[], rawNotes?: string): string {
  const notes = rawNotes && stripMarkers(rawNotes);
  const byCat = groupByCategory(items);
  const lines = [BLOCK_START, `Submitted via guest menu form on ${new Date().toISOString().slice(0, 10)}`];
  for (const [cat, list] of byCat) {
    lines.push("", `${cat}:`);
    for (const it of list) lines.push(stripMarkers(`- ${it.name}${it.description ? ` (${it.description})` : ""}`));
  }
  if (notes) lines.push("", `Guest notes: ${notes}`);
  lines.push(BLOCK_END);
  return lines.join("\n");
}

/** Replace a previous selections block (if any) so resubmits don't duplicate. */
export function mergeMenuBlock(existing: string, block: string): string {
  const start = existing.indexOf(BLOCK_START);
  const end = existing.indexOf(BLOCK_END);
  if (start !== -1 && end > start) {
    return existing.slice(0, start) + block + existing.slice(end + BLOCK_END.length);
  }
  return existing.trim() ? `${existing.trim()}\n\n${block}` : block;
}

/**
 * Builds the Menu Selections payload. Endpoint and body shape are unconfirmed until checked against
 * the account's API docs (Settings → API → Documentation); adjust TRIPLESEAT_MENU_SELECTIONS_PATH / this shape then.
 */
export function buildMenuSelectionsPayload(items: MenuItem[], notes?: string) {
  const unmapped = items.filter((it) => !it.tripleseatItemId).map((it) => it.name);
  const note = notes ? `Guest notes: ${notes}` : "";
  return {
    unmapped,
    body: {
      menu_selections: items
        .filter((it) => it.tripleseatItemId)
        .map((it) => ({ menu_item_id: Number(it.tripleseatItemId), quantity: 1, notes: note })),
    },
  };
}
