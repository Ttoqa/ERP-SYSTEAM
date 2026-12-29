import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function enumerateDates(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  const start = new Date(fromDate);
  const end = new Date(toDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [fromDate];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 62) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return out;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || "2026-12";

    const [
      shiftTypes,
      shiftAssignments,
      shiftSchedules,
      shiftScheduleAssignments,
      shiftRequests,
      attendanceRequests,
      timesheets,
      holidays,
      employees,
      departments,
      grades,
      attendances,
      checkins,
    ] = await Promise.all([
      prisma.shiftType.findMany({ orderBy: { name: "asc" } }),
      prisma.shiftAssignment.findMany({
        include: { employee: { include: { department: true } }, shift: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.shiftSchedule.findMany({
        include: { shift: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.shiftScheduleAssignment.findMany({
        include: { employee: { include: { department: true } }, shiftSchedule: { include: { shift: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.shiftRequest.findMany({
        include: { employee: { include: { department: true } }, shift: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.attendanceRequest.findMany({
        include: { employee: { include: { department: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.timesheet.findMany({
        include: { employee: { include: { department: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.holiday.findMany({ orderBy: { date: "asc" } }),
      prisma.employee.findMany({
        where: { status: "ACTIVE" },
        include: { department: true, grade: true, shift: true },
        orderBy: { employeeCode: "asc" },
      }),
      prisma.department.findMany({ orderBy: { code: "asc" } }),
      prisma.employeeGrade.findMany({ orderBy: { name: "asc" } }),
      prisma.attendance.findMany({
        include: { employee: { include: { department: true } }, shift: true },
        orderBy: [{ date: "desc" }, { employee: { employeeCode: "asc" } }],
        take: 400,
      }),
      prisma.employeeCheckin.findMany({
        include: { employee: { include: { department: true } } },
        orderBy: { timestamp: "desc" },
        take: 150,
      }),
    ]);

    // 1. Attendance Count chart (Present / Absent / On Leave)
    const chartMap: Record<string, { date: string; present: number; absent: number; leave: number }> = {};
    for (const a of attendances) {
      if (!chartMap[a.date]) chartMap[a.date] = { date: a.date, present: 0, absent: 0, leave: 0 };
      if (a.status === "PRESENT" || a.status === "HALF_DAY" || a.status === "WORK_FROM_HOME") chartMap[a.date].present += 1;
      else if (a.status === "ABSENT") chartMap[a.date].absent += 1;
      else if (a.status === "ON_LEAVE") chartMap[a.date].leave += 1;
    }
    const attendanceCountChart = Object.values(chartMap).sort((a, b) => a.date.localeCompare(b.date));

    // 2. Report 1: Monthly Attendance Sheet (ورقة الحضور الشهرية — Employee x Days 1..31)
    const [yr, mo] = month.split("-").map(Number);
    const daysInMonth = new Date(yr || 2026, mo || 12, 0).getDate();
    const holidaySet = new Set(holidays.map((h) => h.date));
    const attByEmpDate = new Map<string, typeof attendances[number]>();
    for (const a of attendances) {
      if (a.date.startsWith(month)) attByEmpDate.set(`${a.employeeId}::${a.date}`, a);
    }

    const monthlySheet = employees.map((emp) => {
      const days: Record<number, string> = {};
      let present = 0;
      let absent = 0;
      let leave = 0;
      let halfDay = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${month}-${String(d).padStart(2, "0")}`;
        const rec = attByEmpDate.get(`${emp.id}::${iso}`);
        if (rec) {
          if (rec.status === "PRESENT") { days[d] = "P"; present++; }
          else if (rec.status === "ABSENT") { days[d] = "A"; absent++; }
          else if (rec.status === "ON_LEAVE") { days[d] = "L"; leave++; }
          else if (rec.status === "HALF_DAY") { days[d] = "HD"; halfDay++; }
          else if (rec.status === "WORK_FROM_HOME") { days[d] = "WFH"; present++; }
        } else if (holidaySet.has(iso)) {
          days[d] = "H";
        } else {
          days[d] = "";
        }
      }
      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.fullName,
        departmentName: emp.department?.name || "—",
        days,
        present,
        absent,
        leave,
        halfDay,
      };
    });

    // 3. Report 2: Shift Attendance
    const shiftAttendanceReport = attendances.map((a) => ({
      id: a.id,
      date: a.date,
      employeeCode: a.employee.employeeCode,
      employeeName: a.employee.fullName,
      departmentName: a.employee.department?.name || "—",
      shiftName: a.shift?.name || "—",
      shiftWindow: a.shift ? `${a.shift.startTime} - ${a.shift.endTime}` : "—",
      checkInTime: a.checkInTime || "—",
      checkOutTime: a.checkOutTime || "—",
      lateMinutes: a.lateMinutes,
      earlyExitMinutes: a.earlyExitMinutes,
      workingHours: a.workingHours,
      status: a.status,
    }));

    // 4. Report 3: Employee Hours Utilization Based On Timesheet
    const utilMap: Record<string, { employeeCode: string; employeeName: string; departmentName: string; totalHours: number; billedHours: number; entries: number }> = {};
    for (const ts of timesheets) {
      if (!utilMap[ts.employeeId]) {
        utilMap[ts.employeeId] = {
          employeeCode: ts.employee.employeeCode,
          employeeName: ts.employee.fullName,
          departmentName: ts.employee.department?.name || "—",
          totalHours: 0,
          billedHours: 0,
          entries: 0,
        };
      }
      utilMap[ts.employeeId].totalHours += ts.hours;
      if (ts.status === "BILLED" || ts.billingAmount > 0) utilMap[ts.employeeId].billedHours += ts.hours;
      utilMap[ts.employeeId].entries += 1;
    }
    const hoursUtilizationReport = Object.values(utilMap).map((u) => ({
      ...u,
      utilizationPct: Math.min(100, Math.round((u.totalHours / 160) * 1000) / 10),
    }));

    // 5. Report 4: Project Profitability
    const projMap: Record<string, { project: string; totalHours: number; billingAmount: number; costingAmount: number; entries: number }> = {};
    for (const ts of timesheets) {
      if (!projMap[ts.project]) {
        projMap[ts.project] = { project: ts.project, totalHours: 0, billingAmount: 0, costingAmount: 0, entries: 0 };
      }
      projMap[ts.project].totalHours += ts.hours;
      projMap[ts.project].billingAmount += ts.billingAmount;
      projMap[ts.project].costingAmount += ts.costingAmount;
      projMap[ts.project].entries += 1;
    }
    const projectProfitabilityReport = Object.values(projMap).map((p) => ({
      ...p,
      grossMargin: Math.round((p.billingAmount - p.costingAmount) * 100) / 100,
      marginPct: p.billingAmount > 0 ? Math.round(((p.billingAmount - p.costingAmount) / p.billingAmount) * 1000) / 10 : 0,
    }));

    // 6. Report 5: Employees working on a holiday
    const holidayDescByDate = new Map(holidays.map((h) => [h.date, h.description]));
    const workingOnHolidayReport = attendances
      .filter((a) => holidayDescByDate.has(a.date) && ["PRESENT", "WORK_FROM_HOME", "HALF_DAY"].includes(a.status))
      .map((a) => ({
        id: a.id,
        date: a.date,
        holidayDescription: holidayDescByDate.get(a.date) || "عطلة رسمية",
        employeeCode: a.employee.employeeCode,
        employeeName: a.employee.fullName,
        departmentName: a.employee.department?.name || "—",
        status: a.status,
        checkInTime: a.checkInTime || "—",
        checkOutTime: a.checkOutTime || "—",
      }));

    return NextResponse.json({
      month,
      daysInMonth,
      shiftTypes,
      shiftAssignments,
      shiftSchedules,
      shiftScheduleAssignments,
      shiftRequests,
      attendanceRequests,
      timesheets,
      holidays,
      employees,
      departments,
      grades,
      attendances,
      checkins,
      attendanceCountChart,
      reports: {
        monthlySheet,
        shiftAttendanceReport,
        hoursUtilizationReport,
        projectProfitabilityReport,
        workingOnHolidayReport,
      },
    });
  } catch (err) {
    console.error("Shift & Attendance GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات الحضور والانصراف" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التعديل" }, { status: 403 });
    }
    const body = await req.json();
    const action = String(body.action || "");

    // 1. Shift Type CRUD
    if (action === "CREATE_SHIFT_TYPE") {
      const shift = await prisma.shiftType.create({
        data: {
          name: String(body.name).trim(),
          startTime: body.startTime || "09:00",
          endTime: body.endTime || "16:00",
          color: body.color || "#931A23",
          holidayList: body.holidayList || "عطلات مصر الرسمية 2026-2027",
          enableAutoAttendance: body.enableAutoAttendance !== false,
          determineCheckinMode: body.determineCheckinMode || "ALTERNATING",
          workingHoursCalcBase: body.workingHoursCalcBase || "FIRST_LAST",
          beginCheckinBeforeMins: Number(body.beginCheckinBeforeMins ?? 60),
          allowCheckoutAfterMins: Number(body.allowCheckoutAfterMins ?? 60),
          halfDayThresholdHours: Number(body.halfDayThresholdHours ?? 4),
          absentThresholdHours: Number(body.absentThresholdHours ?? 2),
          lateGraceMinutes: Number(body.lateGraceMinutes ?? 15),
          earlyExitGraceMinutes: Number(body.earlyExitGraceMinutes ?? 10),
          is24Hour: Boolean(body.is24Hour),
        },
      });
      await logAudit({
        docType: "Shift Type",
        docId: shift.id,
        docCode: shift.name,
        action: "CREATED",
        session,
        details: `إنشاء وردية عمل جديدة «${shift.name}» (${shift.startTime} - ${shift.endTime})`,
      });
      return NextResponse.json({ shift }, { status: 201 });
    }

    // 2. Mark Auto Attendance command (`تسجيل الحضور` on Shift Type & Attendance list!)
    if (action === "PROCESS_AUTO_ATTENDANCE") {
      const shiftId = body.shiftId || null;
      const checkins = await prisma.employeeCheckin.findMany({
        include: { employee: { include: { shift: true } } },
        orderBy: { timestamp: "asc" },
      });

      const grouped = new Map<string, typeof checkins>();
      for (const c of checkins) {
        if (shiftId && c.employee.shiftId !== shiftId) continue;
        const date = c.timestamp.slice(0, 10);
        const key = `${c.employeeId}::${date}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key)!.push(c);
      }

      let processed = 0;
      for (const [, logs] of grouped.entries()) {
        const first = logs[0];
        const last = logs[logs.length - 1];
        const date = first.timestamp.slice(0, 10);
        const inTime = first.timestamp.slice(11, 16) || "09:00";
        const outTime = logs.length > 1 ? last.timestamp.slice(11, 16) : null;
        const shift = first.employee.shift;
        const grace = shift?.lateGraceMinutes ?? 15;
        const earlyGrace = shift?.earlyExitGraceMinutes ?? 10;
        const shiftStart = shift?.startTime || "09:00";
        const shiftEnd = shift?.endTime || "16:00";

        const lateMins = Math.max(0, timeToMinutes(inTime) - (timeToMinutes(shiftStart) + grace));
        const earlyMins = outTime ? Math.max(0, timeToMinutes(shiftEnd) - earlyGrace - timeToMinutes(outTime)) : 0;
        const workingHours = outTime
          ? Math.max(0, Math.round(((timeToMinutes(outTime) - timeToMinutes(inTime)) / 60) * 10) / 10)
          : 0;

        let status = "PRESENT";
        if (outTime && shift) {
          if (workingHours < shift.absentThresholdHours) status = "ABSENT";
          else if (workingHours < shift.halfDayThresholdHours) status = "HALF_DAY";
        }

        await prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: first.employeeId, date } },
          update: {
            shiftId: shift?.id || null,
            checkInTime: inTime,
            checkOutTime: outTime,
            lateMinutes: lateMins,
            earlyExitMinutes: earlyMins,
            workingHours,
            status,
          },
          create: {
            employeeId: first.employeeId,
            date,
            shiftId: shift?.id || null,
            checkInTime: inTime,
            checkOutTime: outTime,
            lateMinutes: lateMins,
            earlyExitMinutes: earlyMins,
            workingHours,
            status,
          },
        });
        processed++;
      }

      const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ");
      if (shiftId) {
        await prisma.shiftType.update({ where: { id: shiftId }, data: { lastSyncOfCheckin: nowStr } });
      } else {
        await prisma.shiftType.updateMany({ data: { lastSyncOfCheckin: nowStr } });
      }

      await logAudit({
        docType: "Attendance",
        docId: shiftId || "ALL",
        docCode: "AUTO-ATT",
        action: "SUBMITTED",
        session,
        details: `معالجة الحضور التلقائي لعدد ${processed} سجل من بصمات الموظفين`,
      });

      return NextResponse.json({ message: `تم معالجة الحضور التلقائي لـ ${processed} سجل بنجاح`, processed });
    }

    // 3. Fetch Shift command on Employee Checkin
    if (action === "FETCH_SHIFT_CHECKINS") {
      const checkins = await prisma.employeeCheckin.findMany({
        include: { employee: { include: { shift: true } } },
      });
      let updated = 0;
      for (const c of checkins) {
        if (!c.shiftName && c.employee.shift?.name) {
          await prisma.employeeCheckin.update({
            where: { id: c.id },
            data: { shiftName: c.employee.shift.name },
          });
          updated++;
        }
      }
      return NextResponse.json({ message: `تم ربط الوردية لـ ${updated} بصمة بنجاح`, updated });
    }

    // 4. Single Shift Assignment (`تخصيص فترة`)
    if (action === "CREATE_SHIFT_ASSIGNMENT") {
      const sa = await prisma.shiftAssignment.create({
        data: {
          code: generateDocCode("HR-SHA"),
          employeeId: body.employeeId,
          shiftId: body.shiftId,
          shiftLocation: body.shiftLocation || null,
          startDate: body.startDate,
          endDate: body.endDate || null,
          status: body.status || "ACTIVE",
        },
        include: { employee: true, shift: true },
      });
      await prisma.employee.update({ where: { id: body.employeeId }, data: { shiftId: body.shiftId } });
      await logAudit({
        docType: "Shift Assignment",
        docId: sa.id,
        docCode: sa.code,
        action: "CREATED",
        session,
        details: `تخصيص الوردية «${sa.shift.name}» للموظف «${sa.employee.fullName}» اعتباراً من ${sa.startDate}`,
      });
      return NextResponse.json({ shiftAssignment: sa }, { status: 201 });
    }

    // 5. Shift Assignment Tool (`تخصيص فتره للموظف` — Bulk Assign Shift / Schedule / Process Requests!)
    if (action === "BULK_ASSIGN_SHIFT") {
      const toolAction = String(body.toolAction || "ASSIGN_SHIFT");
      const employeeIds: string[] = Array.isArray(body.employeeIds) ? body.employeeIds : [];

      if (toolAction === "PROCESS_SHIFT_REQUESTS") {
        const pending = await prisma.shiftRequest.findMany({ where: { status: "DRAFT" } });
        const baseSeq = (Date.now() % 89000) + 1000;
        let count = 0;
        for (const reqItem of pending) {
          await prisma.shiftRequest.update({ where: { id: reqItem.id }, data: { status: "APPROVED" } });
          await prisma.shiftAssignment.create({
            data: {
              code: generateDocCode("HR-SHA", baseSeq + count),
              employeeId: reqItem.employeeId,
              shiftId: reqItem.shiftId,
              startDate: reqItem.fromDate,
              endDate: reqItem.toDate,
              status: "ACTIVE",
            },
          });
          await prisma.employee.update({ where: { id: reqItem.employeeId }, data: { shiftId: reqItem.shiftId } });
          count++;
        }
        await logAudit({
          docType: "Shift Request",
          docId: "BULK",
          docCode: "BULK-SRQ",
          action: "APPROVED",
          session,
          details: `اعتماد ومعالجة ${count} طلب تغيير فترة تلقائياً`,
        });
        return NextResponse.json({ message: `تم اعتماد ومعالجة ${count} طلب تغيير فترة تلقائياً`, count });
      }

      if (employeeIds.length === 0) {
        return NextResponse.json({ error: "يرجى تحديد موظف واحد على الأقل من الجدول" }, { status: 400 });
      }

      if (toolAction === "ASSIGN_SHIFT_SCHEDULE") {
        const baseSeq = (Date.now() % 89000) + 1000;
        let count = 0;
        for (const empId of employeeIds) {
          await prisma.shiftScheduleAssignment.create({
            data: {
              code: generateDocCode("HR-SSA", baseSeq + count),
              employeeId: empId,
              shiftScheduleId: body.shiftScheduleId,
              enabled: true,
              createShiftsAfter: body.startDate || null,
            },
          });
          count++;
        }
        await logAudit({
          docType: "Shift Schedule Assignment",
          docId: "BULK",
          docCode: "BULK-SSA",
          action: "CREATED",
          session,
          details: `تخصيص جدول الفترات لعدد ${count} موظف جماعياً`,
        });
        return NextResponse.json({ message: `تم تخصيص جدول الفترات لـ ${count} موظف بنجاح`, count }, { status: 201 });
      }

      // Default: ASSIGN_SHIFT
      const baseSeq = (Date.now() % 89000) + 1000;
      let count = 0;
      for (const empId of employeeIds) {
        await prisma.shiftAssignment.create({
          data: {
            code: generateDocCode("HR-SHA", baseSeq + count),
            employeeId: empId,
            shiftId: body.shiftId,
            shiftLocation: body.shiftLocation || null,
            startDate: body.startDate,
            endDate: body.endDate || null,
            status: body.status || "ACTIVE",
          },
        });
        await prisma.employee.update({ where: { id: empId }, data: { shiftId: body.shiftId } });
        count++;
      }
      await logAudit({
        docType: "Shift Assignment",
        docId: "BULK",
        docCode: "BULK-SHA",
        action: "CREATED",
        session,
        details: `تخصيص الفترة لعدد ${count} موظف جماعياً اعتباراً من ${body.startDate || ""}`,
      });
      return NextResponse.json({ message: `تم تخصيص الفترة لـ ${count} موظف بنجاح`, count }, { status: 201 });
    }

    // 6. Shift Schedule (`جدول الفترات`) & Assignment (`جدول تخصيص الفترة`)
    if (action === "CREATE_SHIFT_SCHEDULE") {
      const schedule = await prisma.shiftSchedule.create({
        data: {
          name: String(body.name).trim(),
          shiftId: body.shiftId,
          frequency: body.frequency || "EVERY_WEEK",
          repeatOnDays: body.repeatOnDays || "السبت,الأحد,الإثنين,الثلاثاء,الأربعاء,الخميس",
        },
        include: { shift: true },
      });
      await logAudit({
        docType: "Shift Schedule",
        docId: schedule.id,
        docCode: schedule.name,
        action: "CREATED",
        session,
        details: `إنشاء جدول فترات «${schedule.name}» مرتبط بوردية «${schedule.shift.name}»`,
      });
      return NextResponse.json({ schedule }, { status: 201 });
    }

    if (action === "CREATE_SHIFT_SCHEDULE_ASSIGNMENT") {
      const ssa = await prisma.shiftScheduleAssignment.create({
        data: {
          code: generateDocCode("HR-SSA"),
          employeeId: body.employeeId,
          shiftScheduleId: body.shiftScheduleId,
          enabled: body.enabled !== false,
          createShiftsAfter: body.createShiftsAfter || null,
        },
        include: { employee: true, shiftSchedule: true },
      });
      await logAudit({
        docType: "Shift Schedule Assignment",
        docId: ssa.id,
        docCode: ssa.code,
        action: "CREATED",
        session,
        details: `تخصيص جدول الفترات «${ssa.shiftSchedule.name}» للموظف «${ssa.employee.fullName}»`,
      });
      return NextResponse.json({ shiftScheduleAssignment: ssa }, { status: 201 });
    }

    // 7. Shift Request (`طلب التغيير`)
    if (action === "CREATE_SHIFT_REQUEST") {
      const sr = await prisma.shiftRequest.create({
        data: {
          code: generateDocCode("HR-SRQ"),
          employeeId: body.employeeId,
          shiftId: body.shiftId,
          fromDate: body.fromDate,
          toDate: body.toDate,
          approverName: body.approverName || "مدير الإدارة",
          status: "DRAFT",
          reason: body.reason || null,
        },
        include: { employee: true, shift: true },
      });
      await logAudit({
        docType: "Shift Request",
        docId: sr.id,
        docCode: sr.code,
        action: "CREATED",
        session,
        details: `تقديم طلب تغيير وردية للموظف «${sr.employee.fullName}» إلى «${sr.shift.name}» (${sr.fromDate} ← ${sr.toDate})`,
      });
      return NextResponse.json({ shiftRequest: sr }, { status: 201 });
    }

    if (action === "UPDATE_SHIFT_REQUEST") {
      const sr = await prisma.shiftRequest.update({
        where: { id: body.id },
        data: { status: body.status },
      });
      if (body.status === "APPROVED") {
        await prisma.shiftAssignment.create({
          data: {
            code: generateDocCode("HR-SHA"),
            employeeId: sr.employeeId,
            shiftId: sr.shiftId,
            startDate: sr.fromDate,
            endDate: sr.toDate,
            status: "ACTIVE",
          },
        });
        await prisma.employee.update({ where: { id: sr.employeeId }, data: { shiftId: sr.shiftId } });
      }
      await logAudit({
        docType: "Shift Request",
        docId: sr.id,
        docCode: sr.code,
        action: body.status === "APPROVED" ? "APPROVED" : body.status === "REJECTED" ? "REJECTED" : "UPDATED",
        session,
        details: `تحديث حالة طلب تغيير الفترة ${sr.code} إلى ${body.status}`,
      });
      return NextResponse.json({ shiftRequest: sr });
    }

    // 8. Attendance Request (`طلب حضور` with NMU custom `isPaid` / `custom_paid`!)
    if (action === "CREATE_ATTENDANCE_REQUEST") {
      const ar = await prisma.attendanceRequest.create({
        data: {
          code: generateDocCode("HR-ARQ"),
          employeeId: body.employeeId,
          fromDate: body.fromDate,
          toDate: body.toDate,
          halfDay: Boolean(body.halfDay),
          halfDayDate: body.halfDay ? body.halfDayDate || body.fromDate : null,
          reason: body.reason || "ON_DUTY",
          explanation: body.explanation || null,
          isPaid: body.isPaid !== false,
          status: "OPEN",
        },
        include: { employee: true },
      });
      await logAudit({
        docType: "Attendance Request",
        docId: ar.id,
        docCode: ar.code,
        action: "CREATED",
        session,
        details: `تقديم طلب حضور للموظف «${ar.employee.fullName}» (${ar.fromDate} ← ${ar.toDate})`,
      });
      return NextResponse.json({ attendanceRequest: ar }, { status: 201 });
    }

    if (action === "UPDATE_ATTENDANCE_REQUEST") {
      const ar = await prisma.attendanceRequest.update({
        where: { id: body.id },
        data: { status: body.status },
      });
      if (body.status === "APPROVED") {
        const dates = enumerateDates(ar.fromDate, ar.toDate);
        const targetStatus = ar.reason === "WORK_FROM_HOME" ? "WORK_FROM_HOME" : "PRESENT";
        for (const dt of dates) {
          const isHalf = ar.halfDay && ar.halfDayDate === dt;
          await prisma.attendance.upsert({
            where: { employeeId_date: { employeeId: ar.employeeId, date: dt } },
            update: { status: isHalf ? "HALF_DAY" : targetStatus, remarks: `طلب حضور معتمد (${ar.code})` },
            create: {
              employeeId: ar.employeeId,
              date: dt,
              status: isHalf ? "HALF_DAY" : targetStatus,
              workingHours: isHalf ? 3.5 : 7,
              remarks: `طلب حضور معتمد (${ar.code})`,
            },
          });
        }
      }
      await logAudit({
        docType: "Attendance Request",
        docId: ar.id,
        docCode: ar.code,
        action: body.status === "APPROVED" ? "APPROVED" : body.status === "REJECTED" ? "REJECTED" : "UPDATED",
        session,
        details: `تحديث حالة طلب الحضور ${ar.code} إلى ${body.status}`,
      });
      return NextResponse.json({ attendanceRequest: ar });
    }

    // 9. Employee Attendance Tool (`أداة الحضور للموظفين` — Bulk Mark Attendance!)
    if (action === "BULK_MARK_ATTENDANCE") {
      const employeeIds: string[] = Array.isArray(body.employeeIds) ? body.employeeIds : [];
      const date = String(body.date || new Date().toISOString().slice(0, 10));
      const status = String(body.status || "PRESENT");
      const shiftId = body.shiftId || null;
      const lateEntry = Boolean(body.lateEntry);
      const earlyExit = Boolean(body.earlyExit);

      if (employeeIds.length === 0) {
        return NextResponse.json({ error: "يرجى تحديد موظف واحد على الأقل" }, { status: 400 });
      }

      for (const empId of employeeIds) {
        await prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: empId, date } },
          update: {
            status,
            shiftId: shiftId || undefined,
            lateMinutes: lateEntry ? 30 : 0,
            earlyExitMinutes: earlyExit ? 30 : 0,
            workingHours: status === "PRESENT" || status === "WORK_FROM_HOME" ? 7 : status === "HALF_DAY" ? 3.5 : 0,
          },
          create: {
            employeeId: empId,
            date,
            shiftId,
            status,
            checkInTime: status === "PRESENT" ? (lateEntry ? "09:30" : "09:00") : null,
            checkOutTime: status === "PRESENT" ? (earlyExit ? "15:30" : "16:00") : null,
            lateMinutes: lateEntry ? 30 : 0,
            earlyExitMinutes: earlyExit ? 30 : 0,
            workingHours: status === "PRESENT" || status === "WORK_FROM_HOME" ? 7 : status === "HALF_DAY" ? 3.5 : 0,
          },
        });
      }

      await logAudit({
        docType: "Attendance",
        docId: `BULK-${date}`,
        docCode: date,
        action: "SUBMITTED",
        session,
        details: `تسجيل حضور جماعي (${status}) لعدد ${employeeIds.length} موظف بتاريخ ${date}`,
      });

      return NextResponse.json({ message: `تم تسجيل الحضور (${status}) لـ ${employeeIds.length} موظف بتاريخ ${date}`, count: employeeIds.length }, { status: 201 });
    }

    // 10. Timesheet (`ساعات العمل`)
    if (action === "CREATE_TIMESHEET") {
      const hours = Math.max(0.5, Number(body.hours || 7));
      const hourlyRate = Number(body.hourlyRate || 150);
      const billingAmount = Math.round(hours * hourlyRate * 100) / 100;
      const costingAmount = Math.round(hours * (Number(body.costRate || hourlyRate * 0.65)) * 100) / 100;

      const ts = await prisma.timesheet.create({
        data: {
          code: generateDocCode("TS"),
          employeeId: body.employeeId,
          project: body.project || "أعمال إدارية وأكاديمية",
          activityType: body.activityType || "تنفيذ مهام",
          date: body.date || new Date().toISOString().slice(0, 10),
          fromTime: body.fromTime || "09:00",
          toTime: body.toTime || "16:00",
          hours,
          hourlyRate,
          billingAmount,
          costingAmount,
          status: body.status || "SUBMITTED",
          remarks: body.remarks || null,
        },
        include: { employee: true },
      });
      await logAudit({
        docType: "Timesheet",
        docId: ts.id,
        docCode: ts.code,
        action: "CREATED",
        session,
        details: `تسجيل ${hours} ساعة عمل للموظف «${ts.employee.fullName}» على مشروع «${ts.project}» بتاريخ ${ts.date}`,
      });
      return NextResponse.json({ timesheet: ts }, { status: 201 });
    }

    // 11. Add Holiday (`قائمة العطلات`)
    if (action === "CREATE_HOLIDAY") {
      const holiday = await prisma.holiday.upsert({
        where: { date: body.date },
        update: { description: body.description },
        create: { date: body.date, description: body.description, fiscalYear: "2026-2027" },
      });
      await logAudit({
        docType: "Holiday List",
        docId: holiday.id,
        docCode: holiday.date,
        action: "CREATED",
        session,
        details: `إضافة/تحديث عطلة رسمية: ${holiday.description} (${holiday.date})`,
      });
      return NextResponse.json({ holiday }, { status: 201 });
    }

    return NextResponse.json({ error: "أمر غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Shift & Attendance POST error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ الأمر المطلوب" }, { status: 400 });
  }
}
