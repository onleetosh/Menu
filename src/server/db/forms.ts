import crypto from "node:crypto";
import type { EventForm, MenuItem } from "../../types/menu.ts";
import { first, query } from "./client.ts";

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
