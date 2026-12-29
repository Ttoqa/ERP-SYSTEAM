import { WORKSPACE_CATALOG } from "@/lib/workspaceCatalog";

export type AuditModuleId =
  | "hr"
  | "payroll"
  | "accounting"
  | "buying"
  | "stock"
  | "assets"
  | "users"
  | "other";

export interface AuditModuleInfo {
  id: AuditModuleId;
  labelAr: string;
  labelEn: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  href: string;
}

export const AUDIT_MODULES: AuditModuleInfo[] = [
  {
    id: "hr",
    labelAr: "الموارد البشرية",
    labelEn: "HR",
    color: "#931A23",
    bgClass: "bg-[#FFF5F6]",
    textClass: "text-[#931A23]",
    borderClass: "border-[#931A23]/25",
    href: "/hr?ws=hr",
  },
  {
    id: "payroll",
    labelAr: "دفع الرواتب",
    labelEn: "Payroll",
    color: "#B45309",
    bgClass: "bg-[#FFFBEB]",
    textClass: "text-[#B45309]",
    borderClass: "border-[#B45309]/25",
    href: "/hr?ws=payroll",
  },
  {
    id: "accounting",
    labelAr: "المحاسبة والضرائب",
    labelEn: "Accounting & ETA",
    color: "#0F2239",
    bgClass: "bg-[#EFF6FF]",
    textClass: "text-[#0F2239]",
    borderClass: "border-[#0F2239]/25",
    href: "/accounting?ws=accounting",
  },
  {
    id: "buying",
    labelAr: "المشتريات",
    labelEn: "Buying",
    color: "#C2410C",
    bgClass: "bg-[#FFF7ED]",
    textClass: "text-[#C2410C]",
    borderClass: "border-[#C2410C]/25",
    href: "/stock?ws=buying",
  },
  {
    id: "stock",
    labelAr: "المخازن",
    labelEn: "Stock",
    color: "#1F7A4D",
    bgClass: "bg-[#ECFDF5]",
    textClass: "text-[#1F7A4D]",
    borderClass: "border-[#1F7A4D]/25",
    href: "/stock?ws=stock",
  },
  {
    id: "assets",
    labelAr: "الأصول الثابتة",
    labelEn: "Assets",
    color: "#008B9B",
    bgClass: "bg-[#ECFEFF]",
    textClass: "text-[#008B9B]",
    borderClass: "border-[#008B9B]/25",
    href: "/stock?ws=assets",
  },
  {
    id: "users",
    labelAr: "المستخدمين والنظام",
    labelEn: "Users & System",
    color: "#475569",
    bgClass: "bg-[#F1F5F9]",
    textClass: "text-[#334155]",
    borderClass: "border-[#CBD5E1]",
    href: "/workspace/users",
  },
  {
    id: "other",
    labelAr: "الجودة والدعم والأدوات",
    labelEn: "Quality / Support / Tools",
    color: "#6D28D9",
    bgClass: "bg-[#F5F3FF]",
    textClass: "text-[#6D28D9]",
    borderClass: "border-[#6D28D9]/25",
    href: "/workspace/tools",
  },
];

export const AUDIT_MODULE_MAP: Record<AuditModuleId, AuditModuleInfo> = Object.fromEntries(
  AUDIT_MODULES.map((m) => [m.id, m])
) as Record<AuditModuleId, AuditModuleInfo>;

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATED: "إنشاء مستند",
  UPDATED: "تعديل البيانات",
  DELETED: "حذف مستند",
  SUBMITTED: "ترحيل واعتماد",
  APPROVED: "اعتماد",
  REJECTED: "رفض",
  CANCELLED: "إلغاء مستند",
  ATTACHMENT_ADDED: "إضافة مرفق",
  ATTACHMENT_DELETED: "حذف مرفق",
  CONVERTED: "تحويل آلي",
  AUTO_GL_POSTED: "ترحيل قيد محاسبي آلي",
  WORKFLOW_STARTED: "إرسال للاعتماد",
  DEPRECIATION_POSTED: "ترحيل الإهلاك",
  LOGIN: "تسجيل دخول",
  LOGOUT: "تسجيل خروج",
};

export const AUDIT_ACTION_TONE: Record<
  string,
  "crimson" | "success" | "warning" | "danger" | "info" | "neutral"
> = {
  CREATED: "info",
  UPDATED: "warning",
  DELETED: "danger",
  SUBMITTED: "success",
  APPROVED: "success",
  REJECTED: "danger",
  CANCELLED: "danger",
  ATTACHMENT_ADDED: "crimson",
  ATTACHMENT_DELETED: "warning",
  CONVERTED: "info",
  AUTO_GL_POSTED: "crimson",
  WORKFLOW_STARTED: "warning",
  DEPRECIATION_POSTED: "crimson",
  LOGIN: "neutral",
  LOGOUT: "neutral",
};

