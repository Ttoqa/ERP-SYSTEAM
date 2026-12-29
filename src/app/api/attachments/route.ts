import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const UPLOAD_ROOT = path.join(process.cwd(), ".uploads");
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".xlsx",
  ".xls",
  ".csv",
  ".doc",
  ".docx",
  ".txt",
]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const docType = searchParams.get("docType") || "";
  const docId = searchParams.get("docId") || "";
  if (!docType || !docId) {
    return NextResponse.json({ attachments: [] });
  }
  const attachments = await prisma.documentAttachment.findMany({
    where: { docType, docId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ attachments });
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية رفع المرفقات" }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const docType = String(formData.get("docType") || "").trim();
    const docId = String(formData.get("docId") || "").trim();
    const docCode = String(formData.get("docCode") || "").trim();

    if (!(file instanceof File) || !docType || !docId) {
      return NextResponse.json({ error: "يرجى اختيار ملف وبيانات المستند" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "الحد الأقصى لحجم الملف 10 ميجابايت" }, { status: 400 });
    }

    const ext = path.extname(file.name || "").toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: "صيغة الملف غير مدعومة (المسموح: PDF, PNG, JPG, XLSX, DOCX, CSV, TXT)" },
        { status: 400 }
      );
    }

    await fs.mkdir(UPLOAD_ROOT, { recursive: true });
    const safeStoredName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const fullPath = path.join(UPLOAD_ROOT, safeStoredName);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(fullPath, buffer);

    const attachment = await prisma.documentAttachment.create({
      data: {
        docType,
        docId,
        docCode: docCode || null,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
        storagePath: safeStoredName,
        uploadedBy: session?.fullName || "مستخدم النظام",
      },
    });

    await logAudit({
      docType,
      docId,
      docCode: docCode || null,
      action: "ATTACHMENT_ADDED",
      session,
      details: `تم إرفاق الملف: ${file.name} (${Math.round(file.size / 1024)} KB)`,
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    console.error("Attachment upload error:", err);
    return NextResponse.json({ error: "تعذر رفع المرفق" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الحذف" }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "معرّف المرفق مطلوب" }, { status: 400 });

    const rec = await prisma.documentAttachment.findUnique({ where: { id } });
    if (!rec) return NextResponse.json({ error: "المرفق غير موجود" }, { status: 404 });

    await prisma.documentAttachment.delete({ where: { id } });
    const fullPath = path.join(UPLOAD_ROOT, path.basename(rec.storagePath));
    await fs.unlink(fullPath).catch(() => {});

    await logAudit({
      docType: rec.docType,
      docId: rec.docId,
      docCode: rec.docCode,
      action: "ATTACHMENT_DELETED",
      session,
      details: `تم حذف المرفق: ${rec.fileName}`,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر حذف المرفق" }, { status: 400 });
  }
}
