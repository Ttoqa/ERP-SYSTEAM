import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, hashPassword } from "@/lib/auth";

export async function GET() {
  try {
    const [settings, users, fiscalYears, counts] = await Promise.all([
      prisma.companySettings.findUnique({ where: { id: "nmu-default" } }),
      prisma.user.findMany({
        select: { id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.fiscalYear.findMany({ orderBy: { name: "desc" } }),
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
          passwordHash,
          isActive: true,
        },
        select: { id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
      });
      return NextResponse.json({ user }, { status: 201 });
    }

    if (body.action === "TOGGLE_USER") {
      const user = await prisma.user.update({
        where: { id: body.id },
        data: { isActive: Boolean(body.isActive) },
        select: { id: true, email: true, fullName: true, role: true, isActive: true },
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
