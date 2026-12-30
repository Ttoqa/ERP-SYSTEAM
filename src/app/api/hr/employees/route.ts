import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession, hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import type { FieldAuditEntry } from "@/lib/doctypeSchemaTypes";
import {
  FIELD_AUDIT_META_KEY,
  extractFieldAuditFromExtra,
  getEmployeeFieldLabels,
  mergeHistoricalAuditLogs,
} from "@/lib/employeeFieldAudit";
import {
  DEFAULT_GENERIC_APPROVER,
  formatEmployeeApproverKey,
  resolveEmployeeByRef,
  wouldCreateHierarchyCycle,
} from "@/lib/employeeHierarchy";

const STATUS_MAP: Record<string, string> = {
  Active: "ACTIVE",
  ACTIVE: "ACTIVE",
  نشط: "ACTIVE",
  Inactive: "INACTIVE",
  INACTIVE: "INACTIVE",
  "غير نشط": "INACTIVE",
  Suspended: "SUSPENDED",
  SUSPENDED: "SUSPENDED",
  معلق: "SUSPENDED",
  Left: "LEFT",
  LEFT: "LEFT",
  منقطع: "LEFT",
  "ترك العمل": "LEFT",
};

const STATUS_LABELS_AR: Record<string, string> = {
  ACTIVE: "نشط",
  Active: "نشط",
  INACTIVE: "غير نشط",
  Inactive: "غير نشط",
  SUSPENDED: "معلق",
  Suspended: "معلق",
  LEFT: "ترك العمل",
  Left: "ترك العمل",
};

const EMP_TYPE_MAP: Record<string, string> = {
  "Full-time": "FULL_TIME",
  "دوام كامل": "FULL_TIME",
  FULL_TIME: "FULL_TIME",
  "Part-time": "PART_TIME",
  "دوام جزئي": "PART_TIME",
  PART_TIME: "PART_TIME",
  منتدب: "SECONDED",
  SECONDED: "SECONDED",
  Contract: "CONTRACT",
  CONTRACT: "CONTRACT",
};

const EMP_TYPE_LABELS_AR: Record<string, string> = {
  FULL_TIME: "دوام كامل",
  "Full-time": "دوام كامل",
  PART_TIME: "دوام جزئي",
  "Part-time": "دوام جزئي",
  SECONDED: "منتدب",
  CONTRACT: "تعاقد",
  Contract: "تعاقد",
};

function normalizeVal(val: unknown): string {
  if (val === undefined || val === null) return "";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (Array.isArray(val)) {
    const cleaned = val.map((item) => {
      if (item && typeof item === "object") {
        const clone = { ...(item as Record<string, unknown>) };
        delete clone.__rowKey;
        return clone;
      }
      return item;
    });
    return JSON.stringify(cleaned);
  }
  return String(val).trim();
}

function formatDiffValue(val: string, fieldKey?: string): string {
  if (!val) return "فارغ";
  if (val === "true") return "نعم";
  if (val === "false") return "لا";
  if (fieldKey === "status") return STATUS_LABELS_AR[val] || val;
  if (fieldKey === "employment_type" || fieldKey === "employmentType") {
    return EMP_TYPE_LABELS_AR[val] || val;
  }
  if (val.length > 60) return `${val.slice(0, 57)}...`;
  return val;
}

