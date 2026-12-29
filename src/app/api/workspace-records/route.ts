import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import type { DocTypeSchema, FieldAuditEntry } from "@/lib/doctypeSchemaTypes";

let cachedDocTypeSchemas: Record<string, DocTypeSchema> | null = null;
function getDocTypeFieldLabels(docType: string): Record<string, string> {
  if (!cachedDocTypeSchemas) {
    try {
      const fp = path.join(process.cwd(), "src", "data", "doctypeSchemas.json");
      cachedDocTypeSchemas = JSON.parse(fs.readFileSync(fp, "utf8")) as Record<string, DocTypeSchema>;
    } catch {
      cachedDocTypeSchemas = {};
    }
  }
  const map: Record<string, string> = {};
  const sc = cachedDocTypeSchemas[docType];
  for (const f of sc?.f || []) {
    if (["Tab Break", "Section Break", "Column Break"].includes(f.t)) continue;
    if (f.l || f.le) map[f.n] = f.l || f.le || f.n;
  }
  return map;
}

function normAuditVal(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "boolean") return v ? "نعم" : "لا";
  if (Array.isArray(v)) {
    const cleaned = v.map((row) => {
      if (row && typeof row === "object") {
        const clone = { ...(row as Record<string, unknown>) };
        delete clone.__rowKey;
        return clone;
      }
      return row;
    });
    return JSON.stringify(cleaned);
  }
  return String(v).trim();
}

interface RowItem {
  id: string;
  code: string;
  title: string;
  partyName?: string | null;
  refDate?: string | null;
  amount?: number | null;
  status: string;
  notes?: string | null;
  dataJson?: string | null;
  source: "CORE" | "CUSTOM";
}

