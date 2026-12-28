import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";

interface RowItem {
  id: string;
  code: string;
  title: string;
  partyName?: string | null;
  refDate?: string | null;
  amount?: number | null;
  status: string;
  notes?: string | null;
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
        readOnlyCore = true;
        rows = list.map((s) => ({
          id: s.id,
          code: s.code,
          title: s.name,
          partyName: s.taxId || "—",
          status: s.supplierGroup,
          notes: s.phone || s.email || "",
          source: "CORE",
        }));
        break;
      }
      case "Material Request":
      case "Requested Items to Order and Receive":
      case "Items To Be Requested": {
        const list = await prisma.materialRequest.findMany({ orderBy: { createdAt: "desc" } });
        rows = list.map((mr) => ({
          id: mr.id,
          code: mr.code,
          title: mr.requestType,
          partyName: mr.requestedByName,
          refDate: mr.requiredDate,
          status: mr.status,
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
        readOnlyCore = true;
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
        readOnlyCore = true;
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
    const title = String(body.title || "").trim();
    if (!docType || !title) {
      return NextResponse.json({ error: "يرجى إدخال عنوان / وصف السجل" }, { status: 400 });
    }

    const prefix = docType
      .replace(/[^A-Za-z]/g, "")
      .slice(0, 3)
      .toUpperCase() || "DOC";

    const record = await prisma.workspaceRecord.create({
      data: {
        workspaceId,
        docType,
        code: body.code ? String(body.code).trim() : generateDocCode(prefix),
        title,
        status: String(body.status || "نشط"),
        partyName: body.partyName ? String(body.partyName).trim() : null,
        refDate: body.refDate ? String(body.refDate).trim() : new Date().toISOString().slice(0, 10),
        amount: Number(body.amount || 0),
        notes: body.notes ? String(body.notes).trim() : null,
      },
    });

    return NextResponse.json({ record }, { status: 201 });
  } catch (err) {
    console.error("Workspace records POST error:", err);
    return NextResponse.json({ error: "تعذر حفظ السجل" }, { status: 400 });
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

    await prisma.workspaceRecord.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر حذف السجل" }, { status: 400 });
  }
}
