import fs from "fs";
import path from "path";
import type { DocTypeSchema, FieldAuditEntry } from "@/lib/doctypeSchemaTypes";

export const FIELD_AUDIT_META_KEY = "__fieldAudit";

const CORE_TO_FORM_KEY: Record<string, string> = {
  fullName: "employee_name",
  nationalId: "custom_national_id",
  email: "company_email",
  phone: "cell_number",
  gender: "gender",
  dateOfBirth: "date_of_birth",
  joiningDate: "date_of_joining",
  status: "status",
  employmentType: "employment_type",
  departmentId: "department",
  designation: "designation",
  gradeId: "grade",
  shiftId: "default_shift",
  costCenterId: "payroll_cost_center",
  experienceYears: "custom_experience_years",
  jobGradeDate: "custom_job_grade_date",
  requiredWorkingDays: "custom_required_working_days",
  salaryPercent: "custom_salary_percent",
  baseSalary: "ctc",
  bankName: "bank_name",
  bankAccount: "bank_ac_no",
  bankCode: "custom_bank_code",
  swiftCode: "custom_swift_code",
  socialInsuranceNo: "custom_social_insurance_number",
  insuranceDate: "custom_insurance_date",
  healthInsuranceNo: "health_insurance_no",
  leaveApprover: "leave_approver",
};

const STATIC_LABELS: Record<string, string> = {
  fullName: "الاسم الكامل",
  englishName: "الاسم بالإنجليزية",
  nationalId: "الرقم القومي",
  email: "البريد الإلكتروني",
  phone: "التليفون المحمول",
  gender: "نوع الجنس",
  dateOfBirth: "تاريخ الميلاد",
  joiningDate: "تاريخ الالتحاق بالعمل",
  status: "الحالة",
  employmentType: "نوع التعاقد",
  departmentId: "القسم / الإدارة",
  designation: "المسمى الوظيفي",
  gradeId: "الدرجة الوظيفية",
  shiftId: "الوردية الافتراضية",
  costCenterId: "مركز التكلفة",
  experienceYears: "سنوات الخبرة",
  jobGradeDate: "تاريخ الدرجة الوظيفية",
  requiredWorkingDays: "أيام العمل المطلوبة",
  salaryPercent: "نسبة الراتب",
  baseSalary: "الراتب الأساسي",
  housingAllowance: "بدل السكن",
  transferAllowance: "بدل الانتقال",
  jobAllowance: "بدل الوظيفة",
  representationAllow: "بدل التمثيل",
  bankName: "اسم المصرف",
  bankAccount: "رقم الحساب المصرفي",
  bankCode: "كود البنك",
  swiftCode: "رمز SWIFT",
  socialInsuranceNo: "رقم التأمينات الاجتماعية",
  insuranceDate: "تاريخ التأمين",
  healthInsuranceNo: "رقم التأمين الصحي",
  leaveApprover: "المخول بالموافقة على الإجازات",
  custom_social_insurance_no: "رقم التأمينات الاجتماعية",
};

let cachedLabels: Record<string, string> | null = null;
let cachedLabelToKey: Record<string, string> | null = null;

export function getEmployeeFieldLabels(): Record<string, string> {
  if (cachedLabels) return cachedLabels;
  const map: Record<string, string> = { ...STATIC_LABELS };
  try {
    const filePath = path.join(process.cwd(), "src", "data", "doctypeSchemas.json");
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Record<string, DocTypeSchema>;
    const empSchema = parsed.Employee;
    for (const field of empSchema?.f || []) {
      if (["Tab Break", "Section Break", "Column Break"].includes(field.t)) continue;
      if (field.l || field.le) {
        map[field.n] = field.l || field.le || field.n;
      }
    }
  } catch {
    // Fall back to static map if schema JSON cannot be read
  }
  cachedLabels = map;
  return map;
}

export function getEmployeeLabelToFormKey(): Record<string, string> {
  if (cachedLabelToKey) return cachedLabelToKey;
  const labels = getEmployeeFieldLabels();
  const rev: Record<string, string> = {};

  // Register static/core labels first mapped to canonical form fieldnames
  for (const [k, label] of Object.entries(STATIC_LABELS)) {
    rev[label] = CORE_TO_FORM_KEY[k] || k;
  }
  // Then let actual DocType schema fieldnames win
  for (const [k, label] of Object.entries(labels)) {
    if (k in CORE_TO_FORM_KEY) continue;
    rev[label] = k === "custom_social_insurance_no" ? "custom_social_insurance_number" : k;
  }

  cachedLabelToKey = rev;
  return rev;
}

export function extractFieldAuditFromExtra(
  extraFieldsJson: string | null | undefined
): Record<string, FieldAuditEntry> {
  if (!extraFieldsJson) return {};
  try {
    const parsed = JSON.parse(extraFieldsJson) as Record<string, unknown>;
    const raw = parsed?.[FIELD_AUDIT_META_KEY];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return raw as Record<string, FieldAuditEntry>;
  } catch {
    return {};
  }
}

export function mergeHistoricalAuditLogs(
  base: Record<string, FieldAuditEntry>,
  auditLogs: Array<{
    actorName: string;
    actorRole: string;
    details: string | null;
    createdAt: Date;
  }>
): Record<string, FieldAuditEntry> {
  const merged: Record<string, FieldAuditEntry> = { ...base };
  const labelToKey = getEmployeeLabelToFormKey();

  // Assumes auditLogs are ordered newest -> oldest (`createdAt: "desc"`)
  for (const log of auditLogs) {
    if (!log.details) continue;
    const lines = log.details.split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^(.+?):\s*\((.+?)\s*←\s*(.+)\)$/);
      if (!m) continue;
      const label = m[1].trim();
      const fieldKey = labelToKey[label];
      if (!fieldKey || merged[fieldKey]) continue;

      const oldRaw = m[2].trim();
      const newRaw = m[3].trim();
      merged[fieldKey] = {
        by: log.actorName,
        role: log.actorRole,
        at: log.createdAt.toISOString(),
        oldVal: oldRaw === "فارغ" ? "" : oldRaw,
        newVal: newRaw === "فارغ" ? "" : newRaw,
        label,
      };
    }
  }

  return merged;
}
