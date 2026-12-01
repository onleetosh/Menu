import { first, query } from "./client.ts";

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
