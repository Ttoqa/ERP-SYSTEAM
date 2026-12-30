import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import type { DocTypeSchema, LinkOption } from "@/lib/doctypeSchemaTypes";
import {
  formatEmployeeApproverKey,
  getEffectiveApprover,
  parseEmployeeApprovers,
} from "@/lib/employeeHierarchy";

let cachedSchemas: Record<string, DocTypeSchema> | null = null;

function loadSchemas(): Record<string, DocTypeSchema> {
  if (cachedSchemas) return cachedSchemas;
  const filePath = path.join(process.cwd(), "src", "data", "doctypeSchemas.json");
  const raw = fs.readFileSync(filePath, "utf8");
  cachedSchemas = JSON.parse(raw) as Record<string, DocTypeSchema>;
  return cachedSchemas;
}

const STATIC_LINK_OPTIONS: Record<string, LinkOption[]> = {
  Company: [{ value: "جامعة المنصورة الجديدة", label: "جامعة المنصورة الجديدة (NMU)" }],
  Currency: [
    { value: "EGP", label: "EGP — جنيه مصري" },
    { value: "USD", label: "USD — دولار أمريكي" },
    { value: "EUR", label: "EUR — يورو" },
    { value: "SAR", label: "SAR — ريال سعودي" },
  ],
  Gender: [
    { value: "ذكر", label: "ذكر (Male)" },
    { value: "أنثى", label: "أنثى (Female)" },
  ],
  Salutation: [
    { value: "أ.د.", label: "أ.د." },
    { value: "د.", label: "د." },
    { value: "أ.", label: "أ." },
    { value: "م.", label: "م." },
    { value: "السيد", label: "السيد" },
    { value: "السيدة", label: "السيدة" },
  ],
  "Employment Type": [
    { value: "FULL_TIME", label: "دوام كامل (Full-time)" },
    { value: "PART_TIME", label: "دوام جزئي (Part-time)" },
    { value: "SECONDED", label: "منتدب (Seconded)" },
    { value: "CONTRACT", label: "تعاقد مؤقت (Contract)" },
  ],
  UOM: [
    { value: "وحدة", label: "وحدة" },
    { value: "قطعة", label: "قطعة" },
    { value: "جهاز", label: "جهاز" },
    { value: "علبة", label: "علبة" },
    { value: "كرتونة", label: "كرتونة" },
    { value: "رزمة", label: "رزمة" },
    { value: "طقم", label: "طقم" },
    { value: "متر", label: "متر" },
    { value: "كجم", label: "كجم" },
    { value: "لتر", label: "لتر" },
  ],
  "ETA UOM": [
    { value: "EA", label: "EA — قطعة/وحدة" },
    { value: "KGM", label: "KGM — كيلوجرام" },
    { value: "MTR", label: "MTR — متر" },
    { value: "LTR", label: "LTR — لتر" },
    { value: "BX", label: "BX — علبة/صندوق" },
  ],
  Country: [
    { value: "Egypt", label: "مصر (Egypt)" },
    { value: "Saudi Arabia", label: "السعودية" },
    { value: "United Arab Emirates", label: "الإمارات" },
  ],
  "Mode of Payment": [
    { value: "تحويل بنكي", label: "تحويل بنكي" },
    { value: "شيك", label: "شيك" },
    { value: "نقدي", label: "نقدي" },
    { value: "خزينة الجامعة", label: "خزينة الجامعة" },
    { value: "الدفع الإلكتروني", label: "الدفع الإلكتروني" },
  ],
  "Holiday List": [
    { value: "عطلات مصر الرسمية 2026-2027", label: "عطلات مصر الرسمية 2026-2027" },
  ],
  "Stock Entry Type": [
    { value: "إذن إضافة", label: "إذن إضافة (Material Receipt)" },
    { value: "إذن صرف", label: "إذن صرف (Material Issue)" },
    { value: "نقل أصناف", label: "نقل أصناف (Material Transfer)" },
    { value: "إرجاع عهدة", label: "إرجاع عهدة (Custody Return)" },
  ],
  "Item Status": [
    { value: "جديد", label: "جديد" },
    { value: "مستعمل", label: "مستعمل" },
    { value: "تالف", label: "تالف" },
  ],
  "Asset Category": [
    { value: "أجهزة معامل وطبية", label: "أجهزة معامل وطبية" },
    { value: "أجهزة حاسب آلي وتقنية", label: "أجهزة حاسب آلي وتقنية" },
    { value: "أثاث وتجهيزات مكتبية", label: "أثاث وتجهيزات مكتبية" },
    { value: "مباني ومرافق", label: "مباني ومرافق" },
    { value: "مركبات ومعدات", label: "مركبات ومعدات" },
  ],
  Location: [
    { value: "المبنى الجامعي الرئيسي", label: "المبنى الجامعي الرئيسي" },
    { value: "كلية الطب", label: "كلية الطب" },
    { value: "كلية الهندسة", label: "كلية الهندسة" },
    { value: "كلية علوم وهندسة الحاسب", label: "كلية علوم وهندسة الحاسب" },
    { value: "كلية الصيدلة", label: "كلية الصيدلة" },
    { value: "كلية طب الأسنان", label: "كلية طب الأسنان" },
    { value: "كلية الأعمال", label: "كلية الأعمال" },
    { value: "المخزن الرئيسي", label: "المخزن الرئيسي" },
  ],
  Branch: [
    { value: "الحرم الجامعي الرئيسي — المنصورة الجديدة", label: "الحرم الجامعي الرئيسي — المنصورة الجديدة" },
  ],
  Designation: [
    { value: "أستاذ دكتور", label: "أستاذ دكتور" },
    { value: "أستاذ مساعد", label: "أستاذ مساعد" },
    { value: "مدرس", label: "مدرس" },
    { value: "مدرس مساعد", label: "مدرس مساعد" },
    { value: "معيد", label: "معيد" },
    { value: "مدير إدارة", label: "مدير إدارة" },
    { value: "أخصائي موارد بشرية", label: "أخصائي موارد بشرية" },
    { value: "محاسب", label: "محاسب" },
    { value: "أمين مخزن", label: "أمين مخزن" },
    { value: "مهندس نظم وتقنية معلومات", label: "مهندس نظم وتقنية معلومات" },
    { value: "أخصائي شؤون إدارية", label: "أخصائي شؤون إدارية" },
  ],
  "Supplier Group": [
    { value: "موردين محليين", label: "موردين محليين" },
    { value: "موردين دوليين", label: "موردين دوليين" },
    { value: "شركات مقاولات", label: "شركات مقاولات" },
    { value: "مكاتب استشارية وخدمية", label: "مكاتب استشارية وخدمية" },
  ],
  "Customer Group": [
    { value: "طلاب وهيئة تدريس", label: "طلاب وهيئة تدريس" },
    { value: "جهات حكومية وجامعات", label: "جهات حكومية وجامعات" },
    { value: "شركات ومؤسسات", label: "شركات ومؤسسات" },
  ],
  "Price List": [
    { value: "قائمة أسعار الشراء القياسية", label: "قائمة أسعار الشراء القياسية" },
    { value: "قائمة أسعار البيع القياسية", label: "قائمة أسعار البيع القياسية" },
  ],
  "Letter Head": [
    { value: "ترويسة جامعة المنصورة الجديدة الرسمية", label: "ترويسة جامعة المنصورة الجديدة الرسمية" },
  ],
};

