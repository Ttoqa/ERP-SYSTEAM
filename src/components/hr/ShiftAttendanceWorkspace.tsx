"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  Fingerprint,
  CalendarDays,
  FileBarChart2,
  Plus,
  Printer,
  CheckCircle2,
  XCircle,
  Upload,
  Download,
  RefreshCw,
  Users,
  ArrowRight,
  Wrench,
  LayoutGrid,
  Timer,
  FileSpreadsheet,
  Play,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import * as XLSX from "xlsx";
import {
  KpiCard,
  SectionHeader,
  StatusBadge,
  FieldLabel,
  InlineTabPanel,
  PrintHeader,
} from "@/components/UiPrimitives";
import { ATTENDANCE_STATUS_LABELS, formatEGP } from "@/lib/format";
import { ScopedTabLogs } from "@/components/ScopedTabLogs";

type SubView =
  | "home"
  | "dashboard"
  | "roster"
  | "shift-type"
  | "shift-assignment"
  | "shift-schedule"
  | "shift-schedule-assignment"
  | "shift-request"
  | "shift-assignment-tool"
  | "attendance"
  | "attendance-request"
  | "employee-checkin"
  | "employee-attendance-tool"
  | "upload-attendance"
  | "timesheet"
  | "report-monthly"
  | "report-shift-attendance"
  | "report-hours-utilization"
  | "report-project-profitability"
  | "report-holiday-work";

const SUBVIEW_LABELS: Record<SubView, string> = {
  home: "الرئيسية — الحضور والانصراف",
  dashboard: "لوحة المعلومات",
  roster: "Roster",
  "shift-type": "نوع الفترة",
  "shift-assignment": "تخصيص فترة",
  "shift-schedule": "جدول الفترات",
  "shift-schedule-assignment": "جدول تخصيص الفترة",
  "shift-request": "طلب التغيير",
  "shift-assignment-tool": "تخصيص فتره للموظف",
  attendance: "الحضور",
  "attendance-request": "طلب حضور",
  "employee-checkin": "فحص الموظف",
  "employee-attendance-tool": "أداة الحضور للموظفين",
  "upload-attendance": "رفع الحضور",
  timesheet: "ساعات العمل",
  "report-monthly": "ورقة الحضور الشهرية",
  "report-shift-attendance": "Shift Attendance",
  "report-hours-utilization": "استخدام ساعات الموظف",
  "report-project-profitability": "ربحية المشروع",
  "report-holiday-work": "الموظفون يعملون في يوم العطلة",
};

