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

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();
    const raw: Record<string, unknown> =
      body.formData && typeof body.formData === "object" ? body.formData : body;
    const employeeId = String(body.employeeId || raw.employee || "").trim();
    const leaveTypeId = String(body.leaveTypeId || raw.leave_type || "").trim();
    const fromDate = String(body.fromDate || raw.from_date || new Date().toISOString().slice(0, 10));
    const toDate = String(body.toDate || raw.to_date || fromDate);
    const reason = String(body.reason || raw.description || "").trim();

    if (!employeeId || !leaveTypeId) {
      return NextResponse.json({ error: "يرجى اختيار الموظف ونوع الإجازة" }, { status: 400 });
    }

    const leaveType = await prisma.leaveType.findFirst({
      where: { OR: [{ id: leaveTypeId }, { name: leaveTypeId }] },
    });
    if (!leaveType) return NextResponse.json({ error: "نوع الإجازة غير صحيح" }, { status: 400 });

    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id: employeeId }, { employeeCode: employeeId }, { fullName: employeeId }] },
    });
    if (!emp) return NextResponse.json({ error: "الموظف غير مسجل في دليل الموظفين" }, { status: 400 });

    const today = new Date().toISOString().slice(0, 10);
    if (fromDate < today && !leaveType.allowBackdated) {
      return NextResponse.json(
        { error: `نوع الإجازة "${leaveType.name}" لا يسمح بالتقديم بأثر رجعي حسب إعدادات الجامعة` },
        { status: 400 }
      );
    }

    const d1 = new Date(fromDate);
    const d2 = new Date(toDate);
    const totalDays = Math.max(1, Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1);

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
    const resolvedApprover =
      explicitApprover && explicitApprover !== DEFAULT_GENERIC_APPROVER
        ? explicitApprover
        : getEffectiveApprover(emp, allEmployees, "leave").label;

    const application = await prisma.leaveApplication.create({
      data: {
        code: generateDocCode("LVA"),
        employeeId: emp.id,
        leaveTypeId: leaveType.id,
        fromDate,
        toDate,
        totalDays,
        status: "OPEN",
        reason: reason || null,
        approverName: resolvedApprover,
      },
      include: { employee: { include: { department: true } }, leaveType: true },
    });

    await logAudit({
      docType: "Leave Application",
      docId: application.id,
      docCode: application.code,
      action: "CREATED",
      session,
      details: `تقديم طلب ${leaveType.name} للموظف «${emp.fullName}» من ${fromDate} إلى ${toDate} (${totalDays} يوم) — المعتمد: ${resolvedApprover}`,
    });

    return NextResponse.json({ application }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر تقديم طلب الإجازة" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الاعتماد" }, { status: 403 });
    }
    const { id, status, actingManagerId } = await req.json();
    const app = await prisma.leaveApplication.findUnique({ where: { id } });
    if (!app) return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });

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

    // Enforce hierarchy when a standard EMPLOYEE account is logged in
    if (session?.role === "EMPLOYEE") {
      const sessionEmp =
        resolveEmployeeByRef(session.email, allEmployees) ||
        resolveEmployeeByRef(session.fullName, allEmployees);
      const isAuthorized =
        sessionEmp &&
        doesRequestBelongToManager({
          employeeId: app.employeeId,
          approverText: app.approverName,
          manager: sessionEmp,
          employees: allEmployees,
        });
      if (!isAuthorized) {
        return NextResponse.json(
          { error: `صلاحية اعتماد هذه الإجازة محصورة في المدير المعتمد (${app.approverName || DEFAULT_GENERIC_APPROVER}) أو إدارة الموارد البشرية` },
          { status: 403 }
        );
      }
    }

    const updated = await prisma.leaveApplication.update({
      where: { id },
      data: {
        status,
        ...(actingManager ? { approverName: `${actingManager.employeeCode} — ${actingManager.fullName}` } : {}),
      },
      include: { employee: { include: { department: true } }, leaveType: true },
    });

    if (status === "APPROVED" && app.status !== "APPROVED") {
      const alloc = await prisma.leaveAllocation.findUnique({
        where: {
          employeeId_leaveTypeId_fiscalYear: {
            employeeId: app.employeeId,
            leaveTypeId: app.leaveTypeId,
            fiscalYear: "2026-2027",
          },
        },
      });
      if (alloc) {
        await prisma.leaveAllocation.update({
          where: { id: alloc.id },
          data: { usedDays: alloc.usedDays + app.totalDays },
        });
      }
      // Mark fromDate as ON_LEAVE in attendance
      await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: app.employeeId, date: app.fromDate } },
        update: { status: "ON_LEAVE" },
        create: {
          employeeId: app.employeeId,
          date: app.fromDate,
          status: "ON_LEAVE",
          workingHours: 0,
        },
      });
    }

    await logAudit({
      docType: "Leave Application",
      docId: updated.id,
      docCode: updated.code,
      action: status === "APPROVED" ? "APPROVED" : status === "REJECTED" ? "REJECTED" : "UPDATED",
      session,
      actorNameOverride: actingManager ? actingManager.fullName : undefined,
      details: `${status === "APPROVED" ? "اعتماد" : status === "REJECTED" ? "رفض" : "تحديث"} طلب ${updated.leaveType.name} للموظف «${updated.employee.fullName}» (${updated.fromDate} ← ${updated.toDate})`,
    });

    return NextResponse.json({ application: updated });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث طلب الإجازة" }, { status: 400 });
  }
}
