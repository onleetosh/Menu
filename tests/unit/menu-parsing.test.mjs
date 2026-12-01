import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { parseMenuText } from "../../src/features/uploads/lib/parse-menu-text.ts";
import { parseMenuWorkbook } from "../../src/features/uploads/lib/parse-excel.ts";

test("parseMenuText keeps categories and joins description lines while ignoring page noise", () => {
  const items = parseMenuText(`-- 1 of 2 --
STARTERS
Hamachi Crudo — yuzu kosho, citrus, purple radish $18
fennel, coriander
MAINS
Steelhead Trout — citrus beurre blanc
www.example.com`);

  assert.deepEqual(
    items.map(({ name, category, description }) => ({ name, category, description })),
    [
      {
        name: "Hamachi Crudo",
        category: "Starters",
        description: "yuzu kosho, citrus, purple radish fennel, coriander",
      },
      { name: "Steelhead Trout", category: "Mains", description: "citrus beurre blanc" },
    ],
  );
});

test("parseMenuText creates package and choice categories", () => {
  const items = parseMenuText(`2-Course Family Style
Includes 3 starters and 3 mains
4-Course Family Style
Choice of one
Cheese & Charcuterie
Raw Bar Selection
Choose 3 Starters
• Hamachi Crudo — yuzu kosho, citrus, radish
• Leafy Salad — fennel, broccoli`);

  assert.deepEqual(
    items.map(({ name, category }) => [name, category]),
    [
      ["2-Course Family Style", "Party Size"],
      ["4-Course Family Style", "Party Size"],
      ["Cheese & Charcuterie", "4-Course Family Style Add-on (Choose 1)"],
      ["Raw Bar Selection", "4-Course Family Style Add-on (Choose 1)"],
      ["Hamachi Crudo", "Starters (Choose 3)"],
      ["Leafy Salad", "Starters (Choose 3)"],
    ],
  );
});

test("parseMenuWorkbook handles repeated headers, inherited categories, upcharges, and Tripleseat IDs", () => {
  const rows = [
    ["Category", "Menu Item", "Description", "Additional Price", "Tripleseat Item ID"],
    ["2 Course Family Style", "Package Price", "$95 per guest", "", ""],
    ["2 Course Family Style", "Starters", "Select 3", "", ""],
    ["4 Course Additions", "Cheese & Charcuterie", "", "", ""],
    ["Category", "Menu Item", "Description", "Additional Price", "Tripleseat Item ID"],
    ["Starters", "Hamachi Crudo", "Yuzu kosho, citrus", "", "101"],
    ["", "Scallops", "Cauliflower", "5", "102"],
    ["To Begin", "Bread service", "Served for the table", "", ""],
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Menu");
  const data = new Uint8Array(XLSX.write(workbook, { type: "array", bookType: "xlsx" }));

  const items = parseMenuWorkbook(data);
  const packageItem = items.find((item) => item.category === "Party Size");
  const addOn = items.find((item) => item.category === "4-Course Family Style Add-on (Choose 1)");
  const hamachi = items.find((item) => item.name === "Hamachi Crudo");
  const scallops = items.find((item) => item.name === "Scallops");

  assert.equal(packageItem?.description, "$95 per guest; Select 3 Starters");
  assert.equal(addOn?.name, "Cheese & Charcuterie");
  assert.equal(hamachi?.category, "Starters (Choose 3)");
  assert.equal(hamachi?.tripleseatItemId, "101");
  assert.equal(scallops?.category, "Starters (Choose 3)");
  assert.equal(scallops?.description, "cauliflower (+$5)");
  assert.equal(scallops?.tripleseatItemId, "102");
  assert.equal(items.some((item) => item.name === "Bread service"), false);
});
