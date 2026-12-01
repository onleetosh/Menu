import { NextResponse } from "next/server";
import { createSubmission, getFormBySlug, updateSubmissionStatus } from "@/server/db";
import { buildSummary, sendTeamEmail } from "@/server/email";
import { TripleseatError, applySelectionsToEvent } from "@/server/tripleseat";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await getFormBySlug(slug);
  if (!form) return NextResponse.json({ error: "Form not found" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as {
    notes?: string;
    itemIds?: unknown;
  };
  const notes = String(body.notes ?? "").trim().slice(0, 1000) || undefined;
  const ids = new Set(Array.isArray(body.itemIds) ? body.itemIds.map(String) : []);
  const selections = form.items.filter((i) => ids.has(i.id));

  if (selections.length === 0) {
    return NextResponse.json({ error: "Select at least one menu item" }, { status: 400 });
  }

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
    const result = await sendTeamEmail(
      buildSummary({ form, notes, selections, tripleseatStatus, tripleseatDetail }),
    );
    emailStatus = result.status;
    emailDetail = result.detail;
  } catch (err) {
    emailDetail = (err as Error).message;
    console.error("[email]", emailDetail);
  }
  await updateSubmissionStatus(submissionId, "email", emailStatus, emailDetail);

  return NextResponse.json({
    ok: true,
    submissionId,
    selected: selections.map((s) => s.name),
    tripleseat: tripleseatStatus,
    email: emailStatus,
  });
}
