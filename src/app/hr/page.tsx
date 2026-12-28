"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Users,
  Clock,
  ShieldCheck,
  CalendarDays,
  FileBarChart2,
  AlertTriangle,
  Wallet,
  Plus,
  Printer,
  CheckCircle2,
  XCircle,
  Search,
  Send,
  Fingerprint,
  FileSpreadsheet,
  Briefcase,
  TrendingUp,
  Award,
  Receipt,
  Scale,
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
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import {
  KpiCard,
  SectionHeader,
  StatusBadge,
  FieldLabel,
  Modal,
  PrintHeader,
  Toast,
} from "@/components/UiPrimitives";
import {
  formatEGP,
  EMPLOYMENT_TYPE_LABELS,
  ATTENDANCE_STATUS_LABELS,
  PERMISSION_STATUS_LABELS,
} from "@/lib/format";

type HrWorkspaceId =
  | "hr"
  | "recruitment"
  | "employee-lifecycle"
  | "performance"
  | "shift-attendance"
  | "expense-claims"
  | "leaves"
  | "employee-permission"
  | "attendance-reports"
  | "payroll"
  | "penalty-partially-paid"
  | "salary-payout"
  | "tax-benefits";

const WS_META: Record<HrWorkspaceId, { title: string; breadcrumb: string; subtitle: string; badge: string }> = {
  hr: {
    title: "الموارد البشرية (HR)",
    breadcrumb: "الموارد البشرية",
    subtitle: "ملفات الموظفين، الإدارات، الدرجات الوظيفية، وبيانات الحالة الوظيفية",
    badge: "HR",
  },
  recruitment: {
    title: "التوظيف (Recruitment)",
    breadcrumb: "الموارد البشرية / التوظيف",
    subtitle: "الوظائف الشاغرة، المتقدمين للوظائف، المقابلات الشخصية، وعروض وخطابات التعيين",
    badge: "Recruitment",
  },
  "employee-lifecycle": {
    title: "دورة حياة الموظف (Employee Lifecycle)",
    breadcrumb: "الموارد البشرية / دورة حياة الموظف",
    subtitle: "التسكين والتهيئة، الترقيات، النقل، التدريب، التظلمات، وإنهاء الخدمة",
    badge: "Lifecycle",
  },
  performance: {
    title: "أداء الموظفين (Performance)",
    breadcrumb: "الموارد البشرية / أداء",
    subtitle: "دورات التقييم السنوي، الأهداف الوظيفية، تقييم الأداء، ونقاط الطاقة",
    badge: "Performance",
  },
  "shift-attendance": {
    title: "الحضور والانصراف (Shift & Attendance)",
    breadcrumb: "الموارد البشرية / الحضور والانصراف",
    subtitle: "الورديات الخمسة للجامعة، بصمات الأجهزة (Employee Checkin)، وسجل الحضور اليومي",
    badge: "Shift & Attendance",
  },
  "expense-claims": {
    title: "المستحقات المالية (Expense Claims)",
    breadcrumb: "الموارد البشرية / المستحقات المالية",
    subtitle: "طلبات صرف النفقات والمأموريات، السلف والدفعات المقدمة للعاملين",
    badge: "Expense Claims",
  },
  leaves: {
    title: "الاجازات (Leaves)",
    breadcrumb: "الموارد البشرية / الاجازات",
    subtitle: "أنواع الإجازات (مع إعدادات الأثر الرجعي)، الأرصدة السنوية، وطلبات الإجازات",
    badge: "Leaves",
  },
  "employee-permission": {
    title: "اذونات الحضور والانصراف",
    breadcrumb: "الموارد البشرية / اذونات الحضور والانصراف",
    subtitle: "إعدادات الأذونات الشهرية واعتماد أذونات الموظفين على مستويين مع الربط بسجل الحضور",
    badge: "NMU Custom",
  },
  "attendance-reports": {
    title: "تقارير الحضور (Attendance Reports)",
    breadcrumb: "الموارد البشرية / تقارير الحضور",
    subtitle: "التقارير الستة المخصصة للجامعة: اليومي، التأخر، الانصراف المبكر، الغياب، عدم الانصراف، والمجمع",
    badge: "NMU Custom",
  },
  payroll: {
    title: "دفع الرواتب (Payroll)",
    breadcrumb: "دفع الرواتب",
    subtitle: "تشغيل مسيرات المرتبات الشهرية، سجل الرواتب، والربط المحاسبي التلقائي",
    badge: "Payroll",
  },
  "penalty-partially-paid": {
    title: "Penalty and Partially Paid",
    breadcrumb: "دفع الرواتب / Penalty and Partially Paid",
    subtitle: "الحضور اليدوي للمنتدبين والنسب الجزئية، إعدادات وأنواع الجزاءات، وجزاءات الموظفين",
    badge: "NMU Custom",
  },
  "salary-payout": {
    title: "صرف المرتبات (Salary Payout)",
    breadcrumb: "دفع الرواتب / صرف المرتبات",
    subtitle: "كشف Salary Register Net Pay، قسائم الرواتب، سياسات البدلات والمكافآت، والتحويلات البنكية",
    badge: "Salary Payout",
  },
  "tax-benefits": {
    title: "الضرائب & الفوائد (Tax & Benefits)",
    breadcrumb: "دفع الرواتب / الضرائب & الفوائد",
    subtitle: "شرائح ضريبة كسب العمل المصرية (قانون 7/2024)، حدود التأمينات الاجتماعية، والإعفاءات",
    badge: "hr_tax",
  },
};

const ATTENDANCE_REPORT_TYPES = [
  { id: "daily", label: "تقرير الحضور اليومي بالتاريخ" },
  { id: "late", label: "تقرير التأخر" },
  { id: "early_departure", label: "تقرير الانصراف قبل الموعد" },
  { id: "absence", label: "تقرير الغياب" },
  { id: "no_checkout", label: "تقرير عدم الانصراف" },
  { id: "daily_summary", label: "تقرير مجمع يومي" },
];

