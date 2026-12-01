import "server-only";
import { claimTripleseatSend, getFormByEventId, recordTripleseatSend } from "../db/index.ts";
import { GoogleFormsError, listGoogleFormResponses } from "../google/index.ts";
import { responseSelections } from "../../features/integrations/google/lib/form-values.ts";
import { applySelectionsToEvent, type ApplyResult, type TripleseatError } from "../tripleseat/index.ts";
import { ServiceError } from "./service-error.ts";

/** "Send to Tripleseat": writes one Google Form response's selections to the form's Tripleseat event. */
export async function sendResponseToTripleseat(eventId: string, responseId: string): Promise<ApplyResult> {
  const form = await getFormByEventId(eventId);
  if (!form?.googleFormId) throw new ServiceError("Google Form not found for this event", 404);

  let response;
  try {
    response = (await listGoogleFormResponses(form.googleFormId)).find((r) => r.id === responseId);
  } catch (err) {
    if (err instanceof GoogleFormsError) throw new ServiceError(err.message, err.status);
    throw err;
  }
  if (!response) throw new ServiceError("Response not found", 404);

  const { selections, unmatched, notes } = responseSelections(response, form.items);
  if (unmatched.length) throw new ServiceError(`Not on this form's menu: ${unmatched.join(", ")}`, 400);
  if (selections.length === 0) throw new ServiceError("This response has no menu items selected", 400);
  if (!(await claimTripleseatSend(form.id, responseId))) {
    throw new ServiceError("This response was already sent to Tripleseat", 409);
  }

  try {
    const result = await applySelectionsToEvent(form.eventId, selections, notes);
    await recordTripleseatSend(form.id, responseId, result.status, result.detail);
    return result;
  } catch (err) {
    const e = err as TripleseatError;
    const detail = [e.message, e.body].filter(Boolean).join(": ");
    await recordTripleseatSend(form.id, responseId, "failed", detail);
    throw new ServiceError(detail, 502, { status: "failed" });
  }
}