export const DOCTYPE_AR_LABELS: Record<string, string> = {
  Employee: "الموظف",
  Department: "الإدارة / القسم",
  "Employee Grade": "الدرجة الوظيفية",
  "Leave Application": "طلب إجازة",
  "Leave Type": "نوع الإجازة",
  "Leave Allocation": "رصيد إجازات",
  "Employee Permission": "إذن حضور / انصراف",
  Attendance: "سجل الحضور",
  "Employee Checkin": "بصمة موظف",
  "Manual Attendance Entry": "حضور يدوي",
  "Upload Attendance": "رفع ملف حضور",
  "Shift Type": "نوع الوردية",
  "Shift Assignment": "تخصيص وردية",
  "Shift Schedule": "جدول الفترات",
  "Shift Schedule Assignment": "جدول تخصيص الفترة",
  "Shift Request": "طلب تغيير وردية",
  "Attendance Request": "طلب حضور",
  Timesheet: "ساعات العمل",
  "Holiday List": "عطلة رسمية",
  "Payroll Entry": "مسيّر الرواتب",
  "Salary Slip": "قسيمة راتب",
  "Salary Policy": "سياسة بدل / مكافأة",
  "Employee Penalty": "جزاء موظف",
  "Penalty Type": "نوع جزاء",
  "Journal Entry": "قيد يومية",
  "Purchase Invoice": "فاتورة مشتريات",
  "Sales Invoice": "فاتورة مبيعات / ETA",
  "Payment Entry": "سند صرف / قبض",
  Account: "حساب محاسبي",
  Budget: "موازنة",
  "Cost Center": "مركز تكلفة",
  "Material Request": "طلب صرف / شراء أصناف",
  "Purchase Order": "أمر شراء",
  Supplier: "مورد",
  "Stock Entry": "إذن مخزني",
  "Custody Transfer": "نقل عهدة",
  Warehouse: "مخزن",
  Item: "صنف",
  Asset: "أصل ثابت",
  User: "مستخدم",
  CompanySettings: "إعدادات الجامعة والنظام",
};

export function workspaceToAuditModule(workspaceId?: string | null): AuditModuleId {
  const ws = (workspaceId || "").toLowerCase();
  if (["accounting", "payables", "receivables", "financial-reports", "eg-compliance"].includes(ws)) {
    return "accounting";
  }
  if (ws === "buying") return "buying";
  if (ws === "stock") return "stock";
  if (ws === "assets") return "assets";
  if (["payroll", "penalty-partially-paid", "salary-payout", "tax-benefits"].includes(ws)) {
    return "payroll";
  }
  if (
    [
      "hr",
      "recruitment",
      "employee-lifecycle",
      "performance",
      "shift-attendance",
      "expense-claims",
      "leaves",
      "employee-permission",
      "attendance-reports",
    ].includes(ws)
  ) {
    return "hr";
  }
  if (ws === "users") return "users";
  return "other";
}

// Precompute catalog DocType -> AuditModuleId map from all 26 workspaces
const CATALOG_DOCTYPE_MODULE: Record<string, AuditModuleId> = (() => {
  const map: Record<string, AuditModuleId> = {};
  for (const [wsId, entry] of Object.entries(WORKSPACE_CATALOG)) {
    const mod = workspaceToAuditModule(wsId);
    for (const sc of entry.shortcuts || []) {
      if (sc.linkTo && !map[sc.linkTo.toLowerCase()]) {
        map[sc.linkTo.toLowerCase()] = mod;
      }
    }
    for (const card of entry.cards || []) {
      for (const lk of card.links || []) {
        if (lk.linkTo && !map[lk.linkTo.toLowerCase()]) {
          map[lk.linkTo.toLowerCase()] = mod;
        }
      }
    }
  }
  return map;
})();

export function classifyDocTypeModule(docType: string): AuditModuleId {
  const raw = (docType || "").trim();
  const dt = raw.toLowerCase();

  // Explicit high-priority overrides first
  if (
    dt.includes("payroll") ||
    dt.includes("salary") ||
    dt.includes("penalty") ||
    dt.includes("tax exemption") ||
    dt.includes("income tax") ||
    dt.includes("incentive") ||
    dt.includes("benefit") ||
    dt.includes("gratuity")
  ) {
    return "payroll";
  }

  if (
    dt === "user" ||
    dt === "role" ||
    dt === "companysettings" ||
    dt.includes("system settings") ||
    dt.includes("permission") && dt.includes("user")
  ) {
    return "users";
  }

  if (
    dt === "employee" ||
    dt.includes("leave") ||
    dt.includes("attendance") ||
    dt.includes("shift") ||
    dt.includes("checkin") ||
    dt.includes("timesheet") ||
    dt.includes("holiday") ||
    dt.includes("employee permission") ||
    dt.includes("department") ||
    dt.includes("employee grade") ||
    dt.includes("designation") ||
    dt.includes("appraisal") ||
    dt.includes("applicant") ||
    dt.includes("job ") ||
    dt.includes("interview") ||
    dt.includes("expense claim") ||
    dt.includes("employee ")
  ) {
    return "hr";
  }

  if (dt.includes("asset")) {
    return "assets";
  }

  if (
    dt.includes("purchase order") ||
    dt.includes("material request") ||
    dt.includes("supplier") ||
    dt.includes("request for quotation") ||
    dt.includes("buying")
  ) {
    return "buying";
  }

  if (
    dt.includes("stock") ||
    dt.includes("custody") ||
    dt.includes("warehouse") ||
    dt.includes("item") ||
    dt.includes("delivery note") ||
    dt.includes("purchase receipt") ||
    dt.includes("packing") ||
    dt.includes("batch") ||
    dt.includes("serial")
  ) {
    return "stock";
  }

  if (
    dt.includes("journal") ||
    dt.includes("invoice") ||
    dt.includes("payment") ||
    dt.includes("account") ||
    dt.includes("budget") ||
    dt.includes("cost center") ||
    dt.includes("fiscal") ||
    dt.includes("gl entry") ||
    dt.includes("tax") ||
    dt.includes("eta") ||
    dt.includes("bank")
  ) {
    return "accounting";
  }

  return CATALOG_DOCTYPE_MODULE[dt] || "other";
}

export function getAuditRecordHref(docType: string, docId: string): string | null {
  if (docType === "Employee" && docId) {
    return `/hr?ws=hr&empId=${encodeURIComponent(docId)}`;
  }
  const mod = classifyDocTypeModule(docType);
  return AUDIT_MODULE_MAP[mod]?.href || null;
}
