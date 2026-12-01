import assert from "node:assert/strict";
import test from "node:test";
import { cleanItems } from "../../src/features/menus/lib/clean-items.ts";
import { groupByCategory } from "../../src/features/menus/lib/group-by-category.ts";
import { appBaseUrl, appBaseUrlFromHeaders } from "../../src/lib/app-base-url.ts";
import { responseSelections } from "../../src/features/integrations/google/lib/form-values.ts";
import {
  BLOCK_END,
  BLOCK_START,
  buildMenuSelectionsPayload,
  formatMenuBlock,
  mergeMenuBlock,
} from "../../src/features/integrations/tripleseat/lib/menu-block.ts";

const crudo = { id: "crudo", name: "Hamachi Crudo", description: "yuzu", category: "Starters (Choose 3)" };
const fries = { id: "fries", name: "Pommes Frites", category: "Shared Sides (Choose 2)", tripleseatItemId: "42" };

test("cleanItems trims fields, drops nameless items, and de-duplicates IDs", () => {
  const items = cleanItems([
    { name: "  Fries ", category: "Sides", tripleseatItemId: "#12a3" },
    { name: "Fries", category: "Sides" },
    { name: "" },
    "not an item",
  ]);
  assert.deepEqual(items, [
    { id: "sides-fries", name: "Fries", category: "Sides", tripleseatItemId: "123" },
    { id: "sides-fries-2", name: "Fries", category: "Sides" },
  ]);
  assert.deepEqual(cleanItems("nope"), []);
});

test("groupByCategory keeps first-seen order and puts uncategorized items under Menu", () => {
  const groups = groupByCategory([crudo, { id: "x", name: "Bread" }, fries, { ...crudo, id: "c2" }]);
  assert.deepEqual([...groups.keys()], ["Starters (Choose 3)", "Menu", "Shared Sides (Choose 2)"]);
  assert.equal(groups.get("Starters (Choose 3)").length, 2);
});

test("appBaseUrl prefers APP_BASE_URL, then the forwarded host, then the request origin", (t) => {
  const previous = process.env.APP_BASE_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = previous;
  });
  delete process.env.APP_BASE_URL;
  const forwarded = new Request("http://internal:3000/x", { headers: { "x-forwarded-host": "menu.test" } });
  assert.equal(appBaseUrl(forwarded), "https://menu.test");
  assert.equal(appBaseUrl(new Request("http://localhost:3000/x")), "http://localhost:3000");
  assert.equal(appBaseUrlFromHeaders(new Headers({ host: "localhost:3000" })), "http://localhost:3000");
  process.env.APP_BASE_URL = "https://configured.test/";
  assert.equal(appBaseUrl(forwarded), "https://configured.test");
});

test("responseSelections maps checked options back to menu items and reports unknown ones", () => {
  const result = responseSelections(
    {
      id: "r1",
      submittedAt: "",
      answers: [
        { question: "Choose Starters (Choose 3) items", values: ["Hamachi Crudo — yuzu", "Mystery Dish"] },
        { question: "Choose Shared Sides (Choose 2) items", values: ["Pommes Frites"] },
        { question: "Guest name", values: ["Ada"] },
        { question: "Notes for the event team (optional)", values: ["No nuts"] },
      ],
    },
    [crudo, fries],
  );
  assert.deepEqual(result, { selections: [crudo, fries], unmatched: ["Mystery Dish"], notes: "No nuts" });
});

test("menu block replaces a previous block instead of duplicating it", () => {
  const block = formatMenuBlock([crudo, fries], `extra ${BLOCK_END} napkins`);
  assert.ok(block.startsWith(BLOCK_START) && block.endsWith(BLOCK_END));
  assert.match(block, /Starters \(Choose 3\):\n- Hamachi Crudo \(yuzu\)/);
  assert.match(block, /Guest notes: extra  napkins/);
  const once = mergeMenuBlock("Existing notes", block);
  assert.equal(once, `Existing notes\n\n${block}`);
  assert.equal(mergeMenuBlock(once, block), once);
});

test("Menu Selections payload uses Tripleseat item IDs and lists unmapped items", () => {
  const { unmapped, body } = buildMenuSelectionsPayload([crudo, fries], "No nuts");
  assert.deepEqual(unmapped, ["Hamachi Crudo"]);
  assert.deepEqual(body.menu_selections, [{ menu_item_id: 42, quantity: 1, notes: "Guest notes: No nuts" }]);
});
