import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

/**
 * Exact `Upload Attendance` (`رفع الحضور`) tool from erp.nmu.edu.eg:
 * - GET: Downloads attendance Excel template for [fromDate..toDate] (`الحصول على نموذج`)
 * - POST: Uploads filled Excel/CSV attendance sheet and marks Attendance records
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const fromDate = searchParams.get("fromDate") || new Date().toISOString().slice(0, 10);
    const toDate = searchParams.get("toDate") || fromDate;

    const employees = await prisma.employee.findMany({
      where: { status: "ACTIVE" },
      include: { shift: true },
      orderBy: { employeeCode: "asc" },
    });

    const rows: Array<Record<string, string | number>> = [];
    const start = new Date(fromDate);
    const end = new Date(toDate);
    const cur = new Date(start);
    let dayGuard = 0;

    while (cur <= end && dayGuard < 31) {
      const dt = cur.toISOString().slice(0, 10);
      if (employees.length === 0) {
        rows.push({
          "Attendance Date": dt,
          Employee: "NMU-EMP-0001",
          "Employee Name": "اسم الموظف",
          Status: "Present",
          Shift: "حضور من 9 ل 4",
          "Late Entry": 0,
          "Early Exit": 0,
        });
      } else {
        for (const emp of employees) {
          rows.push({
            "Attendance Date": dt,
            Employee: emp.employeeCode,
            "Employee Name": emp.fullName,
            Status: "Present",
            Shift: emp.shift?.name || "",
            "Late Entry": 0,
            "Early Exit": 0,
          });
        }
      }
      cur.setDate(cur.getDate() + 1);
      dayGuard++;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Attendance");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="nmu_upload_attendance_${fromDate}_to_${toDate}.xlsx"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "تعذر توليد نموذج رفع الحضور" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الرفع" }, { status: 403 });
    }
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "يرجى اختيار ملف سجل الحضور" }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });

    const [employees, shifts] = await Promise.all([
      prisma.employee.findMany(),
      prisma.shiftType.findMany(),
    ]);
    const empByCode = new Map(employees.map((e) => [e.employeeCode.trim(), e.id]));
    const empByName = new Map(employees.map((e) => [e.fullName.trim(), e.id]));
    const shiftByName = new Map(shifts.map((s) => [s.name.trim(), s.id]));

    let imported = 0;
    let skipped = 0;

    for (const r of rows) {
      const empCode = String(r["Employee"] || r["employee"] || r["كود الموظف"] || "").trim();
      const empName = String(r["Employee Name"] || r["employee_name"] || r["اسم الموظف"] || "").trim();
      const empId = empByCode.get(empCode) || empByName.get(empName);
      const rawDate = r["Attendance Date"] || r["attendance_date"] || r["التاريخ"] || "";
      const dateStr = rawDate instanceof Date ? rawDate.toISOString().slice(0, 10) : String(rawDate).trim().slice(0, 10);

      if (!empId || !dateStr) {
        skipped++;
        continue;
      }

      const stRaw = String(r["Status"] || r["status"] || r["الحالة"] || "Present").toUpperCase();
      const status = stRaw.includes("ABSENT") || stRaw.includes("غائب")
        ? "ABSENT"
        : stRaw.includes("LEAVE") || stRaw.includes("إجازة")
          ? "ON_LEAVE"
          : stRaw.includes("HALF") || stRaw.includes("نصف")
            ? "HALF_DAY"
            : stRaw.includes("HOME") || stRaw.includes("منزل")
              ? "WORK_FROM_HOME"
              : "PRESENT";
      const shiftName = String(r["Shift"] || r["shift"] || r["الفترة"] || "").trim();
      const lateEntry = Number(r["Late Entry"] || r["تأخر الدخول"] || 0) > 0;
      const earlyExit = Number(r["Early Exit"] || r["الخروج المبكر"] || 0) > 0;

      await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: empId, date: dateStr } },
        update: {
          status,
          shiftId: shiftByName.get(shiftName) || undefined,
          lateMinutes: lateEntry ? 20 : 0,
          earlyExitMinutes: earlyExit ? 20 : 0,
        },
        create: {
          employeeId: empId,
          date: dateStr,
          shiftId: shiftByName.get(shiftName) || null,
          status,
          lateMinutes: lateEntry ? 20 : 0,
          earlyExitMinutes: earlyExit ? 20 : 0,
          workingHours: status === "PRESENT" || status === "WORK_FROM_HOME" ? 7 : status === "HALF_DAY" ? 3.5 : 0,
        },
      });
      imported++;
    }

    await logAudit({
      docType: "Upload Attendance",
      docId: `UPLOAD-${Date.now()}`,
      docCode: file.name,
      action: "SUBMITTED",
      session,
      details: `رفع ملف حضور «${file.name}»: تم استيراد ${imported} سجل (${skipped} متخطّى)`,
    });

    return NextResponse.json({
      message: `تم رفع ومعالجة ${imported} سجل حضور بنجاح (${skipped} متخطّى)`,
      imported,
      skipped,
    });
  } catch (err) {
    console.error("Upload attendance error:", err);
    return NextResponse.json({ error: "تعذر قراءة ملف رفع الحضور" }, { status: 400 });
  }
}
