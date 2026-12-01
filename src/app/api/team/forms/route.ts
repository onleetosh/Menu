import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/app-base-url";
import { createMenuForm, listMenuForms, type CreateMenuFormInput } from "@/server/services/create-menu-form";
import { ServiceError } from "@/server/services/service-error";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return NextResponse.json({ forms: await listMenuForms(appBaseUrl(req)) });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as CreateMenuFormInput;
  try {
    return NextResponse.json(await createMenuForm(body), { status: 201 });
  } catch (err) {
    if (err instanceof ServiceError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
