import { NextResponse } from "next/server";
import { ServiceError } from "@/server/services/service-error";
import { submitGuestForm } from "@/server/services/submit-guest-form";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => ({}))) as { notes?: string; itemIds?: unknown };
  try {
    return NextResponse.json(await submitGuestForm(slug, body));
  } catch (err) {
    if (err instanceof ServiceError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
