import { NextResponse } from "next/server";
import { claimTripleseatSend, getFormByEventId, recordTripleseatSend } from "@/server/db";
import { GoogleFormsError, listGoogleFormResponses } from "@/server/google";
import { responseSelections } from "@/features/integrations/google/lib/form-values";
import { TripleseatError, applySelectionsToEvent } from "@/server/tripleseat";

export const runtime = "nodejs";

/** "Send to Tripleseat": writes one Google Form response's selections to the form's Tripleseat event. */
export async function POST(_req: Request, { params }: { params: Promise<{ eventId: string; responseId: string }> }) {
  const { eventId, responseId } = await params;
  const form = await getFormByEventId(eventId);
  if (!form?.googleFormId) return NextResponse.json({ error: "Google Form not found for this event" }, { status: 404 });

  let response;
  try {
    response = (await listGoogleFormResponses(form.googleFormId)).find((r) => r.id === responseId);
  } catch (err) {
    if (err instanceof GoogleFormsError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  if (!response) return NextResponse.json({ error: "Response not found" }, { status: 404 });

  const { selections, unmatched, notes } = responseSelections(response, form.items);
  if (unmatched.length) {
    return NextResponse.json({ error: `Not on this form's menu: ${unmatched.join(", ")}` }, { status: 400 });
  }
  if (selections.length === 0) {
    return NextResponse.json({ error: "This response has no menu items selected" }, { status: 400 });
  }
  if (!(await claimTripleseatSend(form.id, responseId))) {
    return NextResponse.json({ error: "This response was already sent to Tripleseat" }, { status: 409 });
  }

  try {
    const result = await applySelectionsToEvent(form.eventId, selections, notes);
    await recordTripleseatSend(form.id, responseId, result.status, result.detail);
    return NextResponse.json({ status: result.status, detail: result.detail });
  } catch (err) {
    const e = err as TripleseatError;
    const detail = [e.message, e.body].filter(Boolean).join(": ");
    await recordTripleseatSend(form.id, responseId, "failed", detail);
    return NextResponse.json({ status: "failed", error: detail }, { status: 502 });
  }
}
