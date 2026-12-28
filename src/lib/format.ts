export type UserRole =
  | "SUPER_ADMIN"
  | "HR_MANAGER"
  | "STOCK_MANAGER"
  | "ACCOUNTANT"
  | "EMPLOYEE"
  | "READ_ONLY";

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "مدير النظام العام (Admin)",
  HR_MANAGER: "مدير الموارد البشرية والرواتب (HR)",
  STOCK_MANAGER: "مدير المخازن والمشتريات (Stock)",
  ACCOUNTANT: "مدير الحسابات والمالية (Accounting)",
  EMPLOYEE: "موظف (الخدمة الذاتية)",
  READ_ONLY: "حساب استعراض فقط (Read-Only)",
};

export function formatEGP(amount: number | null | undefined): string {
  const val = Number(amount ?? 0);
  return `${val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ج.م`;
}

export function formatNumber(amount: number | null | undefined, decimals = 0): string {
  const val = Number(amount ?? 0);
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateAr(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  return dateStr;
}

export const PROCUREMENT_METHOD_LABELS: Record<string, string> = {
  DIRECT_ORDER: "أمر شراء مباشر",
  PUBLIC_TENDER: "مناقصة عامة",
  LOCAL_TENDER: "مناقصة محلية",
  LIMITED_TENDER: "مناقصة محدودة",
  LOCAL_PRACTICE: "ممارسة محلية",
  LIMITED_PRACTICE: "ممارسة محدودة",
};

export const STOCK_ENTRY_TYPE_LABELS: Record<string, string> = {
  MATERIAL_RECEIPT: "إذن إضافة",
  MATERIAL_ISSUE: "إذن صرف",
  MATERIAL_TRANSFER: "نقل أصناف",
  CUSTODY_RETURN: "إرجاع عهدة",
  STOCK_RECONCILIATION: "تسوية وجرد مخزني",
};

export const ITEM_STATUS_OPTIONS = ["جديد", "مستعمل", "تالف"] as const;

export const ITEM_ATTRIBUTE_LABELS: Record<string, string> = {
  CONSUMABLE: "مستهلك",
  DURABLE: "مستديم",
};

export const WAREHOUSE_CATEGORY_LABELS: Record<string, string> = {
  IT_OFFICE: "تكنولوجيا المعلومات والمكتبي",
  LABS_MEDICAL: "المعامل والقطاع الطبي",
  FURNITURE_FACILITIES: "الأثاث والمرافق والصيانة",
  CONTROL_SCRAP: "الرقابة والمرتجعات والكهنة",
};

export const ACCOUNT_ROOT_LABELS: Record<string, string> = {
  ASSET: "الأصول",
  LIABILITY: "الالتزامات",
  EXPENSE: "المصروفات",
  REVENUE: "الإيرادات",
  EQUITY: "حقوق الملكية",
};

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  FULL_TIME: "دوام كامل",
  PART_TIME: "دوام جزئي",
  SECONDED: "منتدب",
  CONTRACT: "تعاقد مؤقت",
};

export const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  PRESENT: "حاضر",
  ABSENT: "غائب",
  ON_LEAVE: "إجازة",
  HALF_DAY: "نصف يوم",
  WORK_FROM_HOME: "عمل عن بُعد",
};

export const PERMISSION_STATUS_LABELS: Record<string, string> = {
  DRAFT: "مسودة",
  WAITING_SECOND_APPROVAL: "بانتظار الاعتماد الثاني",
  APPROVED: "معتمد",
  REJECTED: "مرفوض",
};

export const ETA_STATUS_LABELS: Record<string, string> = {
  NOT_SUBMITTED: "لم تُرسل بعد",
  SUBMITTED: "قيد المراجعة (ETA)",
  VALID: "صحيحة ومعتمدة (Valid)",
  INVALID: "غير صالحة (Invalid)",
  REJECTED: "مرفوضة (Rejected)",
  CANCELLED: "ملغاة (Cancelled)",
};

export function generateDocCode(prefix: string, seq?: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const rand = seq !== undefined ? String(seq).padStart(4, "0") : String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${y}${m}-${rand}`;
}
