import "server-only";
import { createClient, type Client, type InArgs } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

// Production (Vercel): a Turso database via TURSO_DATABASE_URL + TURSO_AUTH_TOKEN.
// Local development: a SQLite file at DATABASE_PATH (default data/app.db), same schema and queries.
const LOCAL_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.db");

declare global {
  var __menuDb: Promise<Client> | undefined;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    items_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS forms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    event_id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    items_json TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('pdf', 'template')),
    google_form_id TEXT,
    google_form_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL REFERENCES forms(id),
    event_id TEXT NOT NULL,
    guest_name TEXT NOT NULL,
    guest_email TEXT NOT NULL,
    selections_json TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    tripleseat_status TEXT NOT NULL DEFAULT 'pending',
    tripleseat_detail TEXT NOT NULL DEFAULT '',
    email_status TEXT NOT NULL DEFAULT 'pending',
    email_detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS login_attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS tripleseat_sends (
    form_id INTEGER NOT NULL REFERENCES forms(id),
    response_id TEXT NOT NULL,
    status TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    sent_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (form_id, response_id)
  );
`;

/**
 * True on a Vercel deployment (not `vercel dev`) without both Turso settings: the deployment's
 * filesystem is read-only, so there is no local fallback.
 */
export function databaseMissing(): boolean {
  const deployed = process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview";
  return deployed && (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN);
}

async function open(): Promise<Client> {
  if (databaseMissing()) throw new Error("TURSO_DATABASE_URL and TURSO_AUTH_TOKEN must be set on Vercel.");
  let client: Client;
  if (process.env.TURSO_DATABASE_URL) {
    client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  } else {
    fs.mkdirSync(path.dirname(LOCAL_PATH), { recursive: true });
    client = createClient({ url: `file:${LOCAL_PATH}` });
  }
  await client.executeMultiple(SCHEMA);
  const formCols = await client.execute("PRAGMA table_info(forms)");
  if (!formCols.rows.some((c) => c.name === "google_form_id")) {
    await client.execute("ALTER TABLE forms ADD COLUMN google_form_id TEXT");
  }
  if (!formCols.rows.some((c) => c.name === "google_form_url")) {
    await client.execute("ALTER TABLE forms ADD COLUMN google_form_url TEXT");
  }
  const cols = await client.execute("PRAGMA table_info(submissions)");
  if (!cols.rows.some((c) => c.name === "notes")) {
    await client.execute("ALTER TABLE submissions ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  }
  return client;
}

export function db(): Promise<Client> {
  if (!globalThis.__menuDb) {
    globalThis.__menuDb = open().catch((err) => {
      globalThis.__menuDb = undefined;
      throw err;
    });
  }
  return globalThis.__menuDb;
}

export async function query<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const res = await (await db()).execute({ sql, args });
  return res.rows as unknown as T[];
}

export async function first<T>(sql: string, args: InArgs = []): Promise<T | undefined> {
  return (await query<T>(sql, args))[0];
}
