import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";

const UPLOAD_ROOT = path.join(process.cwd(), ".uploads");

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const rec = await prisma.documentAttachment.findUnique({ where: { id } });
    if (!rec) {
      return NextResponse.json({ error: "المرفق غير موجود" }, { status: 404 });
    }
    const fullPath = path.join(UPLOAD_ROOT, path.basename(rec.storagePath));
    const bytes = await fs.readFile(fullPath);

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": rec.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(rec.fileName)}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل الملف" }, { status: 404 });
  }
}
