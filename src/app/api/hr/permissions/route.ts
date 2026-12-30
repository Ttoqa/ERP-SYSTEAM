import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import {
  DEFAULT_GENERIC_APPROVER,
  doesRequestBelongToManager,
  getEffectiveApprover,
  resolveEmployeeByRef,
} from "@/lib/employeeHierarchy";

export async function GET() {
  const permissions = await prisma.employeePermission.findMany({
    include: { employee: { include: { department: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ permissions });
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
    const empInput = String(body.employeeId || raw.employee || "").trim();
    const permissionDate = String(body.permissionDate || raw.permission_date || raw.date || new Date().toISOString().slice(0, 10));
    const fromTime = String(body.fromTime || raw.from_time || "09:00").slice(0, 5);
    const toTime = String(body.toTime || raw.to_time || "11:00").slice(0, 5);
    const reason = String(body.reason || raw.reason || raw.notes || "").trim();
    const rawType = String(body.permissionType || raw.permission_type || "MORNING");
    const permissionType =
      rawType.includes("Evening") || rawType.includes("مسائ") || rawType === "EVENING"
        ? "EVENING"
        : "MORNING";

    if (!empInput || !permissionDate) {
      return NextResponse.json({ error: "يرجى اختيار الموظف وتاريخ الإذن" }, { status: 400 });
    }

    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id: empInput }, { employeeCode: empInput }, { fullName: empInput }] },
    });
    if (!emp) {
      return NextResponse.json({ error: "الموظف غير مسجل في دليل الموظفين" }, { status: 400 });
    }
    const employeeId = emp.id;

    const settings = await prisma.companySettings.findUnique({ where: { id: "nmu-default" } });
    const month = String(permissionDate).slice(0, 7);
    const usedThisMonth = await prisma.employeePermission.count({
      where: { employeeId, month, status: { in: ["APPROVED", "WAITING_SECOND_APPROVAL"] } },
    });
    const maxPerMonth = settings?.maxPermissionsPerMonth ?? 2;
    const balanceBefore = Math.max(0, maxPerMonth - usedThisMonth);

    const toMins = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const durationMinutes = Math.max(15, toMins(toTime) - toMins(fromTime));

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
    const explicitApprover = String(raw.leave_approver || "").trim();
    const resolvedFirstApprover =
      explicitApprover && explicitApprover !== DEFAULT_GENERIC_APPROVER
        ? explicitApprover
        : getEffectiveApprover(emp, allEmployees, "permission").label;
    const explicitSecondApprover = String(raw.second_approver || "").trim();

    const permission = await prisma.employeePermission.create({
      data: {
        code: generateDocCode("PRM"),
        employeeId,
        permissionType: permissionType || "MORNING",
        permissionDate,
        fromTime,
        toTime,
        durationMinutes,
        month,
        balanceBefore,
        status: "DRAFT",
        firstApprover: resolvedFirstApprover,
        secondApprover: explicitSecondApprover || settings?.permissionSecondApprover || "أمين عام الجامعة",
        reason: reason || null,
      },
      include: { employee: { include: { department: true } } },
    });

    await logAudit({
      docType: "Employee Permission",
      docId: permission.id,
      docCode: permission.code,
      action: "CREATED",
      session,
      details: `تسجيل إذن ${permission.permissionType === "MORNING" ? "صباحي" : "مسائي"} للموظف «${emp.fullName}» بتاريخ ${permissionDate} (${fromTime} - ${toTime}) — المعتمد الأول: ${resolvedFirstApprover}`,
    });

    return NextResponse.json({ permission }, { status: 201 });
  } catch (err) {
    console.error("Permission POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء إذن الحضور والانصراف" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الاعتماد" }, { status: 403 });
    }
    const body = await req.json();
    const { id, action, actingManagerId } = body; // action: SUBMIT_FIRST | APPROVE_SECOND | REJECT

    const perm = await prisma.employeePermission.findUnique({ where: { id } });
    if (!perm) return NextResponse.json({ error: "الإذن غير موجود" }, { status: 404 });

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
    const actingManager = actingManagerId
      ? allEmployees.find((e) => e.id === String(actingManagerId)) || null
      : null;

    if (session?.role === "EMPLOYEE") {
      const sessionEmp =
        resolveEmployeeByRef(session.email, allEmployees) ||
        resolveEmployeeByRef(session.fullName, allEmployees);
      const isAuthorized =
        sessionEmp &&
        doesRequestBelongToManager({
          employeeId: perm.employeeId,
          approverText: perm.firstApprover,
          manager: sessionEmp,
          employees: allEmployees,
        });
      if (!isAuthorized) {
        return NextResponse.json(
          { error: `صلاحية اعتماد هذا الإذن محصورة في المدير المعتمد (${perm.firstApprover || DEFAULT_GENERIC_APPROVER}) أو إدارة الموارد البشرية` },
          { status: 403 }
        );
      }
    }

    let nextStatus = perm.status;
    if (action === "SUBMIT_FIRST") nextStatus = "WAITING_SECOND_APPROVAL";
    else if (action === "APPROVE_SECOND") nextStatus = "APPROVED";
    else if (action === "REJECT") nextStatus = "REJECTED";

    const updated = await prisma.employeePermission.update({
      where: { id },
      data: { status: nextStatus },
      include: { employee: { include: { department: true } } },
    });

    // When fully APPROVED, automatically mark Attendance record just like NMU `employee_permission` app!
    if (nextStatus === "APPROVED") {
      await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: perm.employeeId, date: perm.permissionDate } },
        update: {
          hasPermission: true,
          permissionCode: perm.code,
          lateMinutes: perm.permissionType === "MORNING" ? 0 : undefined,
          earlyExitMinutes: perm.permissionType === "EVENING" ? 0 : undefined,
        },
        create: {
          employeeId: perm.employeeId,
          date: perm.permissionDate,
          status: "PRESENT",
          checkInTime: perm.permissionType === "MORNING" ? perm.toTime : "09:00",
          checkOutTime: perm.permissionType === "EVENING" ? perm.fromTime : "16:00",
          workingHours: 5.5,
          hasPermission: true,
          permissionCode: perm.code,
        },
      });
    }

    await logAudit({
      docType: "Employee Permission",
      docId: updated.id,
      docCode: updated.code,
      action:
        nextStatus === "APPROVED"
          ? "APPROVED"
          : nextStatus === "REJECTED"
            ? "REJECTED"
            : "SUBMITTED",
      session,
      actorNameOverride: actingManager ? actingManager.fullName : undefined,
      details:
        nextStatus === "APPROVED"
          ? `اعتماد نهائي لإذن الموظف «${updated.employee.fullName}» (${updated.permissionDate}) وربطه بسجل الحضور`
          : nextStatus === "REJECTED"
            ? `رفض إذن الموظف «${updated.employee.fullName}» (${updated.permissionDate})`
            : `اعتماد أول لإذن الموظف «${updated.employee.fullName}» وإرساله للمعتمد الثاني`,
    });

    return NextResponse.json({ permission: updated });
  } catch (err) {
    console.error("Permission PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث حالة الإذن" }, { status: 400 });
  }
}
