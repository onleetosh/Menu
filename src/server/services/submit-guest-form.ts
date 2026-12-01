import "server-only";
import { createSubmission, getFormBySlug, updateSubmissionStatus } from "../db/index.ts";
import { buildSummary, sendTeamEmail } from "../email.ts";
import { applySelectionsToEvent, type TripleseatError } from "../tripleseat/index.ts";
import { ServiceError } from "./service-error.ts";

/**
 * Legacy in-app guest form (/f/[slug]): stores the submission, writes it to Tripleseat right away
 * and emails the team. Google Form responses use sendResponseToTripleseat instead.
 */
export async function submitGuestForm(slug: string, input: { notes?: string; itemIds?: unknown }) {
  const form = await getFormBySlug(slug);
  if (!form) throw new ServiceError("Form not found", 404);

  const notes = String(input.notes ?? "").trim().slice(0, 1000) || undefined;
  const ids = new Set(Array.isArray(input.itemIds) ? input.itemIds.map(String) : []);
  const selections = form.items.filter((i) => ids.has(i.id));
  if (selections.length === 0) throw new ServiceError("Select at least one menu item", 400);

  const submissionId = await createSubmission({ formId: form.id, eventId: form.eventId, selections, notes });

  let tripleseatStatus = "failed";
  let tripleseatDetail = "";
  try {
    const result = await applySelectionsToEvent(form.eventId, selections, notes);
    tripleseatStatus = result.status;
    tripleseatDetail = result.detail;
  } catch (err) {
    const e = err as TripleseatError;
    tripleseatDetail = [e.message, e.body].filter(Boolean).join(": ");
    console.error("[tripleseat]", tripleseatDetail);
  }
  await updateSubmissionStatus(submissionId, "tripleseat", tripleseatStatus, tripleseatDetail);

  let emailStatus = "failed";
  let emailDetail = "";
  try {
    const result = await sendTeamEmail(buildSummary({ form, notes, selections, tripleseatStatus, tripleseatDetail }));
    emailStatus = result.status;
    emailDetail = result.detail;
  } catch (err) {
    emailDetail = (err as Error).message;
    console.error("[email]", emailDetail);
  }
  await updateSubmissionStatus(submissionId, "email", emailStatus, emailDetail);

  return {
    ok: true,
    submissionId,
    selected: selections.map((s) => s.name),
    tripleseat: tripleseatStatus,
    email: emailStatus,
  };
}
