import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { EventForm, MenuItem, MenuTemplate, Submission } from "./types";

const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.db");

declare global {
  var __menuDb: Database.Database | undefined;
}

function open(): Database.Database {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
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
  `);
  const cols = db.prepare("PRAGMA table_info(submissions)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "notes")) {
    db.exec("ALTER TABLE submissions ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  }
  return db;
}

export function db(): Database.Database {
  if (!globalThis.__menuDb) globalThis.__menuDb = open();
  return globalThis.__menuDb;
}

type TemplateRow = { id: number; name: string; items_json: string; created_at: string };
type FormRow = {
  id: number;
  slug: string;
  event_id: string;
  title: string;
  items_json: string;
  source: "pdf" | "template";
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
});

const toSubmission = (r: SubmissionRow): Submission => ({
  id: r.id,
  formId: r.form_id,
  eventId: r.event_id,
  guestName: r.guest_name,
  guestEmail: r.guest_email,
  selections: JSON.parse(r.selections_json),
  notes: r.notes,
  tripleseatStatus: r.tripleseat_status,
  tripleseatDetail: r.tripleseat_detail,
  emailStatus: r.email_status,
  emailDetail: r.email_detail,
  createdAt: r.created_at,
});

export function listTemplates(): MenuTemplate[] {
  return (db().prepare("SELECT * FROM templates ORDER BY name").all() as TemplateRow[]).map(toTemplate);
}

export function getTemplate(id: number): MenuTemplate | null {
  const row = db().prepare("SELECT * FROM templates WHERE id = ?").get(id) as TemplateRow | undefined;
  return row ? toTemplate(row) : null;
}

export function upsertTemplate(name: string, items: MenuItem[]): MenuTemplate {
  db()
    .prepare(
      `INSERT INTO templates (name, items_json) VALUES (?, ?)
       ON CONFLICT(name) DO UPDATE SET items_json = excluded.items_json`,
    )
    .run(name, JSON.stringify(items));
  return toTemplate(db().prepare("SELECT * FROM templates WHERE name = ?").get(name) as TemplateRow);
}

export class DuplicateFormError extends Error {}

export function createForm(input: {
  eventId: string;
  title: string;
  items: MenuItem[];
  source: "pdf" | "template";
}): EventForm {
  if (getFormByEventId(input.eventId)) {
    throw new DuplicateFormError(`A form already exists for event ${input.eventId}`);
  }
  const slug = crypto.randomBytes(9).toString("base64url");
  db()
    .prepare("INSERT INTO forms (slug, event_id, title, items_json, source) VALUES (?, ?, ?, ?, ?)")
    .run(slug, input.eventId, input.title, JSON.stringify(input.items), input.source);
  return getFormBySlug(slug)!;
}

export function listForms(): EventForm[] {
  return (db().prepare("SELECT * FROM forms ORDER BY created_at DESC, id DESC").all() as FormRow[]).map(toForm);
}

export function getFormBySlug(slug: string): EventForm | null {
  const row = db().prepare("SELECT * FROM forms WHERE slug = ?").get(slug) as FormRow | undefined;
  return row ? toForm(row) : null;
}

export function getFormByEventId(eventId: string): EventForm | null {
  const row = db().prepare("SELECT * FROM forms WHERE event_id = ?").get(eventId) as FormRow | undefined;
  return row ? toForm(row) : null;
}

export function createSubmission(input: {
  formId: number;
  eventId: string;
  guestName: string;
  guestEmail: string;
  selections: MenuItem[];
  notes?: string;
}): number {
  const res = db()
    .prepare(
      "INSERT INTO submissions (form_id, event_id, guest_name, guest_email, selections_json, notes) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      input.formId,
      input.eventId,
      input.guestName,
      input.guestEmail,
      JSON.stringify(input.selections),
      input.notes ?? "",
    );
  return Number(res.lastInsertRowid);
}

export function updateSubmissionStatus(
  id: number,
  field: "tripleseat" | "email",
  status: string,
  detail: string,
): void {
  const sql =
    field === "tripleseat"
      ? "UPDATE submissions SET tripleseat_status = ?, tripleseat_detail = ? WHERE id = ?"
      : "UPDATE submissions SET email_status = ?, email_detail = ? WHERE id = ?";
  db().prepare(sql).run(status, detail.slice(0, 4000), id);
}

export function listSubmissions(formId?: number): Submission[] {
  const rows = formId
    ? db().prepare("SELECT * FROM submissions WHERE form_id = ? ORDER BY id DESC").all(formId)
    : db().prepare("SELECT * FROM submissions ORDER BY id DESC").all();
  return (rows as SubmissionRow[]).map(toSubmission);
}