const EGYPT_TAX_SLABS = [
  { bracket: "الشريحة الأولى (معفاة)", range: "حتى 40,000 ج.م سنوياً (بعد 20,000 إعفاء شخصي)", rate: "0%" },
  { bracket: "الشريحة الثانية", range: "أكثر من 40,000 حتى 55,000 ج.م", rate: "10%" },
  { bracket: "الشريحة الثالثة", range: "أكثر من 55,000 حتى 70,000 ج.م", rate: "15%" },
  { bracket: "الشريحة الرابعة", range: "أكثر من 70,000 حتى 200,000 ج.م", rate: "20%" },
  { bracket: "الشريحة الخامسة", range: "أكثر من 200,000 حتى 400,000 ج.م", rate: "22.5%" },
  { bracket: "الشريحة السادسة", range: "أكثر من 400,000 حتى 1,200,000 ج.م", rate: "25%" },
  { bracket: "الشريحة السابعة", range: "أكثر من 1,200,000 ج.م سنوياً", rate: "27.5%" },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
function HrWorkspacesInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawWs = searchParams.get("ws") || "hr";
  const ws: HrWorkspaceId = (rawWs in WS_META ? rawWs : "hr") as HrWorkspaceId;
  const meta = WS_META[ws];

  const [month, setMonth] = useState("2026-12");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  // Filters
  const [empSearch, setEmpSearch] = useState("");
  const [empDeptFilter, setEmpDeptFilter] = useState("");

  // Attendance Reports
  const [repType, setRepType] = useState("daily");
  const [repFrom, setRepFrom] = useState("2026-12-01");
  const [repTo, setRepTo] = useState("2026-12-31");
  const [repDept, setRepDept] = useState("");
  const [repEmp, setRepEmp] = useState("");
  const [repData, setRepData] = useState<any>(null);

  // Modals
  const [empModal, setEmpModal] = useState(false);
  const [statementEmp, setStatementEmp] = useState<any>(null);
  const [slipModal, setSlipModal] = useState<any>(null);
  const [checkinModal, setCheckinModal] = useState(false);
  const [permModal, setPermModal] = useState(false);
  const [leaveModal, setLeaveModal] = useState(false);
  const [manualModal, setManualModal] = useState(false);
  const [penaltyModal, setPenaltyModal] = useState(false);
  const [policyModal, setPolicyModal] = useState(false);

  // Local interactive operational lists for Recruitment / Lifecycle / Performance / Expense Claims
  const [jobOpenings, setJobOpenings] = useState<Array<{ id: string; title: string; dept: string; status: string; date: string }>>([]);
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newJobDept, setNewJobDept] = useState("");

  const [expenseClaims, setExpenseClaims] = useState<Array<{ id: string; empName: string; type: string; amount: number; status: string; date: string }>>([]);
  const [expClaimForm, setExpClaimForm] = useState({ empName: "", type: "بدل سفر ومأمورية", amount: "" });

  // Forms
  const [empForm, setEmpForm] = useState({
    fullName: "",
    nationalId: "",
    email: "",
    phone: "",
    gender: "ذكر",
    employmentType: "FULL_TIME",
    departmentId: "",
    designation: "",
    gradeId: "",
    shiftId: "",
    costCenterId: "",
    requiredWorkingDays: "22",
    salaryPercent: "100",
    baseSalary: "9500",
    socialInsuranceNo: "",
    joiningDate: "2026-12-28",
  });

  const [checkinForm, setCheckinForm] = useState({
    employeeId: "",
    logType: "IN",
    timestamp: "2026-12-28 09:00:00",
    deviceId: "ZK-MAIN-GATE-01",
  });

  const [permForm, setPermForm] = useState({
    employeeId: "",
    permissionType: "MORNING",
    permissionDate: "2026-12-28",
    fromTime: "09:00",
    toTime: "11:00",
    reason: "",
  });

  const [leaveForm, setLeaveForm] = useState({
    employeeId: "",
    leaveTypeId: "",
    fromDate: "2026-12-28",
    toDate: "2026-12-29",
    reason: "",
  });

  const [manualForm, setManualForm] = useState({
    employeeId: "",
    month: "2026-12",
    requiredWorkingDays: "8",
    actualAttendedDays: "8",
    remarks: "",
  });

  const [penaltyForm, setPenaltyForm] = useState({
    employeeId: "",
    penaltyTypeId: "",
    applicableMonth: "2026-12",
    value: "1",
    description: "",
  });

  const [policyForm, setPolicyForm] = useState({
    policyKind: "ALLOWANCE",
    name: "",
    componentName: "",
    calculationBase: "GRADE_BASIC",
    ratePercent: "10",
    fixedAmount: "0",
  });

  const [payrollSlipType, setPayrollSlipType] = useState<"REGULAR" | "BONUS" | "BOTH">("REGULAR");
  const [postPayrollToGL, setPostPayrollToGL] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const notify = (msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hr/overview?month=${encodeURIComponent(month)}`);
      setData(await res.json());
    } catch {
      notify("تعذر تحميل بيانات الموارد البشرية", "danger");
    } finally {
      setLoading(false);
    }
  }, [month]);

  const loadReport = useCallback(async () => {
    const qs = new URLSearchParams({
      report: repType,
      fromDate: repFrom,
      toDate: repTo,
      ...(repDept ? { departmentId: repDept } : {}),
      ...(repEmp ? { employeeId: repEmp } : {}),
    });
    const res = await fetch(`/api/hr/attendance?${qs.toString()}`);
    if (res.ok) setRepData(await res.json());
  }, [repType, repFrom, repTo, repDept, repEmp]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (ws === "attendance-reports") loadReport();
  }, [ws, loadReport]);

  const filteredEmployees = useMemo(() => {
    if (!data?.employees) return [];
    return data.employees.filter((e: any) => {
      const matchSearch =
        !empSearch ||
        e.fullName.includes(empSearch) ||
        e.employeeCode.toLowerCase().includes(empSearch.toLowerCase()) ||
        e.nationalId.includes(empSearch) ||
        e.designation.includes(empSearch);
      const matchDept = !empDeptFilter || e.departmentId === empDeptFilter;
      return matchSearch && matchDept;
    });
  }, [data, empSearch, empDeptFilter]);

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(empForm),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setEmpModal(false);
    notify(`تم تسجيل الموظف ${out.employee.fullName} بنجاح`);
    loadData();
  }

  async function handleCreateCheckin(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "CHECKIN", ...checkinForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setCheckinModal(false);
    notify("تم تسجيل البصمة وتحديث سجل الحضور تلقائياً");
    loadData();
  }

  async function handleCreatePermission(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/permissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(permForm),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setPermModal(false);
    notify(`تم إنشاء الإذن رقم ${out.permission.code}`);
    loadData();
  }

  async function handlePermissionAction(id: string, action: "SUBMIT_FIRST" | "APPROVE_SECOND" | "REJECT") {
    const res = await fetch("/api/hr/permissions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const out = await res.json();
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    notify(
      action === "APPROVE_SECOND"
        ? "تم الاعتماد النهائي وربط الإذن بسجل الحضور تلقائياً"
        : action === "SUBMIT_FIRST"
          ? "تم الاعتماد الأول وإرسال الإذن للمعتمد الثاني"
          : "تم رفض الإذن"
    );
    loadData();
  }

  async function handleCreateLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(leaveForm),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setLeaveModal(false);
    notify(`تم تقديم طلب الإجازة ${out.application.code}`);
    loadData();
  }

  async function handleLeaveStatus(id: string, status: "APPROVED" | "REJECTED") {
    const res = await fetch("/api/hr/leaves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (!res.ok) return notify("تعذر تحديث حالة الإجازة", "danger");
    notify(status === "APPROVED" ? "تم اعتماد الإجازة" : "تم رفض طلب الإجازة");
    loadData();
  }

  async function handleCreateManualAttendance(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "MANUAL_ENTRY", ...manualForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setManualModal(false);
    notify("تم تسجيل الحضور اليدوي للموظف");
    loadData();
  }

  async function handleCreatePenalty(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/payroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_PENALTY", ...penaltyForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setPenaltyModal(false);
    notify(`تم تسجيل الجزاء بمبلغ ${formatEGP(out.penalty.calculatedAmount)}`);
    loadData();
  }

  async function handleCreatePolicy(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/hr/payroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_POLICY", ...policyForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setPolicyModal(false);
    notify("تم إضافة السياسة المالية");
    loadData();
  }

  async function handleGeneratePayroll() {
    setSubmitting(true);
    const res = await fetch("/api/hr/payroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "GENERATE_PAYROLL",
        month,
        slipType: payrollSlipType,
        postToGL: postPayrollToGL,
      }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    notify(
      out.journalCode
        ? `تم احتساب ${out.slips.length} قسيمة وترحيل القيد (${out.journalCode})`
        : `تم احتساب ${out.slips.length} قسيمة بنجاح`
    );
    loadData();
  }

  function exportAttendanceReportExcel() {
    const rows =
      repType === "daily_summary"
        ? (repData?.summary || []).map((s: any) => ({
            التاريخ: s.date,
            الإجمالي: s.total,
            حاضر: s.present,
            غائب: s.absent,
            إجازة: s.onLeave,
            متأخر: s.late,
            انصراف_مبكر: s.earlyExit,
            عدم_انصراف: s.noCheckout,
            بإذن: s.withPermission,
          }))
        : (repData?.records || []).map((r: any) => ({
            التاريخ: r.date,
            كود_الموظف: r.employee?.employeeCode,
            اسم_الموظف: r.employee?.fullName,
            الإدارة: r.employee?.department?.name || "—",
            الحالة: ATTENDANCE_STATUS_LABELS[r.status] || r.status,
            الحضور: r.checkInTime || "—",
            الانصراف: r.checkOutTime || "—",
            التأخر: r.lateMinutes,
            الانصراف_المبكر: r.earlyExitMinutes,
          }));
    const wb = XLSX.utils.book_new();
    const wsSheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, wsSheet, "AttendanceReport");
    XLSX.writeFile(wb, `nmu_attendance_${repType}_${repFrom}.xlsx`);
  }

  const totalNetPay = useMemo(
    () => (data?.salarySlips || []).reduce((s: number, r: any) => s + r.netPay, 0),
    [data]
  );
  const totalTax = useMemo(
    () => (data?.salarySlips || []).reduce((s: number, r: any) => s + r.incomeTax, 0),
    [data]
  );
  const totalEmpIns = useMemo(
    () => (data?.salarySlips || []).reduce((s: number, r: any) => s + r.employeeInsurance, 0),
    [data]
  );

  return (
    <NmuShell
      showSidebar
      activeWorkspaceId={ws}
      banner={
        <PageBanner
          breadcrumb={meta.breadcrumb}
          title={meta.title}
          subtitle={meta.subtitle}
          badge={meta.badge}
          actions={
            <div className="flex items-center gap-2">
              {["payroll", "salary-payout", "penalty-partially-paid"].includes(ws) && (
                <select
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="bg-white/15 border border-white/30 text-white rounded-[6px] px-3 py-2 text-[12px] font-bold"
                >
                  <option value="2026-12" className="text-[#0F2239]">ديسمبر 2026</option>
                  <option value="2027-01" className="text-[#0F2239]">يناير 2027</option>
                  <option value="2026-11" className="text-[#0F2239]">نوفمبر 2026</option>
                </select>
              )}
              <button type="button" onClick={() => setEmpModal(true)} className="nmu-btn-primary">
                <Plus className="w-4 h-4" />
                <span>تسجيل موظف جديد</span>
              </button>
            </div>
          }
        />
      }
    >
      {loading || !data ? (
        <div className="nmu-card p-10 text-center text-[13px] text-[#6B7787]">
          جاري تحميل بيانات القسم...
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. الموارد البشرية (HR) */}
          {ws === "hr" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <KpiCard label="الموظفون النشطون" value={data.employees.filter((e: any) => e.status === "ACTIVE").length} accentColor="#931A23" icon={Users} />
                <KpiCard label="الإدارات والأقسام" value={data.departments.length} accentColor="#0F2239" icon={Briefcase} />
                <KpiCard label="الدرجات الوظيفية" value={data.grades.length} accentColor="#008B9B" icon={Award} />
                <KpiCard label="طلبات الإجازة المفتوحة" value={data.leaveApplications.filter((l: any) => l.status === "OPEN").length} accentColor="#B45309" icon={CalendarDays} />
              </div>

              {/* Shortcuts Bar matching Intlaq HR Workspace */}
              <div className="nmu-card p-4">
                <p className="text-[12px] font-extrabold text-[#0F2239] mb-3">اختصارات الموارد البشرية</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEmpModal(true)} className="nmu-btn-secondary">الموظف (إضافة جديد)</button>
                  <button type="button" onClick={() => router.push("/hr?ws=leaves")} className="nmu-btn-secondary">طلب إجازة</button>
                  <button type="button" onClick={() => router.push("/hr?ws=shift-attendance")} className="nmu-btn-secondary">الحضور والانصراف</button>
                  <button type="button" onClick={() => router.push("/hr?ws=employee-permission")} className="nmu-btn-secondary">أذونات الحضور والانصراف</button>
                  <button type="button" onClick={() => router.push("/hr?ws=attendance-reports")} className="nmu-btn-secondary">تقارير الحضور (6)</button>
                </div>
              </div>

              {/* Employee Master List */}
              <div className="nmu-card p-5">
                <SectionHeader
                  title="سجل الموظفين (Employee Master)"
                  subtitle="البيانات الأساسية والرقم القومي والتأمينات ونسبة الراتب وطباعة بيان الحالة"
                  icon={Users}
                  actions={
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          value={empSearch}
                          onChange={(e) => setEmpSearch(e.target.value)}
                          placeholder="بحث بالاسم أو الكود..."
                          className="nmu-input pr-8 py-1.5 text-[12px] w-48"
                        />
                      </div>
                      <select value={empDeptFilter} onChange={(e) => setEmpDeptFilter(e.target.value)} className="nmu-input py-1.5 text-[12px] w-48">
                        <option value="">كل الإدارات</option>
                        {data.departments.map((d: any) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                  }
                />
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-3 px-3 font-bold">الكود</th>
                        <th className="text-right py-3 px-3 font-bold">الموظف والرقم القومي</th>
                        <th className="text-right py-3 px-3 font-bold">الإدارة</th>
                        <th className="text-right py-3 px-3 font-bold">التعاقد والنسبة</th>
                        <th className="text-right py-3 px-3 font-bold">الوردية</th>
                        <th className="text-right py-3 px-3 font-bold">الأساسي</th>
                        <th className="text-right py-3 px-3 font-bold">بيان حالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {filteredEmployees.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-[#6B7787]">
                            لا يوجد موظفون مسجلون حالياً — اضغط &quot;تسجيل موظف جديد&quot; للبدء.
                          </td>
                        </tr>
                      ) : (
                        filteredEmployees.map((emp: any) => (
                          <tr key={emp.id} className="hover:bg-[#F8F9FC]">
                            <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{emp.employeeCode}</td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-[#0F2239]">{emp.fullName}</p>
                              <p className="text-[11px] text-[#6B7787]">{emp.designation} • قومي: {emp.nationalId}</p>
                            </td>
                            <td className="py-2.5 px-3">{emp.department?.name || "—"}</td>
                            <td className="py-2.5 px-3">
                              <StatusBadge tone={emp.employmentType === "SECONDED" ? "warning" : "success"}>
                                {EMPLOYMENT_TYPE_LABELS[emp.employmentType] || emp.employmentType} ({emp.salaryPercent}%)
                              </StatusBadge>
                            </td>
                            <td className="py-2.5 px-3 text-[12px]">{emp.shift?.name || "—"}</td>
                            <td className="py-2.5 px-3 font-bold">{formatEGP(emp.baseSalary)}</td>
                            <td className="py-2.5 px-3">
                              <button type="button" onClick={() => setStatementEmp(emp)} className="nmu-btn-secondary py-1 px-2 text-[11px]">
                                <Printer className="w-3.5 h-3.5 text-[#931A23]" />
                                <span>طباعة</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* 2. التوظيف (Recruitment) */}
          {ws === "recruitment" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiCard label="الوظائف الشاغرة المفتوحة" value={jobOpenings.length} accentColor="#931A23" icon={Briefcase} />
                <KpiCard label="المتقدمون للوظائف (Job Applicants)" value={0} accentColor="#008B9B" icon={Users} />
                <KpiCard label="عروض التعيين (Job Offers)" value={0} accentColor="#1F7A4D" icon={CheckCircle2} />
              </div>

              <div className="nmu-card p-5">
                <SectionHeader
                  title="إدارة الوظائف الشاغرة (Job Openings & Staffing Plan)"
                  subtitle="مطابق لقسم التوظيف في Intlaq ERP: خطة التوظيف، إعلانات الوظائف، المتقدمين، المقابلات، وخطابات التعيين"
                  icon={Briefcase}
                />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newJobTitle.trim()) return;
                    setJobOpenings((prev) => [
                      {
                        id: `JO-${prev.length + 1}`,
                        title: newJobTitle.trim(),
                        dept: newJobDept || data.departments[0]?.name || "عام",
                        status: "مفتوحة",
                        date: new Date().toISOString().slice(0, 10),
                      },
                      ...prev,
                    ]);
                    setNewJobTitle("");
                    notify("تم فتح إعلان الوظيفة الشاغرة بنجاح");
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]"
                >
                  <input value={newJobTitle} onChange={(e) => setNewJobTitle(e.target.value)} placeholder="المسمى الوظيفي المطلوب..." className="nmu-input" required />
                  <select value={newJobDept} onChange={(e) => setNewJobDept(e.target.value)} className="nmu-input">
                    <option value="">اختر الإدارة / الكلية</option>
                    {data.departments.map((d: any) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                  <button type="submit" className="nmu-btn-primary">
                    <Plus className="w-4 h-4" />
                    <span>إضافة وظيفة شاغرة</span>
                  </button>
                </form>

                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                      <th className="text-right py-2.5 px-4 font-bold">المرجع</th>
                      <th className="text-right py-2.5 px-4 font-bold">الوظيفة الشاغرة</th>
                      <th className="text-right py-2.5 px-4 font-bold">الإدارة / الكلية</th>
                      <th className="text-right py-2.5 px-4 font-bold">تاريخ الإعلان</th>
                      <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECF2]">
                    {jobOpenings.length === 0 ? (
                      <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد وظائف شاغرة معلنة حالياً.</td></tr>
                    ) : (
                      jobOpenings.map((j) => (
                        <tr key={j.id}>
                          <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{j.id}</td>
                          <td className="py-2.5 px-4 font-bold text-[#0F2239]">{j.title}</td>
                          <td className="py-2.5 px-4">{j.dept}</td>
                          <td className="py-2.5 px-4 font-mono">{j.date}</td>
                          <td className="py-2.5 px-4"><StatusBadge tone="success">{j.status}</StatusBadge></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. دورة حياة الموظف (Employee Lifecycle) */}
          {ws === "employee-lifecycle" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiCard label="المعينون الجدد (Onboarding)" value={data.employees.length} accentColor="#1F7A4D" icon={Users} />
                <KpiCard label="الترقيات والنقل (Promotions & Transfers)" value={0} accentColor="#008B9B" icon={TrendingUp} />
                <KpiCard label="منتهية خدمتهم (Exits)" value={data.employees.filter((e: any) => e.status === "LEFT").length} accentColor="#931A23" icon={AlertTriangle} />
              </div>
              <div className="nmu-card p-5">
                <SectionHeader
                  title="مراحل دورة حياة الموظف بالجامعة"
                  subtitle="التسكين (Onboarding) • الترقيات والنقل • التظلمات (Grievances) • التدريب (Training Events) • تسوية نهاية الخدمة"
                  icon={TrendingUp}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-[12.5px]">
                  {[
                    { title: "التسكين والتهيئة (Employee Onboarding)", desc: "ربط تهيئة الموظفين الجدد وإعداد الحسابات والورديات" },
                    { title: "الترقيات والنقل (Promotion & Transfer)", desc: "تحديث الدرجات الوظيفية ونقل الموظفين بين الكليات والإدارات" },
                    { title: "البرامج التدريبية (Training Program & Events)", desc: "إدارة الدورات التدريبية ونتائج وتقييم المتدربين" },
                    { title: "الشكاوى والتظلمات (Employee Grievance)", desc: "استقبال ومتابعة تظلمات العاملين والبت فيها" },
                    { title: "ملخص العمل اليومي (Daily Work Summary)", desc: "تقارير الإنجاز اليومي لفرق العمل بالإدارات" },
                    { title: "إنهاء الخدمة (Full & Final Statement)", desc: "إخلاء الطرف والعُهد وتسوية المستحقات النهائية" },
                  ].map((card) => (
                    <div key={card.title} className="p-4 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC]">
                      <p className="font-extrabold text-[#0F2239]">{card.title}</p>
                      <p className="text-[11.5px] text-[#6B7787] mt-1">{card.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. أداء (Performance) */}
          {ws === "performance" && (
            <div className="nmu-card p-5">
              <SectionHeader
                title="إدارة الأداء والتقييم السنوي (Performance & Appraisals)"
                subtitle="نماذج التقييم (Appraisal Template) • دورات التقييم (Appraisal Cycle) • الأهداف (Goals) • التغذية الراجعة ونقاط الطاقة"
                icon={Award}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                <KpiCard label="دورات التقييم النشطة" value={1} sublabel="العام الجامعي 2026-2027" accentColor="#0F2239" icon={Award} />
                <KpiCard label="التقييمات المكتملة" value={0} accentColor="#1F7A4D" icon={CheckCircle2} />
                <KpiCard label="الأهداف المسجلة (Goals)" value={0} accentColor="#008B9B" icon={TrendingUp} />
              </div>
              <div className="p-6 rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-center text-[12.5px] text-[#6B7787]">
                لا توجد تقييمات أداء مسجلة بعد — بمجرد تسجيل الموظفين يمكنك إطلاق دورة التقييم السنوي من هنا.
              </div>
            </div>
          )}

          {/* 5. الحضور والانصراف (Shift & Attendance) */}
          {ws === "shift-attendance" && (
            <div className="space-y-6">
              <div className="nmu-card p-5">
                <SectionHeader
                  title="إحصائيات الحضور اليومي (Attendance Count)"
                  icon={Clock}
                  actions={
                    <button
                      type="button"
                      onClick={() => {
                        setCheckinForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                        setCheckinModal(true);
                      }}
                      className="nmu-btn-primary"
                    >
                      <Fingerprint className="w-4 h-4" />
                      <span>تسجيل بصمة (Employee Checkin)</span>
                    </button>
                  }
                />
                <div className="h-[240px] w-full" dir="ltr">
                  {data.attendanceTrend.length === 0 ? (
                    <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[13px] text-[#6B7787]">
                      لا توجد سجلات حضور مسجلة بعد — ابدأ بتسجيل الموظفين وبصمات الحضور من الأعلى
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.attendanceTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="present" name="حاضر" fill="#1F7A4D" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="late" name="متأخر" fill="#B45309" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="leave" name="إجازة" fill="#008B9B" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="absent" name="غائب" fill="#931A23" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* 5 Exact NMU Shifts */}
              <div className="nmu-card p-5">
                <SectionHeader title="الورديات المعتمدة بالجامعة (Shift Types)" icon={Clock} />
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">اسم الوردية</th>
                        <th className="text-right py-2.5 px-4 font-bold">البداية</th>
                        <th className="text-right py-2.5 px-4 font-bold">النهاية</th>
                        <th className="text-right py-2.5 px-4 font-bold">سماح التأخر</th>
                        <th className="text-right py-2.5 px-4 font-bold">النوع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.shifts.map((s: any) => (
                        <tr key={s.id}>
                          <td className="py-2.5 px-4 font-bold text-[#0F2239]">{s.name}</td>
                          <td className="py-2.5 px-4 font-mono">{s.startTime}</td>
                          <td className="py-2.5 px-4 font-mono">{s.endTime}</td>
                          <td className="py-2.5 px-4">{s.lateGraceMinutes} دقيقة</td>
                          <td className="py-2.5 px-4">
                            <StatusBadge tone={s.is24Hour ? "warning" : "info"}>
                              {s.is24Hour ? "24 ساعة" : "صباحية"}
                            </StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Attendance Log */}
              <div className="nmu-card p-5">
                <SectionHeader title="سجل الحضور والانصراف (Attendance)" icon={Fingerprint} />
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">التاريخ</th>
                        <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                        <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                        <th className="text-right py-2.5 px-4 font-bold">الحضور</th>
                        <th className="text-right py-2.5 px-4 font-bold">الانصراف</th>
                        <th className="text-right py-2.5 px-4 font-bold">مرجع الإذن</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.attendances.length === 0 ? (
                        <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد سجلات حضور مسجلة حالياً.</td></tr>
                      ) : (
                        data.attendances.slice(0, 30).map((a: any) => (
                          <tr key={a.id}>
                            <td className="py-2.5 px-4 font-mono">{a.date}</td>
                            <td className="py-2.5 px-4 font-bold">{a.employee?.fullName}</td>
                            <td className="py-2.5 px-4">
                              <StatusBadge tone={a.status === "PRESENT" ? "success" : a.status === "ABSENT" ? "danger" : "info"}>
                                {ATTENDANCE_STATUS_LABELS[a.status] || a.status}
                              </StatusBadge>
                            </td>
                            <td className="py-2.5 px-4 font-mono">{a.checkInTime || "—"}</td>
                            <td className="py-2.5 px-4 font-mono">{a.checkOutTime || "—"}</td>
                            <td className="py-2.5 px-4">{a.permissionCode || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 6. المستحقات المالية (Expense Claims) */}
          {ws === "expense-claims" && (
            <div className="nmu-card p-5">
              <SectionHeader
                title="طلبات النفقات والمستحقات المالية (Expense Claims & Advances)"
                subtitle="بدلات السفر والمأموريات والانتقالات والدفعات المقدمة للعاملين"
                icon={Receipt}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!expClaimForm.empName || !expClaimForm.amount) return;
                  setExpenseClaims((prev) => [
                    {
                      id: `EXP-${prev.length + 1}`,
                      empName: expClaimForm.empName,
                      type: expClaimForm.type,
                      amount: Number(expClaimForm.amount),
                      status: "قيد المراجعة",
                      date: new Date().toISOString().slice(0, 10),
                    },
                    ...prev,
                  ]);
                  setExpClaimForm({ empName: "", type: "بدل سفر ومأمورية", amount: "" });
                  notify("تم تسجيل طلب المستحقات المالية");
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-5 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]"
              >
                <input value={expClaimForm.empName} onChange={(e) => setExpClaimForm({ ...expClaimForm, empName: e.target.value })} placeholder="اسم الموظف..." className="nmu-input" required />
                <select value={expClaimForm.type} onChange={(e) => setExpClaimForm({ ...expClaimForm, type: e.target.value })} className="nmu-input">
                  <option value="بدل سفر ومأمورية">بدل سفر ومأمورية</option>
                  <option value="مشتريات نثرية">مشتريات نثرية</option>
                  <option value="انتقالات ومواصلات">انتقالات ومواصلات</option>
                </select>
                <input type="number" value={expClaimForm.amount} onChange={(e) => setExpClaimForm({ ...expClaimForm, amount: e.target.value })} placeholder="المبلغ (EGP)" className="nmu-input" required />
                <button type="submit" className="nmu-btn-primary">
                  <Plus className="w-4 h-4" />
                  <span>طلب مستحق مالي</span>
                </button>
              </form>
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                    <th className="text-right py-2.5 px-4 font-bold">الرقم</th>
                    <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                    <th className="text-right py-2.5 px-4 font-bold">نوع المصروف</th>
                    <th className="text-right py-2.5 px-4 font-bold">المبلغ</th>
                    <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECF2]">
                  {expenseClaims.length === 0 ? (
                    <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد طلبات مستحقات مالية حالياً.</td></tr>
                  ) : (
                    expenseClaims.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{c.id}</td>
                        <td className="py-2.5 px-4 font-bold">{c.empName}</td>
                        <td className="py-2.5 px-4">{c.type}</td>
                        <td className="py-2.5 px-4 font-bold">{formatEGP(c.amount)}</td>
                        <td className="py-2.5 px-4"><StatusBadge tone="warning">{c.status}</StatusBadge></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 7. الاجازات (Leaves) */}
          {ws === "leaves" && (
            <div className="space-y-6">
              <div className="nmu-card p-5">
                <SectionHeader
                  title="أنواع الإجازات وإعدادات الأثر الرجعي (leave_type_setting)"
                  icon={CalendarDays}
                  actions={
                    <button
                      type="button"
                      onClick={() => {
                        setLeaveForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "", leaveTypeId: data.leaveTypes[0]?.id || "" }));
                        setLeaveModal(true);
                      }}
                      className="nmu-btn-primary"
                    >
                      <Plus className="w-4 h-4" />
                      <span>تقديم طلب إجازة</span>
                    </button>
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {data.leaveTypes.map((lt: any) => (
                    <div key={lt.id} className="p-3.5 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC]">
                      <p className="text-[13px] font-extrabold text-[#0F2239]">{lt.name}</p>
                      <p className="text-[11.5px] text-[#6B7787] mt-1">الحد السنوي: {lt.maxDaysPerYear} يوم</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <StatusBadge tone={lt.isPaid ? "success" : "neutral"}>{lt.isPaid ? "مدفوعة" : "بدون أجر"}</StatusBadge>
                        <StatusBadge tone={lt.allowBackdated ? "info" : "warning"}>{lt.allowBackdated ? "أثر رجعي" : "بدون أثر رجعي"}</StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="nmu-card p-5">
                <SectionHeader title="طلبات الإجازات (Leave Applications)" icon={CalendarDays} />
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">رقم الطلب</th>
                        <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                        <th className="text-right py-2.5 px-4 font-bold">النوع</th>
                        <th className="text-right py-2.5 px-4 font-bold">الفترة</th>
                        <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                        <th className="text-right py-2.5 px-4 font-bold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.leaveApplications.length === 0 ? (
                        <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد طلبات إجازات مسجلة حالياً.</td></tr>
                      ) : (
                        data.leaveApplications.map((la: any) => (
                          <tr key={la.id}>
                            <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{la.code}</td>
                            <td className="py-2.5 px-4 font-bold">{la.employee?.fullName}</td>
                            <td className="py-2.5 px-4">{la.leaveType?.name}</td>
                            <td className="py-2.5 px-4 font-mono">{la.fromDate} ← {la.toDate} ({la.totalDays} يوم)</td>
                            <td className="py-2.5 px-4">
                              <StatusBadge tone={la.status === "APPROVED" ? "success" : la.status === "REJECTED" ? "danger" : "warning"}>
                                {la.status === "APPROVED" ? "معتمدة" : la.status === "REJECTED" ? "مرفوضة" : "قيد المراجعة"}
                              </StatusBadge>
                            </td>
                            <td className="py-2.5 px-4">
                              {la.status === "OPEN" ? (
                                <div className="flex gap-1.5">
                                  <button type="button" onClick={() => handleLeaveStatus(la.id, "APPROVED")} className="px-2.5 py-1 rounded-[5px] bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold">اعتماد</button>
                                  <button type="button" onClick={() => handleLeaveStatus(la.id, "REJECTED")} className="px-2.5 py-1 rounded-[5px] bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold">رفض</button>
                                </div>
                              ) : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 8. اذونات الحضور والانصراف (employee_permission) */}
          {ws === "employee-permission" && (
            <div className="nmu-card p-5">
              <SectionHeader
                title="اذونات الحضور والانصراف (إعدادات الأذونات + إذن الموظف)"
                subtitle={`الحد الشهري: ${data.settings?.maxPermissionsPerMonth ?? 2} إذن شهرياً • المعتمد الثاني: ${data.settings?.permissionSecondApprover}`}
                icon={ShieldCheck}
                actions={
                  <button
                    type="button"
                    onClick={() => {
                      setPermForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                      setPermModal(true);
                    }}
                    className="nmu-btn-primary"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إذن موظف جديد</span>
                  </button>
                }
              />
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                      <th className="text-right py-3 px-4 font-bold">رقم الإذن</th>
                      <th className="text-right py-3 px-4 font-bold">الموظف</th>
                      <th className="text-right py-3 px-4 font-bold">النوع والتاريخ</th>
                      <th className="text-right py-3 px-4 font-bold">المدة</th>
                      <th className="text-right py-3 px-4 font-bold">الحالة</th>
                      <th className="text-right py-3 px-4 font-bold">الاعتماد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECF2]">
                    {data.permissions.length === 0 ? (
                      <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد أذونات حضور أو انصراف مسجلة حالياً.</td></tr>
                    ) : (
                      data.permissions.map((p: any) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{p.code}</td>
                          <td className="py-2.5 px-4 font-bold">{p.employee?.fullName}</td>
                          <td className="py-2.5 px-4">{p.permissionType === "MORNING" ? "صباحي" : "مسائي"} ({p.permissionDate})</td>
                          <td className="py-2.5 px-4 font-mono">{p.fromTime} – {p.toTime}</td>
                          <td className="py-2.5 px-4">
                            <StatusBadge tone={p.status === "APPROVED" ? "success" : p.status === "WAITING_SECOND_APPROVAL" ? "info" : p.status === "REJECTED" ? "danger" : "warning"}>
                              {PERMISSION_STATUS_LABELS[p.status] || p.status}
                            </StatusBadge>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex gap-1.5">
                              {p.status === "DRAFT" && (
                                <button type="button" onClick={() => handlePermissionAction(p.id, "SUBMIT_FIRST")} className="px-2.5 py-1 rounded bg-[#E0F7FA] text-[#008B9B] text-[11px] font-bold inline-flex items-center gap-1">
                                  <Send className="w-3 h-3" /><span>اعتماد أول</span>
                                </button>
                              )}
                              {p.status === "WAITING_SECOND_APPROVAL" && (
                                <button type="button" onClick={() => handlePermissionAction(p.id, "APPROVE_SECOND")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /><span>اعتماد نهائي</span>
                                </button>
                              )}
                              {["DRAFT", "WAITING_SECOND_APPROVAL"].includes(p.status) && (
                                <button type="button" onClick={() => handlePermissionAction(p.id, "REJECT")} className="px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold inline-flex items-center gap-1">
                                  <XCircle className="w-3 h-3" /><span>رفض</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 9. تقارير الحضور (attendance_reports — 6 reports) */}
          {ws === "attendance-reports" && (
            <div className="space-y-5">
              <PrintHeader docTitle={ATTENDANCE_REPORT_TYPES.find((r) => r.id === repType)?.label || "تقرير الحضور"} subtitle={`من ${repFrom} إلى ${repTo}`} />
              <div className="nmu-card p-4 print:hidden">
                <div className="flex flex-wrap gap-2 mb-4">
                  {ATTENDANCE_REPORT_TYPES.map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setRepType(rt.id)}
                      className={`px-3 py-2 rounded-[6px] text-[12px] font-bold border ${
                        repType === rt.id ? "bg-[#931A23] text-white border-[#931A23]" : "bg-white text-[#0F2239] border-[#DCE2EB]"
                      }`}
                    >
                      {rt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                  <FieldLabel label="من تاريخ"><input type="date" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} className="nmu-input" /></FieldLabel>
                  <FieldLabel label="إلى تاريخ"><input type="date" value={repTo} onChange={(e) => setRepTo(e.target.value)} className="nmu-input" /></FieldLabel>
                  <FieldLabel label="الإدارة">
                    <select value={repDept} onChange={(e) => setRepDept(e.target.value)} className="nmu-input">
                      <option value="">الكل</option>
                      {data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </FieldLabel>
                  <FieldLabel label="الموظف">
                    <select value={repEmp} onChange={(e) => setRepEmp(e.target.value)} className="nmu-input">
                      <option value="">الكل</option>
                      {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                    </select>
                  </FieldLabel>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => window.print()} className="nmu-btn-primary flex-1"><Printer className="w-4 h-4" /><span>طباعة</span></button>
                    <button type="button" onClick={exportAttendanceReportExcel} className="nmu-btn-secondary"><FileSpreadsheet className="w-4 h-4 text-[#1F7A4D]" /></button>
                  </div>
                </div>
              </div>

              <div className="nmu-card p-5">
                <SectionHeader title={ATTENDANCE_REPORT_TYPES.find((r) => r.id === repType)?.label || "التقرير"} icon={FileBarChart2} />
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">التاريخ</th>
                        <th className="text-right py-2.5 px-4 font-bold">الموظف / الإجمالي</th>
                        <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                        <th className="text-right py-2.5 px-4 font-bold">الحضور</th>
                        <th className="text-right py-2.5 px-4 font-bold">الانصراف</th>
                        <th className="text-right py-2.5 px-4 font-bold">التأخر (د)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {(repData?.records || []).length === 0 ? (
                        <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد بيانات حضور مطابقة لهذه الفترة.</td></tr>
                      ) : (
                        (repData?.records || []).map((r: any) => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4 font-mono">{r.date}</td>
                            <td className="py-2.5 px-4 font-bold">{r.employee?.fullName}</td>
                            <td className="py-2.5 px-4">{ATTENDANCE_STATUS_LABELS[r.status] || r.status}</td>
                            <td className="py-2.5 px-4 font-mono">{r.checkInTime || "—"}</td>
                            <td className="py-2.5 px-4 font-mono">{r.checkOutTime || "—"}</td>
                            <td className="py-2.5 px-4 font-bold text-[#B45309]">{r.lateMinutes || "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 10. دفع الرواتب (Payroll) & 12. صرف المرتبات (Salary Payout) */}
          {(ws === "payroll" || ws === "salary-payout") && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiCard label={`صافي رواتب ${month}`} value={formatEGP(totalNetPay)} sublabel={`${data.salarySlips.length} قسيمة`} accentColor="#1F7A4D" icon={Wallet} />
                <KpiCard label="إجمالي ضريبة كسب العمل" value={formatEGP(totalTax)} accentColor="#931A23" icon={Scale} />
                <KpiCard label="تأمينات العاملين (11%)" value={formatEGP(totalEmpIns)} accentColor="#0F2239" icon={ShieldCheck} />
              </div>

              <div className="nmu-card p-5 print:hidden">
                <SectionHeader
                  title="تشغيل مسيّر الرواتب (Payroll Entry & Salary Policies)"
                  icon={Wallet}
                  actions={
                    <button type="button" onClick={() => setPolicyModal(true)} className="nmu-btn-secondary">
                      <Plus className="w-4 h-4" /><span>إضافة سياسة بدل / مكافأة</span>
                    </button>
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-4 bg-[#F8FAFC] border border-[#E8ECF2] rounded-[8px] p-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex gap-1.5">
                      {(["REGULAR", "BONUS", "BOTH"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setPayrollSlipType(t)}
                          className={`px-3 py-1.5 rounded-[6px] text-[12px] font-bold border ${
                            payrollSlipType === t ? "bg-[#931A23] text-white border-[#931A23]" : "bg-white text-[#0F2239] border-[#DCE2EB]"
                          }`}
                        >
                          {t === "REGULAR" ? "مرتب أساسي" : t === "BONUS" ? "مكافأة استثنائية" : "مرتب + مكافأة"}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 text-[12px] font-semibold">
                      <input type="checkbox" checked={postPayrollToGL} onChange={(e) => setPostPayrollToGL(e.target.checked)} className="accent-[#931A23]" />
                      <span>ترحيل قيد الاستحقاق للمحاسبة (GL)</span>
                    </label>
                  </div>
                  <button type="button" disabled={submitting} onClick={handleGeneratePayroll} className="nmu-btn-primary">
                    <Wallet className="w-4 h-4" />
                    <span>{submitting ? "جاري الاحتساب..." : `إصدار رواتب ${month}`}</span>
                  </button>
                </div>
              </div>

              <div className="nmu-card p-5">
                <PrintHeader docTitle={`كشف صافي الرواتب — Salary Register Net Pay (${month})`} />
                <SectionHeader
                  title={`Salary Register Net Pay — ${month}`}
                  icon={FileBarChart2}
                  actions={<button type="button" onClick={() => window.print()} className="nmu-btn-secondary"><Printer className="w-4 h-4 text-[#931A23]" /><span>طباعة</span></button>}
                />
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-3 font-bold">الموظف</th>
                        <th className="text-right py-2.5 px-3 font-bold">الاستحقاقات</th>
                        <th className="text-right py-2.5 px-3 font-bold">الخاضع للتأمين</th>
                        <th className="text-right py-2.5 px-3 font-bold">تأمين 11%</th>
                        <th className="text-right py-2.5 px-3 font-bold">كسب العمل</th>
                        <th className="text-right py-2.5 px-3 font-bold">صافي المرتب</th>
                        <th className="text-right py-2.5 px-3 font-bold print:hidden">القسيمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.salarySlips.length === 0 ? (
                        <tr><td colSpan={7} className="py-7 text-center text-[#6B7787]">لا توجد قسائم رواتب مصدرة لهذا الشهر بعد.</td></tr>
                      ) : (
                        data.salarySlips.map((s: any) => (
                          <tr key={s.id}>
                            <td className="py-2.5 px-3 font-bold">{s.employee?.fullName}</td>
                            <td className="py-2.5 px-3">{formatEGP(s.totalEarnings)}</td>
                            <td className="py-2.5 px-3 text-[#6B7787]">{formatEGP(s.insurableAmount)}</td>
                            <td className="py-2.5 px-3 text-[#B45309]">{formatEGP(s.employeeInsurance)}</td>
                            <td className="py-2.5 px-3 text-[#931A23]">{formatEGP(s.incomeTax)}</td>
                            <td className="py-2.5 px-3 font-extrabold text-[#1F7A4D]">{formatEGP(s.netPay)}</td>
                            <td className="py-2.5 px-3 print:hidden">
                              <button type="button" onClick={() => setSlipModal(s)} className="nmu-btn-secondary py-1 px-2 text-[11px]">عرض</button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 11. Penalty and Partially Paid */}
          {ws === "penalty-partially-paid" && (
            <div className="space-y-6">
              <div className="nmu-card p-5">
                <SectionHeader
                  title="الحضور اليدوي (Manual Attendance Entry)"
                  icon={Clock}
                  actions={
                    <button
                      type="button"
                      onClick={() => {
                        setManualForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "" }));
                        setManualModal(true);
                      }}
                      className="nmu-btn-primary"
                    >
                      <Plus className="w-4 h-4" /><span>إدخال حضور يدوي</span>
                    </button>
                  }
                />
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                      <th className="text-right py-2.5 px-4 font-bold">المرجع</th>
                      <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                      <th className="text-right py-2.5 px-4 font-bold">الشهر</th>
                      <th className="text-right py-2.5 px-4 font-bold">المطلوب / الفعلي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECF2]">
                    {data.manualEntries.length === 0 ? (
                      <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد إدخالات حضور يدوي حالياً.</td></tr>
                    ) : (
                      data.manualEntries.map((m: any) => (
                        <tr key={m.id}>
                          <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{m.code}</td>
                          <td className="py-2.5 px-4 font-bold">{m.employee?.fullName}</td>
                          <td className="py-2.5 px-4 font-mono">{m.month}</td>
                          <td className="py-2.5 px-4">{m.actualAttendedDays} / {m.requiredWorkingDays} يوم</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="nmu-card p-5">
                <SectionHeader
                  title="جزاءات الموظفين (Employee Penalty & Penalty Settings)"
                  icon={AlertTriangle}
                  actions={
                    <button
                      type="button"
                      onClick={() => {
                        setPenaltyForm((f) => ({ ...f, employeeId: data.employees[0]?.id || "", penaltyTypeId: data.penaltyTypes[0]?.id || "" }));
                        setPenaltyModal(true);
                      }}
                      className="nmu-btn-primary"
                    >
                      <Plus className="w-4 h-4" /><span>تسجيل جزاء</span>
                    </button>
                  }
                />
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                      <th className="text-right py-2.5 px-4 font-bold">الكود</th>
                      <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                      <th className="text-right py-2.5 px-4 font-bold">نوع الجزاء</th>
                      <th className="text-right py-2.5 px-4 font-bold">المبلغ</th>
                      <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECF2]">
                    {data.penalties.length === 0 ? (
                      <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد جزاءات مسجلة حالياً.</td></tr>
                    ) : (
                      data.penalties.map((pen: any) => (
                        <tr key={pen.id}>
                          <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{pen.code}</td>
                          <td className="py-2.5 px-4 font-bold">{pen.employee?.fullName}</td>
                          <td className="py-2.5 px-4">{pen.penaltyType?.name}</td>
                          <td className="py-2.5 px-4 font-bold text-[#931A23]">{formatEGP(pen.calculatedAmount)}</td>
                          <td className="py-2.5 px-4"><StatusBadge tone={pen.isApplied ? "success" : "warning"}>{pen.isApplied ? "مطبّق" : "قيد التطبيق"}</StatusBadge></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 13. الضرائب & الفوائد (Tax & Benefits) */}
          {ws === "tax-benefits" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiCard label="الإعفاء الشخصي السنوي" value="20,000 ج.م" accentColor="#1F7A4D" icon={ShieldCheck} />
                <KpiCard label="حصة العامل / الجامعة بالتأمينات" value="11% / 18.75%" sublabel="قانون 148 لسنة 2019" accentColor="#0F2239" icon={Scale} />
                <KpiCard label="الحد التأميني (أدنى / أقصى)" value="2,300 – 14,500" sublabel="ج.م شهرياً" accentColor="#008B9B" icon={Wallet} />
              </div>

              <div className="nmu-card p-5">
                <SectionHeader
                  title="شرائح ضريبة كسب العمل المصرية (Income Tax Slab — hr_tax)"
                  subtitle="الشرائح الضريبية المطبقة تلقائياً داخل محرك احتساب الرواتب"
                  icon={Scale}
                />
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                      <th className="text-right py-2.5 px-4 font-bold">الشريحة</th>
                      <th className="text-right py-2.5 px-4 font-bold">وعاء الدخل السنوي الخاضع للضريبة</th>
                      <th className="text-right py-2.5 px-4 font-bold">نسبة الضريبة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECF2]">
                    {EGYPT_TAX_SLABS.map((s) => (
                      <tr key={s.bracket}>
                        <td className="py-2.5 px-4 font-bold text-[#0F2239]">{s.bracket}</td>
                        <td className="py-2.5 px-4">{s.range}</td>
                        <td className="py-2.5 px-4"><StatusBadge tone="crimson">{s.rate}</StatusBadge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODALS */}
      <Modal open={empModal} onClose={() => setEmpModal(false)} title="تسجيل بيانات موظف جديد">
        <form onSubmit={handleCreateEmployee} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FieldLabel label="الاسم الكامل بالعربية" required><input value={empForm.fullName} onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="الرقم القومي" required><input value={empForm.nationalId} onChange={(e) => setEmpForm({ ...empForm, nationalId: e.target.value })} className="nmu-input font-mono" required /></FieldLabel>
            <FieldLabel label="المسمى الوظيفي" required><input value={empForm.designation} onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="البريد الجامعي"><input type="email" dir="ltr" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} className="nmu-input text-left bg-[#FFF5F6]" /></FieldLabel>
            <FieldLabel label="الإدارة / الكلية">
              <select value={empForm.departmentId} onChange={(e) => setEmpForm({ ...empForm, departmentId: e.target.value })} className="nmu-input">
                <option value="">اختر الإدارة</option>
                {(data?.departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </FieldLabel>
            <FieldLabel label="الوردية">
              <select value={empForm.shiftId} onChange={(e) => setEmpForm({ ...empForm, shiftId: e.target.value })} className="nmu-input">
                <option value="">اختر الوردية</option>
                {(data?.shifts || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </FieldLabel>
            <FieldLabel label="الراتب الأساسي (EGP)"><input type="number" value={empForm.baseSalary} onChange={(e) => setEmpForm({ ...empForm, baseSalary: e.target.value })} className="nmu-input" /></FieldLabel>
            <FieldLabel label="نسبة الراتب (%)"><input type="number" value={empForm.salaryPercent} onChange={(e) => setEmpForm({ ...empForm, salaryPercent: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEmpModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الموظف</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(statementEmp)} onClose={() => setStatementEmp(null)} title="بيان حالة وظيفية (emp_statement)" subtitle={statementEmp?.fullName}>
        {statementEmp && (
          <div className="space-y-4 text-[12.5px]">
            <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]">
              <div><span className="text-[#6B7787]">الاسم:</span> <strong>{statementEmp.fullName}</strong></div>
              <div><span className="text-[#6B7787]">الرقم القومي:</span> <strong className="font-mono">{statementEmp.nationalId}</strong></div>
              <div><span className="text-[#6B7787]">الوظيفة:</span> <strong>{statementEmp.designation}</strong></div>
              <div><span className="text-[#6B7787]">الإدارة:</span> <strong>{statementEmp.department?.name || "—"}</strong></div>
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => setStatementEmp(null)} className="nmu-btn-secondary">إغلاق</button>
              <button type="button" onClick={() => window.print()} className="nmu-btn-primary"><Printer className="w-4 h-4" /><span>طباعة</span></button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(slipModal)} onClose={() => setSlipModal(null)} title={`مفردات مرتب ${slipModal?.month || ""}`} subtitle={slipModal?.employee?.fullName}>
        {slipModal && (
          <div className="space-y-3 text-[12.5px]">
            <div className="flex justify-between"><span>إجمالي الاستحقاقات:</span><strong>{formatEGP(slipModal.totalEarnings)}</strong></div>
            <div className="flex justify-between"><span>إجمالي الاستقطاعات:</span><strong className="text-[#931A23]">{formatEGP(slipModal.totalDeductions)}</strong></div>
            <div className="flex justify-between font-extrabold text-[#1F7A4D] border-t pt-2"><span>صافي الراتب:</span><span>{formatEGP(slipModal.netPay)}</span></div>
            <div className="flex justify-end gap-2 print:hidden">
              <button type="button" onClick={() => setSlipModal(null)} className="nmu-btn-secondary">إغلاق</button>
              <button type="button" onClick={() => window.print()} className="nmu-btn-primary"><Printer className="w-4 h-4" /><span>طباعة</span></button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={checkinModal} onClose={() => setCheckinModal(false)} title="تسجيل بصمة (Employee Checkin)">
        <form onSubmit={handleCreateCheckin} className="space-y-4">
          <FieldLabel label="الموظف" required>
            <select value={checkinForm.employeeId} onChange={(e) => setCheckinForm({ ...checkinForm, employeeId: e.target.value })} className="nmu-input" required>
              {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="النوع"><select value={checkinForm.logType} onChange={(e) => setCheckinForm({ ...checkinForm, logType: e.target.value })} className="nmu-input"><option value="IN">دخول (IN)</option><option value="OUT">انصراف (OUT)</option></select></FieldLabel>
            <FieldLabel label="جهاز البصمة"><input value={checkinForm.deviceId} onChange={(e) => setCheckinForm({ ...checkinForm, deviceId: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
          </div>
          <FieldLabel label="التوقيت"><input dir="ltr" value={checkinForm.timestamp} onChange={(e) => setCheckinForm({ ...checkinForm, timestamp: e.target.value })} className="nmu-input text-left font-mono" required /></FieldLabel>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCheckinModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </Modal>

      <Modal open={permModal} onClose={() => setPermModal(false)} title="طلب إذن حضور / انصراف جديد">
        <form onSubmit={handleCreatePermission} className="space-y-4">
          <FieldLabel label="الموظف" required>
            <select value={permForm.employeeId} onChange={(e) => setPermForm({ ...permForm, employeeId: e.target.value })} className="nmu-input" required>
              {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="النوع"><select value={permForm.permissionType} onChange={(e) => setPermForm({ ...permForm, permissionType: e.target.value })} className="nmu-input"><option value="MORNING">صباحي</option><option value="EVENING">مسائي</option></select></FieldLabel>
            <FieldLabel label="التاريخ"><input type="date" value={permForm.permissionDate} onChange={(e) => setPermForm({ ...permForm, permissionDate: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="من"><input type="time" value={permForm.fromTime} onChange={(e) => setPermForm({ ...permForm, fromTime: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="إلى"><input type="time" value={permForm.toTime} onChange={(e) => setPermForm({ ...permForm, toTime: e.target.value })} className="nmu-input" required /></FieldLabel>
          </div>
          <FieldLabel label="السبب"><input value={permForm.reason} onChange={(e) => setPermForm({ ...permForm, reason: e.target.value })} className="nmu-input" /></FieldLabel>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPermModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </Modal>

      <Modal open={leaveModal} onClose={() => setLeaveModal(false)} title="تقديم طلب إجازة">
        <form onSubmit={handleCreateLeave} className="space-y-4">
          <FieldLabel label="الموظف" required>
            <select value={leaveForm.employeeId} onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })} className="nmu-input" required>
              {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
            </select>
          </FieldLabel>
          <FieldLabel label="نوع الإجازة" required>
            <select value={leaveForm.leaveTypeId} onChange={(e) => setLeaveForm({ ...leaveForm, leaveTypeId: e.target.value })} className="nmu-input" required>
              {(data?.leaveTypes || []).map((lt: any) => <option key={lt.id} value={lt.id}>{lt.name}</option>)}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="من تاريخ"><input type="date" value={leaveForm.fromDate} onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })} className="nmu-input" required /></FieldLabel>
            <FieldLabel label="إلى تاريخ"><input type="date" value={leaveForm.toDate} onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })} className="nmu-input" required /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLeaveModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">تقديم</button>
          </div>
        </form>
      </Modal>

      <Modal open={manualModal} onClose={() => setManualModal(false)} title="إدخال حضور يدوي">
        <form onSubmit={handleCreateManualAttendance} className="space-y-4">
          <FieldLabel label="الموظف" required>
            <select value={manualForm.employeeId} onChange={(e) => setManualForm({ ...manualForm, employeeId: e.target.value })} className="nmu-input" required>
              {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-3 gap-3">
            <FieldLabel label="الشهر"><input value={manualForm.month} onChange={(e) => setManualForm({ ...manualForm, month: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
            <FieldLabel label="المطلوب"><input type="number" value={manualForm.requiredWorkingDays} onChange={(e) => setManualForm({ ...manualForm, requiredWorkingDays: e.target.value })} className="nmu-input" /></FieldLabel>
            <FieldLabel label="الفعلي"><input type="number" value={manualForm.actualAttendedDays} onChange={(e) => setManualForm({ ...manualForm, actualAttendedDays: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setManualModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </Modal>

      <Modal open={penaltyModal} onClose={() => setPenaltyModal(false)} title="تسجيل جزاء إداري">
        <form onSubmit={handleCreatePenalty} className="space-y-4">
          <FieldLabel label="الموظف" required>
            <select value={penaltyForm.employeeId} onChange={(e) => setPenaltyForm({ ...penaltyForm, employeeId: e.target.value })} className="nmu-input" required>
              {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
            </select>
          </FieldLabel>
          <FieldLabel label="نوع الجزاء" required>
            <select value={penaltyForm.penaltyTypeId} onChange={(e) => setPenaltyForm({ ...penaltyForm, penaltyTypeId: e.target.value })} className="nmu-input" required>
              {(data?.penaltyTypes || []).map((pt: any) => <option key={pt.id} value={pt.id}>{pt.name}</option>)}
            </select>
          </FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="الشهر"><input value={penaltyForm.applicableMonth} onChange={(e) => setPenaltyForm({ ...penaltyForm, applicableMonth: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
            <FieldLabel label="القيمة"><input type="number" step="0.5" value={penaltyForm.value} onChange={(e) => setPenaltyForm({ ...penaltyForm, value: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPenaltyModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </Modal>

      <Modal open={policyModal} onClose={() => setPolicyModal(false)} title="إضافة سياسة بدل أو مكافأة">
        <form onSubmit={handleCreatePolicy} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="النوع"><select value={policyForm.policyKind} onChange={(e) => setPolicyForm({ ...policyForm, policyKind: e.target.value })} className="nmu-input"><option value="ALLOWANCE">بدل</option><option value="BONUS">مكافأة</option></select></FieldLabel>
            <FieldLabel label="الأساس"><select value={policyForm.calculationBase} onChange={(e) => setPolicyForm({ ...policyForm, calculationBase: e.target.value })} className="nmu-input"><option value="GRADE_BASIC">نسبة من الأساسي</option><option value="FIXED">مبلغ ثابت</option></select></FieldLabel>
          </div>
          <FieldLabel label="اسم السياسة" required><input value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
          <div className="grid grid-cols-2 gap-3">
            <FieldLabel label="النسبة (%)"><input type="number" value={policyForm.ratePercent} onChange={(e) => setPolicyForm({ ...policyForm, ratePercent: e.target.value })} className="nmu-input" /></FieldLabel>
            <FieldLabel label="المبلغ الثابت"><input type="number" value={policyForm.fixedAmount} onChange={(e) => setPolicyForm({ ...policyForm, fixedAmount: e.target.value })} className="nmu-input" /></FieldLabel>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPolicyModal(false)} className="nmu-btn-secondary">إلغاء</button>
            <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ</button>
          </div>
        </form>
      </Modal>

      <Toast message={toast?.msg || null} tone={toast?.tone} onClose={() => setToast(null)} />
    </NmuShell>
  );
}

export default function HrModulePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-[#6B7787]">جاري التحميل...</div>}>
      <HrWorkspacesInner />
    </Suspense>
  );
}
