import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";

/**
 * Supports all 6 NMU custom Attendance Reports (`attendance_reports` app):
 * - daily: تقرير الحضور اليومي بالتاريخ
 * - late: تقرير التأخر
 * - early_departure: تقرير الانصراف قبل الموعد
 * - absence: تقرير الغياب
 * - no_checkout: تقرير عدم الانصراف
 * - daily_summary: تقرير مجمع يومي
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const reportType = searchParams.get("report") || "daily";
    const fromDate = searchParams.get("fromDate") || "2026-12-01";
    const toDate = searchParams.get("toDate") || "2026-12-31";
    const departmentId = searchParams.get("departmentId") || "";
    const employeeId = searchParams.get("employeeId") || "";

    const where: Record<string, unknown> = {
      date: { gte: fromDate, lte: toDate },
    };
    if (employeeId) where.employeeId = employeeId;
    if (departmentId) where.employee = { departmentId };

    if (reportType === "late") {
      where.lateMinutes = { gt: 0 };
    } else if (reportType === "early_departure") {
      where.earlyExitMinutes = { gt: 0 };
    } else if (reportType === "absence") {
      where.status = "ABSENT";
    } else if (reportType === "no_checkout") {
      where.status = { in: ["PRESENT", "HALF_DAY"] };
      where.checkInTime = { not: null };
      where.checkOutTime = null;
    }

    const records = await prisma.attendance.findMany({
      where,
      include: { employee: { include: { department: true } }, shift: true },
      orderBy: [{ date: "desc" }, { employee: { employeeCode: "asc" } }],
    });

    if (reportType === "daily_summary") {
      const grouped: Record<
        string,
        {
          date: string;
          total: number;
          present: number;
          absent: number;
          onLeave: number;
          late: number;
          earlyExit: number;
          noCheckout: number;
          withPermission: number;
        }
      > = {};
      for (const r of records) {
        if (!grouped[r.date]) {
          grouped[r.date] = {
            date: r.date,
            total: 0,
            present: 0,
            absent: 0,
            onLeave: 0,
            late: 0,
            earlyExit: 0,
            noCheckout: 0,
            withPermission: 0,
          };
        }
        const g = grouped[r.date];
        g.total += 1;
        if (r.status === "PRESENT" || r.status === "WORK_FROM_HOME" || r.status === "HALF_DAY") g.present += 1;
        if (r.status === "ABSENT") g.absent += 1;
        if (r.status === "ON_LEAVE") g.onLeave += 1;
        if (r.lateMinutes > 0) g.late += 1;
        if (r.earlyExitMinutes > 0) g.earlyExit += 1;
        if (r.checkInTime && !r.checkOutTime && r.status === "PRESENT") g.noCheckout += 1;
        if (r.hasPermission) g.withPermission += 1;
      }
      return NextResponse.json({
        reportType,
        summary: Object.values(grouped).sort((a, b) => b.date.localeCompare(a.date)),
        records,
      });
    }

    return NextResponse.json({ reportType, records });
  } catch (err) {
    console.error("Attendance GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل تقرير الحضور" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();

    if (body.kind === "MANUAL_ENTRY") {
      const entry = await prisma.manualAttendanceEntry.create({
        data: {
          code: generateDocCode("MAE"),
          employeeId: body.employeeId,
          month: body.month || "2026-12",
          startDate: body.startDate || `${body.month || "2026-12"}-01`,
          endDate: body.endDate || `${body.month || "2026-12"}-31`,
          requiredWorkingDays: Number(body.requiredWorkingDays ?? 8),
          actualAttendedDays: Number(body.actualAttendedDays ?? 8),
          remarks: body.remarks || null,
        },
        include: { employee: { include: { department: true } } },
      });
      await logAudit({
        docType: "Manual Attendance Entry",
        docId: entry.id,
        docCode: entry.code,
        action: "CREATED",
        session,
        details: `إدخال حضور يدوي للموظف «${entry.employee.fullName}» لشهر ${entry.month} (${entry.actualAttendedDays}/${entry.requiredWorkingDays} يوم)`,
      });
      return NextResponse.json({ entry }, { status: 201 });
    }

    if (body.kind === "CHECKIN") {
      const emp = await prisma.employee.findUnique({
        where: { id: body.employeeId },
        include: { shift: true },
      });
      if (!emp) return NextResponse.json({ error: "الموظف غير موجود" }, { status: 404 });

      const timestamp = body.timestamp || `${new Date().toISOString().slice(0, 10)} 09:05:00`;
      const checkin = await prisma.employeeCheckin.create({
        data: {
          employeeId: emp.id,
          logType: body.logType || "IN",
          timestamp,
          deviceId: body.deviceId || "ZK-MAIN-GATE-01",
          shiftName: emp.shift?.name || null,
        },
        include: { employee: true },
      });

      // Sync to Attendance table automatically
      const date = timestamp.slice(0, 10);
      const time = timestamp.slice(11, 16);
      const existing = await prisma.attendance.findUnique({
        where: { employeeId_date: { employeeId: emp.id, date } },
      });

      const shiftStart = emp.shift?.startTime || "09:00";
      const grace = emp.shift?.lateGraceMinutes ?? 15;
      const toMins = (t: string) => {
        const [h, m] = t.split(":").map(Number);
        return (h || 0) * 60 + (m || 0);
      };
      const lateMins =
        body.logType === "IN" ? Math.max(0, toMins(time) - (toMins(shiftStart) + grace)) : existing?.lateMinutes ?? 0;

      if (existing) {
        await prisma.attendance.update({
          where: { id: existing.id },
          data: {
            checkInTime: body.logType === "IN" ? time : existing.checkInTime,
            checkOutTime: body.logType === "OUT" ? time : existing.checkOutTime,
            lateMinutes: lateMins,
            status: "PRESENT",
          },
        });
      } else {
        await prisma.attendance.create({
          data: {
            employeeId: emp.id,
            date,
            shiftId: emp.shiftId,
            status: "PRESENT",
            checkInTime: body.logType === "IN" ? time : null,
            checkOutTime: body.logType === "OUT" ? time : null,
            lateMinutes: lateMins,
            workingHours: body.logType === "OUT" ? 7 : 0,
          },
        });
      }

      await logAudit({
        docType: "Employee Checkin",
        docId: checkin.id,
        docCode: emp.employeeCode,
        action: "CREATED",
        session,
        details: `تسجيل بصمة (${checkin.logType}) للموظف «${emp.fullName}» في ${timestamp} (${checkin.deviceId})`,
      });

      return NextResponse.json({ checkin }, { status: 201 });
    }

    // Standard Attendance upsert
    const emp = await prisma.employee.findUnique({ where: { id: body.employeeId } });
    if (!emp) return NextResponse.json({ error: "الموظف غير موجود" }, { status: 404 });

    const attendance = await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: body.employeeId, date: body.date } },
      update: {
        status: body.status || "PRESENT",
        checkInTime: body.checkInTime || null,
        checkOutTime: body.checkOutTime || null,
        lateMinutes: Number(body.lateMinutes ?? 0),
        earlyExitMinutes: Number(body.earlyExitMinutes ?? 0),
        workingHours: Number(body.workingHours ?? 7),
        remarks: body.remarks || null,
      },
      create: {
        employeeId: body.employeeId,
        date: body.date,
        shiftId: emp.shiftId,
        status: body.status || "PRESENT",
        checkInTime: body.checkInTime || null,
        checkOutTime: body.checkOutTime || null,
        lateMinutes: Number(body.lateMinutes ?? 0),
        earlyExitMinutes: Number(body.earlyExitMinutes ?? 0),
        workingHours: Number(body.workingHours ?? 7),
        remarks: body.remarks || null,
      },
      include: { employee: { include: { department: true } }, shift: true },
    });

    await logAudit({
      docType: "Attendance",
      docId: attendance.id,
      docCode: emp.employeeCode,
      action: "UPDATED",
      session,
      details: `تسجيل/تحديث حضور الموظف «${emp.fullName}» بتاريخ ${attendance.date} (${attendance.status})`,
    });

    return NextResponse.json({ attendance }, { status: 201 });
  } catch (err) {
    console.error("Attendance POST error:", err);
    return NextResponse.json({ error: "تعذر تسجيل الحضور" }, { status: 400 });
  }
}