async function resolveLinkOptions(targets: string[]): Promise<Record<string, LinkOption[]>> {
  const result: Record<string, LinkOption[]> = {};
  const dynamicTargets: string[] = [];

  for (const t of targets) {
    if (STATIC_LINK_OPTIONS[t]) {
      result[t] = STATIC_LINK_OPTIONS[t];
    } else {
      dynamicTargets.push(t);
    }
  }

  await Promise.all(
    dynamicTargets.map(async (target) => {
      try {
        switch (target) {
          case "Department": {
            const list = await prisma.department.findMany({ orderBy: { code: "asc" } });
            result[target] = list.map((d) => ({ value: d.id, label: `${d.name} (${d.code})`, id: d.id }));
            break;
          }
          case "Cost Center": {
            const list = await prisma.costCenter.findMany({ orderBy: { code: "asc" } });
            result[target] = list.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}`, id: c.id }));
            break;
          }
          case "Warehouse": {
            const list = await prisma.warehouse.findMany({ where: { isGroup: false }, orderBy: { code: "asc" } });
            result[target] = list.map((w) => ({ value: w.id, label: `${w.name} (${w.code})`, id: w.id }));
            break;
          }
          case "Employee": {
            const list = await prisma.employee.findMany({
              include: { department: true },
              orderBy: { employeeCode: "asc" },
            });
            result[target] = list.map((e) => {
              const approvers = parseEmployeeApprovers(e);
              const effectiveLeave = getEffectiveApprover(e, list, "leave");
              const effectiveExpense = getEffectiveApprover(e, list, "expense");
              return {
                value: e.id,
                label: `${e.employeeCode} — ${e.fullName}${e.designation ? ` (${e.designation})` : ""}`,
                id: e.id,
                meta: {
                  employeeCode: e.employeeCode,
                  fullName: e.fullName,
                  approverKey: formatEmployeeApproverKey(e),
                  departmentId: e.departmentId || "",
                  reportsTo: approvers.reportsTo,
                  expenseApprover: effectiveExpense.label,
                  leaveApprover: effectiveLeave.label,
                  shiftRequestApprover: approvers.shiftRequestApprover || effectiveLeave.label,
                },
              };
            });
            break;
          }
          case "Employee Grade": {
            const list = await prisma.employeeGrade.findMany({ orderBy: { name: "asc" } });
            result[target] = list.map((g) => ({
              value: g.id,
              label: g.name,
              id: g.id,
              meta: { baseSalary: g.baseSalary },
            }));
            break;
          }
          case "Shift Type": {
            const list = await prisma.shiftType.findMany({ orderBy: { name: "asc" } });
            result[target] = list.map((s) => ({
              value: s.id,
              label: `${s.name} (${s.startTime} - ${s.endTime})`,
              id: s.id,
            }));
            break;
          }
          case "Leave Type": {
            const list = await prisma.leaveType.findMany({ orderBy: { name: "asc" } });
            result[target] = list.map((lt) => ({
              value: lt.id,
              label: `${lt.name} (${lt.maxDaysPerYear} يوم)`,
              id: lt.id,
            }));
            break;
          }
          case "Penalty Type": {
            const list = await prisma.penaltyType.findMany({ orderBy: { name: "asc" } });
            result[target] = list.map((pt) => ({ value: pt.id, label: pt.name, id: pt.id }));
            break;
          }
          case "Item Group": {
            const list = await prisma.itemGroup.findMany({ orderBy: { code: "asc" } });
            result[target] = list.map((g) => ({ value: g.id, label: `${g.name} (${g.code})`, id: g.id }));
            break;
          }
          case "Item": {
            const list = await prisma.item.findMany({ orderBy: { itemCode: "asc" } });
            result[target] = list.map((it) => ({
              value: it.id,
              label: `${it.itemCode} — ${it.name}`,
              id: it.id,
              meta: {
                itemCode: it.itemCode,
                name: it.name,
                uom: it.uom,
                standardRate: it.standardRate,
                defaultWarehouseId: it.defaultWarehouseId,
              },
            }));
            break;
          }
          case "Supplier": {
            const list = await prisma.supplier.findMany({ orderBy: { name: "asc" } });
            result[target] = list.map((s) => ({ value: s.id, label: `${s.name} (${s.code})`, id: s.id }));
            break;
          }
          case "Account": {
            const list = await prisma.account.findMany({
              where: { isActive: true },
              orderBy: { accountNumber: "asc" },
            });
            result[target] = list.map((a) => ({
              value: a.id,
              label: `${a.accountNumber} — ${a.name}`,
              id: a.id,
              meta: { isGroup: a.isGroup, rootType: a.rootType },
            }));
            break;
          }
          case "Fiscal Year": {
            const list = await prisma.fiscalYear.findMany({ orderBy: { startDate: "desc" } });
            result[target] = list.map((f) => ({ value: f.name, label: f.name, id: f.id }));
            break;
          }
          case "User": {
            const [emps, users] = await Promise.all([
              prisma.employee.findMany({
                include: { department: true },
                orderBy: { employeeCode: "asc" },
              }),
              prisma.user.findMany({ orderBy: { fullName: "asc" } }),
            ]);
            const empOpts: LinkOption[] = emps.map((e) => ({
              value: formatEmployeeApproverKey(e),
              label: `${e.fullName} (${e.employeeCode}${e.designation ? ` • ${e.designation}` : ""}${e.department?.name ? ` — ${e.department.name}` : ""})`,
              id: e.id,
              meta: {
                isEmployee: true,
                employeeId: e.id,
                employeeCode: e.employeeCode,
                fullName: e.fullName,
                email: e.email || "",
              },
            }));
            const userOpts: LinkOption[] = users.map((u) => ({
              value: u.email,
              label: `${u.fullName} (${u.email} — حساب نظام)`,
              id: u.id,
              meta: { isUser: true, email: u.email, fullName: u.fullName },
            }));
            result[target] = [...empOpts, ...userOpts];
            break;
          }
          case "Purchase Order": {
            const list = await prisma.purchaseOrder.findMany({ include: { supplier: true }, orderBy: { createdAt: "desc" }, take: 50 });
            result[target] = list.map((p) => ({ value: p.code, label: `${p.code} — ${p.supplier.name}`, id: p.id }));
            break;
          }
          case "Purchase Invoice": {
            const list = await prisma.purchaseInvoice.findMany({ include: { supplier: true }, orderBy: { createdAt: "desc" }, take: 50 });
            result[target] = list.map((p) => ({ value: p.code, label: `${p.code} — ${p.supplier.name}`, id: p.id }));
            break;
          }
          case "Material Request": {
            const list = await prisma.materialRequest.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
            result[target] = list.map((m) => ({ value: m.code, label: `${m.code} — ${m.requestedByName}`, id: m.id }));
            break;
          }
          case "Stock Entry": {
            const list = await prisma.stockEntry.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
            result[target] = list.map((s) => ({ value: s.code, label: `${s.code} — ${s.stockEntryTypeName}`, id: s.id }));
            break;
          }
          default: {
            const recs = await prisma.workspaceRecord.findMany({
              where: { docType: target },
              orderBy: { createdAt: "desc" },
              take: 80,
            });
            if (recs.length > 0) {
              result[target] = recs.map((r) => ({
                value: r.title,
                label: `${r.code} — ${r.title}`,
                id: r.id,
              }));
            }
            break;
          }
        }
      } catch {
        // Non-fatal fallback: field renders as clean text input
      }
    })
  );

  return result;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const doctype = (searchParams.get("doctype") || "").trim();
    if (!doctype) {
      return NextResponse.json({ error: "doctype parameter is required" }, { status: 400 });
    }

    const schemas = loadSchemas();
    const schema = schemas[doctype] || null;
    if (!schema) {
      return NextResponse.json({ schema: null, linkOptions: {} });
    }

    // Collect every referenced Link DocType from parent fields + child table columns
    const linkTargets = new Set<string>();
    for (const f of schema.f) {
      if (f.t === "Link" && typeof f.o === "string" && f.o) {
        linkTargets.add(f.o);
      }
    }
    for (const cols of Object.values(schema.tables || {})) {
      for (const col of cols) {
        if (col.t === "Link" && typeof col.o === "string" && col.o) {
          linkTargets.add(col.o);
        }
      }
    }

    const linkOptions = await resolveLinkOptions([...linkTargets]);
    return NextResponse.json({ schema, linkOptions });
  } catch (err) {
    console.error("doctype-schema GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل تعريف الحقول" }, { status: 500 });
  }
}
