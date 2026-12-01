import { NextResponse } from "next/server";
import { DuplicateFormError, createForm, getFormByEventId, getTemplate, listForms } from "@/server/db";
import { createGoogleMenuForm, GoogleFormsError } from "@/lib/google-forms";
import { appBaseUrl } from "@/lib/app-base-url";
import { cleanItems } from "@/features/menus/lib/clean-items";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const base = appBaseUrl(req);
  return NextResponse.json({
    forms: (await listForms()).map((f) => ({
      ...f,
      url: f.googleFormUrl ?? `${base}/f/${f.slug}`,
      editUrl: f.googleFormId ? `https://docs.google.com/forms/d/${encodeURIComponent(f.googleFormId)}/edit` : null,
    })),
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    eventId?: string;
    title?: string;
    source?: string;
    templateId?: number;
    items?: unknown;
  };
  const eventId = String(body.eventId ?? "").trim();
  if (!/^\d+$/.test(eventId)) {
    return NextResponse.json({ error: "Tripleseat event ID must be numeric" }, { status: 400 });
  }
  const source = body.source === "template" ? "template" : "pdf";

  let items = cleanItems(body.items);
  if (source === "template" && items.length === 0 && body.templateId) {
    items = (await getTemplate(Number(body.templateId)))?.items ?? [];
  }
  if (items.length === 0) {
    return NextResponse.json({ error: "Add at least one menu item" }, { status: 400 });
  }
  if (await getFormByEventId(eventId)) {
    return NextResponse.json({ error: `A form already exists for event ${eventId}` }, { status: 409 });
  }

  try {
    const title = String(body.title ?? "").trim() || `Event ${eventId} menu`;
    const googleForm = await createGoogleMenuForm({ eventId, title, items });
    const form = await createForm({
      eventId,
      title,
      items,
      source,
      googleFormId: googleForm.formId,
      googleFormUrl: googleForm.responderUrl,
    });
    return NextResponse.json(
      { form, url: googleForm.responderUrl, editUrl: googleForm.editUrl },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof DuplicateFormError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof GoogleFormsError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
