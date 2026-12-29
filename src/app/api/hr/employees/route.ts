import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export async function GET() {
  const employees = await prisma.employee.findMany({
    include: { department: true, grade: true, shift: true, costCenter: true },
    orderBy: { employeeCode: "asc" },
  });
  return NextResponse.json({ employees });
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();
    const raw: Record<string, unknown> =
      body.formData && typeof body.formData === "object" ? body.formData : body;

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

    // Resolve optional relation IDs (accepts either ID or Name cleanly)
    const resolveRel = async <T extends { id: string }>(
      val: unknown,
      finder: (v: string) => Promise<T | null>
    ): Promise<string | null> => {
      const s = val ? String(val).trim() : "";
      if (!s) return null;
      const found = await finder(s);
      return found ? found.id : null;
    };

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

    const statusMap: Record<string, string> = {
      Active: "ACTIVE",
      نشط: "ACTIVE",
      Inactive: "INACTIVE",
      Suspended: "SUSPENDED",
      Left: "LEFT",
    };
    const empStatus = statusMap[String(body.status || raw.status || "ACTIVE")] || "ACTIVE";

    const empTypeMap: Record<string, string> = {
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
    const employmentType =
      empTypeMap[String(body.employmentType || raw.employment_type || "FULL_TIME")] || "FULL_TIME";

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
        bankCode: body.bankCode || "NBEG",
        swiftCode: body.swiftCode || "NBEGEGCX",
        socialInsuranceNo: String(body.socialInsuranceNo || raw.custom_social_insurance_no || "").trim() || null,
        insuranceDate: String(body.insuranceDate || raw.custom_insurance_date || "").trim() || null,
        leaveApprover: String(body.leaveApprover || raw.leave_approver || "مدير الموارد البشرية"),
        extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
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
    const employee = await prisma.employee.update({
      where: { id: body.id },
      data: {
        status: body.status ?? undefined,
        salaryPercent: body.salaryPercent !== undefined ? Number(body.salaryPercent) : undefined,
        requiredWorkingDays:
          body.requiredWorkingDays !== undefined ? Number(body.requiredWorkingDays) : undefined,
        baseSalary: body.baseSalary !== undefined ? Number(body.baseSalary) : undefined,
        shiftId: body.shiftId !== undefined ? body.shiftId : undefined,
        departmentId: body.departmentId !== undefined ? body.departmentId : undefined,
      },
      include: { department: true, grade: true, shift: true, costCenter: true },
    });
    return NextResponse.json({ employee });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث بيانات الموظف" }, { status: 400 });
  }
}
