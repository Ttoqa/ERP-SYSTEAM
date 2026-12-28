"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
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
  FileSpreadsheet,
  Scale,
} from "lucide-react";
import * as XLSX from "xlsx";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import {
  KpiCard,
  SectionHeader,
  StatusBadge,
  FieldLabel,
  PrintHeader,
  Toast,
} from "@/components/UiPrimitives";
import { formatEGP, EMPLOYMENT_TYPE_LABELS, ATTENDANCE_STATUS_LABELS, PERMISSION_STATUS_LABELS } from "@/lib/format";
import { ShiftAttendanceWorkspace } from "@/components/hr/ShiftAttendanceWorkspace";
import { ErpWorkspaceView, type ErpOpenTab } from "@/components/ErpWorkspaceView";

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
    subtitle: "ملفات الموظفين، الإدارات، الدرجات الوظيفية، الإجازات، والحضور",
    badge: "HR",
  },
  recruitment: {
    title: "التوظيف (Recruitment)",
    breadcrumb: "الموارد البشرية / التوظيف",
    subtitle: "الوظائف الشاغرة، المتقدمون للوظائف، المقابلات الشخصية، وعروض وخطابات التعيين",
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
    subtitle: "الورديات الخمسة للجامعة، Roster، أدوات التخصيص والحضور الجماعي، رفع الحضور، والتقارير الخمسة",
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

const ATT_REPORT_MAP: Record<string, { id: string; label: string }> = {
  "Daily Attendance Report": { id: "daily", label: "تقرير الحضور اليومي بالتاريخ" },
  "Late Arrival Report": { id: "late", label: "تقرير التأخر" },
  "Early Departure Report": { id: "early_departure", label: "تقرير الانصراف قبل الموعد" },
  "Absence Report": { id: "absence", label: "تقرير الغياب" },
  "No Checkout Report": { id: "no_checkout", label: "تقرير عدم الانصراف" },
  "Daily Summary Report": { id: "daily_summary", label: "تقرير مجمع يومي" },
};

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
  const rawWs = searchParams.get("ws") || "hr";
  const ws: HrWorkspaceId = (rawWs in WS_META ? rawWs : "hr") as HrWorkspaceId;
  const meta = WS_META[ws];

  const [openTabs, setOpenTabs] = useState<ErpOpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState<string | null>(null);

  const [month, setMonth] = useState("2026-12");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  const [empSearch, setEmpSearch] = useState("");
  const [empDeptFilter, setEmpDeptFilter] = useState("");
  const [statementEmp, setStatementEmp] = useState<any>(null);
  const [slipPreview, setSlipPreview] = useState<any>(null);

  // Attendance Reports filters
  const [repType, setRepType] = useState("daily");
  const [repFrom, setRepFrom] = useState("2026-12-01");
  const [repTo, setRepTo] = useState("2026-12-31");
  const [repDept, setRepDept] = useState("");
  const [repEmp, setRepEmp] = useState("");
  const [repData, setRepData] = useState<any>(null);

  // Forms (with exact NMU Employee custom fields!)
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

  useEffect(() => {
    setOpenTabs([]);
    setActiveTabId(null);
    setShowCreate(null);
    setStatementEmp(null);
    setSlipPreview(null);
  }, [ws]);

  const notify = useCallback((msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  }, []);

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
  }, [month, notify]);

  const loadReport = useCallback(
    async (targetRep: string) => {
      const qs = new URLSearchParams({
        report: targetRep,
        fromDate: repFrom,
        toDate: repTo,
        ...(repDept ? { departmentId: repDept } : {}),
        ...(repEmp ? { employeeId: repEmp } : {}),
      });
      const res = await fetch(`/api/hr/attendance?${qs.toString()}`);
      if (res.ok) setRepData(await res.json());
    },
    [repFrom, repTo, repDept, repEmp]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeTabObj = openTabs.find((t) => t.id === activeTabId) || null;
  useEffect(() => {
    if (activeTabObj && ATT_REPORT_MAP[activeTabObj.linkTo]) {
      const target = ATT_REPORT_MAP[activeTabObj.linkTo].id;
      setRepType(target);
      loadReport(target);
    }
  }, [activeTabObj, loadReport]);

  const handleOpenTab = useCallback((tab: ErpOpenTab) => {
    setOpenTabs((prev) => (prev.some((t) => t.id === tab.id) ? prev : [...prev, tab]));
    setActiveTabId(tab.id);
    setShowCreate(null);
  }, []);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setOpenTabs((prev) => {
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          setActiveTabId(next.length > 0 ? next[next.length - 1].id : null);
        }
        return next;
      });
    },
    [activeTabId]
  );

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

  const totalNetPay = useMemo(() => (data?.salarySlips || []).reduce((s: number, r: any) => s + r.netPay, 0), [data]);
  const totalTax = useMemo(() => (data?.salarySlips || []).reduce((s: number, r: any) => s + r.incomeTax, 0), [data]);
  const totalEmpIns = useMemo(() => (data?.salarySlips || []).reduce((s: number, r: any) => s + r.employeeInsurance, 0), [data]);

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
    setShowCreate(null);
    notify(`تم تسجيل الموظف ${out.employee.fullName} بنجاح`);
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
    setShowCreate(null);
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
    setShowCreate(null);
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
    setShowCreate(null);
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
    setShowCreate(null);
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
    setShowCreate(null);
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

  function renderNativeTab(tab: ErpOpenTab) {
    if (!data) return null;

    // 1. الموظف (Employee Master w/ exact NMU custom fields + emp_statement)
    if (tab.linkTo === "Employee" || tab.linkTo === "Employee Data Report" || tab.linkTo === "Employee Information") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="سجل الموظفين (Employee Master)"
            subtitle="الرقم القومي، التأمينات الاجتماعية، أيام العمل المطلوبة، نسبة الراتب، وطباعة بيان الحالة الوظيفية"
            icon={Users}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} placeholder="بحث..." className="nmu-input pr-8 py-1.5 text-[12px] w-40" />
                </div>
                <select value={empDeptFilter} onChange={(e) => setEmpDeptFilter(e.target.value)} className="nmu-input py-1.5 text-[12px] w-40">
                  <option value="">كل الإدارات</option>
                  {data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <button type="button" onClick={() => setShowCreate(showCreate === "emp" ? null : "emp")} className="nmu-btn-primary py-1.5 text-[12px]">
                  <Plus className="w-4 h-4" /><span>{showCreate === "emp" ? "إغلاق النموذج" : "تسجيل موظف جديد"}</span>
                </button>
              </div>
            }
          />

          {showCreate === "emp" && (
            <form onSubmit={handleCreateEmployee} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-4">
              <p className="text-[13px] font-extrabold text-[#931A23]">إضافة موظف جديد — مطابق لتبويبات NMU Employee</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="الاسم الكامل" required><input value={empForm.fullName} onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="الرقم القومي (National ID)" required><input value={empForm.nationalId} onChange={(e) => setEmpForm({ ...empForm, nationalId: e.target.value })} className="nmu-input font-mono" required /></FieldLabel>
                <FieldLabel label="المسمى الوظيفي" required><input value={empForm.designation} onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="البريد الجامعي"><input type="email" dir="ltr" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} className="nmu-input text-left bg-[#FFF5F6]" /></FieldLabel>
                <FieldLabel label="القسم / الكلية"><select value={empForm.departmentId} onChange={(e) => setEmpForm({ ...empForm, departmentId: e.target.value })} className="nmu-input"><option value="">اختر الإدارة</option>{data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></FieldLabel>
                <FieldLabel label="التحول الافتراضي (Shift)"><select value={empForm.shiftId} onChange={(e) => setEmpForm({ ...empForm, shiftId: e.target.value })} className="nmu-input"><option value="">اختر الوردية</option>{data.shifts.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></FieldLabel>
                <FieldLabel label="نوع الوظيفة"><select value={empForm.employmentType} onChange={(e) => setEmpForm({ ...empForm, employmentType: e.target.value })} className="nmu-input"><option value="FULL_TIME">دوام كامل</option><option value="SECONDED">منتدب</option><option value="PART_TIME">دوام جزئي</option></select></FieldLabel>
                <FieldLabel label="الراتب الأساسي (EGP)"><input type="number" value={empForm.baseSalary} onChange={(e) => setEmpForm({ ...empForm, baseSalary: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="نسبة الراتب (%)"><input type="number" value={empForm.salaryPercent} onChange={(e) => setEmpForm({ ...empForm, salaryPercent: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="أيام العمل المطلوبة"><input type="number" value={empForm.requiredWorkingDays} onChange={(e) => setEmpForm({ ...empForm, requiredWorkingDays: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="الرقم التأميني"><input value={empForm.socialInsuranceNo} onChange={(e) => setEmpForm({ ...empForm, socialInsuranceNo: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
                <FieldLabel label="تاريخ الالتحاق"><input type="date" value={empForm.joiningDate} onChange={(e) => setEmpForm({ ...empForm, joiningDate: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(null)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الموظف</button>
              </div>
            </form>
          )}

          {statementEmp && (
            <div className="p-4 rounded-[8px] bg-[#F8FAFC] border border-[#0F2239]/25 space-y-2 text-[12.5px]">
              <PrintHeader docTitle="بيان حالة وظيفية — emp_statement" subtitle={statementEmp.fullName} />
              <div className="flex items-center justify-between">
                <p><strong>بيان حالة وظيفية:</strong> {statementEmp.fullName} — قومي: <span className="font-mono">{statementEmp.nationalId}</span> — {statementEmp.designation} ({statementEmp.department?.name || "—"})</p>
                <div className="flex gap-2 print:hidden">
                  <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1 text-[11.5px]"><Printer className="w-3.5 h-3.5" /><span>طباعة</span></button>
                  <button type="button" onClick={() => setStatementEmp(null)} className="nmu-btn-secondary py-1 text-[11.5px]">إغلاق ✕</button>
                </div>
              </div>
            </div>
          )}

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
                  <tr><td colSpan={7} className="py-8 text-center text-[#6B7787]">لا يوجد موظفون مسجلون حالياً — اضغط &quot;تسجيل موظف جديد&quot;.</td></tr>
                ) : (
                  filteredEmployees.map((emp: any) => (
                    <tr key={emp.id} className="hover:bg-[#F8F9FC]">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{emp.employeeCode}</td>
                      <td className="py-2.5 px-3"><p className="font-bold text-[#0F2239]">{emp.fullName}</p><p className="text-[11px] text-[#6B7787]">{emp.designation} • قومي: {emp.nationalId}</p></td>
                      <td className="py-2.5 px-3">{emp.department?.name || "—"}</td>
                      <td className="py-2.5 px-3"><StatusBadge tone={emp.employmentType === "SECONDED" ? "warning" : "success"}>{EMPLOYMENT_TYPE_LABELS[emp.employmentType] || emp.employmentType} ({emp.salaryPercent}%)</StatusBadge></td>
                      <td className="py-2.5 px-3 text-[12px]">{emp.shift?.name || "—"}</td>
                      <td className="py-2.5 px-3 font-bold">{formatEGP(emp.baseSalary)}</td>
                      <td className="py-2.5 px-3"><button type="button" onClick={() => setStatementEmp(emp)} className="nmu-btn-secondary py-1 px-2 text-[11px]"><Printer className="w-3.5 h-3.5 text-[#931A23]" /><span>طباعة</span></button></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 2. الإجازات وأنواع الإجازات (Leave Application / Leave Type)
    if (tab.linkTo === "Leave Application" || tab.linkTo === "Leave Type") {
      return (
        <div className="space-y-5">
          <div className="nmu-card p-5">
            <SectionHeader
              title="أنواع الإجازات وإعدادات الأثر الرجعي (leave_type_setting)"
              icon={CalendarDays}
              actions={
                <button
                  type="button"
                  onClick={() => {
                    setLeaveForm((f) => ({ ...f, employeeId: f.employeeId || data.employees[0]?.id || "", leaveTypeId: f.leaveTypeId || data.leaveTypes[0]?.id || "" }));
                    setShowCreate(showCreate === "leave" ? null : "leave");
                  }}
                  className="nmu-btn-primary py-1.5 text-[12px]"
                >
                  <Plus className="w-4 h-4" /><span>{showCreate === "leave" ? "إغلاق النموذج" : "تقديم طلب إجازة"}</span>
                </button>
              }
            />
            {showCreate === "leave" && (
              <form onSubmit={handleCreateLeave} className="p-4 mb-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <FieldLabel label="الموظف" required><select value={leaveForm.employeeId} onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
                  <FieldLabel label="نوع الإجازة" required><select value={leaveForm.leaveTypeId} onChange={(e) => setLeaveForm({ ...leaveForm, leaveTypeId: e.target.value })} className="nmu-input" required>{data.leaveTypes.map((lt: any) => <option key={lt.id} value={lt.id}>{lt.name}</option>)}</select></FieldLabel>
                  <FieldLabel label="من تاريخ"><input type="date" value={leaveForm.fromDate} onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })} className="nmu-input" required /></FieldLabel>
                  <FieldLabel label="إلى تاريخ"><input type="date" value={leaveForm.toDate} onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })} className="nmu-input" required /></FieldLabel>
                </div>
                <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">تقديم الطلب</button></div>
              </form>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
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
                      <td className="py-2.5 px-4"><StatusBadge tone={la.status === "APPROVED" ? "success" : la.status === "REJECTED" ? "danger" : "warning"}>{la.status === "APPROVED" ? "معتمدة" : la.status === "REJECTED" ? "مرفوضة" : "قيد المراجعة"}</StatusBadge></td>
                      <td className="py-2.5 px-4">
                        {la.status === "OPEN" ? (
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => handleLeaveStatus(la.id, "APPROVED")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold">اعتماد</button>
                            <button type="button" onClick={() => handleLeaveStatus(la.id, "REJECTED")} className="px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold">رفض</button>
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
      );
    }

    // 3. أذونات الحضور والانصراف (Employee Permission & Permission Settings)
    if (tab.linkTo === "Employee Permission" || tab.linkTo === "Permission Settings") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title={tab.linkTo === "Permission Settings" ? "إعدادات الأذونات (Permission Settings)" : "إذن الموظف (Employee Permission)"}
            subtitle={`الحد الشهري: ${data.settings?.maxPermissionsPerMonth ?? 2} إذن شهرياً • المعتمد الثاني: ${data.settings?.permissionSecondApprover}`}
            icon={ShieldCheck}
            actions={
              <button
                type="button"
                onClick={() => {
                  setPermForm((f) => ({ ...f, employeeId: f.employeeId || data.employees[0]?.id || "" }));
                  setShowCreate(showCreate === "perm" ? null : "perm");
                }}
                className="nmu-btn-primary py-1.5 text-[12px]"
              >
                <Plus className="w-4 h-4" /><span>{showCreate === "perm" ? "إغلاق النموذج" : "إذن موظف جديد"}</span>
              </button>
            }
          />
          {showCreate === "perm" && (
            <form onSubmit={handleCreatePermission} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <FieldLabel label="الموظف" required><select value={permForm.employeeId} onChange={(e) => setPermForm({ ...permForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
                <FieldLabel label="النوع"><select value={permForm.permissionType} onChange={(e) => setPermForm({ ...permForm, permissionType: e.target.value })} className="nmu-input"><option value="MORNING">صباحي</option><option value="EVENING">مسائي</option></select></FieldLabel>
                <FieldLabel label="التاريخ"><input type="date" value={permForm.permissionDate} onChange={(e) => setPermForm({ ...permForm, permissionDate: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="من"><input type="time" value={permForm.fromTime} onChange={(e) => setPermForm({ ...permForm, fromTime: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="إلى"><input type="time" value={permForm.toTime} onChange={(e) => setPermForm({ ...permForm, toTime: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="السبب"><input value={permForm.reason} onChange={(e) => setPermForm({ ...permForm, reason: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الإذن</button></div>
            </form>
          )}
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
                    <td className="py-2.5 px-4"><StatusBadge tone={p.status === "APPROVED" ? "success" : p.status === "WAITING_SECOND_APPROVAL" ? "info" : p.status === "REJECTED" ? "danger" : "warning"}>{PERMISSION_STATUS_LABELS[p.status] || p.status}</StatusBadge></td>
                    <td className="py-2.5 px-4">
                      <div className="flex gap-1.5">
                        {p.status === "DRAFT" && <button type="button" onClick={() => handlePermissionAction(p.id, "SUBMIT_FIRST")} className="px-2.5 py-1 rounded bg-[#E0F7FA] text-[#008B9B] text-[11px] font-bold inline-flex items-center gap-1"><Send className="w-3 h-3" /><span>اعتماد أول</span></button>}
                        {p.status === "WAITING_SECOND_APPROVAL" && <button type="button" onClick={() => handlePermissionAction(p.id, "APPROVE_SECOND")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /><span>اعتماد نهائي</span></button>}
                        {["DRAFT", "WAITING_SECOND_APPROVAL"].includes(p.status) && <button type="button" onClick={() => handlePermissionAction(p.id, "REJECT")} className="px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold inline-flex items-center gap-1"><XCircle className="w-3 h-3" /><span>رفض</span></button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    // 4. تقارير الحضور الستة (Attendance Reports)
    if (ATT_REPORT_MAP[tab.linkTo]) {
      const repInfo = ATT_REPORT_MAP[tab.linkTo];
      return (
        <div className="space-y-4">
          <PrintHeader docTitle={repInfo.label} subtitle={`من ${repFrom} إلى ${repTo}`} />
          <div className="nmu-card p-4 print:hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <FieldLabel label="من تاريخ"><input type="date" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} className="nmu-input" /></FieldLabel>
              <FieldLabel label="إلى تاريخ"><input type="date" value={repTo} onChange={(e) => setRepTo(e.target.value)} className="nmu-input" /></FieldLabel>
              <FieldLabel label="الإدارة"><select value={repDept} onChange={(e) => setRepDept(e.target.value)} className="nmu-input"><option value="">الكل</option>{data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></FieldLabel>
              <FieldLabel label="الموظف"><select value={repEmp} onChange={(e) => setRepEmp(e.target.value)} className="nmu-input"><option value="">الكل</option>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
              <div className="flex gap-2">
                <button type="button" onClick={() => window.print()} className="nmu-btn-primary flex-1"><Printer className="w-4 h-4" /><span>طباعة</span></button>
                <button type="button" onClick={exportAttendanceReportExcel} className="nmu-btn-secondary"><FileSpreadsheet className="w-4 h-4 text-[#1F7A4D]" /></button>
              </div>
            </div>
          </div>
          <div className="nmu-card p-5">
            <SectionHeader title={repInfo.label} icon={FileBarChart2} />
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                  <th className="text-right py-2.5 px-4 font-bold">التاريخ</th>
                  <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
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
      );
    }

    // 5. دفع الرواتب وكشف صافي الرواتب (Payroll Entry / Salary Slip / Salary Register Net Pay)
    if (["Payroll Entry", "Salary Slip", "Salary Register", "Salary Register_Net Pay"].includes(tab.linkTo)) {
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard label={`صافي رواتب ${month}`} value={formatEGP(totalNetPay)} sublabel={`${data.salarySlips.length} قسيمة`} accentColor="#1F7A4D" icon={Wallet} />
            <KpiCard label="إجمالي ضريبة كسب العمل" value={formatEGP(totalTax)} accentColor="#931A23" icon={Scale} />
            <KpiCard label="تأمينات العاملين (11%)" value={formatEGP(totalEmpIns)} accentColor="#0F2239" icon={ShieldCheck} />
          </div>

          <div className="nmu-card p-5 space-y-4 print:hidden">
            <SectionHeader
              title="تشغيل مسيّر الرواتب (Payroll Entry & Salary Policies)"
              icon={Wallet}
              actions={
                <button type="button" onClick={() => setShowCreate(showCreate === "policy" ? null : "policy")} className="nmu-btn-secondary py-1.5 text-[12px]">
                  <Plus className="w-4 h-4" /><span>{showCreate === "policy" ? "إغلاق النموذج" : "إضافة سياسة بدل / مكافأة"}</span>
                </button>
              }
            />
            {showCreate === "policy" && (
              <form onSubmit={handleCreatePolicy} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <FieldLabel label="النوع"><select value={policyForm.policyKind} onChange={(e) => setPolicyForm({ ...policyForm, policyKind: e.target.value })} className="nmu-input"><option value="ALLOWANCE">بدل</option><option value="BONUS">مكافأة</option></select></FieldLabel>
                  <FieldLabel label="الأساس"><select value={policyForm.calculationBase} onChange={(e) => setPolicyForm({ ...policyForm, calculationBase: e.target.value })} className="nmu-input"><option value="GRADE_BASIC">نسبة من الأساسي</option><option value="FIXED">مبلغ ثابت</option></select></FieldLabel>
                  <FieldLabel label="اسم السياسة" required><input value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                  <FieldLabel label="النسبة (%)"><input type="number" value={policyForm.ratePercent} onChange={(e) => setPolicyForm({ ...policyForm, ratePercent: e.target.value })} className="nmu-input" /></FieldLabel>
                  <FieldLabel label="المبلغ الثابت"><input type="number" value={policyForm.fixedAmount} onChange={(e) => setPolicyForm({ ...policyForm, fixedAmount: e.target.value })} className="nmu-input" /></FieldLabel>
                </div>
                <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ السياسة</button></div>
              </form>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#F8FAFC] border border-[#E8ECF2] rounded-[8px] p-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex gap-1.5">
                  {(["REGULAR", "BONUS", "BOTH"] as const).map((t) => (
                    <button key={t} type="button" onClick={() => setPayrollSlipType(t)} className={`px-3 py-1.5 rounded-[6px] text-[12px] font-bold border ${payrollSlipType === t ? "bg-[#931A23] text-white border-[#931A23]" : "bg-white text-[#0F2239] border-[#DCE2EB]"}`}>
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
                <Wallet className="w-4 h-4" /><span>{submitting ? "جاري الاحتساب..." : `إصدار رواتب ${month}`}</span>
              </button>
            </div>
          </div>

          <div className="nmu-card p-5 space-y-4">
            <PrintHeader docTitle={`كشف صافي الرواتب — Salary Register Net Pay (${month})`} />
            <SectionHeader title={`Salary Register Net Pay — ${month}`} icon={FileBarChart2} actions={<button type="button" onClick={() => window.print()} className="nmu-btn-secondary py-1.5 text-[12px]"><Printer className="w-4 h-4 text-[#931A23]" /><span>طباعة</span></button>} />
            {slipPreview && (
              <div className="p-4 rounded-[8px] bg-[#F8FAFC] border border-[#1F7A4D]/30 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
                <p><strong>مفردات مرتب {slipPreview.employee?.fullName}:</strong> استحقاقات {formatEGP(slipPreview.totalEarnings)} • استقطاعات {formatEGP(slipPreview.totalDeductions)} • صافي <strong className="text-[#1F7A4D]">{formatEGP(slipPreview.netPay)}</strong></p>
                <button type="button" onClick={() => setSlipPreview(null)} className="nmu-btn-secondary py-1 text-[11px]">إغلاق ✕</button>
              </div>
            )}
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
                      <td className="py-2.5 px-3 print:hidden"><button type="button" onClick={() => setSlipPreview(s)} className="nmu-btn-secondary py-1 px-2 text-[11px]">عرض</button></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 6. الحضور اليدوي والجزاءات (Manual Attendance Entry & Employee Penalty)
    if (tab.linkTo === "Manual Attendance Entry") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="الحضور اليدوي (Manual Attendance Entry)"
            icon={Clock}
            actions={
              <button type="button" onClick={() => { setManualForm((f) => ({ ...f, employeeId: f.employeeId || data.employees[0]?.id || "" })); setShowCreate(showCreate === "manual" ? null : "manual"); }} className="nmu-btn-primary py-1.5 text-[12px]">
                <Plus className="w-4 h-4" /><span>{showCreate === "manual" ? "إغلاق النموذج" : "إدخال حضور يدوي"}</span>
              </button>
            }
          />
          {showCreate === "manual" && (
            <form onSubmit={handleCreateManualAttendance} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <FieldLabel label="الموظف" required><select value={manualForm.employeeId} onChange={(e) => setManualForm({ ...manualForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
                <FieldLabel label="الشهر"><input value={manualForm.month} onChange={(e) => setManualForm({ ...manualForm, month: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
                <FieldLabel label="المطلوب"><input type="number" value={manualForm.requiredWorkingDays} onChange={(e) => setManualForm({ ...manualForm, requiredWorkingDays: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="الفعلي"><input type="number" value={manualForm.actualAttendedDays} onChange={(e) => setManualForm({ ...manualForm, actualAttendedDays: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ</button></div>
            </form>
          )}
          <table className="w-full text-[12.5px]">
            <thead><tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]"><th className="text-right py-2.5 px-4 font-bold">المرجع</th><th className="text-right py-2.5 px-4 font-bold">الموظف</th><th className="text-right py-2.5 px-4 font-bold">الشهر</th><th className="text-right py-2.5 px-4 font-bold">المطلوب / الفعلي</th></tr></thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.manualEntries.length === 0 ? <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد إدخالات حضور يدوي حالياً.</td></tr> : data.manualEntries.map((m: any) => (<tr key={m.id}><td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{m.code}</td><td className="py-2.5 px-4 font-bold">{m.employee?.fullName}</td><td className="py-2.5 px-4 font-mono">{m.month}</td><td className="py-2.5 px-4">{m.actualAttendedDays} / {m.requiredWorkingDays} يوم</td></tr>))}
            </tbody>
          </table>
        </div>
      );
    }

    if (tab.linkTo === "Employee Penalty" || tab.linkTo === "Penalty Settings") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="جزاءات الموظفين وإعدادات الجزاءات (Employee Penalty)"
            subtitle={`الحد الأقصى الشهري: ${data.settings?.maxPenaltyDaysPerMonth ?? 5} أيام / ${formatEGP(data.settings?.maxPenaltyAmountPerMonth ?? 5000)}`}
            icon={AlertTriangle}
            actions={
              <button type="button" onClick={() => { setPenaltyForm((f) => ({ ...f, employeeId: f.employeeId || data.employees[0]?.id || "", penaltyTypeId: f.penaltyTypeId || data.penaltyTypes[0]?.id || "" })); setShowCreate(showCreate === "pen" ? null : "pen"); }} className="nmu-btn-primary py-1.5 text-[12px]">
                <Plus className="w-4 h-4" /><span>{showCreate === "pen" ? "إغلاق النموذج" : "تسجيل جزاء"}</span>
              </button>
            }
          />
          {showCreate === "pen" && (
            <form onSubmit={handleCreatePenalty} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <FieldLabel label="الموظف" required><select value={penaltyForm.employeeId} onChange={(e) => setPenaltyForm({ ...penaltyForm, employeeId: e.target.value })} className="nmu-input" required>{data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
                <FieldLabel label="نوع الجزاء" required><select value={penaltyForm.penaltyTypeId} onChange={(e) => setPenaltyForm({ ...penaltyForm, penaltyTypeId: e.target.value })} className="nmu-input" required>{data.penaltyTypes.map((pt: any) => <option key={pt.id} value={pt.id}>{pt.name}</option>)}</select></FieldLabel>
                <FieldLabel label="الشهر"><input value={penaltyForm.applicableMonth} onChange={(e) => setPenaltyForm({ ...penaltyForm, applicableMonth: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
                <FieldLabel label="القيمة"><input type="number" step="0.5" value={penaltyForm.value} onChange={(e) => setPenaltyForm({ ...penaltyForm, value: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الجزاء</button></div>
            </form>
          )}
          <table className="w-full text-[12.5px]">
            <thead><tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]"><th className="text-right py-2.5 px-4 font-bold">الكود</th><th className="text-right py-2.5 px-4 font-bold">الموظف</th><th className="text-right py-2.5 px-4 font-bold">نوع الجزاء</th><th className="text-right py-2.5 px-4 font-bold">المبلغ</th><th className="text-right py-2.5 px-4 font-bold">الحالة</th></tr></thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.penalties.length === 0 ? <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد جزاءات مسجلة حالياً.</td></tr> : data.penalties.map((pen: any) => (<tr key={pen.id}><td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{pen.code}</td><td className="py-2.5 px-4 font-bold">{pen.employee?.fullName}</td><td className="py-2.5 px-4">{pen.penaltyType?.name}</td><td className="py-2.5 px-4 font-bold text-[#931A23]">{formatEGP(pen.calculatedAmount)}</td><td className="py-2.5 px-4"><StatusBadge tone={pen.isApplied ? "success" : "warning"}>{pen.isApplied ? "مطبّق" : "قيد التطبيق"}</StatusBadge></td></tr>))}
            </tbody>
          </table>
        </div>
      );
    }

    // 7. شرائح ضريبة كسب العمل (Income Tax Slab / Computation)
    if (tab.linkTo === "Income Tax Slab" || tab.linkTo === "Income Tax Computation") {
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard label="الإعفاء الشخصي السنوي" value="20,000 ج.م" accentColor="#1F7A4D" icon={ShieldCheck} />
            <KpiCard label="حصة العامل / الجامعة بالتأمينات" value="11% / 18.75%" sublabel="قانون 148 لسنة 2019" accentColor="#0F2239" icon={Scale} />
            <KpiCard label="الحد التأميني (أدنى / أقصى)" value="2,300 – 14,500" sublabel="ج.م شهرياً" accentColor="#008B9B" icon={Wallet} />
          </div>
          <div className="nmu-card p-5">
            <SectionHeader title="شرائح ضريبة كسب العمل المصرية (Income Tax Slab — hr_tax)" icon={Scale} />
            <table className="w-full text-[12.5px]">
              <thead><tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]"><th className="text-right py-2.5 px-4 font-bold">الشريحة</th><th className="text-right py-2.5 px-4 font-bold">وعاء الدخل السنوي الخاضع للضريبة</th><th className="text-right py-2.5 px-4 font-bold">نسبة الضريبة</th></tr></thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {EGYPT_TAX_SLABS.map((s) => (<tr key={s.bracket}><td className="py-2.5 px-4 font-bold text-[#0F2239]">{s.bracket}</td><td className="py-2.5 px-4">{s.range}</td><td className="py-2.5 px-4"><StatusBadge tone="crimson">{s.rate}</StatusBadge></td></tr>))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    return null;
  }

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
                <select value={month} onChange={(e) => setMonth(e.target.value)} className="bg-white/15 border border-white/30 text-white rounded-[6px] px-3 py-2 text-[12px] font-bold">
                  <option value="2026-12" className="text-[#0F2239]">ديسمبر 2026</option>
                  <option value="2027-01" className="text-[#0F2239]">يناير 2027</option>
                  <option value="2026-11" className="text-[#0F2239]">نوفمبر 2026</option>
                </select>
              )}
              {ws !== "shift-attendance" && (
                <button
                  type="button"
                  onClick={() => {
                    handleOpenTab({ id: "Employee::الموظف", label: "الموظف", linkTo: "Employee", type: "DocType" });
                    setShowCreate("emp");
                  }}
                  className="nmu-btn-primary"
                >
                  <Plus className="w-4 h-4" /><span>تسجيل موظف جديد</span>
                </button>
              )}
            </div>
          }
        />
      }
    >
      {ws === "shift-attendance" ? (
        <ShiftAttendanceWorkspace onNotify={(m, t) => notify(m, t || "success")} />
      ) : loading || !data ? (
        <div className="nmu-card p-10 text-center text-[13px] text-[#6B7787]">جاري تحميل بيانات القسم...</div>
      ) : (
        <ErpWorkspaceView
          workspaceId={ws}
          openTabs={openTabs}
          activeTabId={activeTabId}
          onOpenTab={handleOpenTab}
          onSelectTab={setActiveTabId}
          onCloseTab={handleCloseTab}
          renderNativeTab={renderNativeTab}
          onNotify={notify}
        />
      )}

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
