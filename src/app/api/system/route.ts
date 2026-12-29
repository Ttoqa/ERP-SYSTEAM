import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    const [settings, users, fiscalYears, departments, warehouses, recentAudits, counts] = await Promise.all([
      prisma.companySettings.findUnique({ where: { id: "nmu-default" } }),
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          allowedDepartmentIds: true,
          allowedWarehouseIds: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.fiscalYear.findMany({ orderBy: { name: "desc" } }),
      prisma.department.findMany({ orderBy: { code: "asc" } }),
      prisma.warehouse.findMany({ where: { isGroup: false }, orderBy: { code: "asc" } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
      Promise.all([
        prisma.employee.count(),
        prisma.department.count(),
        prisma.shiftType.count(),
        prisma.warehouse.count(),
        prisma.item.count(),
        prisma.supplier.count(),
        prisma.account.count(),
        prisma.costCenter.count(),
        prisma.gLEntry.count(),
        prisma.asset.count(),
      ]),
    ]);

    return NextResponse.json({
      settings,
      users,
      fiscalYears,
      departments,
      warehouses,
      recentAudits,
      schemaStats: {
        employees: counts[0],
        departments: counts[1],
        shifts: counts[2],
        warehouses: counts[3],
        items: counts[4],
        suppliers: counts[5],
        accounts: counts[6],
        costCenters: counts[7],
        glEntries: counts[8],
        assets: counts[9],
      },
    });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل إعدادات النظام" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التعديل" }, { status: 403 });
    }
    const body = await req.json();

    if (body.action === "CREATE_USER") {
      const email = String(body.email || "").trim().toLowerCase();
      const fullName = String(body.fullName || "").trim();
      const password = String(body.password || "NMU@2026");
      if (!email || !fullName) {
        return NextResponse.json({ error: "البريد الإلكتروني والاسم حقول مطلوبة" }, { status: 400 });
      }
      const passwordHash = await hashPassword(password);
      const user = await prisma.user.create({
        data: {
          email,
          fullName,
          role: body.role || "EMPLOYEE",
          allowedDepartmentIds: Array.isArray(body.allowedDepartmentIds)
            ? body.allowedDepartmentIds.join(",")
            : body.allowedDepartmentIds || null,
          allowedWarehouseIds: Array.isArray(body.allowedWarehouseIds)
            ? body.allowedWarehouseIds.join(",")
            : body.allowedWarehouseIds || null,
          passwordHash,
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          allowedDepartmentIds: true,
          allowedWarehouseIds: true,
          isActive: true,
          createdAt: true,
        },
      });
      await logAudit({
        docType: "User",
        docId: user.id,
        docCode: user.email,
        action: "CREATED",
        session,
        details: `إنشاء حساب مستخدم جديد (${user.role})`,
      });
      return NextResponse.json({ user }, { status: 201 });
    }

    if (body.action === "UPDATE_USER_RBAC") {
      const user = await prisma.user.update({
        where: { id: String(body.id) },
        data: {
          role: body.role ?? undefined,
          allowedDepartmentIds: Array.isArray(body.allowedDepartmentIds)
            ? body.allowedDepartmentIds.join(",") || null
            : body.allowedDepartmentIds ?? undefined,
          allowedWarehouseIds: Array.isArray(body.allowedWarehouseIds)
            ? body.allowedWarehouseIds.join(",") || null
            : body.allowedWarehouseIds ?? undefined,
          isActive: body.isActive !== undefined ? Boolean(body.isActive) : undefined,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          allowedDepartmentIds: true,
          allowedWarehouseIds: true,
          isActive: true,
        },
      });
      await logAudit({
        docType: "User",
        docId: user.id,
        docCode: user.email,
        action: "UPDATED",
        session,
        details: `تحديث صلاحيات ونطاق الوصول للدور ${user.role}`,
      });
      return NextResponse.json({ user });
    }

    if (body.action === "TOGGLE_USER") {
      const user = await prisma.user.update({
        where: { id: body.id },
        data: { isActive: Boolean(body.isActive) },
        select: { id: true, email: true, fullName: true, role: true, isActive: true },
      });
      await logAudit({
        docType: "User",
        docId: user.id,
        docCode: user.email,
        action: "UPDATED",
        session,
        details: user.isActive ? "تفعيل الحساب" : "إيقاف الحساب",
      });
      return NextResponse.json({ user });
    }

    if (body.action === "UPDATE_SETTINGS") {
      const settings = await prisma.companySettings.update({
        where: { id: "nmu-default" },
        data: {
          companyName: body.companyName ?? undefined,
          phone: body.phone ?? undefined,
          email: body.email ?? undefined,
          workingHours: body.workingHours ?? undefined,
          etaTaxId: body.etaTaxId ?? undefined,
          etaActivityCode: body.etaActivityCode ?? undefined,
          maxPermissionsPerMonth:
            body.maxPermissionsPerMonth !== undefined ? Number(body.maxPermissionsPerMonth) : undefined,
          permissionSecondApprover: body.permissionSecondApprover ?? undefined,
          maxPenaltyDaysPerMonth:
            body.maxPenaltyDaysPerMonth !== undefined ? Number(body.maxPenaltyDaysPerMonth) : undefined,
          maxPenaltyAmountPerMonth:
            body.maxPenaltyAmountPerMonth !== undefined ? Number(body.maxPenaltyAmountPerMonth) : undefined,
        },
      });
      await logAudit({
        docType: "CompanySettings",
        docId: "nmu-default",
        docCode: "NMU",
        action: "UPDATED",
        session,
        details: "تحديث إعدادات الجامعة والضرائب والسياسات",
      });
      return NextResponse.json({ settings });
    }

    return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
  } catch (err: unknown) {
    const msg =
      err instanceof Error && err.message.includes("Unique")
        ? "البريد الإلكتروني مسجل مسبقاً"
        : "تعذر تنفيذ العملية";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