function parseJsonSafe(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function resolveRel<T extends { id: string }>(
  val: unknown,
  finder: (v: string) => Promise<T | null>
): Promise<string | null> {
  const s = val ? String(val).trim() : "";
  if (!s) return null;
  const found = await finder(s);
  return found ? found.id : null;
}

export async function GET() {
  const [employees, updateLogs] = await Promise.all([
    prisma.employee.findMany({
      include: { department: true, grade: true, shift: true, costCenter: true },
      orderBy: { employeeCode: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { docType: "Employee", action: "UPDATED" },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const logsByEmp: Record<string, typeof updateLogs> = {};
  for (const l of updateLogs) {
    if (!logsByEmp[l.docId]) logsByEmp[l.docId] = [];
    logsByEmp[l.docId].push(l);
  }
  const enriched = employees.map((emp) => ({
    ...emp,
    fieldAudit: mergeHistoricalAuditLogs(
      extractFieldAuditFromExtra(emp.extraFieldsJson),
      logsByEmp[emp.id] || []
    ),
  }));
  return NextResponse.json({ employees: enriched });
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();
    const raw: Record<string, unknown> =
      body.formData && typeof body.formData === "object" ? { ...body.formData } : body;
    delete raw[FIELD_AUDIT_META_KEY];

    const count = await prisma.employee.count();
    const series = String(raw.naming_series || "HR-EMP-");
    const employeeCode =
      String(body.employeeCode || raw.employee_number || "").trim() ||
      `${series.endsWith("-") ? series : `${series}-`}${String(count + 1).padStart(5, "0")}`;

    // Combine Frappe first_name + middle_name + last_name seamlessly (or use legacy fullName)
    const composedName = [raw.first_name, raw.middle_name, raw.last_name]
      .map((x) => (x ? String(x).trim() : ""))
      .filter(Boolean)
      .join(" ");
    const fullName = String(body.fullName || composedName || raw.employee_name || "").trim();

    if (!fullName) {
      return NextResponse.json({ error: "الاسم الأول / الاسم الكامل حقل إلزامي" }, { status: 400 });
    }

    const nationalIdRaw = String(body.nationalId || raw.custom_national_id || "").trim();
    const nationalId = nationalIdRaw || `NID-${Date.now().toString().slice(-10)}`;

    const designation = String(body.designation || raw.designation || "موظف").trim();

    const departmentId = await resolveRel(body.departmentId || raw.department, (v) =>
      prisma.department.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
    );
    const gradeId = await resolveRel(body.gradeId || raw.grade, (v) =>
      prisma.employeeGrade.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
    );
    const shiftId = await resolveRel(body.shiftId || raw.default_shift, (v) =>
      prisma.shiftType.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
    );
    const costCenterId = await resolveRel(body.costCenterId || raw.payroll_cost_center, (v) =>
      prisma.costCenter.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
    );

    const grade = gradeId
      ? await prisma.employeeGrade.findUnique({ where: { id: gradeId } })
      : null;

    const empStatus = STATUS_MAP[String(body.status || raw.status || "ACTIVE")] || "ACTIVE";
    const employmentType =
      EMP_TYPE_MAP[String(body.employmentType || raw.employment_type || "FULL_TIME")] || "FULL_TIME";

    const extraData = body.formData && typeof body.formData === "object"
      ? { ...raw, employee_name: fullName }
      : null;

    const rawLeaveApprover = String(body.leaveApprover || raw.leave_approver || "").trim();
    const rawExpenseApprover = String(raw.expense_approver || "").trim();
    const resolvedLeaveApprover =
      (rawLeaveApprover && rawLeaveApprover !== DEFAULT_GENERIC_APPROVER ? rawLeaveApprover : "") ||
      rawExpenseApprover ||
      rawLeaveApprover ||
      DEFAULT_GENERIC_APPROVER;

    const employee = await prisma.employee.create({
      data: {
        employeeCode,
        fullName,
        englishName: body.englishName ? String(body.englishName).trim() : null,
        nationalId,
        email: String(body.email || raw.company_email || raw.personal_email || "").trim() || null,
        phone: String(body.phone || raw.cell_number || "").trim() || null,
        gender: String(body.gender || raw.gender || "ذكر"),
        dateOfBirth: String(body.dateOfBirth || raw.date_of_birth || "").trim() || null,
        joiningDate: String(body.joiningDate || raw.date_of_joining || new Date().toISOString().slice(0, 10)),
        status: empStatus,
        employmentType,
        departmentId,
        designation,
        gradeId,
        shiftId,
        costCenterId,
        experienceYears: Number(body.experienceYears ?? raw.custom_experience_years ?? 0) || 0,
        jobGradeDate:
          String(body.jobGradeDate || raw.custom_job_grade_date || "").trim() ||
          String(body.joiningDate || raw.date_of_joining || new Date().toISOString().slice(0, 10)),
        requiredWorkingDays: Number(body.requiredWorkingDays ?? raw.custom_required_working_days ?? 22) || 22,
        salaryPercent: Number(body.salaryPercent ?? raw.custom_salary_percent ?? 100) || 100,
        baseSalary: Number(body.baseSalary ?? raw.ctc ?? grade?.baseSalary ?? 9000) || 9000,
        housingAllowance: Number(body.housingAllowance ?? grade?.housingAllowance ?? 1500),
        transferAllowance: Number(body.transferAllowance ?? grade?.transferAllowance ?? 800),
        jobAllowance: Number(body.jobAllowance ?? 500),
        representationAllow: Number(body.representationAllow ?? 0),
        bankName: String(body.bankName || raw.bank_name || "البنك الأهلي المصري — فرع المنصورة الجديدة"),
        bankAccount: String(body.bankAccount || raw.bank_ac_no || "").trim() || null,
        bankCode: String(body.bankCode || raw.custom_bank_code || "NBEG").trim() || null,
        swiftCode: String(body.swiftCode || raw.custom_swift_code || "NBEGEGCX").trim() || null,
        socialInsuranceNo:
          String(body.socialInsuranceNo || raw.custom_social_insurance_number || raw.custom_social_insurance_no || "").trim() ||
          null,
        insuranceDate: String(body.insuranceDate || raw.custom_insurance_date || "").trim() || null,
        healthInsuranceNo: String(body.healthInsuranceNo || raw.health_insurance_no || "").trim() || null,
        leaveApprover: resolvedLeaveApprover,
        extraFieldsJson: extraData ? JSON.stringify(extraData) : null,
      },
      include: { department: true, grade: true, shift: true, costCenter: true },
    });

    // Auto-create standard annual & casual leave allocations
    const leaveTypes = await prisma.leaveType.findMany({
      where: { name: { in: ["إجازة اعتيادية", "إجازة عارضة"] } },
    });
    for (const lt of leaveTypes) {
      await prisma.leaveAllocation.upsert({
        where: {
          employeeId_leaveTypeId_fiscalYear: {
            employeeId: employee.id,
            leaveTypeId: lt.id,
            fiscalYear: "2026-2027",
          },
        },
        update: {},
        create: {
          employeeId: employee.id,
          leaveTypeId: lt.id,
          fiscalYear: "2026-2027",
          totalDays: lt.maxDaysPerYear,
          usedDays: 0,
        },
      });
    }

    // Auto-create a linked User login account for this employee
    const empLoginEmail =
      (employee.email && employee.email.includes("@") ? employee.email.trim().toLowerCase() : "") ||
      `${employee.employeeCode.toLowerCase()}@nmu.edu.eg`;
    const existingUser = await prisma.user.findUnique({ where: { email: empLoginEmail } });
    if (!existingUser) {
      const passwordHash = await hashPassword("NMU@2026");
      await prisma.user.create({
        data: {
          email: empLoginEmail,
          fullName: employee.fullName,
          passwordHash,
          role: "EMPLOYEE",
          employeeId: employee.id,
          departmentId: employee.departmentId,
          isActive: true,
        },
      });
      if (!employee.email) {
        await prisma.employee.update({
          where: { id: employee.id },
          data: { email: empLoginEmail },
        });
        employee.email = empLoginEmail;
      }
    }

    await logAudit({
      docType: "Employee",
      docId: employee.id,
      docCode: employee.employeeCode,
      action: "CREATED",
      session,
      details: `تم تسجيل الموظف «${employee.fullName}» (${employee.employeeCode}) — المسمى: ${employee.designation}${employee.department?.name ? ` • الإدارة: ${employee.department.name}` : ""}`,
    });

    return NextResponse.json({ employee }, { status: 201 });
  } catch (err: unknown) {
    const msg =
      err instanceof Error && err.message.includes("Unique")
        ? "الرقم القومي أو كود الموظف مسجل بالفعل"
        : "تعذر إضافة الموظف";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التعديل" }, { status: 403 });
    }
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: "معرّف الموظف مطلوب" }, { status: 400 });
    }

    const existing = await prisma.employee.findUnique({
      where: { id: String(body.id) },
      include: { department: true, grade: true, shift: true, costCenter: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "الموظف غير موجود" }, { status: 404 });
    }

    const hasFormData = Boolean(body.formData && typeof body.formData === "object");
    const raw: Record<string, unknown> = hasFormData ? { ...(body.formData as Record<string, unknown>) } : {};
    delete raw[FIELD_AUDIT_META_KEY];
    const prevExtra = parseJsonSafe(existing.extraFieldsJson);
    const prevFieldAudit = extractFieldAuditFromExtra(existing.extraFieldsJson);
    delete prevExtra[FIELD_AUDIT_META_KEY];

    const allEmployees = await prisma.employee.findMany({
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        leaveApprover: true,
        extraFieldsJson: true,
      },
    });
    const empLabelById = new Map(allEmployees.map((e) => [e.id, formatEmployeeApproverKey(e)]));

    // Quick Org Hierarchy action: assign/clear direct manager & sync approvers in 1 click
    if (body.action === "SET_MANAGER") {
      const managerId = String(body.managerId || "").trim();
      let managerKey = "";
      if (managerId) {
        if (managerId === existing.id) {
          return NextResponse.json({ error: "لا يمكن تعيين الموظف كمدير مباشر لنفسه" }, { status: 400 });
        }
        if (wouldCreateHierarchyCycle(existing.id, managerId, allEmployees)) {
          return NextResponse.json(
            { error: "لا يمكن تعيين هذا المدير لأنه يتبع هذا الموظف في الهرم الوظيفي (حلقة دائرية)" },
            { status: 400 }
          );
        }
        const mgr = allEmployees.find((e) => e.id === managerId);
        if (!mgr) {
          return NextResponse.json({ error: "المدير المختار غير موجود" }, { status: 404 });
        }
        managerKey = formatEmployeeApproverKey(mgr);
      }

      const actorName = session?.fullName || "مستخدم النظام";
      const actorRole = session?.role || undefined;
      const nowIso = new Date().toISOString();
      const nextFieldAudit: Record<string, FieldAuditEntry> = { ...prevFieldAudit };
      const changes: string[] = [];

      const oldReportsToLabel = prevExtra.reports_to
        ? empLabelById.get(String(prevExtra.reports_to)) || String(prevExtra.reports_to)
        : "فارغ";
      const newReportsToLabel = managerKey || "فارغ";
      if (oldReportsToLabel !== newReportsToLabel) {
        changes.push(`إرسال التقارير إلى: (${oldReportsToLabel} ← ${newReportsToLabel})`);
        nextFieldAudit.reports_to = {
          by: actorName,
          role: actorRole,
          at: nowIso,
          oldVal: prevExtra.reports_to ? oldReportsToLabel : "",
          newVal: managerKey,
          label: "إرسال التقارير إلى",
        };
      }

      const oldExp = String(prevExtra.expense_approver || "").trim() || "فارغ";
      const newExp = managerKey || "فارغ";
      if (oldExp !== newExp) {
        changes.push(`معتمد النفقات: (${oldExp} ← ${newExp})`);
        nextFieldAudit.expense_approver = {
          by: actorName,
          role: actorRole,
          at: nowIso,
          oldVal: oldExp === "فارغ" ? "" : oldExp,
          newVal: managerKey,
          label: "معتمد النفقات",
        };
      }

      const oldLeave = String(prevExtra.leave_approver || existing.leaveApprover || "").trim() || "فارغ";
      const newLeave = managerKey || DEFAULT_GENERIC_APPROVER;
      if (oldLeave !== newLeave) {
        changes.push(`المخول بالموافقة علي الاجازات: (${oldLeave} ← ${newLeave})`);
        nextFieldAudit.leave_approver = {
          by: actorName,
          role: actorRole,
          at: nowIso,
          oldVal: oldLeave === "فارغ" ? "" : oldLeave,
          newVal: newLeave,
          label: "المخول بالموافقة علي الاجازات",
        };
      }

      const updatedExtra: Record<string, unknown> = {
        ...prevExtra,
        reports_to: managerId,
        expense_approver: managerKey,
        leave_approver: managerKey || DEFAULT_GENERIC_APPROVER,
        shift_request_approver: managerKey,
        [FIELD_AUDIT_META_KEY]: nextFieldAudit,
      };

      const updatedEmp = await prisma.employee.update({
        where: { id: existing.id },
        data: {
          leaveApprover: managerKey || DEFAULT_GENERIC_APPROVER,
          extraFieldsJson: JSON.stringify(updatedExtra),
        },
        include: { department: true, grade: true, shift: true, costCenter: true },
      });

      if (changes.length > 0) {
        await logAudit({
          docType: "Employee",
          docId: updatedEmp.id,
          docCode: updatedEmp.employeeCode,
          action: "UPDATED",
          session,
          details: changes.join("\n"),
        });
      }

      return NextResponse.json({
        employee: { ...updatedEmp, fieldAudit: nextFieldAudit },
        changedFieldsCount: changes.length,
        changes,
      });
    }

    // Prevent self-assignment or cycles on form save
    if (hasFormData) {
      const candidateMgr =
        resolveEmployeeByRef(String(raw.reports_to || ""), allEmployees) ||
        resolveEmployeeByRef(String(raw.expense_approver || ""), allEmployees);
      if (candidateMgr) {
        if (candidateMgr.id === existing.id) {
          return NextResponse.json({ error: "لا يمكن تعيين الموظف كمدير أو معتمد لنفسه" }, { status: 400 });
        }
        if (raw.reports_to && wouldCreateHierarchyCycle(existing.id, candidateMgr.id, allEmployees)) {
          return NextResponse.json(
            { error: "المدير المختار يتبع هذا الموظف بالفعل في الهرم الوظيفي (حلقة دائرية)" },
            { status: 400 }
          );
        }
      }
    }

    let updateData: Prisma.EmployeeUncheckedUpdateInput = {};
    let mergedExtra: Record<string, unknown> | null = null;

    if (hasFormData) {
      const composedName = [raw.first_name, raw.middle_name, raw.last_name]
        .map((x) => (x ? String(x).trim() : ""))
        .filter(Boolean)
        .join(" ");
      const fullName = String(body.fullName || composedName || raw.employee_name || "").trim();
      if (!fullName) {
        return NextResponse.json({ error: "الاسم الأول / الاسم الكامل حقل إلزامي" }, { status: 400 });
      }

      const departmentId =
        "department" in raw
          ? await resolveRel(raw.department, (v) =>
              prisma.department.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
            )
          : existing.departmentId;
      const gradeId =
        "grade" in raw
          ? await resolveRel(raw.grade, (v) =>
              prisma.employeeGrade.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
            )
          : existing.gradeId;
      const shiftId =
        "default_shift" in raw
          ? await resolveRel(raw.default_shift, (v) =>
              prisma.shiftType.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
            )
          : existing.shiftId;
      const costCenterId =
        "payroll_cost_center" in raw
          ? await resolveRel(raw.payroll_cost_center, (v) =>
              prisma.costCenter.findFirst({ where: { OR: [{ id: v }, { name: v }] } })
            )
          : existing.costCenterId;

      const nationalIdRaw = String(body.nationalId ?? raw.custom_national_id ?? "").trim();
      const nextStatus =
        raw.status !== undefined
          ? STATUS_MAP[String(raw.status)] || existing.status
          : existing.status;
      const nextEmpType =
        raw.employment_type !== undefined && String(raw.employment_type).trim() !== ""
          ? EMP_TYPE_MAP[String(raw.employment_type)] || existing.employmentType
          : existing.employmentType;

      const nextBaseSalary =
        raw.ctc !== undefined && String(raw.ctc).trim() !== "" && !Number.isNaN(Number(raw.ctc))
          ? Number(raw.ctc)
          : existing.baseSalary;

      const nextSocialInsuranceNo =
        "custom_social_insurance_number" in raw || "custom_social_insurance_no" in raw
          ? String(raw.custom_social_insurance_number || raw.custom_social_insurance_no || "").trim() || null
          : existing.socialInsuranceNo;

      mergedExtra = {
        ...prevExtra,
        ...raw,
        employee_name: fullName,
      };

      updateData = {
        fullName,
        nationalId: nationalIdRaw || existing.nationalId,
        email:
          "company_email" in raw || "personal_email" in raw
            ? String(raw.company_email || raw.personal_email || "").trim() || null
            : existing.email,
        phone: "cell_number" in raw ? String(raw.cell_number || "").trim() || null : existing.phone,
        gender: "gender" in raw ? String(raw.gender || existing.gender).trim() || existing.gender : existing.gender,
        dateOfBirth:
          "date_of_birth" in raw ? String(raw.date_of_birth || "").trim() || null : existing.dateOfBirth,
        joiningDate:
          "date_of_joining" in raw
            ? String(raw.date_of_joining || existing.joiningDate).trim() || existing.joiningDate
            : existing.joiningDate,
        status: nextStatus,
        employmentType: nextEmpType,
        departmentId,
        designation:
          "designation" in raw
            ? String(raw.designation || "").trim() || existing.designation
            : existing.designation,
        gradeId,
        shiftId,
        costCenterId,
        experienceYears:
          "custom_experience_years" in raw
            ? Number(raw.custom_experience_years || 0) || 0
            : existing.experienceYears,
        jobGradeDate:
          "custom_job_grade_date" in raw
            ? String(raw.custom_job_grade_date || "").trim() || null
            : existing.jobGradeDate,
        requiredWorkingDays:
          "custom_required_working_days" in raw
            ? Number(raw.custom_required_working_days || 22) || 22
            : existing.requiredWorkingDays,
        salaryPercent:
          "custom_salary_percent" in raw
            ? Number(raw.custom_salary_percent || 100) || 100
            : existing.salaryPercent,
        baseSalary: nextBaseSalary,
        bankName: "bank_name" in raw ? String(raw.bank_name || "").trim() || null : existing.bankName,
        bankAccount: "bank_ac_no" in raw ? String(raw.bank_ac_no || "").trim() || null : existing.bankAccount,
        bankCode:
          "custom_bank_code" in raw ? String(raw.custom_bank_code || "").trim() || null : existing.bankCode,
        swiftCode:
          "custom_swift_code" in raw ? String(raw.custom_swift_code || "").trim() || null : existing.swiftCode,
        socialInsuranceNo: nextSocialInsuranceNo,
        insuranceDate:
          "custom_insurance_date" in raw
            ? String(raw.custom_insurance_date || "").trim() || null
            : existing.insuranceDate,
        healthInsuranceNo:
          "health_insurance_no" in raw
            ? String(raw.health_insurance_no || "").trim() || null
            : existing.healthInsuranceNo,
        leaveApprover:
          "leave_approver" in raw || "expense_approver" in raw
            ? (() => {
                const lv = String(raw.leave_approver || "").trim();
                const ex = String(raw.expense_approver || "").trim();
                if (lv && lv !== DEFAULT_GENERIC_APPROVER) return lv;
                if (ex) return ex;
                return lv || null;
              })()
            : existing.leaveApprover,
        extraFieldsJson: JSON.stringify(mergedExtra),
      };
    } else {
      // Legacy partial PATCH updates
      updateData = {
        status: body.status !== undefined ? STATUS_MAP[String(body.status)] || String(body.status) : undefined,
        salaryPercent: body.salaryPercent !== undefined ? Number(body.salaryPercent) : undefined,
        requiredWorkingDays:
          body.requiredWorkingDays !== undefined ? Number(body.requiredWorkingDays) : undefined,
        baseSalary: body.baseSalary !== undefined ? Number(body.baseSalary) : undefined,
        shiftId: body.shiftId !== undefined ? body.shiftId : undefined,
        departmentId: body.departmentId !== undefined ? body.departmentId : undefined,
      };
    }

    const employee = await prisma.employee.update({
      where: { id: existing.id },
      data: updateData,
      include: { department: true, grade: true, shift: true, costCenter: true },
    });

    // Keep linked User account synced when employee name / email / department changes
    const linkedUser = await prisma.user.findFirst({
      where: {
        OR: [
          { employeeId: employee.id },
          ...(existing.email ? [{ email: existing.email.toLowerCase() }] : []),
        ],
      },
    });
    if (linkedUser) {
      const nextEmail = employee.email?.trim().toLowerCase();
      const emailTaken =
        nextEmail && nextEmail !== linkedUser.email
          ? await prisma.user.findUnique({ where: { email: nextEmail } })
          : null;
      await prisma.user.update({
        where: { id: linkedUser.id },
        data: {
          fullName: employee.fullName,
          employeeId: employee.id,
          departmentId: employee.departmentId,
          ...(!emailTaken && nextEmail && nextEmail.includes("@") ? { email: nextEmail } : {}),
        },
      });
    }

    // Build detailed human-readable field diff for AuditLog & per-field last editor map
    const fieldLabels = getEmployeeFieldLabels();
    const changes: string[] = [];
    const loggedCoreKeys = new Set<string>();
    const nextFieldAudit: Record<string, FieldAuditEntry> = { ...prevFieldAudit };
    const actorName = session?.fullName || "مستخدم النظام";
    const actorRole = session?.role || undefined;
    const nowIso = new Date().toISOString();

    const comparePair = (
      key: string,
      auditKey: string,
      label: string,
      oldVal: unknown,
      newVal: unknown
    ) => {
      const a = normalizeVal(oldVal);
      const b = normalizeVal(newVal);
      if (a === b) return;
      const resolveDisplay = (v: string) => {
        if (key === "reports_to" && v && empLabelById.has(v)) {
          return empLabelById.get(v)!;
        }
        return formatDiffValue(v, key);
      };
      const oldDisplay = resolveDisplay(a);
      const newDisplay = resolveDisplay(b);
      changes.push(`${label}: (${oldDisplay} ← ${newDisplay})`);
      nextFieldAudit[auditKey] = {
        by: actorName,
        role: actorRole,
        at: nowIso,
        oldVal: a ? oldDisplay : "",
        newVal: b ? newDisplay : "",
        label,
      };
    };

    const coreComparisons: Array<{ key: string; extraKey?: string; oldVal: unknown; newVal: unknown }> = [
      { key: "fullName", extraKey: "employee_name", oldVal: existing.fullName, newVal: employee.fullName },
      { key: "nationalId", extraKey: "custom_national_id", oldVal: existing.nationalId, newVal: employee.nationalId },
      { key: "email", extraKey: "company_email", oldVal: existing.email, newVal: employee.email },
      { key: "phone", extraKey: "cell_number", oldVal: existing.phone, newVal: employee.phone },
      { key: "gender", extraKey: "gender", oldVal: existing.gender, newVal: employee.gender },
      { key: "dateOfBirth", extraKey: "date_of_birth", oldVal: existing.dateOfBirth, newVal: employee.dateOfBirth },
      { key: "joiningDate", extraKey: "date_of_joining", oldVal: existing.joiningDate, newVal: employee.joiningDate },
      { key: "status", extraKey: "status", oldVal: existing.status, newVal: employee.status },
      { key: "employmentType", extraKey: "employment_type", oldVal: existing.employmentType, newVal: employee.employmentType },
      { key: "departmentId", extraKey: "department", oldVal: existing.department?.name || existing.departmentId, newVal: employee.department?.name || employee.departmentId },
      { key: "designation", extraKey: "designation", oldVal: existing.designation, newVal: employee.designation },
      { key: "gradeId", extraKey: "grade", oldVal: existing.grade?.name || existing.gradeId, newVal: employee.grade?.name || employee.gradeId },
      { key: "shiftId", extraKey: "default_shift", oldVal: existing.shift?.name || existing.shiftId, newVal: employee.shift?.name || employee.shiftId },
      { key: "costCenterId", extraKey: "payroll_cost_center", oldVal: existing.costCenter?.name || existing.costCenterId, newVal: employee.costCenter?.name || employee.costCenterId },
      { key: "experienceYears", extraKey: "custom_experience_years", oldVal: existing.experienceYears, newVal: employee.experienceYears },
      { key: "jobGradeDate", extraKey: "custom_job_grade_date", oldVal: existing.jobGradeDate, newVal: employee.jobGradeDate },
      { key: "requiredWorkingDays", extraKey: "custom_required_working_days", oldVal: existing.requiredWorkingDays, newVal: employee.requiredWorkingDays },
      { key: "salaryPercent", extraKey: "custom_salary_percent", oldVal: existing.salaryPercent, newVal: employee.salaryPercent },
      { key: "baseSalary", extraKey: "ctc", oldVal: existing.baseSalary, newVal: employee.baseSalary },
      { key: "bankName", extraKey: "bank_name", oldVal: existing.bankName, newVal: employee.bankName },
      { key: "bankAccount", extraKey: "bank_ac_no", oldVal: existing.bankAccount, newVal: employee.bankAccount },
      { key: "bankCode", extraKey: "custom_bank_code", oldVal: existing.bankCode, newVal: employee.bankCode },
      { key: "swiftCode", extraKey: "custom_swift_code", oldVal: existing.swiftCode, newVal: employee.swiftCode },
      { key: "socialInsuranceNo", extraKey: "custom_social_insurance_number", oldVal: existing.socialInsuranceNo, newVal: employee.socialInsuranceNo },
      { key: "insuranceDate", extraKey: "custom_insurance_date", oldVal: existing.insuranceDate, newVal: employee.insuranceDate },
      { key: "healthInsuranceNo", extraKey: "health_insurance_no", oldVal: existing.healthInsuranceNo, newVal: employee.healthInsuranceNo },
      { key: "leaveApprover", extraKey: "leave_approver", oldVal: existing.leaveApprover, newVal: employee.leaveApprover },
    ];

    for (const item of coreComparisons) {
      comparePair(
        item.key,
        item.extraKey || item.key,
        fieldLabels[item.key] || item.key,
        item.oldVal,
        item.newVal
      );
      loggedCoreKeys.add(item.key);
      if (item.extraKey) loggedCoreKeys.add(item.extraKey);
    }

    // Also detect diffs on any extra schema fields (name parts, address, bio, education tables, etc.)
    if (mergedExtra) {
      const allExtraKeys = new Set([...Object.keys(prevExtra), ...Object.keys(mergedExtra)]);
      for (const k of allExtraKeys) {
        if (loggedCoreKeys.has(k) || k === "custom_social_insurance_no" || k === FIELD_AUDIT_META_KEY) continue;
        const oldVal = prevExtra[k];
        const newVal = mergedExtra[k];
        if (Array.isArray(oldVal) || Array.isArray(newVal)) {
          const oldNorm = normalizeVal(oldVal);
          const newNorm = normalizeVal(newVal);
          if (oldNorm !== newNorm) {
            const oldLen = Array.isArray(oldVal) ? oldVal.length : 0;
            const newLen = Array.isArray(newVal) ? newVal.length : 0;
            const label = fieldLabels[k] || k;
            changes.push(`${label}: (تم تحديث الصفوف: ${oldLen} ← ${newLen})`);
            nextFieldAudit[k] = {
              by: actorName,
              role: actorRole,
              at: nowIso,
              oldVal: `${oldLen} صف`,
              newVal: `${newLen} صف`,
              label,
            };
          }
          continue;
        }
        comparePair(k, k, fieldLabels[k] || k, oldVal, newVal);
      }
    }

    if (changes.length > 0) {
      const extraToPersist: Record<string, unknown> = mergedExtra
        ? { ...mergedExtra, [FIELD_AUDIT_META_KEY]: nextFieldAudit }
        : { ...prevExtra, [FIELD_AUDIT_META_KEY]: nextFieldAudit };

      await prisma.employee.update({
        where: { id: employee.id },
        data: { extraFieldsJson: JSON.stringify(extraToPersist) },
      });
      employee.extraFieldsJson = JSON.stringify(extraToPersist);

      await logAudit({
        docType: "Employee",
        docId: employee.id,
        docCode: employee.employeeCode,
        action: "UPDATED",
        session,
        details: changes.join("\n"),
      });
    } else if (mergedExtra && Object.keys(prevFieldAudit).length > 0) {
      const preservedExtra = { ...mergedExtra, [FIELD_AUDIT_META_KEY]: prevFieldAudit };
      await prisma.employee.update({
        where: { id: employee.id },
        data: { extraFieldsJson: JSON.stringify(preservedExtra) },
      });
      employee.extraFieldsJson = JSON.stringify(preservedExtra);
    }

    return NextResponse.json({
      employee: {
        ...employee,
        fieldAudit: nextFieldAudit,
      },
      changedFieldsCount: changes.length,
      changes,
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error && err.message.includes("Unique")
        ? "الرقم القومي مسجل بالفعل لموظف آخر"
        : "تعذر تحديث بيانات الموظف";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