/**
 * Smart Universal Resolver for EVERY link inside `اختصاراتك` & `Reports & Masters` across all 26 workspaces:
 * - Maps core ERPNext DocTypes & Reports directly to live Prisma tables (real NMU structure & records)
 * - Stores/reads extended ERPNext DocTypes cleanly in `WorkspaceRecord` (SQLite)
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const docType = (searchParams.get("docType") || "").trim();
    const workspaceId = (searchParams.get("workspaceId") || "").trim();

    if (!docType) {
      return NextResponse.json({ error: "نوع المستند غير محدد" }, { status: 400 });
    }

    let rows: RowItem[] = [];
    let readOnlyCore = false;
    let subtitle = "";

    // 1. Live Prisma resolvers for core NMU institutional tables & reports
    switch (docType) {
      case "Company": {
        const list = await prisma.companySettings.findMany();
        readOnlyCore = true;
        subtitle = "البيانات الرسمية لجامعة المنصورة الجديدة";
        rows = list.map((c) => ({
          id: c.id,
          code: c.companyCode,
          title: `${c.companyName} (${c.companyNameEn})`,
          partyName: c.location,
          refDate: c.workingHours,
          status: c.currency,
          notes: `${c.phone} • ${c.email}`,
          source: "CORE",
        }));
        break;
      }
      case "Fiscal Year":
      case "Accounting Period": {
        const list = await prisma.fiscalYear.findMany({ orderBy: { startDate: "desc" } });
        readOnlyCore = true;
        rows = list.map((f) => ({
          id: f.id,
          code: f.name,
          title: `السنة المالية ${f.name}`,
          refDate: `${f.startDate} ← ${f.endDate}`,
          status: f.isCurrent ? "نشطة حالياً" : "سابقة",
          source: "CORE",
        }));
        break;
      }
      case "Account":
      case "Chart of Accounts Importer": {
        const list = await prisma.account.findMany({ orderBy: { accountNumber: "asc" }, take: 250 });
        readOnlyCore = true;
        subtitle = `دليل الحسابات المرقّم بـ 7 أرقام (${list.length} حساب)`;
        rows = list.map((a) => ({
          id: a.id,
          code: a.accountNumber,
          title: a.name,
          partyName: a.rootType,
          status: a.isGroup ? "حساب رئيسي" : "حساب فرعي",
          notes: a.currency,
          source: "CORE",
        }));
        break;
      }
      case "Cost Center":
      case "Cost Center Allocation": {
        const list = await prisma.costCenter.findMany({ orderBy: { code: "asc" } });
        readOnlyCore = true;
        subtitle = "مراكز التكلفة المعتمدة للجامعة (13 مركز تكلفة)";
        rows = list.map((c) => ({
          id: c.id,
          code: c.code,
          title: c.name,
          partyName: c.category,
          status: c.isGroup ? "مجموعة" : "مركز تكلفة",
          source: "CORE",
        }));
        break;
      }
      case "Budget":
      case "Budget Variance Report": {
        const list = await prisma.budget.findMany({ include: { costCenter: true, account: true } });
        readOnlyCore = true;
        rows = list.map((b) => ({
          id: b.id,
          code: b.fiscalYear,
          title: b.account.name,
          partyName: b.costCenter.name,
          amount: b.budgetAmount,
          status: "معتمد",
          notes: b.remarks,
          source: "CORE",
        }));
        break;
      }
      case "Journal Entry": {
        const list = await prisma.journalEntry.findMany({ orderBy: { postingDate: "desc" }, take: 100 });
        readOnlyCore = true;
        rows = list.map((j) => ({
          id: j.id,
          code: j.code,
          title: j.remarks || j.voucherType,
          refDate: j.postingDate,
          amount: j.totalDebit,
          status: j.status,
          source: "CORE",
        }));
        break;
      }
      case "Payment Entry": {
        const list = await prisma.paymentEntry.findMany({ orderBy: { postingDate: "desc" }, take: 100 });
        readOnlyCore = true;
        rows = list.map((p) => ({
          id: p.id,
          code: p.code,
          title: p.paymentType === "PAY" ? "سند صرف" : p.paymentType === "RECEIVE" ? "سند قبض" : "تحويل داخلي",
          partyName: p.partyName,
          refDate: p.postingDate,
          amount: p.amount,
          status: p.status,
          notes: p.modeOfPayment,
          source: "CORE",
        }));
        break;
      }
      case "Purchase Invoice":
      case "Purchase Register":
      case "Accounts Payable":
      case "Accounts Payable Summary":
      case "طباعة نموذج 41": {
        const list = await prisma.purchaseInvoice.findMany({
          include: { supplier: true },
          orderBy: { postingDate: "desc" },
          take: 100,
        });
        readOnlyCore = true;
        rows = list.map((pi) => ({
          id: pi.id,
          code: pi.code,
          title: `${pi.supplier.name} (${pi.taxNature})`,
          partyName: pi.supplierInvoiceNo || "—",
          refDate: pi.postingDate,
          amount: pi.netPayable,
          status: pi.status,
          notes: `ضريبة خصم نموذج 41: ${pi.withholdingTaxAmount} ج.م`,
          source: "CORE",
        }));
        break;
      }
      case "Sales Invoice":
      case "POS Invoice":
      case "Sales Register":
      case "Accounts Receivable":
      case "Accounts Receivable Summary":
      case "ETA Sales Invoices Status": {
        const list = await prisma.salesInvoice.findMany({ orderBy: { postingDate: "desc" }, take: 100 });
        readOnlyCore = true;
        rows = list.map((si) => ({
          id: si.id,
          code: si.code,
          title: si.customerName,
          partyName: si.etaUuid || si.customerTaxId || "—",
          refDate: si.postingDate,
          amount: si.totalAmount,
          status: si.etaStatus,
          source: "CORE",
        }));
        break;
      }
      case "General Ledger":
      case "دفتر استاذ عام -  مختصر":
      case "دفتر استاذ عام -  مختصر 2":
      case "Trial Balance": {
        const list = await prisma.gLEntry.findMany({
          include: { account: true, costCenter: true },
          orderBy: { postingDate: "desc" },
          take: 150,
        });
        readOnlyCore = true;
        rows = list.map((g) => ({
          id: g.id,
          code: g.voucherNo,
          title: `${g.account.accountNumber} — ${g.account.name}`,
          partyName: g.costCenter?.name || g.partyName || "—",
          refDate: g.postingDate,
          amount: g.debit > 0 ? g.debit : -g.credit,
          status: g.debit > 0 ? "مدين" : "دائن",
          notes: g.remarks,
          source: "CORE",
        }));
        break;
      }
      case "Warehouse":
      case "Warehouse Wise Stock Balance": {
        const list = await prisma.warehouse.findMany({ orderBy: { code: "asc" } });
        readOnlyCore = true;
        subtitle = `شجرة مخازن جامعة المنصورة الجديدة (${list.length} مخزن)`;
        rows = list.map((w) => ({
          id: w.id,
          code: w.code,
          title: w.name,
          partyName: w.category,
          status: w.isReturnsWarehouse ? "مرتجعات" : w.isScrapWarehouse ? "كهنة" : "مخزن نشط",
          source: "CORE",
        }));
        break;
      }
      case "Item Group": {
        const list = await prisma.itemGroup.findMany({ orderBy: { name: "asc" } });
        readOnlyCore = true;
        subtitle = `التصنيف الحكومي لمجموعات الأصناف (${list.length} مجموعة)`;
        rows = list.map((g) => ({
          id: g.id,
          code: g.gpcCode || g.code,
          title: g.name,
          partyName: g.itemAttribute === "DURABLE" ? "مستديم" : "مستهلك",
          status: "نشط",
          source: "CORE",
        }));
        break;
      }
      case "Item":
      case "Item Price":
      case "Item Prices":
      case "Item Price Stock":
      case "Stock Balance":
      case "Stock Projected Qty":
      case "Item Shortage Report": {
        const list = await prisma.item.findMany({ include: { itemGroup: true }, orderBy: { itemCode: "asc" } });
        readOnlyCore = true;
        rows = list.map((it) => ({
          id: it.id,
          code: it.itemCode,
          title: it.name,
          partyName: it.itemGroup?.name || "—",
          amount: it.standardRate,
          status: it.itemAttribute === "DURABLE" ? "مستديم" : "مستهلك",
          notes: `وحدة: ${it.uom} • ETA: ${it.etaItemCode || "—"}`,
          source: "CORE",
        }));
        break;
      }
      case "Supplier":
      case "Supplier Ledger Summary": {
        const list = await prisma.supplier.findMany({ orderBy: { name: "asc" } });
        readOnlyCore = docType === "Supplier Ledger Summary";
        rows = list.map((s) => ({
          id: s.id,
          code: s.code,
          title: s.name,
          partyName: s.taxId || "—",
          status: s.supplierGroup,
          notes: s.phone || s.email || "",
          dataJson: s.extraFieldsJson,
          source: "CORE",
        }));
        break;
      }
      case "Material Request":
      case "Requested Items to Order and Receive":
      case "Items To Be Requested": {
        const list = await prisma.materialRequest.findMany({ orderBy: { createdAt: "desc" } });
        readOnlyCore = docType !== "Material Request";
        rows = list.map((mr) => ({
          id: mr.id,
          code: mr.code,
          title: mr.requestType,
          partyName: mr.requestedByName,
          refDate: mr.requiredDate,
          status: mr.status,
          dataJson: mr.extraFieldsJson,
          source: "CORE",
        }));
        break;
      }
      case "Purchase Order":
      case "Purchase Order Analysis":
      case "Purchase Order Trends":
      case "Purchase Analytics":
      case "Procurement Tracker": {
        const list = await prisma.purchaseOrder.findMany({ include: { supplier: true }, orderBy: { orderDate: "desc" } });
        readOnlyCore = true;
        rows = list.map((po) => ({
          id: po.id,
          code: po.code,
          title: po.supplier.name,
          partyName: po.procurementMethod,
          refDate: po.orderDate,
          amount: po.totalAmount,
          status: po.status,
          source: "CORE",
        }));
        break;
      }
      case "Stock Entry":
      case "Purchase Receipt":
      case "Delivery Note":
      case "Stock Reconciliation":
      case "Stock Ledger":
      case "Item Card":
      case "Custody Transfer": {
        const list = await prisma.stockEntry.findMany({ orderBy: { postingDate: "desc" }, take: 100 });
        readOnlyCore = true;
        rows = list.map((se) => ({
          id: se.id,
          code: se.code,
          title: se.entryType,
          partyName: se.paperPermitNo || "—",
          refDate: se.postingDate,
          amount: se.totalValue,
          status: se.status,
          notes: se.remarks,
          source: "CORE",
        }));
        break;
      }
      case "Asset":
      case "Fixed Asset Register":
      case "Asset Depreciation Ledger":
      case "Asset Depreciations and Balances": {
        const list = await prisma.asset.findMany({ orderBy: { purchaseDate: "desc" } });
        readOnlyCore = true;
        rows = list.map((a) => ({
          id: a.id,
          code: a.code,
          title: a.name,
          partyName: `${a.category} • ${a.location}`,
          refDate: a.purchaseDate,
          amount: a.currentValue,
          status: a.status,
          source: "CORE",
        }));
        break;
      }
      case "Employee":
      case "Employee Information":
      case "Employee Analytics":
      case "Employee Data Report": {
        const list = await prisma.employee.findMany({ include: { department: true, grade: true }, orderBy: { employeeCode: "asc" } });
        readOnlyCore = true;
        rows = list.map((e) => ({
          id: e.id,
          code: e.employeeCode,
          title: e.fullName,
          partyName: e.department?.name || "—",
          refDate: e.joiningDate,
          amount: e.baseSalary,
          status: e.status,
          notes: e.designation,
          source: "CORE",
        }));
        break;
      }
      case "Department": {
        const list = await prisma.department.findMany({ orderBy: { code: "asc" } });
        readOnlyCore = false;
        subtitle = `الأقسام والكليات والإدارات بالجامعة (${list.length} إدارة)`;
        rows = list.map((d) => ({
          id: d.id,
          code: d.code,
          title: d.name,
          partyName: d.leaveApprover || "مدير الإدارة",
          status: "نشط",
          source: "CORE",
        }));
        break;
      }
      case "Employee Grade": {
        const list = await prisma.employeeGrade.findMany({ orderBy: { name: "asc" } });
        readOnlyCore = false;
        rows = list.map((g) => ({
          id: g.id,
          code: "GRADE",
          title: g.name,
          amount: g.baseSalary,
          status: "معتمدة",
          source: "CORE",
        }));
        break;
      }
      case "Shift Type": {
        const list = await prisma.shiftType.findMany({ orderBy: { name: "asc" } });
        readOnlyCore = true;
        rows = list.map((s) => ({
          id: s.id,
          code: `${s.startTime}-${s.endTime}`,
          title: s.name,
          status: s.enableAutoAttendance ? "تلقائي مفعل" : "يدوي",
          notes: `سماح تأخر ${s.lateGraceMinutes} د`,
          source: "CORE",
        }));
        break;
      }
      case "Leave Type": {
        const list = await prisma.leaveType.findMany({ orderBy: { name: "asc" } });
        readOnlyCore = true;
        rows = list.map((lt) => ({
          id: lt.id,
          code: `${lt.maxDaysPerYear} يوم`,
          title: lt.name,
          status: lt.isPaid ? "مدفوعة" : "بدون أجر",
          notes: lt.allowBackdated ? "تسمح بأثر رجعي" : "بدون أثر رجعي",
          source: "CORE",
        }));
        break;
      }
      case "Leave Application": {
        const list = await prisma.leaveApplication.findMany({ include: { employee: true, leaveType: true }, orderBy: { createdAt: "desc" } });
        readOnlyCore = true;
        rows = list.map((la) => ({
          id: la.id,
          code: la.code,
          title: la.leaveType.name,
          partyName: la.employee.fullName,
          refDate: `${la.fromDate} ← ${la.toDate}`,
          status: la.status,
          source: "CORE",
        }));
        break;
      }
      case "Leave Allocation":
      case "Employee Leave Balance":
      case "Employee Leave Balance Summary": {
        const list = await prisma.leaveAllocation.findMany({ include: { employee: true, leaveType: true } });
        readOnlyCore = true;
        rows = list.map((a) => ({
          id: a.id,
          code: a.fiscalYear,
          title: a.leaveType.name,
          partyName: a.employee.fullName,
          amount: a.totalDays - a.usedDays,
          status: `مستخدم ${a.usedDays} / ${a.totalDays}`,
          source: "CORE",
        }));
        break;
      }
      case "Holiday List": {
        const list = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
        readOnlyCore = true;
        subtitle = "تقويم العطلات الرسمية المصرية للعام الجامعي 2026-2027";
        rows = list.map((h) => ({
          id: h.id,
          code: h.date,
          title: h.description,
          refDate: h.date,
          status: h.fiscalYear,
          source: "CORE",
        }));
        break;
      }
      case "Penalty Type": {
        const list = await prisma.penaltyType.findMany();
        readOnlyCore = true;
        rows = list.map((pt) => ({
          id: pt.id,
          code: pt.calculationMethod,
          title: pt.name,
          amount: pt.defaultValue,
          status: "نشط",
          notes: pt.description,
          source: "CORE",
        }));
        break;
      }
      case "Employee Penalty": {
        const list = await prisma.employeePenalty.findMany({ include: { employee: true, penaltyType: true } });
        readOnlyCore = true;
        rows = list.map((p) => ({
          id: p.id,
          code: p.code,
          title: p.penaltyType.name,
          partyName: p.employee.fullName,
          refDate: p.applicableMonth,
          amount: p.calculatedAmount,
          status: p.isApplied ? "مطبّق" : "مفتوح",
          source: "CORE",
        }));
        break;
      }
      case "Salary Slip":
      case "Payroll Entry":
      case "Salary Register":
      case "Salary Register_Net Pay": {
        const list = await prisma.salarySlip.findMany({ include: { employee: true }, orderBy: { createdAt: "desc" } });
        readOnlyCore = true;
        rows = list.map((s) => ({
          id: s.id,
          code: s.code,
          title: s.employee.fullName,
          partyName: s.slipType,
          refDate: s.month,
          amount: s.netPay,
          status: s.status,
          source: "CORE",
        }));
        break;
      }
      case "User": {
        const list = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
        readOnlyCore = true;
        rows = list.map((u) => ({
          id: u.id,
          code: u.role,
          title: u.fullName,
          partyName: u.email,
          status: u.isActive ? "نشط" : "موقوف",
          source: "CORE",
        }));
        break;
      }
      default: {
        // Extended DocType / Setting / Report stored cleanly in WorkspaceRecord
        const customRows = await prisma.workspaceRecord.findMany({
          where: { docType },
          orderBy: { createdAt: "desc" },
        });
        rows = customRows.map((r) => ({
          id: r.id,
          code: r.code,
          title: r.title,
          partyName: r.partyName,
          refDate: r.refDate,
          amount: r.amount,
          status: r.status,
          notes: r.notes,
          dataJson: r.dataJson,
          source: "CUSTOM",
        }));
        break;
      }
    }

    // Also include any custom records added under this docType if not readOnlyCore
    if (!readOnlyCore && rows.length > 0 && rows[0].source === "CORE") {
      const extra = await prisma.workspaceRecord.findMany({ where: { docType }, orderBy: { createdAt: "desc" } });
      rows = [
        ...rows,
        ...extra.map((r) => ({
          id: r.id,
          code: r.code,
          title: r.title,
          partyName: r.partyName,
          refDate: r.refDate,
          amount: r.amount,
          status: r.status,
          notes: r.notes,
          dataJson: r.dataJson,
          source: "CUSTOM" as const,
        })),
      ];
    }

    return NextResponse.json({
      docType,
      workspaceId,
      readOnlyCore,
      subtitle,
      records: rows,
    });
  } catch (err) {
    console.error("Workspace records GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل السجلات" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();
    const docType = String(body.docType || "").trim();
    const workspaceId = String(body.workspaceId || "general").trim();
    const dataObj: Record<string, unknown> =
      body.data && typeof body.data === "object" ? body.data : {};

    // Direct Core Prisma Persistence when creating Supplier / Department / Employee Grade / Material Request from universal tabs!
    if (docType === "Supplier" && Object.keys(dataObj).length > 0) {
      const name = String(dataObj.supplier_name || body.title || "").trim();
      if (!name) return NextResponse.json({ error: "اسم المورد حقل إلزامي" }, { status: 400 });
      const count = await prisma.supplier.count();
      const supplier = await prisma.supplier.create({
        data: {
          code: `SUP-NMU-${String(count + 1).padStart(3, "0")}`,
          name,
          supplierGroup: String(dataObj.supplier_group || "موردين محليين"),
          taxId: dataObj.tax_id ? String(dataObj.tax_id) : null,
          phone: dataObj.mobile_no ? String(dataObj.mobile_no) : null,
          email: dataObj.email_id ? String(dataObj.email_id) : null,
          extraFieldsJson: JSON.stringify(dataObj),
        },
      });
      await logAudit({
        docType: "Supplier",
        docId: supplier.id,
        docCode: supplier.code,
        action: "CREATED",
        session,
        details: `إضافة مورد جديد: «${supplier.name}» (${supplier.supplierGroup})`,
      });
      return NextResponse.json({ record: supplier }, { status: 201 });
    }

    if (docType === "Department" && Object.keys(dataObj).length > 0) {
      const name = String(dataObj.department_name || body.title || "").trim();
      if (!name) return NextResponse.json({ error: "اسم القسم حقل إلزامي" }, { status: 400 });
      const count = await prisma.department.count();
      const dept = await prisma.department.create({
        data: {
          code: `DEPT-${String(count + 1).padStart(3, "0")}`,
          name,
          leaveApprover: dataObj.leave_approvers ? "معتمد الإجازات" : null,
        },
      });
      await logAudit({
        docType: "Department",
        docId: dept.id,
        docCode: dept.code,
        action: "CREATED",
        session,
        details: `إضافة إدارة / قسم جديد: «${dept.name}»`,
      });
      return NextResponse.json({ record: dept }, { status: 201 });
    }

    if (docType === "Employee Grade" && Object.keys(dataObj).length > 0) {
      const name = String(dataObj.name || dataObj.grade || body.title || "").trim();
      if (!name) return NextResponse.json({ error: "اسم الدرجة الوظيفية حقل إلزامي" }, { status: 400 });
      const grade = await prisma.employeeGrade.create({
        data: {
          name,
          baseSalary: Number(dataObj.default_base_pay || 8000),
        },
      });
      await logAudit({
        docType: "Employee Grade",
        docId: grade.id,
        docCode: grade.name,
        action: "CREATED",
        session,
        details: `إضافة درجة وظيفية جديدة: «${grade.name}» (الأساسي: ${grade.baseSalary.toLocaleString("ar-EG")} ج.م)`,
      });
      return NextResponse.json({ record: grade }, { status: 201 });
    }

    if (docType === "Material Request" && Object.keys(dataObj).length > 0) {
      const rawItems = Array.isArray(dataObj.items) ? (dataObj.items as Array<Record<string, unknown>>) : [];
      const validItems = [];
      for (const it of rawItems) {
        if (!it.item_code) continue;
        const found = await prisma.item.findFirst({
          where: { OR: [{ id: String(it.item_code) }, { itemCode: String(it.item_code) }] },
        });
        if (found) {
          validItems.push({
            itemId: found.id,
            warehouseId: it.warehouse ? String(it.warehouse) : null,
            qty: Math.max(0.01, Number(it.qty || 1)),
            estimatedRate: Number(it.rate || found.standardRate || 0),
          });
        }
      }
      const reqTypeRaw = String(dataObj.material_request_type || "Material Issue");
      const reqType = reqTypeRaw.includes("Purchase")
        ? "PURCHASE"
        : reqTypeRaw.includes("Transfer")
          ? "TRANSFER"
          : "ISSUE";
      const mr = await prisma.materialRequest.create({
        data: {
          code: generateDocCode("MRQ"),
          requestType: reqType,
          requestedByName: String(dataObj.title || session?.fullName || "مقدم الطلب"),
          requiredDate: String(dataObj.schedule_date || dataObj.transaction_date || new Date().toISOString().slice(0, 10)),
          status: String(dataObj.status || "PENDING"),
          remarks: dataObj.terms ? String(dataObj.terms) : null,
          extraFieldsJson: JSON.stringify(dataObj),
          ...(validItems.length ? { items: { create: validItems } } : {}),
        },
      });
      await logAudit({
        docType: "Material Request",
        docId: mr.id,
        docCode: mr.code,
        action: "CREATED",
        session,
        details: `إنشاء طلب أصناف (${mr.requestType}) رقم ${mr.code} — ${validItems.length} بند`,
      });
      return NextResponse.json({ record: mr }, { status: 201 });
    }

    // Derive smart summary fields automatically from any of the 200 Frappe DocType payloads!
    const pickStr = (...keys: string[]) => {
      for (const k of keys) {
        const v = dataObj[k];
        if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
      }
      return "";
    };

    const derivedTitle =
      String(body.title || "").trim() ||
      pickStr(
        "title",
        "subject",
        "employee_name",
        "first_name",
        "item_name",
        "supplier_name",
        "customer_name",
        "applicant_name",
        "job_title",
        "asset_name",
        "warehouse_name",
        "account_name",
        "department_name",
        "designation_name",
        "branch",
        "goal_name",
        "cycle_name",
        "program_name",
        "event_name",
        "training_program",
        "leave_type_name",
        "salary_component",
        "name",
        "description"
      ) ||
      `${docType} — سجل جديد`;

    const derivedParty =
      String(body.partyName || "").trim() ||
      pickStr("employee", "supplier", "customer", "party_name", "party", "department", "company", "email_id");

    const derivedDate =
      String(body.refDate || "").trim() ||
      pickStr("posting_date", "transaction_date", "from_date", "date", "start_date", "date_of_joining", "schedule_date") ||
      new Date().toISOString().slice(0, 10);

    const derivedAmount = Number(
      body.amount ??
        dataObj.grand_total ??
        dataObj.total_amount ??
        dataObj.total ??
        dataObj.amount ??
        dataObj.base_grand_total ??
        dataObj.paid_amount ??
        dataObj.gross_purchase_amount ??
        dataObj.budget_amount ??
        0
    );

    const derivedStatus =
      String(body.status || "").trim() || pickStr("status") || "نشط";

    const derivedNotes =
      String(body.notes || "").trim() || pickStr("remarks", "description", "reason", "notes");

    if (!docType) {
      return NextResponse.json({ error: "نوع المستند غير محدد" }, { status: 400 });
    }

    const prefix =
      docType
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 3)
        .toUpperCase() || "DOC";

    const record = await prisma.workspaceRecord.create({
      data: {
        workspaceId,
        docType,
        code: body.code ? String(body.code).trim() : generateDocCode(prefix),
        title: derivedTitle,
        status: derivedStatus,
        partyName: derivedParty || null,
        refDate: derivedDate,
        amount: Number.isNaN(derivedAmount) ? 0 : derivedAmount,
        notes: derivedNotes || null,
        dataJson: Object.keys(dataObj).length > 0 ? JSON.stringify(dataObj) : null,
      },
    });

    await logAudit({
      docType,
      docId: record.id,
      docCode: record.code,
      action: "CREATED",
      session,
      details: `تم إنشاء سجل جديد في «${docType}»: ${record.title}`,
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    console.error("Workspace records POST error:", err);
    return NextResponse.json({ error: "تعذر حفظ السجل" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التعديل" }, { status: 403 });
    }
    const body = await req.json();
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "معرّف السجل مطلوب" }, { status: 400 });

    const existing = await prisma.workspaceRecord.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });

    const dataObj: Record<string, unknown> =
      body.data && typeof body.data === "object" ? { ...(body.data as Record<string, unknown>) } : {};
    delete dataObj.__fieldAudit;

    let prevData: Record<string, unknown> = {};
    let prevFieldAudit: Record<string, FieldAuditEntry> = {};
    if (existing.dataJson) {
      try {
        const parsed = JSON.parse(existing.dataJson) as Record<string, unknown>;
        if (parsed && typeof parsed === "object") {
          if (parsed.__fieldAudit && typeof parsed.__fieldAudit === "object" && !Array.isArray(parsed.__fieldAudit)) {
            prevFieldAudit = parsed.__fieldAudit as Record<string, FieldAuditEntry>;
          }
          prevData = { ...parsed };
          delete prevData.__fieldAudit;
        }
      } catch {
        prevData = {};
      }
    }

    const pickStr = (...keys: string[]) => {
      for (const k of keys) {
        const v = dataObj[k];
        if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
      }
      return "";
    };

    const updatedTitle =
      String(body.title || "").trim() ||
      pickStr("title", "subject", "employee_name", "first_name", "item_name", "supplier_name", "customer_name", "name") ||
      existing.title;
    const updatedStatus = String(body.status || "").trim() || pickStr("status") || existing.status;
    const updatedParty = String(body.partyName || "").trim() || pickStr("employee", "supplier", "customer", "party_name", "department") || existing.partyName;
    const updatedDate = String(body.refDate || "").trim() || pickStr("posting_date", "transaction_date", "from_date", "date") || existing.refDate;
    const updatedAmount = Number(
      body.amount ?? dataObj.grand_total ?? dataObj.total_amount ?? dataObj.total ?? dataObj.amount ?? existing.amount
    );

    const fieldLabels = getDocTypeFieldLabels(existing.docType);
    const nextFieldAudit: Record<string, FieldAuditEntry> = { ...prevFieldAudit };
    const changes: string[] = [];
    const actorName = session?.fullName || "مستخدم النظام";
    const actorRole = session?.role || undefined;
    const nowIso = new Date().toISOString();

    if (Object.keys(dataObj).length > 0) {
      const allKeys = new Set([...Object.keys(prevData), ...Object.keys(dataObj)]);
      for (const k of allKeys) {
        if (k === "__fieldAudit") continue;
        const oldVal = prevData[k];
        const newVal = dataObj[k];
        const a = normAuditVal(oldVal);
        const b = normAuditVal(newVal);
        if (a === b) continue;
        const label = fieldLabels[k] || k;
        if (Array.isArray(oldVal) || Array.isArray(newVal)) {
          const oldLen = Array.isArray(oldVal) ? oldVal.length : 0;
          const newLen = Array.isArray(newVal) ? newVal.length : 0;
          changes.push(`${label}: (تم تحديث الصفوف: ${oldLen} ← ${newLen})`);
          nextFieldAudit[k] = { by: actorName, role: actorRole, at: nowIso, oldVal: `${oldLen} صف`, newVal: `${newLen} صف`, label };
        } else {
          const oldDisp = a ? (a.length > 60 ? `${a.slice(0, 57)}...` : a) : "فارغ";
          const newDisp = b ? (b.length > 60 ? `${b.slice(0, 57)}...` : b) : "فارغ";
          changes.push(`${label}: (${oldDisp} ← ${newDisp})`);
          nextFieldAudit[k] = { by: actorName, role: actorRole, at: nowIso, oldVal: a ? oldDisp : "", newVal: b ? newDisp : "", label };
        }
      }
    }

    const mergedDataJson =
      Object.keys(dataObj).length > 0
        ? JSON.stringify({ ...prevData, ...dataObj, __fieldAudit: nextFieldAudit })
        : existing.dataJson;

    const record = await prisma.workspaceRecord.update({
      where: { id },
      data: {
        title: updatedTitle,
        status: updatedStatus,
        partyName: updatedParty,
        refDate: updatedDate,
        amount: Number.isNaN(updatedAmount) ? existing.amount : updatedAmount,
        notes: pickStr("remarks", "description", "notes") || existing.notes,
        dataJson: mergedDataJson,
      },
    });

    await logAudit({
      docType: existing.docType,
      docId: existing.id,
      docCode: existing.code,
      action: "UPDATED",
      session,
      details: changes.length > 0 ? changes.join("\n") : `تم تعديل السجل ${existing.code} (${updatedTitle})`,
    });

    return NextResponse.json({ record });
  } catch (err) {
    console.error("Workspace records PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث السجل" }, { status: 400 });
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
    if (!id) return NextResponse.json({ error: "معرّف السجل مطلوب" }, { status: 400 });

    const existing = await prisma.workspaceRecord.findUnique({ where: { id } });
    await prisma.workspaceRecord.delete({ where: { id } });
    if (existing) {
      await logAudit({
        docType: existing.docType,
        docId: existing.id,
        docCode: existing.code,
        action: "DELETED",
        session,
        details: `حذف السجل ${existing.code} (${existing.title}) من «${existing.docType}»`,
      });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر حذف السجل" }, { status: 400 });
  }
}
