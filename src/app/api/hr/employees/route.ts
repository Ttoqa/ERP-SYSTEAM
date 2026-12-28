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
    const count = await prisma.employee.count();
    const employeeCode = body.employeeCode || `NMU-EMP-${String(count + 1).padStart(4, "0")}`;

    if (!body.fullName || !body.nationalId || !body.designation) {
      return NextResponse.json(
        { error: "الاسم الكامل والرقم القومي والمسمى الوظيفي حقول إلزامية" },
        { status: 400 }
      );
    }

    const grade = body.gradeId
      ? await prisma.employeeGrade.findUnique({ where: { id: body.gradeId } })
      : null;

    const employee = await prisma.employee.create({
      data: {
        employeeCode,
        fullName: String(body.fullName).trim(),
        englishName: body.englishName ? String(body.englishName).trim() : null,
        nationalId: String(body.nationalId).trim(),
        email: body.email ? String(body.email).trim() : null,
        phone: body.phone ? String(body.phone).trim() : null,
        gender: body.gender || "ذكر",
        joiningDate: body.joiningDate || new Date().toISOString().slice(0, 10),
        status: "ACTIVE",
        employmentType: body.employmentType || "FULL_TIME",
        departmentId: body.departmentId || null,
        designation: String(body.designation).trim(),
        gradeId: body.gradeId || null,
        shiftId: body.shiftId || null,
        costCenterId: body.costCenterId || null,
        experienceYears: Number(body.experienceYears ?? 0),
        jobGradeDate: body.jobGradeDate || body.joiningDate || new Date().toISOString().slice(0, 10),
        requiredWorkingDays: Number(body.requiredWorkingDays ?? 22),
        salaryPercent: Number(body.salaryPercent ?? 100),
        baseSalary: Number(body.baseSalary ?? grade?.baseSalary ?? 9000),
        housingAllowance: Number(body.housingAllowance ?? grade?.housingAllowance ?? 1500),
        transferAllowance: Number(body.transferAllowance ?? grade?.transferAllowance ?? 800),
        jobAllowance: Number(body.jobAllowance ?? 500),
        representationAllow: Number(body.representationAllow ?? 0),
        bankName: body.bankName || "البنك الأهلي المصري — فرع المنصورة الجديدة",
        bankAccount: body.bankAccount || null,
        bankCode: body.bankCode || "NBEG",
        swiftCode: body.swiftCode || "NBEGEGCX",
        socialInsuranceNo: body.socialInsuranceNo || null,
        insuranceDate: body.insuranceDate || null,
        leaveApprover: body.leaveApprover || "مدير الموارد البشرية",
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
    const msg = err instanceof Error && err.message.includes("Unique")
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
