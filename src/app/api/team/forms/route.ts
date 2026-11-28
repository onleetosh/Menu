import { NextResponse } from "next/server";
import { DuplicateFormError, createForm, getTemplate, listForms } from "@/lib/db";
import { TripleseatError, getEvent, tripleseatConfigured } from "@/lib/tripleseat";
import { appBaseUrl, cleanItems } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const base = appBaseUrl(req);
  return NextResponse.json({
    forms: (await listForms()).map((f) => ({ ...f, url: `${base}/f/${f.slug}` })),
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
  if (tripleseatConfigured()) {
    try {
      await getEvent(eventId);
    } catch (err) {
      const e = err as TripleseatError;
      const msg = e.status === 404 ? `Tripleseat event ${eventId} was not found` : `Could not verify event in Tripleseat: ${e.message}`;
      return NextResponse.json({ error: msg }, { status: e.status === 404 ? 400 : 502 });
    }
  }
  const source = body.source === "template" ? "template" : "pdf";

  let items = cleanItems(body.items);
  if (source === "template" && items.length === 0 && body.templateId) {
    items = (await getTemplate(Number(body.templateId)))?.items ?? [];
  }
  if (items.length === 0) {
    return NextResponse.json({ error: "Add at least one menu item" }, { status: 400 });
  }
  if (process.env.TRIPLESEAT_WRITE_MODE === "menu_selections") {
    const unmapped = items.filter((it) => !it.tripleseatItemId).map((it) => it.name);
    if (unmapped.length) {
      return NextResponse.json(
        { error: `Add a Tripleseat item ID for: ${unmapped.join(", ")}` },
        { status: 400 },
      );
    }
  }

  try {
    const form = await createForm({
      eventId,
      title: String(body.title ?? "").trim() || `Event ${eventId} menu`,
      items,
      source,
    });
    return NextResponse.json({ form, url: `${appBaseUrl(req)}/f/${form.slug}` }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateFormError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }
}