const SUBVIEW_LOG_CONFIG: Partial<Record<SubView, { docTypes: string | string[]; title: string }>> = {
  "shift-type": { docTypes: "Shift Type", title: "سجل تعديلات أنواع الفترات (Logs)" },
  "shift-assignment": { docTypes: "Shift Assignment", title: "سجل تخصيص الفترات (Logs)" },
  "shift-schedule": { docTypes: "Shift Schedule", title: "سجل جداول الفترات (Logs)" },
  "shift-schedule-assignment": { docTypes: "Shift Schedule Assignment", title: "سجل جدول تخصيص الفترة (Logs)" },
  "shift-request": { docTypes: "Shift Request", title: "سجل طلبات تغيير الفترة (Logs)" },
  "shift-assignment-tool": {
    docTypes: ["Shift Assignment", "Shift Schedule Assignment", "Shift Request"],
    title: "سجل أداة تخصيص الفترات (Logs)",
  },
  attendance: { docTypes: "Attendance", title: "سجل حركات وتعديلات الحضور (Logs)" },
  "attendance-request": { docTypes: "Attendance Request", title: "سجل طلبات الحضور (Logs)" },
  "employee-checkin": { docTypes: "Employee Checkin", title: "سجل بصمات الموظفين (Logs)" },
  "employee-attendance-tool": { docTypes: "Attendance", title: "سجل التسجيل الجماعي للحضور (Logs)" },
  "upload-attendance": { docTypes: "Upload Attendance", title: "سجل رفع ملفات الحضور (Logs)" },
  timesheet: { docTypes: "Timesheet", title: "سجل ساعات العمل (Logs)" },
  "report-holiday-work": { docTypes: "Holiday List", title: "سجل تعديلات العطلات الرسمية (Logs)" },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function ShiftAttendanceWorkspace({
  onNotify,
}: {
  onNotify: (msg: string, tone?: "navy" | "success" | "danger") => void;
}) {
  const [view, setViewRaw] = useState<SubView>("home");
  const [openSubTabs, setOpenSubTabs] = useState<SubView[]>([]);
  const setView = useCallback((v: SubView) => {
    setViewRaw(v);
    if (v !== "home") {
      setOpenSubTabs((prev) => (prev.includes(v) ? prev : [...prev, v]));
    }
  }, []);
  const closeSubTab = useCallback(
    (v: SubView) => {
      setOpenSubTabs((prev) => {
        const next = prev.filter((t) => t !== v);
        if (view === v) setViewRaw(next.length ? next[next.length - 1] : "home");
        return next;
      });
    },
    [view]
  );
  const [month, setMonth] = useState("2026-12");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [logRefreshKey, setLogRefreshKey] = useState(0);

  // Modals
  const [shiftTypeModal, setShiftTypeModal] = useState(false);
  const [shiftAssignModal, setShiftAssignModal] = useState(false);
  const [scheduleModal, setScheduleModal] = useState(false);
  const [scheduleAssignModal, setScheduleAssignModal] = useState(false);
  const [shiftReqModal, setShiftReqModal] = useState(false);
  const [attModal, setAttModal] = useState(false);
  const [attReqModal, setAttReqModal] = useState(false);
  const [checkinModal, setCheckinModal] = useState(false);
  const [timesheetModal, setTimesheetModal] = useState(false);
  const [holidayModal, setHolidayModal] = useState(false);

  // Filters & Tool States
  const [attStatusFilter, setAttStatusFilter] = useState("");
  const [rosterWeekStart, setRosterWeekStart] = useState("2026-12-26");

  // Shift Assignment Tool (`تخصيص فتره للموظف`)
  const [toolAction, setToolAction] = useState<"ASSIGN_SHIFT" | "ASSIGN_SHIFT_SCHEDULE" | "PROCESS_SHIFT_REQUESTS">("ASSIGN_SHIFT");
  const [toolShiftId, setToolShiftId] = useState("");
  const [toolScheduleId, setToolScheduleId] = useState("");
  const [toolLocation, setToolLocation] = useState("المبنى الجامعي الرئيسي");
  const [toolStatus, setToolStatus] = useState("ACTIVE");
  const [toolStartDate, setToolStartDate] = useState("2026-12-28");
  const [toolEndDate, setToolEndDate] = useState("");
  const [toolDeptFilter, setToolDeptFilter] = useState("");
  const [toolGradeFilter, setToolGradeFilter] = useState("");
  const [toolEmpTypeFilter, setToolEmpTypeFilter] = useState("");
  const [toolSelectedEmps, setToolSelectedEmps] = useState<string[]>([]);

  // Employee Attendance Tool (`أداة الحضور للموظفين`)
  const [bulkDate, setBulkDate] = useState("2026-12-28");
  const [bulkShiftId, setBulkShiftId] = useState("");
  const [bulkLate, setBulkLate] = useState(false);
  const [bulkEarly, setBulkEarly] = useState(false);
  const [bulkDeptFilter, setBulkDeptFilter] = useState("");
  const [bulkGradeFilter, setBulkGradeFilter] = useState("");
  const [bulkEmpTypeFilter, setBulkEmpTypeFilter] = useState("");
  const [bulkSelectedEmps, setBulkSelectedEmps] = useState<string[]>([]);

  // Upload Attendance (`رفع الحضور`)
  const [upFrom, setUpFrom] = useState("2026-12-20");
  const [upTo, setUpTo] = useState("2026-12-28");
  const [upFile, setUpFile] = useState<File | null>(null);

  // Form states
  const [shiftForm, setShiftForm] = useState({
    name: "",
    startTime: "09:00",
    endTime: "16:00",
    color: "#931A23",
    enableAutoAttendance: true,
    determineCheckinMode: "ALTERNATING",
    workingHoursCalcBase: "FIRST_LAST",
    beginCheckinBeforeMins: "60",
    allowCheckoutAfterMins: "60",
    halfDayThresholdHours: "4",
    absentThresholdHours: "2",
    lateGraceMinutes: "15",
    earlyExitGraceMinutes: "10",
    is24Hour: false,
  });

  const [assignForm, setAssignForm] = useState({
    employeeId: "",
    shiftId: "",
    shiftLocation: "المبنى الجامعي",
    startDate: "2026-12-28",
    endDate: "",
    status: "ACTIVE",
  });

  const [scheduleForm, setScheduleForm] = useState({
    name: "",
    shiftId: "",
    frequency: "EVERY_WEEK",
    repeatOnDays: "السبت,الأحد,الإثنين,الثلاثاء,الأربعاء,الخميس",
  });

  const [schedAssignForm, setSchedAssignForm] = useState({
    employeeId: "",
    shiftScheduleId: "",
    createShiftsAfter: "2026-12-28",
  });

  const [shiftReqForm, setShiftReqForm] = useState({
    employeeId: "",
    shiftId: "",
    fromDate: "2026-12-28",
    toDate: "2026-12-31",
    reason: "",
  });

  const [singleAttForm, setSingleAttForm] = useState({
    employeeId: "",
    date: "2026-12-28",
    status: "PRESENT",
    checkInTime: "09:00",
    checkOutTime: "16:00",
    lateMinutes: "0",
    earlyExitMinutes: "0",
    workingHours: "7",
    remarks: "",
  });

  const [attReqForm, setAttReqForm] = useState({
    employeeId: "",
    fromDate: "2026-12-28",
    toDate: "2026-12-28",
    halfDay: false,
    reason: "ON_DUTY",
    explanation: "",
    isPaid: true,
  });

  const [checkinForm, setCheckinForm] = useState({
    employeeId: "",
    logType: "IN",
    timestamp: "2026-12-28 08:55:00",
    deviceId: "ZK-MAIN-GATE-01",
  });

  const [tsForm, setTsForm] = useState({
    employeeId: "",
    project: "تطوير منظومة التحول الرقمي",
    activityType: "عمل إداري / تقني",
    date: "2026-12-28",
    fromTime: "09:00",
    toTime: "16:00",
    hours: "7",
    hourlyRate: "150",
    remarks: "",
  });

  const [holidayForm, setHolidayForm] = useState({
    date: "2027-01-07",
    description: "",
  });

  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hr/shift-attendance?month=${encodeURIComponent(month)}`);
      const json = await res.json();
      setData(json);
      if (json.shiftTypes?.length) setToolShiftId((prev) => prev || json.shiftTypes[0].id);
      if (json.shiftSchedules?.length) setToolScheduleId((prev) => prev || json.shiftSchedules[0].id);
    } catch {
      onNotifyRef.current("تعذر تحميل بيانات الحضور والانصراف", "danger");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runCmd(payload: Record<string, unknown>, successMsg?: string, onSuccess?: () => void) {
    setBusy(true);
    try {
      const res = await fetch("/api/hr/shift-attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const out = await res.json();
      if (!res.ok) {
        onNotify(out.error || "تعذر تنفيذ الأمر", "danger");
        return;
      }
      onNotify(successMsg || out.message || "تم تنفيذ الأمر بنجاح", "success");
      onSuccess?.();
      setLogRefreshKey((k) => k + 1);
      loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSingleAttendance(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(singleAttForm),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) return onNotify(out.error || "خطأ", "danger");
    setAttModal(false);
    onNotify("تم تسجيل سجل الحضور بنجاح", "success");
    setLogRefreshKey((k) => k + 1);
    loadData();
  }

  async function handleAddCheckin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "CHECKIN", ...checkinForm }),
    });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) return onNotify(out.error || "خطأ", "danger");
    setCheckinModal(false);
    onNotify("تم تسجيل بصمة الموظف وتحديث الحضور", "success");
    setLogRefreshKey((k) => k + 1);
    loadData();
  }

  async function handleUploadAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!upFile) return onNotify("يرجى اختيار ملف Excel/CSV أولاً", "danger");
    setBusy(true);
    const fd = new FormData();
    fd.append("file", upFile);
    const res = await fetch("/api/hr/upload-attendance", { method: "POST", body: fd });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) return onNotify(out.error || "فشل الرفع", "danger");
    setUpFile(null);
    onNotify(out.message, "success");
    setLogRefreshKey((k) => k + 1);
    loadData();
  }

  const pendingShiftRequests = useMemo(
    () => (data?.shiftRequests || []).filter((r: any) => r.status === "DRAFT").length,
    [data]
  );

  const filteredToolEmps = useMemo(() => {
    return (data?.employees || []).filter((e: any) => {
      if (toolDeptFilter && e.departmentId !== toolDeptFilter) return false;
      if (toolGradeFilter && e.gradeId !== toolGradeFilter) return false;
      if (toolEmpTypeFilter && e.employmentType !== toolEmpTypeFilter) return false;
      return true;
    });
  }, [data, toolDeptFilter, toolGradeFilter, toolEmpTypeFilter]);

  const filteredBulkEmps = useMemo(() => {
    return (data?.employees || []).filter((e: any) => {
      if (bulkDeptFilter && e.departmentId !== bulkDeptFilter) return false;
      if (bulkGradeFilter && e.gradeId !== bulkGradeFilter) return false;
      if (bulkEmpTypeFilter && e.employmentType !== bulkEmpTypeFilter) return false;
      return true;
    });
  }, [data, bulkDeptFilter, bulkGradeFilter, bulkEmpTypeFilter]);

  const rosterDays = useMemo(() => {
    const arr: string[] = [];
    const base = new Date(rosterWeekStart);
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      arr.push(d.toISOString().slice(0, 10));
    }
    return arr;
  }, [rosterWeekStart]);

  function exportReportExcel(rows: any[], filename: string) {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    XLSX.writeFile(wb, `${filename}.xlsx`);
  }

  if (loading || !data) {
    return <div className="nmu-card p-10 text-center text-[13px] text-[#6B7787]">جاري تحميل مساحة الحضور والانصراف...</div>;
  }

  // Exact 5 Shortcuts from erp.nmu.edu.eg/app/shift-&-attendance
  const SHORTCUTS: Array<{ id: SubView; label: string; badge?: string | number }> = [
    { id: "employee-checkin", label: "فحص الموظف" },
    { id: "attendance", label: "الحضور" },
    { id: "shift-request", label: "طلب التغيير", badge: `${pendingShiftRequests} معلق` },
    { id: "dashboard", label: "لوحة المعلومات" },
    { id: "roster", label: "Roster" },
  ];

  // Exact 4 Card Groups (17 Links) from erp.nmu.edu.eg/app/shift-&-attendance
  const CARD_GROUPS: Array<{ title: string; titleEn: string; items: Array<{ id: SubView; label: string }> }> = [
    {
      title: "Shifts",
      titleEn: "إدارة الفترات والورديات",
      items: [
        { id: "shift-type", label: "نوع الفترة" },
        { id: "shift-assignment", label: "تخصيص فترة" },
        { id: "shift-schedule", label: "جدول الفترات" },
        { id: "shift-schedule-assignment", label: "جدول تخصيص الفترة" },
        { id: "shift-request", label: "طلب التغيير" },
        { id: "shift-assignment-tool", label: "تخصيص فتره للموظف" },
      ],
    },
    {
      title: "الحضور",
      titleEn: "Attendance & Tools",
      items: [
        { id: "attendance", label: "الحضور" },
        { id: "attendance-request", label: "طلب حضور" },
        { id: "employee-checkin", label: "فحص الموظف" },
        { id: "employee-attendance-tool", label: "أداة الحضور للموظفين" },
        { id: "upload-attendance", label: "رفع الحضور" },
      ],
    },
    {
      title: "زمن",
      titleEn: "Time Tracking",
      items: [{ id: "timesheet", label: "ساعات العمل" }],
    },
    {
      title: "تقارير",
      titleEn: "Reports",
      items: [
        { id: "report-monthly", label: "ورقة الحضور الشهرية" },
        { id: "report-shift-attendance", label: "Shift Attendance" },
        { id: "report-hours-utilization", label: "استخدام ساعات الموظف على أساس الجدول الزمني" },
        { id: "report-project-profitability", label: "ربحية المشروع" },
        { id: "report-holiday-work", label: "الموظفون يعملون في يوم العطلة" },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Module Multi-Tab Strip (Matching all 26 NMU ERP Workspaces) */}
      <div className="nmu-card p-2 flex flex-wrap items-center gap-1.5 bg-[#F8FAFC] print:hidden">
        <button
          type="button"
          onClick={() => setView("home")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-[12.5px] font-extrabold transition-colors ${
            view === "home"
              ? "bg-[#931A23] text-white shadow-sm"
              : "bg-white text-[#0F2239] border border-[#DCE2EB] hover:border-[#931A23]/50"
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>الرئيسية — الحضور والانصراف</span>
        </button>

        {openSubTabs.map((tabId) => {
          const isActive = view === tabId;
          return (
            <div
              key={tabId}
              className={`inline-flex items-center gap-1.5 pr-3 pl-1.5 py-1.5 rounded-[6px] text-[12px] font-bold transition-colors ${
                isActive
                  ? "bg-[#0F2239] text-white shadow-sm"
                  : "bg-white text-[#3E4A59] border border-[#DCE2EB] hover:border-[#0F2239]/50"
              }`}
            >
              <button type="button" onClick={() => setViewRaw(tabId)}>
                {SUBVIEW_LABELS[tabId]}
              </button>
              <button
                type="button"
                onClick={() => closeSubTab(tabId)}
                className={`p-0.5 rounded transition-colors ${
                  isActive
                    ? "hover:bg-white/20 text-white"
                    : "hover:bg-[#FEE2E2] text-[#6B7787] hover:text-[#931A23]"
                }`}
                title="إغلاق التبويب"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* VIEW 0: EXACT WORKSPACE HOME (Chart + 5 Shortcuts + 4 Card Groups/17) */}
      {/* ===================================================================== */}
      {view === "home" && (
        <>
          {/* Chart: Attendance Count */}
          <div className="nmu-card p-5">
            <SectionHeader
              title="Attendance Count"
              subtitle="مخطط الحضور اليومي (حاضر • غائب • غادر/في إجازة)"
              icon={Clock}
              actions={
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runCmd({ action: "PROCESS_AUTO_ATTENDANCE" })}
                  className="nmu-btn-primary py-2 text-[12px]"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>تسجيل الحضور التلقائي (Mark Attendance)</span>
                </button>
              }
            />
            <div className="h-[230px] w-full" dir="ltr">
              {data.attendanceCountChart.length === 0 ? (
                <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[13px] text-[#6B7787]">
                  لا توجد بيانات حضور مسجلة بعد — استخدم &quot;أداة الحضور للموظفين&quot; أو &quot;رفع الحضور&quot; أو &quot;فحص الموظف&quot;
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.attendanceCountChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="present" name="حاضر" fill="#1F7A4D" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="absent" name="غائب" fill="#931A23" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="leave" name="غادر (إجازة)" fill="#008B9B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Exact 5 Shortcuts (`اختصاراتك`) */}
          <div className="nmu-card p-5">
            <h3 className="text-[14px] font-extrabold text-[#0F2239] mb-3.5">اختصاراتك</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {SHORTCUTS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setView(sc.id)}
                  className="p-3.5 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC] hover:bg-[#FFF5F6] hover:border-[#931A23]/40 transition-colors flex items-center justify-between gap-2 text-right"
                >
                  <span className="text-[13px] font-bold text-[#0F2239]">{sc.label}</span>
                  {sc.badge ? (
                    <StatusBadge tone="warning">{sc.badge}</StatusBadge>
                  ) : (
                    <span className="text-[#931A23] text-xs font-bold">↖</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Exact 4 Card Groups (`Masters & Reports` — 17 Links) */}
          <div className="nmu-card p-5">
            <h3 className="text-[14px] font-extrabold text-[#0F2239] mb-4">الأدوات والبيانات الرئيسية والتقارير (Masters &amp; Reports)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CARD_GROUPS.map((grp) => (
                <div key={grp.title} className="rounded-[8px] border border-[#E8ECF2] bg-white overflow-hidden">
                  <div className="px-4 py-3 bg-[#F7F8FA] border-b border-[#E8ECF2] flex items-center justify-between">
                    <span className="text-[13.5px] font-extrabold text-[#0F2239]">{grp.title}</span>
                    <span className="text-[11px] text-[#6B7787]">{grp.titleEn}</span>
                  </div>
                  <div className="divide-y divide-[#E8ECF2]">
                    {grp.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setView(item.id)}
                        className="w-full px-4 py-2.5 text-right text-[12.5px] font-semibold text-[#3E4A59] hover:bg-[#FFF5F6] hover:text-[#931A23] flex items-center justify-between transition-colors"
                      >
                        <span>{item.label}</span>
                        <span className="text-[11px] text-[#9AA5B4]">↖</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* VIEW 1: لوحة المعلومات (Attendance Dashboard)                         */}
      {/* ===================================================================== */}
      {view === "dashboard" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard label="سجلات الحضور المسجلة" value={data.attendances.length} accentColor="#1F7A4D" icon={CheckCircle2} />
            <KpiCard label="بصمات الأجهزة (Checkins)" value={data.checkins.length} accentColor="#0F2239" icon={Fingerprint} />
            <KpiCard label="طلبات تغيير فترة معلقة" value={pendingShiftRequests} accentColor="#B45309" icon={Clock} />
            <KpiCard label="طلبات الحضور (Attendance Req)" value={data.attendanceRequests.length} accentColor="#008B9B" icon={CalendarDays} />
          </div>
          <div className="nmu-card p-5">
            <SectionHeader title="تحليل الحضور والغياب والإجازات — Attendance Dashboard" icon={FileBarChart2} />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              {[
                { label: "حاضر", count: data.attendances.filter((a: any) => a.status === "PRESENT").length, color: "#1F7A4D" },
                { label: "غائب", count: data.attendances.filter((a: any) => a.status === "ABSENT").length, color: "#931A23" },
                { label: "في إجازة", count: data.attendances.filter((a: any) => a.status === "ON_LEAVE").length, color: "#008B9B" },
                { label: "نصف يوم", count: data.attendances.filter((a: any) => a.status === "HALF_DAY").length, color: "#B45309" },
                { label: "عمل من المنزل", count: data.attendances.filter((a: any) => a.status === "WORK_FROM_HOME").length, color: "#0F2239" },
              ].map((st) => (
                <div key={st.label} className="p-4 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC]">
                  <p className="text-[12px] font-bold text-[#6B7787]">{st.label}</p>
                  <p className="text-[24px] font-extrabold mt-1" style={{ color: st.color }}>{st.count}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: Roster (جدول المناوبات الأسبوعي التفاعلي)                    */}
      {/* ===================================================================== */}
      {view === "roster" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="جدول المناوبات الأسبوعي (HRMS Roster)"
            subtitle="عرض توزيع الورديات الملونة للموظفين على مدار الأسبوع مع إمكانية التخصيص السريع"
            icon={LayoutGrid}
            actions={
              <div className="flex items-center gap-2">
                <input type="date" value={rosterWeekStart} onChange={(e) => setRosterWeekStart(e.target.value)} className="nmu-input py-1.5 text-[12px] w-auto" />
                <button type="button" onClick={() => setView("shift-assignment-tool")} className="nmu-btn-primary py-2 text-[12px]">
                  <Plus className="w-4 h-4" /><span>تخصيص فترة</span>
                </button>
              </div>
            }
          />

          {/* Shift Legend */}
          <div className="flex flex-wrap gap-2 mb-4">
            {data.shiftTypes.map((st: any) => (
              <span key={st.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border border-[#E8ECF2] bg-[#F8FAFC] text-[11.5px] font-bold">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: st.color || "#931A23" }} />
                <span>{st.name} ({st.startTime}–{st.endTime})</span>
              </span>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border border-[#E8ECF2]">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#0F2239]">
                  <th className="text-right py-2.5 px-3 border border-[#E8ECF2] font-bold min-w-[180px]">الموظف</th>
                  {rosterDays.map((d) => (
                    <th key={d} className="text-center py-2.5 px-2 border border-[#E8ECF2] font-mono text-[11px]">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.employees.length === 0 ? (
                  <tr><td colSpan={8} className="py-8 text-center text-[#6B7787]">لا يوجد موظفون لعرضهم في الـ Roster بعد.</td></tr>
                ) : (
                  data.employees.map((emp: any) => {
                    const activeAssign = data.shiftAssignments.find((sa: any) => sa.employeeId === emp.id && sa.status === "ACTIVE");
                    const shiftObj = activeAssign?.shift || emp.shift;
                    return (
                      <tr key={emp.id}>
                        <td className="py-2.5 px-3 border border-[#E8ECF2] font-bold text-[#0F2239]">
                          {emp.fullName}
                          <span className="block text-[10.5px] font-normal text-[#6B7787]">{emp.department?.name || "—"}</span>
                        </td>
                        {rosterDays.map((d) => {
                          const isFri = new Date(d).getDay() === 5;
                          return (
                            <td key={d} className="py-2 px-1.5 border border-[#E8ECF2] text-center">
                              {isFri ? (
                                <span className="text-[10.5px] text-[#94A0B0]">راحة أسبوعية</span>
                              ) : shiftObj ? (
                                <span
                                  className="inline-block px-2 py-1 rounded-[5px] text-white text-[10.5px] font-bold"
                                  style={{ backgroundColor: shiftObj.color || "#931A23" }}
                                >
                                  {shiftObj.startTime}–{shiftObj.endTime}
                                </span>
                              ) : (
                                <span className="text-[10.5px] text-[#94A0B0]">غير مخصص</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: نوع الفترة (Shift Type)                                       */}
      {/* ===================================================================== */}
      {view === "shift-type" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="نوع الفترة (Shift Type)"
            subtitle="إعدادات الحضور التلقائي، ألوان Roster، فترات السماح للتأخر والانصراف المبكر، وأمر تسجيل الحضور"
            icon={Clock}
            actions={
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setView("shift-assignment-tool")} className="nmu-btn-secondary py-2 text-[12px]">تخصيص فتره للموظف</button>
                <button type="button" onClick={() => setView("roster")} className="nmu-btn-secondary py-2 text-[12px]">Roster</button>
                <button type="button" disabled={busy} onClick={() => runCmd({ action: "PROCESS_AUTO_ATTENDANCE" })} className="nmu-btn-secondary py-2 text-[12px]">
                  <Play className="w-3.5 h-3.5 text-[#1F7A4D]" /><span>تسجيل الحضور</span>
                </button>
                <button type="button" onClick={() => setShiftTypeModal(true)} className="nmu-btn-primary py-2 text-[12px]">
                  <Plus className="w-4 h-4" /><span>إضافة نوع الفترة</span>
                </button>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                  <th className="text-right py-3 px-3 font-bold">اسم الفترة واللون</th>
                  <th className="text-right py-3 px-3 font-bold">البداية / النهاية</th>
                  <th className="text-right py-3 px-3 font-bold">الحضور التلقائي</th>
                  <th className="text-right py-3 px-3 font-bold">سماح التأخر / المبكر</th>
                  <th className="text-right py-3 px-3 font-bold">حد نصف يوم / غياب</th>
                  <th className="text-right py-3 px-3 font-bold">آخر مزامنة</th>
                  <th className="text-right py-3 px-3 font-bold">أمر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {data.shiftTypes.map((st: any) => (
                  <tr key={st.id} className="hover:bg-[#F8F9FC]">
                    <td className="py-2.5 px-3 font-bold text-[#0F2239] flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: st.color || "#931A23" }} />
                      <span>{st.name}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono">{st.startTime} – {st.endTime}</td>
                    <td className="py-2.5 px-3">
                      <StatusBadge tone={st.enableAutoAttendance ? "success" : "neutral"}>
                        {st.enableAutoAttendance ? "مفعّل" : "يدوي"}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-3">{st.lateGraceMinutes} د / {st.earlyExitGraceMinutes} د</td>
                    <td className="py-2.5 px-3">{st.halfDayThresholdHours} س / {st.absentThresholdHours} س</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#6B7787]">{st.lastSyncOfCheckin || "—"}</td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runCmd({ action: "PROCESS_AUTO_ATTENDANCE", shiftId: st.id })}
                        className="px-2.5 py-1 rounded-[5px] bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold"
                      >
                        تسجيل الحضور
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 4: تخصيص فترة (Shift Assignment)                                 */}
      {/* ===================================================================== */}
      {view === "shift-assignment" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="تخصيص فترة (Shift Assignment)"
            icon={CalendarDays}
            actions={
              <button
                type="button"
                onClick={() => {
                  setAssignForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "", shiftId: data.shiftTypes[0]?.id || "" }));
                  setShiftAssignModal(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>إضافة تخصيص فترة</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">الرقم</th>
                <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-4 font-bold">نوع الفترة</th>
                <th className="text-right py-2.5 px-4 font-bold">من / إلى</th>
                <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.shiftAssignments.length === 0 ? (
                <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد تخصيصات فترات مسجلة بعد.</td></tr>
              ) : (
                data.shiftAssignments.map((sa: any) => (
                  <tr key={sa.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{sa.code}</td>
                    <td className="py-2.5 px-4 font-bold">{sa.employee?.fullName}</td>
                    <td className="py-2.5 px-4">{sa.shift?.name}</td>
                    <td className="py-2.5 px-4 font-mono">{sa.startDate} ← {sa.endDate || "مفتوح"}</td>
                    <td className="py-2.5 px-4"><StatusBadge tone={sa.status === "ACTIVE" ? "success" : "neutral"}>{sa.status === "ACTIVE" ? "نشط" : "غير نشط"}</StatusBadge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 5: جدول الفترات (Shift Schedule)                                 */}
      {/* ===================================================================== */}
      {view === "shift-schedule" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="جدول الفترات (Shift Schedule)"
            icon={CalendarDays}
            actions={
              <button
                type="button"
                onClick={() => {
                  setScheduleForm((f) => ({ ...f, shiftId: data.shiftTypes[0]?.id || "" }));
                  setScheduleModal(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>إضافة جدول فترات</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">اسم الجدول</th>
                <th className="text-right py-2.5 px-4 font-bold">الفترة</th>
                <th className="text-right py-2.5 px-4 font-bold">التكرار</th>
                <th className="text-right py-2.5 px-4 font-bold">أيام العمل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.shiftSchedules.length === 0 ? (
                <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد جداول فترات معرّفة بعد.</td></tr>
              ) : (
                data.shiftSchedules.map((sc: any) => (
                  <tr key={sc.id}>
                    <td className="py-2.5 px-4 font-bold text-[#0F2239]">{sc.name}</td>
                    <td className="py-2.5 px-4">{sc.shift?.name}</td>
                    <td className="py-2.5 px-4">{sc.frequency}</td>
                    <td className="py-2.5 px-4 text-[12px] text-[#6B7787]">{sc.repeatOnDays}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 6: جدول تخصيص الفترة (Shift Schedule Assignment)                 */}
      {/* ===================================================================== */}
      {view === "shift-schedule-assignment" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="جدول تخصيص الفترة (Shift Schedule Assignment)"
            icon={CalendarDays}
            actions={
              <button
                type="button"
                onClick={() => {
                  setSchedAssignForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "", shiftScheduleId: data.shiftSchedules[0]?.id || "" }));
                  setScheduleAssignModal(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>تخصيص جدول لموظف</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">الرقم</th>
                <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-4 font-bold">جدول الفترات</th>
                <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.shiftScheduleAssignments.length === 0 ? (
                <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد تخصيصات جداول فترات مسجلة بعد.</td></tr>
              ) : (
                data.shiftScheduleAssignments.map((ssa: any) => (
                  <tr key={ssa.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{ssa.code}</td>
                    <td className="py-2.5 px-4 font-bold">{ssa.employee?.fullName}</td>
                    <td className="py-2.5 px-4">{ssa.shiftSchedule?.name}</td>
                    <td className="py-2.5 px-4"><StatusBadge tone={ssa.enabled ? "success" : "neutral"}>{ssa.enabled ? "مفعّل" : "متوقف"}</StatusBadge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 7: طلب التغيير (Shift Request)                                   */}
      {/* ===================================================================== */}
      {view === "shift-request" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="طلب التغيير (Shift Request)"
            subtitle="طلبات تغيير الوردية — عند الاعتماد يتم إنشاء تخصيص الفترة وتحديث وردية الموظف تلقائياً"
            icon={RefreshCw}
            actions={
              <button
                type="button"
                onClick={() => {
                  setShiftReqForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "", shiftId: data.shiftTypes[0]?.id || "" }));
                  setShiftReqModal(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>إضافة طلب تغيير</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">الرقم</th>
                <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-4 font-bold">الفترة المطلوبة</th>
                <th className="text-right py-2.5 px-4 font-bold">من / إلى</th>
                <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                <th className="text-right py-2.5 px-4 font-bold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.shiftRequests.length === 0 ? (
                <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد طلبات تغيير فترة مسجلة حالياً.</td></tr>
              ) : (
                data.shiftRequests.map((sr: any) => (
                  <tr key={sr.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{sr.code}</td>
                    <td className="py-2.5 px-4 font-bold">{sr.employee?.fullName}</td>
                    <td className="py-2.5 px-4">{sr.shift?.name}</td>
                    <td className="py-2.5 px-4 font-mono">{sr.fromDate} ← {sr.toDate}</td>
                    <td className="py-2.5 px-4">
                      <StatusBadge tone={sr.status === "APPROVED" ? "success" : sr.status === "REJECTED" ? "danger" : "warning"}>
                        {sr.status === "APPROVED" ? "معتمد" : sr.status === "REJECTED" ? "مرفوض" : "معلق"}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4">
                      {sr.status === "DRAFT" ? (
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => runCmd({ action: "UPDATE_SHIFT_REQUEST", id: sr.id, status: "APPROVED" }, "تم اعتماد طلب التغيير وتخصيص الفترة")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold">اعتماد</button>
                          <button type="button" onClick={() => runCmd({ action: "UPDATE_SHIFT_REQUEST", id: sr.id, status: "REJECTED" }, "تم رفض الطلب")} className="px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold">رفض</button>
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 8: تخصيص فتره للموظف (Shift Assignment Tool — EXACT ERPNEXT UI!) */}
      {/* ===================================================================== */}
      {view === "shift-assignment-tool" && (
        <div className="nmu-card p-5 space-y-5">
          <SectionHeader
            title="تخصيص فتره للموظف (Shift Assignment Tool)"
            subtitle="تخصيص جماعي للفترة أو جدول الفترات أو معالجة طلبات التغيير المعلقة بضغطة واحدة"
            icon={Wrench}
            actions={
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runCmd({
                    action: "BULK_ASSIGN_SHIFT",
                    toolAction,
                    shiftId: toolShiftId,
                    shiftScheduleId: toolScheduleId,
                    shiftLocation: toolLocation,
                    status: toolStatus,
                    startDate: toolStartDate,
                    endDate: toolEndDate || null,
                    employeeIds: toolSelectedEmps,
                  })
                }
                className="nmu-btn-primary"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {toolAction === "ASSIGN_SHIFT"
                    ? "Assign Shift — تخصيص الفترة"
                    : toolAction === "ASSIGN_SHIFT_SCHEDULE"
                      ? "تخصيص جدول الفترات"
                      : "معالجة طلبات التغيير المعلقة"}
                </span>
              </button>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]">
            <FieldLabel label="إجراء (Action)" required>
              <select value={toolAction} onChange={(e) => setToolAction(e.target.value as typeof toolAction)} className="nmu-input">
                <option value="ASSIGN_SHIFT">Assign Shift (تخصيص فترة)</option>
                <option value="ASSIGN_SHIFT_SCHEDULE">Assign Shift Schedule (تخصيص جدول فترات)</option>
                <option value="PROCESS_SHIFT_REQUESTS">Process Shift Requests (معالجة طلبات التغيير)</option>
              </select>
            </FieldLabel>

            {toolAction === "ASSIGN_SHIFT" && (
              <FieldLabel label="نوع الفترة (Shift Type)" required>
                <select value={toolShiftId} onChange={(e) => setToolShiftId(e.target.value)} className="nmu-input">
                  {data.shiftTypes.map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}
                </select>
              </FieldLabel>
            )}

            {toolAction === "ASSIGN_SHIFT_SCHEDULE" && (
              <FieldLabel label="جدول الفترات (Shift Schedule)" required>
                <select value={toolScheduleId} onChange={(e) => setToolScheduleId(e.target.value)} className="nmu-input">
                  {data.shiftSchedules.length === 0 ? <option value="">أنشئ جدول فترات أولاً</option> : data.shiftSchedules.map((sc: any) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
                </select>
              </FieldLabel>
            )}

            <FieldLabel label="الحالة">
              <select value={toolStatus} onChange={(e) => setToolStatus(e.target.value)} className="nmu-input">
                <option value="ACTIVE">نشط (Active)</option>
                <option value="INACTIVE">غير نشط (Inactive)</option>
              </select>
            </FieldLabel>
            <FieldLabel label="تاريخ البدء (Start Date)" required>
              <input type="date" value={toolStartDate} onChange={(e) => setToolStartDate(e.target.value)} className="nmu-input" />
            </FieldLabel>
            <FieldLabel label="تاريخ الانتهاء (End Date)">
              <input type="date" value={toolEndDate} onChange={(e) => setToolEndDate(e.target.value)} className="nmu-input" />
            </FieldLabel>
            <FieldLabel label="موقع العمل (Shift Location)">
              <input value={toolLocation} onChange={(e) => setToolLocation(e.target.value)} className="nmu-input" />
            </FieldLabel>
          </div>

          {/* Quick Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={toolDeptFilter} onChange={(e) => setToolDeptFilter(e.target.value)} className="nmu-input text-[12px]">
              <option value="">تصفية بالقسم (الكل)</option>
              {data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select value={toolGradeFilter} onChange={(e) => setToolGradeFilter(e.target.value)} className="nmu-input text-[12px]">
              <option value="">تصفية بدرجة الموظف (الكل)</option>
              {data.grades.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <select value={toolEmpTypeFilter} onChange={(e) => setToolEmpTypeFilter(e.target.value)} className="nmu-input text-[12px]">
              <option value="">تصفية بنوع الوظيفة (الكل)</option>
              <option value="FULL_TIME">دوام كامل</option>
              <option value="SECONDED">منتدب</option>
              <option value="PART_TIME">دوام جزئي</option>
            </select>
          </div>

          {/* Employee Checkbox Picker (`حدد الموظفين`) */}
          <div className="border border-[#E8ECF2] rounded-[8px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E8ECF2] flex items-center justify-between text-[12px]">
              <span className="font-bold text-[#0F2239]">حدد الموظفين ({toolSelectedEmps.length} محدد)</span>
              <button
                type="button"
                onClick={() =>
                  setToolSelectedEmps(
                    toolSelectedEmps.length === filteredToolEmps.length ? [] : filteredToolEmps.map((e: any) => e.id)
                  )
                }
                className="text-[#931A23] font-bold hover:underline"
              >
                {toolSelectedEmps.length === filteredToolEmps.length ? "إلغاء تحديد الكل" : "تحديد الكل"}
              </button>
            </div>
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-[#E8ECF2] bg-white">
                  <th className="w-10 py-2 px-3"></th>
                  <th className="text-right py-2 px-3 font-bold">الموظف</th>
                  <th className="text-right py-2 px-3 font-bold">القسم</th>
                  <th className="text-right py-2 px-3 font-bold">الفترة الافتراضية الحالية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {filteredToolEmps.length === 0 ? (
                  <tr><td colSpan={4} className="py-6 text-center text-[#6B7787]">لا يوجد موظفون مطابقون للتصفية حالياً.</td></tr>
                ) : (
                  filteredToolEmps.map((e: any) => (
                    <tr key={e.id} className="hover:bg-[#F8F9FC]">
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          className="accent-[#931A23]"
                          checked={toolSelectedEmps.includes(e.id)}
                          onChange={(ev) =>
                            setToolSelectedEmps((prev) =>
                              ev.target.checked ? [...prev, e.id] : prev.filter((id) => id !== e.id)
                            )
                          }
                        />
                      </td>
                      <td className="py-2 px-3 font-bold">{e.employeeCode} — {e.fullName}</td>
                      <td className="py-2 px-3">{e.department?.name || "—"}</td>
                      <td className="py-2 px-3 text-[#6B7787]">{e.shift?.name || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 9: الحضور (Attendance List + Mark Attendance + Add Attendance)   */}
      {/* ===================================================================== */}
      {view === "attendance" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="الحضور (Attendance)"
            subtitle="يشمل الحقول المخصصة للجامعة: Has Permission و Permission Reference"
            icon={Clock}
            actions={
              <div className="flex flex-wrap gap-2">
                <select value={attStatusFilter} onChange={(e) => setAttStatusFilter(e.target.value)} className="nmu-input py-1.5 text-[12px] w-auto">
                  <option value="">كل الحالات</option>
                  <option value="PRESENT">حاضر</option>
                  <option value="ABSENT">غائب</option>
                  <option value="ON_LEAVE">في إجازة</option>
                  <option value="HALF_DAY">نصف يوم</option>
                  <option value="WORK_FROM_HOME">العمل من المنزل</option>
                </select>
                <button type="button" disabled={busy} onClick={() => runCmd({ action: "PROCESS_AUTO_ATTENDANCE" })} className="nmu-btn-secondary py-1.5 text-[12px]">
                  <Play className="w-3.5 h-3.5 text-[#1F7A4D]" /><span>تسجيل الحضور (تلقائي)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSingleAttForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                    setAttModal(true);
                  }}
                  className="nmu-btn-primary py-1.5 text-[12px]"
                >
                  <Plus className="w-4 h-4" /><span>إضافة الحضور</span>
                </button>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                  <th className="text-right py-2.5 px-3 font-bold">التاريخ</th>
                  <th className="text-right py-2.5 px-3 font-bold">الموظف</th>
                  <th className="text-right py-2.5 px-3 font-bold">الحالة</th>
                  <th className="text-right py-2.5 px-3 font-bold">الفترة</th>
                  <th className="text-right py-2.5 px-3 font-bold">دخول / خروج</th>
                  <th className="text-right py-2.5 px-3 font-bold">Has Permission</th>
                  <th className="text-right py-2.5 px-3 font-bold">مرجع الإذن</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {data.attendances.filter((a: any) => !attStatusFilter || a.status === attStatusFilter).length === 0 ? (
                  <tr><td colSpan={7} className="py-7 text-center text-[#6B7787]">لا توجد سجلات حضور مسجلة حالياً.</td></tr>
                ) : (
                  data.attendances
                    .filter((a: any) => !attStatusFilter || a.status === attStatusFilter)
                    .map((a: any) => (
                      <tr key={a.id}>
                        <td className="py-2 px-3 font-mono">{a.date}</td>
                        <td className="py-2 px-3 font-bold">{a.employee?.fullName}</td>
                        <td className="py-2 px-3"><StatusBadge tone={a.status === "PRESENT" ? "success" : a.status === "ABSENT" ? "danger" : "info"}>{ATTENDANCE_STATUS_LABELS[a.status] || a.status}</StatusBadge></td>
                        <td className="py-2 px-3 text-[#6B7787]">{a.shift?.name || "—"}</td>
                        <td className="py-2 px-3 font-mono">{a.checkInTime || "—"} / {a.checkOutTime || "—"}</td>
                        <td className="py-2 px-3">{a.hasPermission ? <StatusBadge tone="crimson">نعم</StatusBadge> : "لا"}</td>
                        <td className="py-2 px-3 font-mono text-[#931A23]">{a.permissionCode || "—"}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 10: طلب حضور (Attendance Request w/ NMU custom_paid!)            */}
      {/* ===================================================================== */}
      {view === "attendance-request" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="طلب حضور (Attendance Request)"
            subtitle="طلبات مأمورية خارجية / عمل من المنزل مع حقل NMU المخصص: مدفوع الأجر (Paid)"
            icon={CalendarDays}
            actions={
              <button
                type="button"
                onClick={() => {
                  setAttReqForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                  setAttReqModal(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>إضافة طلب حضور</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-3 font-bold">الرقم</th>
                <th className="text-right py-2.5 px-3 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-3 font-bold">الفترة</th>
                <th className="text-right py-2.5 px-3 font-bold">السبب</th>
                <th className="text-right py-2.5 px-3 font-bold">مدفوع (Paid)</th>
                <th className="text-right py-2.5 px-3 font-bold">الحالة</th>
                <th className="text-right py-2.5 px-3 font-bold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.attendanceRequests.length === 0 ? (
                <tr><td colSpan={7} className="py-7 text-center text-[#6B7787]">لا توجد طلبات حضور مسجلة حالياً.</td></tr>
              ) : (
                data.attendanceRequests.map((ar: any) => (
                  <tr key={ar.id}>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{ar.code}</td>
                    <td className="py-2.5 px-3 font-bold">{ar.employee?.fullName}</td>
                    <td className="py-2.5 px-3 font-mono">{ar.fromDate} ← {ar.toDate}</td>
                    <td className="py-2.5 px-3">{ar.reason === "WORK_FROM_HOME" ? "عمل من المنزل" : "مأمورية / في الخدمة"}</td>
                    <td className="py-2.5 px-3"><StatusBadge tone={ar.isPaid ? "success" : "neutral"}>{ar.isPaid ? "مدفوع الأجر" : "غير مدفوع"}</StatusBadge></td>
                    <td className="py-2.5 px-3"><StatusBadge tone={ar.status === "APPROVED" ? "success" : ar.status === "REJECTED" ? "danger" : "warning"}>{ar.status === "APPROVED" ? "معتمد" : ar.status === "REJECTED" ? "مرفوض" : "مفتوح"}</StatusBadge></td>
                    <td className="py-2.5 px-3">
                      {ar.status === "OPEN" ? (
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => runCmd({ action: "UPDATE_ATTENDANCE_REQUEST", id: ar.id, status: "APPROVED" }, "تم اعتماد طلب الحضور وتحديث السجل")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold">اعتماد</button>
                          <button type="button" onClick={() => runCmd({ action: "UPDATE_ATTENDANCE_REQUEST", id: ar.id, status: "REJECTED" }, "تم رفض الطلب")} className="px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold">رفض</button>
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 11: فحص الموظف (Employee Checkin + Fetch Shift command!)         */}
      {/* ===================================================================== */}
      {view === "employee-checkin" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="فحص الموظف (Employee Checkin)"
            icon={Fingerprint}
            actions={
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => runCmd({ action: "FETCH_SHIFT_CHECKINS" })} className="nmu-btn-secondary py-2 text-[12px]">
                  <RefreshCw className="w-3.5 h-3.5 text-[#008B9B]" /><span>Fetch Shift</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCheckinForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                    setCheckinModal(true);
                  }}
                  className="nmu-btn-primary py-2 text-[12px]"
                >
                  <Plus className="w-4 h-4" /><span>إضافة بصمة</span>
                </button>
              </div>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-4 font-bold">النوع</th>
                <th className="text-right py-2.5 px-4 font-bold">الوقت</th>
                <th className="text-right py-2.5 px-4 font-bold">Device ID</th>
                <th className="text-right py-2.5 px-4 font-bold">الفترة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.checkins.length === 0 ? (
                <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد بصمات مسجلة حالياً.</td></tr>
              ) : (
                data.checkins.map((c: any) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-bold">{c.employee?.fullName}</td>
                    <td className="py-2.5 px-4"><StatusBadge tone={c.logType === "IN" ? "success" : "info"}>{c.logType}</StatusBadge></td>
                    <td className="py-2.5 px-4 font-mono">{c.timestamp}</td>
                    <td className="py-2.5 px-4 font-mono text-[#6B7787]">{c.deviceId || "—"}</td>
                    <td className="py-2.5 px-4">{c.shiftName || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 12: أداة الحضور للموظفين (Employee Attendance Tool — EXACT!)     */}
      {/* ===================================================================== */}
      {view === "employee-attendance-tool" && (
        <div className="nmu-card p-5 space-y-5">
          <SectionHeader
            title="أداة الحضور للموظفين (Employee Attendance Tool)"
            subtitle="تسجيل حضور أو غياب أو نصف يوم أو عمل من المنزل جماعياً لمجموعة موظفين في تاريخ محدد"
            icon={SlidersHorizontal}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]">
            <FieldLabel label="تاريخ (Date)" required><input type="date" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} className="nmu-input" /></FieldLabel>
            <FieldLabel label="الفترة (Shift)">
              <select value={bulkShiftId} onChange={(e) => setBulkShiftId(e.target.value)} className="nmu-input">
                <option value="">الافتراضية لكل موظف</option>
                {data.shiftTypes.map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </FieldLabel>
            <div className="flex items-center gap-4 pt-5">
              <label className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#0F2239]">
                <input type="checkbox" checked={bulkLate} onChange={(e) => setBulkLate(e.target.checked)} className="accent-[#931A23]" />
                <span>تأخر الدخول</span>
              </label>
              <label className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#0F2239]">
                <input type="checkbox" checked={bulkEarly} onChange={(e) => setBulkEarly(e.target.checked)} className="accent-[#931A23]" />
                <span>الخروج المبكر</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={bulkDeptFilter} onChange={(e) => setBulkDeptFilter(e.target.value)} className="nmu-input text-[12px]">
              <option value="">القسم (الكل)</option>
              {data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select value={bulkGradeFilter} onChange={(e) => setBulkGradeFilter(e.target.value)} className="nmu-input text-[12px]">
              <option value="">درجة الموظف (الكل)</option>
              {data.grades.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <select value={bulkEmpTypeFilter} onChange={(e) => setBulkEmpTypeFilter(e.target.value)} className="nmu-input text-[12px]">
              <option value="">نوع الوظيفة (الكل)</option>
              <option value="FULL_TIME">دوام كامل</option>
              <option value="SECONDED">منتدب</option>
            </select>
          </div>

          <div className="border border-[#E8ECF2] rounded-[8px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E8ECF2] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-[#0F2239]">جلب الموظفين ({bulkSelectedEmps.length} محدد من {filteredBulkEmps.length})</span>
              <button
                type="button"
                onClick={() =>
                  setBulkSelectedEmps(
                    bulkSelectedEmps.length === filteredBulkEmps.length ? [] : filteredBulkEmps.map((e: any) => e.id)
                  )
                }
                className="text-[12px] text-[#931A23] font-bold hover:underline"
              >
                تحديد / إلغاء الكل
              </button>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredBulkEmps.length === 0 ? (
                <p className="col-span-full py-5 text-center text-[12.5px] text-[#6B7787]">لا يوجد موظفون مسجلون حالياً.</p>
              ) : (
                filteredBulkEmps.map((e: any) => (
                  <label key={e.id} className="flex items-center gap-2.5 p-2.5 rounded-[6px] border border-[#E8ECF2] hover:bg-[#F8F9FC] cursor-pointer text-[12px]">
                    <input
                      type="checkbox"
                      className="accent-[#931A23]"
                      checked={bulkSelectedEmps.includes(e.id)}
                      onChange={(ev) =>
                        setBulkSelectedEmps((prev) =>
                          ev.target.checked ? [...prev, e.id] : prev.filter((id) => id !== e.id)
                        )
                      }
                    />
                    <span className="font-bold text-[#0F2239]">{e.fullName}</span>
                  </label>
                ))
              )}
            </div>
            <div className="px-4 py-3 bg-[#F7F8FA] border-t border-[#E8ECF2] flex flex-wrap gap-2">
              {[
                { status: "PRESENT", label: "تسجيل حاضر (Mark Present)", cls: "bg-[#1F7A4D] text-white" },
                { status: "ABSENT", label: "تسجيل غائب (Mark Absent)", cls: "bg-[#931A23] text-white" },
                { status: "HALF_DAY", label: "نصف يوم (Half Day)", cls: "bg-[#B45309] text-white" },
                { status: "WORK_FROM_HOME", label: "عمل من المنزل (WFH)", cls: "bg-[#008B9B] text-white" },
              ].map((btn) => (
                <button
                  key={btn.status}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runCmd({
                      action: "BULK_MARK_ATTENDANCE",
                      date: bulkDate,
                      shiftId: bulkShiftId || null,
                      lateEntry: bulkLate,
                      earlyExit: bulkEarly,
                      status: btn.status,
                      employeeIds: bulkSelectedEmps,
                    })
                  }
                  className={`px-3.5 py-2 rounded-[6px] text-[12px] font-bold ${btn.cls}`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 13: رفع الحضور (Upload Attendance — EXACT TEMPLATE + UPLOADER!)  */}
      {/* ===================================================================== */}
      {view === "upload-attendance" && (
        <div className="space-y-5">
          <div className="nmu-card p-5">
            <SectionHeader title="تحميل المستند (Download Attendance Template)" icon={Download} />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <FieldLabel label="الحضور من تاريخ" required><input type="date" value={upFrom} onChange={(e) => setUpFrom(e.target.value)} className="nmu-input" /></FieldLabel>
              <FieldLabel label="الحضور إلى تاريخ" required><input type="date" value={upTo} onChange={(e) => setUpTo(e.target.value)} className="nmu-input" /></FieldLabel>
              <a
                href={`/api/hr/upload-attendance?fromDate=${encodeURIComponent(upFrom)}&toDate=${encodeURIComponent(upTo)}`}
                className="nmu-btn-secondary py-2.5 justify-center"
              >
                <Download className="w-4 h-4 text-[#1F7A4D]" /><span>الحصول على نموذج (.xlsx)</span>
              </a>
            </div>
          </div>

          <div className="nmu-card p-5">
            <SectionHeader title="سجل الحضور (Upload Attendance)" icon={Upload} />
            <form onSubmit={handleUploadAttendance} className="space-y-4">
              <div className="border-2 border-dashed border-[#DCE2EB] rounded-[8px] p-7 text-center bg-[#F8FAFC]">
                <Upload className="w-7 h-7 text-[#931A23] mx-auto mb-2" />
                <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => setUpFile(e.target.files?.[0] || null)} className="text-[12.5px]" />
                {upFile ? <p className="mt-2 text-[12px] font-bold text-[#1F7A4D]">{upFile.name}</p> : null}
              </div>
              <button type="submit" disabled={busy || !upFile} className="nmu-btn-primary">
                <Upload className="w-4 h-4" /><span>{busy ? "جاري الرفع..." : "رفع ومعالجة سجل الحضور"}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 14: ساعات العمل (Timesheet)                                      */}
      {/* ===================================================================== */}
      {view === "timesheet" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="ساعات العمل (Timesheet)"
            icon={Timer}
            actions={
              <button
                type="button"
                onClick={() => {
                  setTsForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                  setTimesheetModal(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>إضافة سجل ساعات عمل</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-3 font-bold">الرقم</th>
                <th className="text-right py-2.5 px-3 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-3 font-bold">المشروع / النشاط</th>
                <th className="text-right py-2.5 px-3 font-bold">التاريخ والساعات</th>
                <th className="text-right py-2.5 px-3 font-bold">الفوترة / التكلفة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.timesheets.length === 0 ? (
                <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد سجلات ساعات عمل مسجلة بعد.</td></tr>
              ) : (
                data.timesheets.map((ts: any) => (
                  <tr key={ts.id}>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{ts.code}</td>
                    <td className="py-2.5 px-3 font-bold">{ts.employee?.fullName}</td>
                    <td className="py-2.5 px-3">{ts.project} <span className="text-[11px] text-[#6B7787]">({ts.activityType})</span></td>
                    <td className="py-2.5 px-3 font-mono">{ts.date} ({ts.hours} س)</td>
                    <td className="py-2.5 px-3">{formatEGP(ts.billingAmount)} / <span className="text-[#6B7787]">{formatEGP(ts.costingAmount)}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 15..19: ALL 5 EXACT ERPNEXT REPORTS                              */}
      {/* ===================================================================== */}
      {view === "report-monthly" && (
        <div className="nmu-card p-5">
          <PrintHeader docTitle={`ورقة الحضور الشهرية — Monthly Attendance Sheet (${month})`} />
          <SectionHeader
            title={`ورقة الحضور الشهرية (Monthly Attendance Sheet) — ${month}`}
            subtitle="P: حاضر • A: غائب • L: إجازة • HD: نصف يوم • H: عطلة رسمية"
            icon={FileBarChart2}
            actions={
              <div className="flex gap-2 print:hidden">
                <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="nmu-input py-1.5 text-[12px] w-auto" />
                <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-4 h-4" /><span>طباعة</span></button>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border border-[#E8ECF2]">
              <thead>
                <tr className="bg-[#F7F8FA]">
                  <th className="text-right py-2 px-2 border border-[#E8ECF2] min-w-[140px]">الموظف</th>
                  {Array.from({ length: data.daysInMonth }, (_, i) => i + 1).map((d) => (
                    <th key={d} className="text-center py-1.5 px-1 border border-[#E8ECF2] font-mono">{d}</th>
                  ))}
                  <th className="text-center py-2 px-2 border border-[#E8ECF2] text-[#1F7A4D]">P</th>
                  <th className="text-center py-2 px-2 border border-[#E8ECF2] text-[#931A23]">A</th>
                  <th className="text-center py-2 px-2 border border-[#E8ECF2] text-[#008B9B]">L</th>
                </tr>
              </thead>
              <tbody>
                {data.reports.monthlySheet.length === 0 ? (
                  <tr><td colSpan={data.daysInMonth + 4} className="py-7 text-center text-[#6B7787]">لا يوجد موظفون لعرض ورقة الحضور الشهرية.</td></tr>
                ) : (
                  data.reports.monthlySheet.map((row: any) => (
                    <tr key={row.employeeId}>
                      <td className="py-1.5 px-2 border border-[#E8ECF2] font-bold">{row.employeeName}</td>
                      {Array.from({ length: data.daysInMonth }, (_, i) => i + 1).map((d) => {
                        const code = row.days[d];
                        const clr = code === "P" ? "text-[#1F7A4D]" : code === "A" ? "text-[#931A23]" : code === "L" ? "text-[#008B9B]" : "text-[#94A0B0]";
                        return <td key={d} className={`text-center py-1 px-0.5 border border-[#E8ECF2] font-bold ${clr}`}>{code || "·"}</td>;
                      })}
                      <td className="text-center border border-[#E8ECF2] font-extrabold text-[#1F7A4D]">{row.present}</td>
                      <td className="text-center border border-[#E8ECF2] font-extrabold text-[#931A23]">{row.absent}</td>
                      <td className="text-center border border-[#E8ECF2] font-extrabold text-[#008B9B]">{row.leave}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === "report-shift-attendance" && (
        <div className="nmu-card p-5">
          <PrintHeader docTitle="تقرير حضور الفترات — Shift Attendance" />
          <SectionHeader
            title="Shift Attendance"
            icon={FileBarChart2}
            actions={
              <div className="flex gap-2 print:hidden">
                <button type="button" onClick={() => exportReportExcel(data.reports.shiftAttendanceReport, "shift_attendance")} className="nmu-btn-secondary py-1.5 text-[12px]"><FileSpreadsheet className="w-4 h-4 text-[#1F7A4D]" /><span>Excel</span></button>
                <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-4 h-4" /><span>طباعة</span></button>
              </div>
            }
          />
          <table className="w-full text-[12px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-3 font-bold">التاريخ</th>
                <th className="text-right py-2.5 px-3 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-3 font-bold">الفترة</th>
                <th className="text-right py-2.5 px-3 font-bold">دخول / خروج</th>
                <th className="text-right py-2.5 px-3 font-bold">تأخر / مبكر</th>
                <th className="text-right py-2.5 px-3 font-bold">ساعات العمل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.reports.shiftAttendanceReport.length === 0 ? (
                <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد بيانات في تقرير حضور الفترات بعد.</td></tr>
              ) : (
                data.reports.shiftAttendanceReport.map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-mono">{r.date}</td>
                    <td className="py-2 px-3 font-bold">{r.employeeName}</td>
                    <td className="py-2 px-3">{r.shiftName}</td>
                    <td className="py-2 px-3 font-mono">{r.checkInTime} / {r.checkOutTime}</td>
                    <td className="py-2 px-3">{r.lateMinutes} د / {r.earlyExitMinutes} د</td>
                    <td className="py-2 px-3 font-bold">{r.workingHours} س</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {view === "report-hours-utilization" && (
        <div className="nmu-card p-5">
          <SectionHeader title="استخدام ساعات الموظف على أساس الجدول الزمني (Employee Hours Utilization)" icon={Timer} />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-4 font-bold">القسم</th>
                <th className="text-right py-2.5 px-4 font-bold">إجمالي الساعات</th>
                <th className="text-right py-2.5 px-4 font-bold">نسبة الاستغلال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.reports.hoursUtilizationReport.length === 0 ? (
                <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد سجلات ساعات عمل لحساب الاستخدام بعد.</td></tr>
              ) : (
                data.reports.hoursUtilizationReport.map((u: any) => (
                  <tr key={u.employeeCode}>
                    <td className="py-2.5 px-4 font-bold">{u.employeeName}</td>
                    <td className="py-2.5 px-4">{u.departmentName}</td>
                    <td className="py-2.5 px-4 font-bold">{u.totalHours} ساعة</td>
                    <td className="py-2.5 px-4"><StatusBadge tone="info">{u.utilizationPct}%</StatusBadge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {view === "report-project-profitability" && (
        <div className="nmu-card p-5">
          <SectionHeader title="ربحية المشروع (Project Profitability)" icon={FileBarChart2} />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">المشروع</th>
                <th className="text-right py-2.5 px-4 font-bold">الساعات</th>
                <th className="text-right py-2.5 px-4 font-bold">قيمة الفوترة</th>
                <th className="text-right py-2.5 px-4 font-bold">التكلفة</th>
                <th className="text-right py-2.5 px-4 font-bold">الربحية / الهامش</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.reports.projectProfitabilityReport.length === 0 ? (
                <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد بيانات مشروعات في جداول الزمن بعد.</td></tr>
              ) : (
                data.reports.projectProfitabilityReport.map((p: any) => (
                  <tr key={p.project}>
                    <td className="py-2.5 px-4 font-bold">{p.project}</td>
                    <td className="py-2.5 px-4">{p.totalHours} س</td>
                    <td className="py-2.5 px-4">{formatEGP(p.billingAmount)}</td>
                    <td className="py-2.5 px-4">{formatEGP(p.costingAmount)}</td>
                    <td className="py-2.5 px-4 font-extrabold text-[#1F7A4D]">{formatEGP(p.grossMargin)} ({p.marginPct}%)</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {view === "report-holiday-work" && (
        <div className="nmu-card p-5">
          <SectionHeader
            title="الموظفون يعملون في يوم العطلة (Employees working on a holiday)"
            subtitle={`مسجل حالياً ${data.holidays.length} يوم عطلة رسمية في التقويم الجامعي`}
            icon={CalendarDays}
            actions={
              <button type="button" onClick={() => setHolidayModal(true)} className="nmu-btn-secondary py-1.5 text-[12px]">
                <Plus className="w-3.5 h-3.5" /><span>إضافة عطلة رسمية</span>
              </button>
            }
          />
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">التاريخ والعطلة</th>
                <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                <th className="text-right py-2.5 px-4 font-bold">القسم</th>
                <th className="text-right py-2.5 px-4 font-bold">دخول / خروج</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.reports.workingOnHolidayReport.length === 0 ? (
                <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا يوجد موظفون مسجلون كحاضرين خلال أيام العطلات الرسمية.</td></tr>
              ) : (
                data.reports.workingOnHolidayReport.map((h: any) => (
                  <tr key={h.id}>
                    <td className="py-2.5 px-4"><strong className="font-mono text-[#931A23]">{h.date}</strong> — {h.holidayDescription}</td>
                    <td className="py-2.5 px-4 font-bold">{h.employeeName}</td>
                    <td className="py-2.5 px-4">{h.departmentName}</td>
                    <td className="py-2.5 px-4 font-mono">{h.checkInTime} / {h.checkOutTime}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {SUBVIEW_LOG_CONFIG[view] && (
        <ScopedTabLogs
          docTypes={SUBVIEW_LOG_CONFIG[view]!.docTypes}
          title={SUBVIEW_LOG_CONFIG[view]!.title}
          refreshKey={logRefreshKey}
        />
      )}

      {/* ===================================================================== */}
      {/* ALL INLINE ACTION TABS FOR SHIFT & ATTENDANCE (NO POPUPS!)            */}
      {/* ===================================================================== */}
      <InlineTabPanel open={shiftTypeModal} onClose={() => setShiftTypeModal(false)} title="إضافة نوع فترة جديد (Shift Type)" backLabel="العودة لأنواع الفترات">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_SHIFT_TYPE", ...shiftForm }, "تم إضافة نوع الفترة", () => setShiftTypeModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <FieldLabel label="اسم الفترة" required><input value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="لون الـ Roster"><input type="color" value={shiftForm.color} onChange={(e) => setShiftForm({ ...shiftForm, color: e.target.value })} className="nmu-input h-10 p-1" /></FieldLabel>
            <FieldLabel label="وقت البدء"><input type="time" value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="وقت الانتهاء"><input type="time" value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="سماح التأخر (دقيقة)"><input type="number" value={shiftForm.lateGraceMinutes} onChange={(e) => setShiftForm({ ...shiftForm, lateGraceMinutes: e.target.value })} className="nmu-input" /></FieldLabel>
            <FieldLabel label="سماح الخروج المبكر (دقيقة)"><input type="number" value={shiftForm.earlyExitGraceMinutes} onChange={(e) => setShiftForm({ ...shiftForm, earlyExitGraceMinutes: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <label className="inline-flex items-center gap-2 text-[12px] font-bold">
            <input type="checkbox" checked={shiftForm.enableAutoAttendance} onChange={(e) => setShiftForm({ ...shiftForm, enableAutoAttendance: e.target.checked })} className="accent-[#931A23]" />
            <span>تفعيل الحضور التلقائي (Enable Auto Attendance)</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShiftTypeModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={shiftAssignModal} onClose={() => setShiftAssignModal(false)} title="تخصيص فترة لموظف (Shift Assignment)" backLabel="العودة لتخصيص الفترات">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_SHIFT_ASSIGNMENT", ...assignForm }, "تم تخصيص الفترة", () => setShiftAssignModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FieldLabel label="الموظف" required><select value={assignForm.employeeId} onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="نوع الفترة" required><select value={assignForm.shiftId} onChange={(e) => setAssignForm({ ...assignForm, shiftId: e.target.value })} className="nmu-input" required>{data.shiftTypes.map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></FieldLabel>
            <FieldLabel label="تاريخ البدء" required><input type="date" value={assignForm.startDate} onChange={(e) => setAssignForm({ ...assignForm, startDate: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="تاريخ الانتهاء"><input type="date" value={assignForm.endDate} onChange={(e) => setAssignForm({ ...assignForm, endDate: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShiftAssignModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={scheduleModal} onClose={() => setScheduleModal(false)} title="إضافة جدول فترات (Shift Schedule)" backLabel="العودة لجداول الفترات">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_SHIFT_SCHEDULE", ...scheduleForm }, "تم إضافة جدول الفترات", () => setScheduleModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FieldLabel label="اسم الجدول" required><input value={scheduleForm.name} onChange={(e) => setScheduleForm({ ...scheduleForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="نوع الفترة" required><select value={scheduleForm.shiftId} onChange={(e) => setScheduleForm({ ...scheduleForm, shiftId: e.target.value })} className="nmu-input" required>{data.shiftTypes.map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></FieldLabel>
            <FieldLabel label="أيام التكرار"><input value={scheduleForm.repeatOnDays} onChange={(e) => setScheduleForm({ ...scheduleForm, repeatOnDays: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setScheduleModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={scheduleAssignModal} onClose={() => setScheduleAssignModal(false)} title="جدول تخصيص الفترة (Shift Schedule Assignment)" backLabel="العودة">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_SHIFT_SCHEDULE_ASSIGNMENT", ...schedAssignForm }, "تم تخصيص جدول الفترات", () => setScheduleAssignModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="الموظف" required><select value={schedAssignForm.employeeId} onChange={(e) => setSchedAssignForm({ ...schedAssignForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="جدول الفترات" required><select value={schedAssignForm.shiftScheduleId} onChange={(e) => setSchedAssignForm({ ...schedAssignForm, shiftScheduleId: e.target.value })} className="nmu-input" required>{data.shiftSchedules.map((sc: any) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}</select></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setScheduleAssignModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={shiftReqModal} onClose={() => setShiftReqModal(false)} title="طلب التغيير (Shift Request)" backLabel="العودة لطلبات التغيير">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_SHIFT_REQUEST", ...shiftReqForm }, "تم تقديم طلب التغيير", () => setShiftReqModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FieldLabel label="الموظف" required><select value={shiftReqForm.employeeId} onChange={(e) => setShiftReqForm({ ...shiftReqForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="الفترة المطلوبة" required><select value={shiftReqForm.shiftId} onChange={(e) => setShiftReqForm({ ...shiftReqForm, shiftId: e.target.value })} className="nmu-input" required>{data.shiftTypes.map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></FieldLabel>
            <FieldLabel label="من تاريخ" required><input type="date" value={shiftReqForm.fromDate} onChange={(e) => setShiftReqForm({ ...shiftReqForm, fromDate: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="إلى تاريخ" required><input type="date" value={shiftReqForm.toDate} onChange={(e) => setShiftReqForm({ ...shiftReqForm, toDate: e.target.value })} className="nmu-input" required /></FieldLabel>
          </div>
          <FieldLabel label="السبب"><input value={shiftReqForm.reason} onChange={(e) => setShiftReqForm({ ...shiftReqForm, reason: e.target.value })} className="nmu-input" /></FieldLabel>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShiftReqModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={attModal} onClose={() => setAttModal(false)} title="إضافة الحضور (Add Attendance)" backLabel="العودة لسجل الحضور">
        <form onSubmit={handleAddSingleAttendance} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <FieldLabel label="الموظف" required><select value={singleAttForm.employeeId} onChange={(e) => setSingleAttForm({ ...singleAttForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="التاريخ" required><input type="date" value={singleAttForm.date} onChange={(e) => setSingleAttForm({ ...singleAttForm, date: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="الحالة">
              <select value={singleAttForm.status} onChange={(e) => setSingleAttForm({ ...singleAttForm, status: e.target.value })} className="nmu-input">
                <option value="PRESENT">حاضر</option>
                <option value="ABSENT">غائب</option>
                <option value="ON_LEAVE">في إجازة</option>
                <option value="HALF_DAY">نصف يوم</option>
                <option value="WORK_FROM_HOME">العمل من المنزل</option>
              </select>
            </FieldLabel>
            <FieldLabel label="وقت الحضور"><input type="time" value={singleAttForm.checkInTime} onChange={(e) => setSingleAttForm({ ...singleAttForm, checkInTime: e.target.value })} className="nmu-input" /></FieldLabel>
            <FieldLabel label="وقت الانصراف"><input type="time" value={singleAttForm.checkOutTime} onChange={(e) => setSingleAttForm({ ...singleAttForm, checkOutTime: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAttModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={attReqModal} onClose={() => setAttReqModal(false)} title="إضافة طلب حضور (Attendance Request)" backLabel="العودة لطلبات الحضور">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_ATTENDANCE_REQUEST", ...attReqForm }, "تم تقديم طلب الحضور", () => setAttReqModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FieldLabel label="الموظف" required><select value={attReqForm.employeeId} onChange={(e) => setAttReqForm({ ...attReqForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="من تاريخ" required><input type="date" value={attReqForm.fromDate} onChange={(e) => setAttReqForm({ ...attReqForm, fromDate: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="إلى تاريخ" required><input type="date" value={attReqForm.toDate} onChange={(e) => setAttReqForm({ ...attReqForm, toDate: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="السبب (Reason)">
              <select value={attReqForm.reason} onChange={(e) => setAttReqForm({ ...attReqForm, reason: e.target.value })} className="nmu-input">
                <option value="ON_DUTY">مأمورية / في الخدمة (On Duty)</option>
                <option value="WORK_FROM_HOME">العمل من المنزل (Work From Home)</option>
              </select>
            </FieldLabel>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-[12px] font-bold">
              <input type="checkbox" checked={attReqForm.isPaid} onChange={(e) => setAttReqForm({ ...attReqForm, isPaid: e.target.checked })} className="accent-[#931A23]" />
              <span>مدفوع الأجر (Paid)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[12px] font-bold">
              <input type="checkbox" checked={attReqForm.halfDay} onChange={(e) => setAttReqForm({ ...attReqForm, halfDay: e.target.checked })} className="accent-[#931A23]" />
              <span>نصف يوم</span>
            </label>
          </div>
          <FieldLabel label="التفاصيل"><input value={attReqForm.explanation} onChange={(e) => setAttReqForm({ ...attReqForm, explanation: e.target.value })} className="nmu-input" /></FieldLabel>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAttReqModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">تقديم الطلب</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={checkinModal} onClose={() => setCheckinModal(false)} title="إضافة بصمة (Employee Checkin)" backLabel="العودة لسجل البصمات">
        <form onSubmit={handleAddCheckin} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FieldLabel label="الموظف" required><select value={checkinForm.employeeId} onChange={(e) => setCheckinForm({ ...checkinForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="نوع السجل"><select value={checkinForm.logType} onChange={(e) => setCheckinForm({ ...checkinForm, logType: e.target.value })} className="nmu-input"><option value="IN">IN (دخول)</option><option value="OUT">OUT (خروج)</option></select></FieldLabel>
            <FieldLabel label="Device ID"><input value={checkinForm.deviceId} onChange={(e) => setCheckinForm({ ...checkinForm, deviceId: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
            <FieldLabel label="الوقت"><input dir="ltr" value={checkinForm.timestamp} onChange={(e) => setCheckinForm({ ...checkinForm, timestamp: e.target.value })} className="nmu-input text-left font-mono" required /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCheckinModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={timesheetModal} onClose={() => setTimesheetModal(false)} title="إضافة ساعات عمل (Timesheet)" backLabel="العودة لساعات العمل">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_TIMESHEET", ...tsForm }, "تم حفظ سجل ساعات العمل", () => setTimesheetModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <FieldLabel label="الموظف" required><select value={tsForm.employeeId} onChange={(e) => setTsForm({ ...tsForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
            <FieldLabel label="المشروع"><input value={tsForm.project} onChange={(e) => setTsForm({ ...tsForm, project: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="نوع النشاط"><input value={tsForm.activityType} onChange={(e) => setTsForm({ ...tsForm, activityType: e.target.value })} className="nmu-input" /></FieldLabel>
            <FieldLabel label="التاريخ"><input type="date" value={tsForm.date} onChange={(e) => setTsForm({ ...tsForm, date: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="عدد الساعات"><input type="number" step="0.5" value={tsForm.hours} onChange={(e) => setTsForm({ ...tsForm, hours: e.target.value })} className="nmu-input" required /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTimesheetModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>

      <InlineTabPanel open={holidayModal} onClose={() => setHolidayModal(false)} title="إضافة يوم عطلة رسمية (Holiday)" backLabel="العودة لتقرير العطلات">
        <form onSubmit={(e) => { e.preventDefault(); runCmd({ action: "CREATE_HOLIDAY", ...holidayForm }, "تم إضافة العطلة الرسمية", () => setHolidayModal(false)); }} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="التاريخ" required><input type="date" value={holidayForm.date} onChange={(e) => setHolidayForm({ ...holidayForm, date: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="وصف العطلة" required><input value={holidayForm.description} onChange={(e) => setHolidayForm({ ...holidayForm, description: e.target.value })} className="nmu-input" required /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setHolidayModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={busy} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </InlineTabPanel>
    </div>
  );
}
