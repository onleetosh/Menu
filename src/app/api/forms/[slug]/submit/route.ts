import { NextResponse } from "next/server";
import { createSubmission, getFormBySlug, updateSubmissionStatus } from "@/lib/db";
import { buildSummary, sendTeamEmail } from "@/lib/email";
import { TripleseatError, applySelectionsToEvent } from "@/lib/tripleseat";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = getFormBySlug(slug);
  if (!form) return NextResponse.json({ error: "Form not found" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as {
    guestName?: string;
    guestEmail?: string;
    notes?: string;
    itemIds?: unknown;
  };
  const guestName = String(body.guestName ?? "").trim().slice(0, 120);
  const guestEmail = String(body.guestEmail ?? "").trim().slice(0, 200);
  const notes = String(body.notes ?? "").trim().slice(0, 1000) || undefined;
  const ids = new Set(Array.isArray(body.itemIds) ? body.itemIds.map(String) : []);
  const selections = form.items.filter((i) => ids.has(i.id));

  if (!guestName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
    return NextResponse.json({ error: "Enter your name and a valid email" }, { status: 400 });
  }
  if (selections.length === 0) {
    return NextResponse.json({ error: "Select at least one menu item" }, { status: 400 });
  }

  const submissionId = createSubmission({ formId: form.id, eventId: form.eventId, guestName, guestEmail, selections, notes });

  let tripleseatStatus = "failed";
  let tripleseatDetail = "";
  try {
    const result = await applySelectionsToEvent(form.eventId, selections, guestName, notes);
    tripleseatStatus = result.status;
    tripleseatDetail = result.detail;
  } catch (err) {
    const e = err as TripleseatError;
    tripleseatDetail = [e.message, e.body].filter(Boolean).join(": ");
    console.error("[tripleseat]", tripleseatDetail);
  }
  updateSubmissionStatus(submissionId, "tripleseat", tripleseatStatus, tripleseatDetail);

  let emailStatus = "failed";
  let emailDetail = "";
  try {
    const result = await sendTeamEmail(
      buildSummary({ form, guestName, guestEmail, notes, selections, tripleseatStatus, tripleseatDetail }),
    );
    emailStatus = result.status;
    emailDetail = result.detail;
  } catch (err) {
    emailDetail = (err as Error).message;
    console.error("[email]", emailDetail);
  }
  updateSubmissionStatus(submissionId, "email", emailStatus, emailDetail);

  return NextResponse.json({
    ok: true,
    submissionId,
    selected: selections.map((s) => s.name),
    tripleseat: tripleseatStatus,
    email: emailStatus,
  });
}
