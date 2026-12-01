import type { MenuItem, Submission } from "../../types/menu.ts";
import { first, query } from "./client.ts";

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
