import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  extractFieldAuditFromExtra,
  mergeHistoricalAuditLogs,
} from "@/lib/employeeFieldAudit";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || "2026-12";

    const [
      settings,
      departments,
      grades,
      shifts,
      costCenters,
      employees,
      attendances,
      checkins,
      manualEntries,
      leaveTypes,
      leaveAllocations,
      leaveApplications,
      permissions,
      penaltyTypes,
      penalties,
      policies,
      salarySlips,
      employeeUpdateLogs,
    ] = await Promise.all([
      prisma.companySettings.findUnique({ where: { id: "nmu-default" } }),
      prisma.department.findMany({ orderBy: { code: "asc" } }),
      prisma.employeeGrade.findMany({ orderBy: { baseSalary: "desc" } }),
      prisma.shiftType.findMany({ orderBy: { name: "asc" } }),
      prisma.costCenter.findMany({ orderBy: { code: "asc" } }),
      prisma.employee.findMany({
        include: { department: true, grade: true, shift: true, costCenter: true },
        orderBy: { employeeCode: "asc" },
      }),
      prisma.attendance.findMany({
        include: { employee: { include: { department: true } }, shift: true },
        orderBy: [{ date: "desc" }, { employee: { employeeCode: "asc" } }],
        take: 250,
      }),
      prisma.employeeCheckin.findMany({
        include: { employee: true },
        orderBy: { timestamp: "desc" },
        take: 60,
      }),
      prisma.manualAttendanceEntry.findMany({
        include: { employee: { include: { department: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.leaveType.findMany({ orderBy: { name: "asc" } }),
      prisma.leaveAllocation.findMany({
        include: { employee: true, leaveType: true },
      }),
      prisma.leaveApplication.findMany({
        include: { employee: { include: { department: true } }, leaveType: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.employeePermission.findMany({
        include: { employee: { include: { department: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.penaltyType.findMany({ orderBy: { name: "asc" } }),
      prisma.employeePenalty.findMany({
        include: { employee: { include: { department: true } }, penaltyType: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.salaryPolicy.findMany({ orderBy: { name: "asc" } }),
      prisma.salarySlip.findMany({
        where: { month },
        include: { employee: { include: { department: true, grade: true } } },
        orderBy: { code: "asc" },
      }),
      prisma.auditLog.findMany({
        where: { docType: "Employee", action: "UPDATED" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const empLogsById: Record<string, typeof employeeUpdateLogs> = {};
    for (const log of employeeUpdateLogs) {
      if (!empLogsById[log.docId]) empLogsById[log.docId] = [];
      empLogsById[log.docId].push(log);
    }
    const enrichedEmployees = employees.map((emp) => ({
      ...emp,
      fieldAudit: mergeHistoricalAuditLogs(
        extractFieldAuditFromExtra(emp.extraFieldsJson),
        empLogsById[emp.id] || []
      ),
    }));

    // Build daily attendance trend chart data
    const dateMap: Record<string, { date: string; present: number; absent: number; leave: number; late: number }> = {};
    for (const a of attendances) {
      if (!dateMap[a.date]) {
        dateMap[a.date] = { date: a.date, present: 0, absent: 0, leave: 0, late: 0 };
      }
      if (a.status === "PRESENT" || a.status === "WORK_FROM_HOME" || a.status === "HALF_DAY") {
        dateMap[a.date].present += 1;
        if (a.lateMinutes > 0) dateMap[a.date].late += 1;
      } else if (a.status === "ABSENT") {
        dateMap[a.date].absent += 1;
      } else if (a.status === "ON_LEAVE") {
        dateMap[a.date].leave += 1;
      }
    }
    const attendanceTrend = Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));

    return NextResponse.json({
      month,
      settings,
      departments,
      grades,
      shifts,
      costCenters,
      employees: enrichedEmployees,
      attendances,
      checkins,
      manualEntries,
      leaveTypes,
      leaveAllocations,
      leaveApplications,
      permissions,
      penaltyTypes,
      penalties,
      policies,
      salarySlips,
      attendanceTrend,
    });
  } catch (err) {
    console.error("HR overview error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات الموارد البشرية" }, { status: 500 });
  }
}
