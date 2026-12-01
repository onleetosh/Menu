import { NextResponse } from "next/server";
import { listTemplates, upsertTemplate } from "@/server/db";
import { cleanItems } from "@/features/menus/lib/clean-items";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ templates: await listTemplates() });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: string; items?: unknown };
  const name = String(body.name ?? "").trim();
  const items = cleanItems(body.items);
  if (!name || items.length === 0) {
    return NextResponse.json({ error: "Template needs a name and at least one item" }, { status: 400 });
  }
  return NextResponse.json({ template: await upsertTemplate(name, items) });
}
