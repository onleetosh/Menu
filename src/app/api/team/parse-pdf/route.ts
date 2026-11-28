import { NextResponse } from "next/server";
import { extractPdfText, parseMenuText } from "@/lib/menu-parse";

export const runtime = "nodejs";

// Vercel functions reject request bodies over 4.5 MB, so keep uploads under 4 MB everywhere.
const MAX_PDF_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload a PDF in the 'file' field" }, { status: 400 });
  }
  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json({ error: "PDF is larger than 4 MB" }, { status: 413 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") {
    return NextResponse.json({ error: "File is not a PDF" }, { status: 400 });
  }
  try {
    const text = await extractPdfText(bytes);
    const items = parseMenuText(text);
    return NextResponse.json({ items, rawText: text });
  } catch (err) {
    return NextResponse.json({ error: `Could not read PDF: ${(err as Error).message}` }, { status: 422 });
  }
}
