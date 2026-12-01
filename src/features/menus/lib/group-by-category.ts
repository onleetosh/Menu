import type { MenuItem } from "../../../types/menu";

/** Groups items by category in first-seen order; uncategorized items go under "Menu". */
export function groupByCategory(items: MenuItem[]): Map<string, MenuItem[]> {
  const groups = new Map<string, MenuItem[]>();
  for (const item of items) {
    const key = item.category || "Menu";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}
