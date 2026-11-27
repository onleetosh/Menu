// Seeds a few saved menu templates into the local SQLite DB.
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.exec(`CREATE TABLE IF NOT EXISTS templates (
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

const stmt = db.prepare(
  `INSERT INTO templates (name, items_json) VALUES (?, ?)
   ON CONFLICT(name) DO UPDATE SET items_json = excluded.items_json`,
);
for (const [name, items] of Object.entries(templates)) stmt.run(name, JSON.stringify(items));
console.log(`Seeded ${Object.keys(templates).length} templates into ${dbPath}`);
