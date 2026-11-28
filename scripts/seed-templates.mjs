// Seeds a few saved menu templates into the local SQLite DB.
import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

// Uses Turso when TURSO_DATABASE_URL is set, otherwise the local SQLite file.
const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.db");
let url = process.env.TURSO_DATABASE_URL;
if (!url) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  url = `file:${dbPath}`;
}
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
await db.execute(`CREATE TABLE IF NOT EXISTS templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);`);

const item = (category, name, description) => ({
  id: `${category}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  category,
  name,
  ...(description ? { description } : {}),
});

const templates = {
  "Plated Dinner": [
    item("Starters", "Burrata", "heirloom tomato, basil, aged balsamic"),
    item("Starters", "Little Gem Caesar", "parmesan, garlic croutons"),
    item("Entrees", "Pan-Seared Salmon", "lemon beurre blanc, haricots verts"),
    item("Entrees", "Filet Mignon", "potato puree, red wine jus"),
    item("Entrees", "Wild Mushroom Risotto", "vegetarian"),
    item("Desserts", "Chocolate Torte"),
    item("Desserts", "Seasonal Sorbet", "dairy free"),
  ],
  "Cocktail Reception": [
    item("Passed Bites", "Tuna Tartare Cones"),
    item("Passed Bites", "Mini Crab Cakes", "remoulade"),
    item("Passed Bites", "Vegetable Spring Rolls", "sweet chili"),
    item("Stations", "Charcuterie & Cheese Board"),
    item("Stations", "Slider Station", "beef, chicken, black bean"),
  ],
};

for (const [name, items] of Object.entries(templates)) {
  await db.execute({
    sql: `INSERT INTO templates (name, items_json) VALUES (?, ?)
          ON CONFLICT(name) DO UPDATE SET items_json = excluded.items_json`,
    args: [name, JSON.stringify(items)],
  });
}
console.log(`Seeded ${Object.keys(templates).length} templates into ${process.env.TURSO_DATABASE_URL ? "Turso" : dbPath}`);
