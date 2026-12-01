import { NextResponse } from "next/server";
import { parseMenuWorkbook } from "@/features/uploads/lib/parse-excel";

export const runtime = "nodejs";

const MAX_EXCEL_BYTES = 4 * 1024 * 1024;
const XLS_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload an Excel workbook in the 'file' field" }, { status: 400 });
  }
  if (file.size > MAX_EXCEL_BYTES) {
    return NextResponse.json({ error: "Excel workbook is larger than 4 MB" }, { status: 413 });
  }
  if (!/\.(xlsx|xls)$/i.test(file.name)) {
    return NextResponse.json({ error: "Choose an .xlsx or .xls workbook" }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isXlsx = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const isXls = XLS_SIGNATURE.every((byte, index) => bytes[index] === byte);
  if (!isXlsx && !isXls) {
    return NextResponse.json({ error: "File is not a valid .xlsx or .xls workbook" }, { status: 400 });
  }

  try {
    const items = parseMenuWorkbook(bytes);
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ error: `Could not read Excel workbook: ${(err as Error).message}` }, { status: 422 });
  }
}
