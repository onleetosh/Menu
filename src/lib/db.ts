import { createClient, type Client, type InArgs } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { EventForm, MenuItem, MenuTemplate, Submission } from "../types/menu";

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

async function first<T>(sql: string, args: InArgs = []): Promise<T | undefined> {
  return (await query<T>(sql, args))[0];
}

type TemplateRow = { id: number; name: string; items_json: string; created_at: string };
type FormRow = {
  id: number;
  slug: string;
  event_id: string;
  title: string;
  items_json: string;
  source: "pdf" | "template";
  google_form_id: string | null;
  google_form_url: string | null;
  created_at: string;
};
type SubmissionRow = {
  id: number;
  form_id: number;
  event_id: string;
  guest_name: string;
  guest_email: string;
  selections_json: string;
  notes: string;
  tripleseat_status: string;
  tripleseat_detail: string;
  email_status: string;
  email_detail: string;
  created_at: string;
};

const toTemplate = (r: TemplateRow): MenuTemplate => ({
  id: r.id,
  name: r.name,
  items: JSON.parse(r.items_json),
  createdAt: r.created_at,
});

const toForm = (r: FormRow): EventForm => ({
  id: r.id,
  slug: r.slug,
  eventId: r.event_id,
  title: r.title,
  items: JSON.parse(r.items_json),
  source: r.source,
  createdAt: r.created_at,
  googleFormId: r.google_form_id,
  googleFormUrl: r.google_form_url,
});

const toSubmission = (r: SubmissionRow): Submission => ({
  id: r.id,
  formId: r.form_id,
  eventId: r.event_id,
  selections: JSON.parse(r.selections_json),
  notes: r.notes,
  tripleseatStatus: r.tripleseat_status,
  tripleseatDetail: r.tripleseat_detail,
  emailStatus: r.email_status,
  emailDetail: r.email_detail,
  createdAt: r.created_at,
});

export async function listTemplates(): Promise<MenuTemplate[]> {
  return (await query<TemplateRow>("SELECT * FROM templates ORDER BY name")).map(toTemplate);
}

export async function getTemplate(id: number): Promise<MenuTemplate | null> {
  const row = await first<TemplateRow>("SELECT * FROM templates WHERE id = ?", [id]);
  return row ? toTemplate(row) : null;
}

export async function upsertTemplate(name: string, items: MenuItem[]): Promise<MenuTemplate> {
  const row = await first<TemplateRow>(
    `INSERT INTO templates (name, items_json) VALUES (?, ?)
     ON CONFLICT(name) DO UPDATE SET items_json = excluded.items_json RETURNING *`,
    [name, JSON.stringify(items)],
  );
  return toTemplate(row!);
}

export class DuplicateFormError extends Error {}

export async function createForm(input: {
  eventId: string;
  title: string;
  items: MenuItem[];
  source: "pdf" | "template";
  googleFormId: string;
  googleFormUrl: string;
}): Promise<EventForm> {
  const slug = crypto.randomBytes(9).toString("base64url");
  // ON CONFLICT on the UNIQUE event_id enforces one form per event, even for concurrent requests.
  const row = await first<FormRow>(
    `INSERT INTO forms (slug, event_id, title, items_json, source, google_form_id, google_form_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(event_id) DO NOTHING RETURNING *`,
    [slug, input.eventId, input.title, JSON.stringify(input.items), input.source, input.googleFormId, input.googleFormUrl],
  );
  if (!row) throw new DuplicateFormError(`A form already exists for event ${input.eventId}`);
  return toForm(row);
}

export async function listForms(): Promise<EventForm[]> {
  return (await query<FormRow>("SELECT * FROM forms ORDER BY created_at DESC, id DESC")).map(toForm);
}

export async function getFormBySlug(slug: string): Promise<EventForm | null> {
  const row = await first<FormRow>("SELECT * FROM forms WHERE slug = ?", [slug]);
  return row ? toForm(row) : null;
}

export async function getFormByEventId(eventId: string): Promise<EventForm | null> {
  const row = await first<FormRow>("SELECT * FROM forms WHERE event_id = ?", [eventId]);
  return row ? toForm(row) : null;
}

