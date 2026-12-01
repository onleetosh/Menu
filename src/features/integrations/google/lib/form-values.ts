import type { MenuItem } from "../../../../types/menu.ts";

/** Checkbox option text for a menu item; responses are matched back to items by this text. */
export const googleOptionValue = (item: MenuItem) =>
  item.description ? `${item.name} — ${item.description}` : item.name;

export const NOTES_QUESTION = "Notes for the event team (optional)";

/** Required single-option question ending each package page; its answer routes the guest to the Notes page. */
export const CONTINUE_QUESTION = "Continue to guest details";

/** Checkbox questions are titled "Choose <category> items"; returns the category, or null for other questions. */
export const choiceCategory = (title: string) => title.match(/^Choose (.+) items$/)?.[1] ?? null;

export type GoogleFormResponse = {
  id: string;
  submittedAt: string;
  answers: { question: string; values: string[] }[];
};

/** Maps a response's checked options back to the form's menu items; unknown options are returned by text. */
export function responseSelections(
  response: GoogleFormResponse,
  items: MenuItem[],
): { selections: MenuItem[]; unmatched: string[]; notes?: string } {
  const selections: MenuItem[] = [];
  const unmatched: string[] = [];
  let notes: string | undefined;
  for (const answer of response.answers) {
    if (answer.question === NOTES_QUESTION) {
      notes = answer.values.join("\n").trim() || undefined;
      continue;
    }
    const category = choiceCategory(answer.question);
    if (category === null) continue;
    for (const value of answer.values) {
      const item =
        items.find((it) => (it.category?.trim() || "Menu") === category && googleOptionValue(it) === value) ??
        items.find((it) => googleOptionValue(it) === value);
      if (item) selections.push(item);
      else unmatched.push(value);
    }
  }
  return { selections, unmatched, notes };
}
