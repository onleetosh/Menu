import { NextResponse } from "next/server";
import { sendResponseToTripleseat } from "@/server/services/send-response-to-tripleseat";
import { ServiceError } from "@/server/services/service-error";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ eventId: string; responseId: string }> }) {
  const { eventId, responseId } = await params;
  try {
    const result = await sendResponseToTripleseat(eventId, responseId);
    return NextResponse.json({ status: result.status, detail: result.detail });
  } catch (err) {
    if (err instanceof ServiceError) return NextResponse.json({ ...err.body, error: err.message }, { status: err.status });
    throw err;
  }
}