export async function createSubmission(input: {
  formId: number;
  eventId: string;
  selections: MenuItem[];
  notes?: string;
}): Promise<number> {
  const row = await first<{ id: number }>(
    `INSERT INTO submissions (form_id, event_id, guest_name, guest_email, selections_json, notes)
     VALUES (?, ?, '', '', ?, ?) RETURNING id`,
    [input.formId, input.eventId, JSON.stringify(input.selections), input.notes ?? ""],
  );
  return Number(row!.id);
}

export async function updateSubmissionStatus(
  id: number,
  field: "tripleseat" | "email",
  status: string,
  detail: string,
): Promise<void> {
  const sql =
    field === "tripleseat"
      ? "UPDATE submissions SET tripleseat_status = ?, tripleseat_detail = ? WHERE id = ?"
      : "UPDATE submissions SET email_status = ?, email_detail = ? WHERE id = ?";
  await query(sql, [status, detail.slice(0, 4000), id]);
}

export async function listSubmissions(formId?: number): Promise<Submission[]> {
  const rows = formId
    ? await query<SubmissionRow>("SELECT * FROM submissions WHERE form_id = ? ORDER BY id DESC", [formId])
    : await query<SubmissionRow>("SELECT * FROM submissions ORDER BY id DESC");
  return rows.map(toSubmission);
}

export async function kvGet(key: string): Promise<string | undefined> {
  return (await first<{ value: string }>("SELECT value FROM kv WHERE key = ?", [key]))?.value;
}

export async function kvSet(key: string, value: string): Promise<void> {
  await query("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [
    key,
    value,
  ]);
}

export type TripleseatSend = { responseId: string; status: string; detail: string; sentAt: string };

/** Latest "Send to Tripleseat" result per Google Form response of a form. */
export async function listTripleseatSends(formId: number): Promise<Map<string, TripleseatSend>> {
  const rows = await query<{ response_id: string; status: string; detail: string; sent_at: string }>(
    "SELECT response_id, status, detail, sent_at FROM tripleseat_sends WHERE form_id = ?",
    [formId],
  );
  return new Map(
    rows.map((r) => [r.response_id, { responseId: r.response_id, status: r.status, detail: r.detail, sentAt: r.sent_at }]),
  );
}

/**
 * Claims a response for sending. Returns false if it was already written to Tripleseat ("updated") or another
 * send started under 2 minutes ago, so the same response is never written twice.
 */
export async function claimTripleseatSend(formId: number, responseId: string): Promise<boolean> {
  const row = await first<{ status: string }>(
    `INSERT INTO tripleseat_sends (form_id, response_id, status) VALUES (?, ?, 'sending')
     ON CONFLICT(form_id, response_id) DO UPDATE SET status = 'sending', detail = '', sent_at = datetime('now')
       WHERE tripleseat_sends.status <> 'updated'
         AND (tripleseat_sends.status <> 'sending' OR tripleseat_sends.sent_at < datetime('now', '-2 minutes'))
     RETURNING status`,
    [formId, responseId],
  );
  return !!row;
}

export async function recordTripleseatSend(formId: number, responseId: string, status: string, detail: string) {
  await query(
    "UPDATE tripleseat_sends SET status = ?, detail = ?, sent_at = datetime('now') WHERE form_id = ? AND response_id = ?",
    [status, detail.slice(0, 4000), formId, responseId],
  );
}

/**
 * Counts one login attempt for each key in a single atomic statement and returns the new counts.
 * A window starts on the first attempt and lasts windowMs; later attempts don't extend it.
 */
export async function recordLoginAttempts(keys: string[], now: number, windowMs: number): Promise<number[]> {
  const client = await db();
  const results = await client.batch(
    keys.map((key) => ({
      sql: `INSERT INTO login_attempts (key, count, until) VALUES (?, 1, ?)
            ON CONFLICT(key) DO UPDATE SET
              count = CASE WHEN until > ? THEN count + 1 ELSE 1 END,
              until = CASE WHEN until > ? THEN until ELSE excluded.until END
            RETURNING count`,
      args: [key, now + windowMs, now, now],
    })),
    "write",
  );
  return results.map((r) => Number(r.rows[0].count));
}

export async function clearLoginAttempt(key: string, globalKey: string): Promise<void> {
  const client = await db();
  await client.batch(
    [
      { sql: "DELETE FROM login_attempts WHERE key = ?", args: [key] },
      { sql: "UPDATE login_attempts SET count = MAX(count - 1, 0) WHERE key = ?", args: [globalKey] },
    ],
    "write",
  );
}
