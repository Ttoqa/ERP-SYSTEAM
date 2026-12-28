"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Landmark,
  BookOpen,
  Building2,
  Receipt,
  FileCheck2,
  Scale,
  PieChart,
  Plus,
  Printer,
  CheckCircle2,
  XCircle,
  FileSpreadsheet,
  ArrowLeftRight,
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
  InlineTabPanel,
  PrintHeader,
  Toast,
} from "@/components/UiPrimitives";
import { formatEGP, ACCOUNT_ROOT_LABELS, ETA_STATUS_LABELS } from "@/lib/format";
import { WorkspaceDirectorySection } from "@/components/WorkspaceDirectorySection";

type AccWsId = "accounting" | "payables" | "receivables" | "financial-reports" | "eg-compliance";

const WS_META: Record<AccWsId, { title: string; breadcrumb: string; subtitle: string; badge: string }> = {
  accounting: {
    title: "المحاسبة (Accounting)",
    breadcrumb: "المحاسبة",
    subtitle: "شجرة الحسابات المرقمة بـ 7 أرقام، مراكز التكلفة الـ 13، قيود اليومية، المدفوعات، والموازنات",
    badge: "Accounting",
  },
  payables: {
    title: "الواجب دفعها (دائنة) — Payables",
    breadcrumb: "المحاسبة / الواجب دفعها (دائنة)",
    subtitle: "فواتير الموردين، المدفوعات، واستقطاعات وطباعة نموذج 41 وإشعار الخصم تحت حساب الضريبة",
    badge: "Payables & Form 41",
  },
  receivables: {
    title: "المستحقات للغير (مدينة) — Receivables",
    breadcrumb: "المحاسبة / المستحقات للغير (مدينة)",
    subtitle: "فواتير الإيرادات والمبيعات، سندات القبض، ومتابعة مستحقات العملاء والجهات",
    badge: "Receivables",
  },
  "financial-reports": {
    title: "التقارير المحاسبية (Financial Reports)",
    breadcrumb: "المحاسبة / التقارير المحاسبية",
    subtitle: "ميزان المراجعة، قائمة الدخل، الميزانية العمومية، دفتر أستاذ عام مختصر، وتقرير الانحرافات",
    badge: "Financial Reports",
  },
  "eg-compliance": {
    title: "EG Compliance — الفاتورة الإلكترونية المصرية (ETA)",
    breadcrumb: "EG Compliance",
    subtitle: "متابعة حالات فواتير منظومة الضرائب المصرية (Submitted / Valid / Rejected / Cancelled) والـ UUID",
    badge: "ERPNext ETA",
  },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function AccountingWorkspacesInner() {
  const searchParams = useSearchParams();
  const rawWs = searchParams.get("ws") || "accounting";
  const ws: AccWsId = (rawWs in WS_META ? rawWs : "accounting") as AccWsId;
  const meta = WS_META[ws];

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [accSubTab, setAccSubTab] = useState<"overview" | "coa" | "vouchers" | "budgets">("overview");
  const [rootFilter, setRootFilter] = useState("");
  const [statementView, setStatementView] = useState<"TB" | "PL" | "BS" | "GL">("TB");
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  // Modals
  const [jeModal, setJeModal] = useState(false);
  const [pinvModal, setPinvModal] = useState(false);
  const [sinvModal, setSinvModal] = useState(false);
  const [payModal, setPayModal] = useState(false);
  const [accModal, setAccModal] = useState(false);
  const [budgetModal, setBudgetModal] = useState(false);
  const [whtNotice, setWhtNotice] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const [jeForm, setJeForm] = useState({ postingDate: "2026-12-28", voucherType: "JOURNAL", referenceNo: "", remarks: "", debitAccountId: "", creditAccountId: "", costCenterId: "", amount: "0" });
  const [pinvForm, setPinvForm] = useState({ supplierId: "", supplierInvoiceNo: "", postingDate: "2026-12-28", costCenterId: "", subtotal: "0", vatRate: "14", withholdingTaxRate: "1", taxNature: "توريدات", description: "" });
  const [sinvForm, setSinvForm] = useState({ customerName: "", customerTaxId: "", customerType: "B", postingDate: "2026-12-28", costCenterId: "", subtotal: "0", vatRate: "14", submitToEta: true, description: "" });
  const [payForm, setPayForm] = useState({ paymentType: "PAY", postingDate: "2026-12-28", partyName: "", paidFromAccountId: "", paidToAccountId: "", modeOfPayment: "تحويل بنكي", amount: "0", remarks: "" });
  const [accForm, setAccForm] = useState({ accountNumber: "", name: "", rootType: "EXPENSE", isGroup: false });
  const [budgetForm, setBudgetForm] = useState({ fiscalYear: "2026-2027", costCenterId: "", accountId: "", budgetAmount: "0", remarks: "" });

  const notify = (msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/accounting/overview");
      setData(await res.json());
    } catch {
      notify("تعذر تحميل بيانات المحاسبة", "danger");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const leafAccounts = useMemo(() => (data?.accounts || []).filter((a: any) => !a.isGroup), [data]);
  const totalForm41 = useMemo(() => (data?.form41Rows || []).reduce((s: number, r: any) => s + r.withholdingTaxAmount, 0), [data]);

  async function postTransaction(payload: Record<string, unknown>, successMsg: string, closeFn: () => void) {
    setSubmitting(true);
    const res = await fetch("/api/accounting/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "تعذر تنفيذ العملية", "danger");
    closeFn();
    notify(successMsg);
    loadData();
  }

  async function handleEtaStatus(id: string, etaStatus: string) {
    const res = await fetch("/api/accounting/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "UPDATE_ETA_STATUS", id, etaStatus }),
    });
    if (!res.ok) return notify("تعذر تحديث حالة ETA", "danger");
    notify(`تم تحديث حالة الفاتورة إلى: ${ETA_STATUS_LABELS[etaStatus] || etaStatus}`);
    loadData();
  }

  function exportForm41Excel() {
    const rows = (data?.form41Rows || []).map((r: any) => ({
      رقم_الفاتورة: r.code,
      التاريخ: r.postingDate,
      المورد: r.supplierName,
      الرقم_الضريبي: r.supplierTaxId,
      الطبيعة: r.taxNature,
      القيمة: r.subtotal,
      نموذج_41: r.withholdingTaxAmount,
    }));
    const wb = XLSX.utils.book_new();
    const wsSheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, wsSheet, "Form41");
    XLSX.writeFile(wb, "nmu_form_41.xlsx");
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
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setJeForm((f) => ({ ...f, debitAccountId: leafAccounts[0]?.id || "", creditAccountId: leafAccounts[1]?.id || "", costCenterId: data?.costCenters?.[0]?.id || "" }));
                  setJeModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-white/15 border border-white/30 text-white text-[12px] font-bold"
              >
                <Plus className="w-4 h-4" /><span>قيد يومية</span>
              </button>
              {ws === "receivables" || ws === "eg-compliance" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSinvForm((f) => ({ ...f, costCenterId: data?.costCenters?.[0]?.id || "" }));
                    setSinvModal(true);
                  }}
                  className="nmu-btn-primary"
                >
                  <Plus className="w-4 h-4" /><span>فاتورة مبيعات / ETA</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPinvForm((f) => ({ ...f, supplierId: data?.suppliers?.[0]?.id || "", costCenterId: data?.costCenters?.[0]?.id || "" }));
                    setPinvModal(true);
                  }}
                  className="nmu-btn-primary"
                >
                  <Plus className="w-4 h-4" /><span>فاتورة شراء (نموذج 41)</span>
                </button>
              )}
            </div>
          }
        />
      }
    >
      {loading || !data ? (
        <div className="nmu-card p-10 text-center text-[13px] text-[#6B7787]">جاري تحميل بيانات المحاسبة...</div>
      ) : (
        <div className="space-y-6">
          {/* INLINE ACTION TABS (NO POPUPS!) */}
          <InlineTabPanel open={jeModal} onClose={() => setJeModal(false)} title="قيد يومية مزدوج جديد (Journal Entry)">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(jeForm.amount);
                postTransaction({ kind: "JOURNAL_ENTRY", postingDate: jeForm.postingDate, remarks: jeForm.remarks, lines: [{ accountId: jeForm.debitAccountId, costCenterId: jeForm.costCenterId, debit: amt, credit: 0 }, { accountId: jeForm.creditAccountId, costCenterId: jeForm.costCenterId, debit: 0, credit: amt }] }, "تم ترحيل القيد", () => setJeModal(false));
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="التاريخ"><input type="date" value={jeForm.postingDate} onChange={(e) => setJeForm({ ...jeForm, postingDate: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="المبلغ (EGP)"><input type="number" min="1" value={jeForm.amount} onChange={(e) => setJeForm({ ...jeForm, amount: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="الحساب المدين"><select value={jeForm.debitAccountId} onChange={(e) => setJeForm({ ...jeForm, debitAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
                <FieldLabel label="الحساب الدائن"><select value={jeForm.creditAccountId} onChange={(e) => setJeForm({ ...jeForm, creditAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
              </div>
              <FieldLabel label="البيان" required><input value={jeForm.remarks} onChange={(e) => setJeForm({ ...jeForm, remarks: e.target.value })} className="nmu-input" required /></FieldLabel>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setJeModal(false)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل القيد</button>
              </div>
            </form>
          </InlineTabPanel>

          <InlineTabPanel open={pinvModal} onClose={() => setPinvModal(false)} title="فاتورة مشتريات جديدة (نموذج 41)">
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "PURCHASE_INVOICE", ...pinvForm }, "تم ترحيل الفاتورة", () => setPinvModal(false)); }} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="المورد"><select value={pinvForm.supplierId} onChange={(e) => setPinvForm({ ...pinvForm, supplierId: e.target.value })} className="nmu-input" required>{(data?.suppliers || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></FieldLabel>
                <FieldLabel label="القيمة قبل الضريبة"><input type="number" value={pinvForm.subtotal} onChange={(e) => setPinvForm({ ...pinvForm, subtotal: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="نموذج 41 (%)"><select value={pinvForm.withholdingTaxRate} onChange={(e) => setPinvForm({ ...pinvForm, withholdingTaxRate: e.target.value })} className="nmu-input"><option value="1">1% توريدات</option><option value="3">3% مقاولات وخدمات</option><option value="5">5% مهن حرة</option></select></FieldLabel>
                <FieldLabel label="ضريبة ق.م (%)"><input type="number" value={pinvForm.vatRate} onChange={(e) => setPinvForm({ ...pinvForm, vatRate: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <FieldLabel label="البيان" required><input value={pinvForm.description} onChange={(e) => setPinvForm({ ...pinvForm, description: e.target.value })} className="nmu-input" required /></FieldLabel>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPinvModal(false)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل الفاتورة</button>
              </div>
            </form>
          </InlineTabPanel>

          <InlineTabPanel open={sinvModal} onClose={() => setSinvModal(false)} title="فاتورة مبيعات إلكترونية جديدة (ETA)">
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "SALES_INVOICE", ...sinvForm }, "تم إصدار الفاتورة", () => setSinvModal(false)); }} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FieldLabel label="العميل" required><input value={sinvForm.customerName} onChange={(e) => setSinvForm({ ...sinvForm, customerName: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="القيمة" required><input type="number" value={sinvForm.subtotal} onChange={(e) => setSinvForm({ ...sinvForm, subtotal: e.target.value })} className="nmu-input" required /></FieldLabel>
              </div>
              <FieldLabel label="البيان" required><input value={sinvForm.description} onChange={(e) => setSinvForm({ ...sinvForm, description: e.target.value })} className="nmu-input" required /></FieldLabel>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSinvModal(false)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">إصدار الفاتورة</button>
              </div>
            </form>
          </InlineTabPanel>

          <InlineTabPanel open={payModal} onClose={() => setPayModal(false)} title="سند قبض / صرف جديد (Payment Entry)">
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "PAYMENT_ENTRY", ...payForm }, "تم ترحيل السند", () => setPayModal(false)); }} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="النوع"><select value={payForm.paymentType} onChange={(e) => setPayForm({ ...payForm, paymentType: e.target.value })} className="nmu-input"><option value="PAY">صرف</option><option value="RECEIVE">قبض</option></select></FieldLabel>
                <FieldLabel label="المبلغ"><input type="number" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="من حساب"><select value={payForm.paidFromAccountId} onChange={(e) => setPayForm({ ...payForm, paidFromAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
                <FieldLabel label="إلى حساب"><select value={payForm.paidToAccountId} onChange={(e) => setPayForm({ ...payForm, paidToAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPayModal(false)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل السند</button>
              </div>
            </form>
          </InlineTabPanel>

          <InlineTabPanel open={accModal} onClose={() => setAccModal(false)} title="حساب جديد بشجرة الحسابات (New Account)">
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "CREATE_ACCOUNT", ...accForm }, "تم إضافة الحساب", () => setAccModal(false)); }} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FieldLabel label="رقم الحساب" required><input value={accForm.accountNumber} onChange={(e) => setAccForm({ ...accForm, accountNumber: e.target.value })} className="nmu-input font-mono" required /></FieldLabel>
                <FieldLabel label="اسم الحساب" required><input value={accForm.name} onChange={(e) => setAccForm({ ...accForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="التصنيف"><select value={accForm.rootType} onChange={(e) => setAccForm({ ...accForm, rootType: e.target.value })} className="nmu-input"><option value="ASSET">الأصول</option><option value="LIABILITY">الالتزامات</option><option value="EXPENSE">المصروفات</option><option value="REVENUE">الإيرادات</option><option value="EQUITY">حقوق الملكية</option></select></FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAccModal(false)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الحساب</button>
              </div>
            </form>
          </InlineTabPanel>

          <InlineTabPanel open={budgetModal} onClose={() => setBudgetModal(false)} title="إضافة موازنة جديدة (New Budget)">
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "CREATE_BUDGET", ...budgetForm }, "تم حفظ الموازنة", () => setBudgetModal(false)); }} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FieldLabel label="مركز التكلفة"><select value={budgetForm.costCenterId} onChange={(e) => setBudgetForm({ ...budgetForm, costCenterId: e.target.value })} className="nmu-input" required>{(data?.costCenters || []).filter((c: any) => !c.isGroup).map((cc: any) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}</select></FieldLabel>
                <FieldLabel label="الحساب"><select value={budgetForm.accountId} onChange={(e) => setBudgetForm({ ...budgetForm, accountId: e.target.value })} className="nmu-input" required>{leafAccounts.filter((a: any) => a.rootType === "EXPENSE").map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></FieldLabel>
                <FieldLabel label="القيمة (EGP)" required><input type="number" value={budgetForm.budgetAmount} onChange={(e) => setBudgetForm({ ...budgetForm, budgetAmount: e.target.value })} className="nmu-input" required /></FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBudgetModal(false)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الموازنة</button>
              </div>
            </form>
          </InlineTabPanel>

          <InlineTabPanel open={Boolean(whtNotice)} onClose={() => setWhtNotice(null)} title="إشعار خصم تحت حساب الضريبة (نموذج 41)">
            {whtNotice && (
              <div className="space-y-3 text-[12.5px]">
                <p><strong>المورد:</strong> {whtNotice.supplier?.name}</p>
                <p><strong>مبلغ الخصم:</strong> <span className="text-[#931A23] font-bold">{formatEGP(whtNotice.withholdingTaxAmount)}</span></p>
                <div className="flex justify-end gap-2 print:hidden">
                  <button type="button" onClick={() => setWhtNotice(null)} className="nmu-btn-secondary">إغلاق</button>
                  <button type="button" onClick={() => window.print()} className="nmu-btn-primary"><Printer className="w-4 h-4" /><span>طباعة</span></button>
                </div>
              </div>
            )}
          </InlineTabPanel>

          {/* 1. المحاسبة (Accounting) */}
          {ws === "accounting" && (
            <>
              <div className="nmu-card p-2 flex flex-wrap gap-1 print:hidden">
                {[
                  { id: "overview", label: "نظرة عامة ومراكز التكلفة (13)", icon: Building2 },
                  { id: "coa", label: "شجرة الحسابات (7 أرقام)", icon: BookOpen },
                  { id: "vouchers", label: "قيود اليومية والمدفوعات", icon: ArrowLeftRight },
                  { id: "budgets", label: "الموازنات والانحرافات", icon: PieChart },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = accSubTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAccSubTab(t.id as typeof accSubTab)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-[12px] font-bold ${
                        active ? "bg-[#931A23] text-white" : "text-[#3E4A59] hover:bg-[#F7F8FA]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /><span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {accSubTab === "overview" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <KpiCard label="إجمالي الإيرادات" value={formatEGP(data.profitAndLoss.totalRevenue)} accentColor="#1F7A4D" icon={Landmark} />
                    <KpiCard label="إجمالي المصروفات" value={formatEGP(data.profitAndLoss.totalExpense)} accentColor="#931A23" icon={Receipt} />
                    <KpiCard label="صافي الفائض" value={formatEGP(data.profitAndLoss.netSurplus)} accentColor="#0F2239" icon={Scale} />
                    <KpiCard label="مستقطعات نموذج 41" value={formatEGP(totalForm41)} accentColor="#008B9B" icon={FileCheck2} />
                  </div>

                  <div className="nmu-card p-5">
                    <SectionHeader title="مراكز التكلفة للجامعة والكليات السبع (13 مركز تكلفة)" icon={Building2} />
                    <div className="h-[240px] w-full mb-5" dir="ltr">
                      {data.costCenters.filter((c: any) => !c.isGroup && (c.revenue > 0 || c.expense > 0)).length === 0 ? (
                        <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[13px] text-[#6B7787]">
                          لا توجد قيود أو فواتير مرحّلة على مراكز التكلفة بعد — ابدأ بتسجيل قيد يومية أو فاتورة من الأعلى
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.costCenters.filter((c: any) => !c.isGroup && (c.revenue > 0 || c.expense > 0))}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
                            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey="revenue" name="الإيرادات" fill="#1F7A4D" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="expense" name="المصروفات" fill="#931A23" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {data.costCenters.filter((c: any) => !c.isGroup).map((cc: any) => (
                        <div key={cc.id} className="p-3.5 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC]">
                          <div className="flex justify-between">
                            <span className="text-[11px] font-mono font-bold text-[#931A23]">{cc.code}</span>
                            <StatusBadge tone={cc.category === "FACULTY" ? "info" : "neutral"}>{cc.category === "FACULTY" ? "كلية" : "مرفق/إداري"}</StatusBadge>
                          </div>
                          <p className="text-[13px] font-extrabold text-[#0F2239] mt-1">{cc.name}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {accSubTab === "coa" && (
                <div className="nmu-card p-5">
                  <SectionHeader
                    title="الشجرة المحاسبية المخصصة (7 أرقام — account_chart_custom)"
                    icon={BookOpen}
                    actions={
                      <div className="flex gap-2">
                        <select value={rootFilter} onChange={(e) => setRootFilter(e.target.value)} className="nmu-input w-auto text-[12px]">
                          <option value="">كل المجموعات</option>
                          <option value="ASSET">1000000 — الأصول</option>
                          <option value="LIABILITY">2000000 — الالتزامات</option>
                          <option value="EXPENSE">3000000 — المصروفات</option>
                          <option value="REVENUE">4000000 — الإيرادات</option>
                          <option value="EQUITY">5000000 — حقوق الملكية</option>
                        </select>
                        <button type="button" onClick={() => setAccModal(true)} className="nmu-btn-primary py-1.5 text-[12px]"><Plus className="w-4 h-4" /><span>حساب جديد</span></button>
                      </div>
                    }
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12.5px]">
                      <thead>
                        <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                          <th className="text-right py-2.5 px-4 font-bold">رقم الحساب</th>
                          <th className="text-right py-2.5 px-4 font-bold">اسم الحساب</th>
                          <th className="text-right py-2.5 px-4 font-bold">التصنيف</th>
                          <th className="text-right py-2.5 px-4 font-bold">الرصيد</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8ECF2]">
                        {data.accounts.filter((a: any) => !rootFilter || a.rootType === rootFilter).map((a: any) => (
                          <tr key={a.id} className={a.isGroup ? "bg-[#F8FAFC] font-extrabold" : ""}>
                            <td className="py-2 px-4 font-mono text-[#931A23] font-bold">{a.accountNumber}</td>
                            <td className={`py-2 px-4 ${a.isGroup ? "" : "pr-8"}`}>{a.name}</td>
                            <td className="py-2 px-4"><StatusBadge tone={a.isGroup ? "crimson" : "neutral"}>{ACCOUNT_ROOT_LABELS[a.rootType]}</StatusBadge></td>
                            <td className="py-2 px-4 font-bold">{a.isGroup ? "مجموعة" : formatEGP(a.balance)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {accSubTab === "vouchers" && (
                <div className="space-y-6">
                  <div className="nmu-card p-5">
                    <SectionHeader title="قيود اليومية (Journal Entries)" icon={ArrowLeftRight} />
                    {data.journalEntries.length === 0 ? (
                      <p className="py-6 text-center text-[12.5px] text-[#6B7787]">لا توجد قيود يومية مسجلة حالياً.</p>
                    ) : (
                      data.journalEntries.map((je: any) => (
                        <div key={je.id} className="border border-[#E8ECF2] rounded-[8px] p-3 mb-2 flex justify-between">
                          <span className="font-mono font-bold text-[#931A23]">{je.code} ({je.postingDate}) — {je.remarks}</span>
                          <strong className="text-[#1F7A4D]">{formatEGP(je.totalDebit)}</strong>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="nmu-card p-5">
                    <SectionHeader
                      title="سندات القبض والصرف (Payment Entries)"
                      icon={Landmark}
                      actions={
                        <button
                          type="button"
                          onClick={() => {
                            setPayForm((f) => ({ ...f, paidFromAccountId: leafAccounts[0]?.id || "", paidToAccountId: leafAccounts[1]?.id || "" }));
                            setPayModal(true);
                          }}
                          className="nmu-btn-primary py-1.5 text-[12px]"
                        >
                          <Plus className="w-4 h-4" /><span>سند دفع جديد</span>
                        </button>
                      }
                    />
                    {data.paymentEntries.length === 0 ? (
                      <p className="py-6 text-center text-[12.5px] text-[#6B7787]">لا توجد سندات قبض أو صرف مسجلة حالياً.</p>
                    ) : (
                      data.paymentEntries.map((p: any) => (
                        <div key={p.id} className="border-b border-[#E8ECF2] py-2.5 flex justify-between text-[12.5px]">
                          <span><strong className="font-mono text-[#931A23]">{p.code}</strong> — {p.partyName || p.remarks}</span>
                          <strong>{formatEGP(p.amount)}</strong>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {accSubTab === "budgets" && (
                <div className="nmu-card p-5">
                  <SectionHeader
                    title="الموازنات السنوية ومقارنة الانحرافات (Budget Variance)"
                    icon={PieChart}
                    actions={
                      <button
                        type="button"
                        onClick={() => {
                          setBudgetForm((f) => ({ ...f, costCenterId: data.costCenters[1]?.id || "", accountId: leafAccounts.find((a: any) => a.rootType === "EXPENSE")?.id || "" }));
                          setBudgetModal(true);
                        }}
                        className="nmu-btn-primary py-1.5 text-[12px]"
                      >
                        <Plus className="w-4 h-4" /><span>إضافة موازنة</span>
                      </button>
                    }
                  />
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">مركز التكلفة</th>
                        <th className="text-right py-2.5 px-4 font-bold">البند</th>
                        <th className="text-right py-2.5 px-4 font-bold">الموازنة</th>
                        <th className="text-right py-2.5 px-4 font-bold">الفعلي</th>
                        <th className="text-right py-2.5 px-4 font-bold">المتبقي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.budgets.length === 0 ? (
                        <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد بنود موازنة مسجلة حالياً.</td></tr>
                      ) : (
                        data.budgets.map((b: any) => (
                          <tr key={b.id}>
                            <td className="py-2.5 px-4 font-bold">{b.costCenter?.name}</td>
                            <td className="py-2.5 px-4">{b.account?.name}</td>
                            <td className="py-2.5 px-4 font-bold">{formatEGP(b.budgetAmount)}</td>
                            <td className="py-2.5 px-4 text-[#931A23]">{formatEGP(b.actual)}</td>
                            <td className="py-2.5 px-4 text-[#1F7A4D] font-bold">{formatEGP(b.variance)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* 2. الواجب دفعها (دائنة) — Payables & Form 41 */}
          {ws === "payables" && (
            <div className="nmu-card p-5">
              <PrintHeader docTitle="نموذج 41 — خصم وتحصيل تحت حساب الضريبة" />
              <SectionHeader
                title="فواتير الموردين ونموذج 41 (Accounts Payable & Form 41)"
                subtitle={`إجمالي مستقطعات نموذج 41: ${formatEGP(totalForm41)}`}
                icon={Receipt}
                actions={
                  <div className="flex gap-2 print:hidden">
                    <button type="button" onClick={exportForm41Excel} className="nmu-btn-secondary"><FileSpreadsheet className="w-4 h-4 text-[#1F7A4D]" /><span>Excel</span></button>
                    <button type="button" onClick={() => window.print()} className="nmu-btn-secondary"><Printer className="w-4 h-4 text-[#931A23]" /><span>طباعة نموذج 41</span></button>
                  </div>
                }
              />
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                    <th className="text-right py-2.5 px-3 font-bold">الفاتورة</th>
                    <th className="text-right py-2.5 px-3 font-bold">المورد</th>
                    <th className="text-right py-2.5 px-3 font-bold">القيمة</th>
                    <th className="text-right py-2.5 px-3 font-bold">نموذج 41</th>
                    <th className="text-right py-2.5 px-3 font-bold">الصافي</th>
                    <th className="text-right py-2.5 px-3 font-bold print:hidden">إشعار خصم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECF2]">
                  {data.purchaseInvoices.length === 0 ? (
                    <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد فواتير مشتريات مسجلة حالياً.</td></tr>
                  ) : (
                    data.purchaseInvoices.map((pi: any) => (
                      <tr key={pi.id}>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{pi.code}</td>
                        <td className="py-2.5 px-3 font-bold">{pi.supplier?.name}</td>
                        <td className="py-2.5 px-3">{formatEGP(pi.subtotal)}</td>
                        <td className="py-2.5 px-3 font-bold text-[#931A23]">{formatEGP(pi.withholdingTaxAmount)}</td>
                        <td className="py-2.5 px-3 font-extrabold">{formatEGP(pi.netPayable)}</td>
                        <td className="py-2.5 px-3 print:hidden">
                          <button type="button" onClick={() => setWhtNotice(pi)} className="nmu-btn-secondary py-1 px-2 text-[11px]">طباعة</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 3. المستحقات للغير (مدينة) — Receivables */}
          {ws === "receivables" && (
            <div className="nmu-card p-5">
              <SectionHeader title="فواتير الإيرادات والمستحقات للغير (Sales Invoices & Accounts Receivable)" icon={Landmark} />
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                    <th className="text-right py-2.5 px-4 font-bold">الفاتورة</th>
                    <th className="text-right py-2.5 px-4 font-bold">العميل / الجهة</th>
                    <th className="text-right py-2.5 px-4 font-bold">التاريخ</th>
                    <th className="text-right py-2.5 px-4 font-bold">الإجمالي</th>
                    <th className="text-right py-2.5 px-4 font-bold">حالة التحصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECF2]">
                  {data.salesInvoices.length === 0 ? (
                    <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد فواتير إيرادات أو مستحقات مسجلة حالياً.</td></tr>
                  ) : (
                    data.salesInvoices.map((si: any) => (
                      <tr key={si.id}>
                        <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{si.code}</td>
                        <td className="py-2.5 px-4 font-bold">{si.customerName}</td>
                        <td className="py-2.5 px-4 font-mono">{si.postingDate}</td>
                        <td className="py-2.5 px-4 font-extrabold">{formatEGP(si.totalAmount)}</td>
                        <td className="py-2.5 px-4"><StatusBadge tone={si.status === "PAID" ? "success" : "warning"}>{si.status}</StatusBadge></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. التقارير المحاسبية (Financial Reports) */}
          {ws === "financial-reports" && (
            <div className="space-y-5">
              <PrintHeader docTitle={statementView === "TB" ? "ميزان المراجعة" : statementView === "PL" ? "قائمة الدخل" : statementView === "BS" ? "الميزانية العمومية" : "دفتر أستاذ عام مختصر"} />
              <div className="nmu-card p-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "TB", label: "ميزان المراجعة (Trial Balance)" },
                    { id: "PL", label: "قائمة الدخل (Profit & Loss)" },
                    { id: "BS", label: "الميزانية العمومية (Balance Sheet)" },
                    { id: "GL", label: "دفتر أستاذ عام - مختصر (GL)" },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStatementView(s.id as typeof statementView)}
                      className={`px-3 py-2 rounded-[6px] text-[12px] font-bold border ${
                        statementView === s.id ? "bg-[#931A23] text-white border-[#931A23]" : "bg-white text-[#0F2239] border-[#DCE2EB]"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-2"><Printer className="w-4 h-4" /><span>طباعة</span></button>
              </div>

              <div className="nmu-card p-5">
                {statementView === "TB" && (
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">رقم الحساب</th>
                        <th className="text-right py-2.5 px-4 font-bold">الحساب</th>
                        <th className="text-right py-2.5 px-4 font-bold">مدين</th>
                        <th className="text-right py-2.5 px-4 font-bold">دائن</th>
                        <th className="text-right py-2.5 px-4 font-bold">الرصيد</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.trialBalance.rows.length === 0 ? (
                        <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد قيود مرحّلة في ميزان المراجعة بعد.</td></tr>
                      ) : (
                        data.trialBalance.rows.map((r: any) => (
                          <tr key={r.id}>
                            <td className="py-2 px-4 font-mono text-[#931A23] font-bold">{r.accountNumber}</td>
                            <td className="py-2 px-4 font-semibold">{r.name}</td>
                            <td className="py-2 px-4">{formatEGP(r.totalDebit)}</td>
                            <td className="py-2 px-4">{formatEGP(r.totalCredit)}</td>
                            <td className="py-2 px-4 font-bold">{formatEGP(r.balance)}</td>
                          </tr>
                        ))
                      )}
                      <tr className="bg-[#F7F8FA] font-extrabold border-t-2 border-[#0F2239]">
                        <td colSpan={2} className="py-3 px-4">الإجمالي</td>
                        <td className="py-3 px-4 text-[#1F7A4D]">{formatEGP(data.trialBalance.totalDebit)}</td>
                        <td className="py-3 px-4 text-[#1F7A4D]">{formatEGP(data.trialBalance.totalCredit)}</td>
                        <td className="py-3 px-4"><StatusBadge tone="success">متوازن</StatusBadge></td>
                      </tr>
                    </tbody>
                  </table>
                )}
                {statementView === "PL" && (
                  <div className="space-y-3 text-[13px]">
                    <div className="flex justify-between"><span>إجمالي الإيرادات:</span><strong className="text-[#1F7A4D]">{formatEGP(data.profitAndLoss.totalRevenue)}</strong></div>
                    <div className="flex justify-between"><span>إجمالي المصروفات:</span><strong className="text-[#931A23]">{formatEGP(data.profitAndLoss.totalExpense)}</strong></div>
                    <div className="flex justify-between font-extrabold border-t pt-3 text-[15px]"><span>صافي الفائض / (العجز):</span><span>{formatEGP(data.profitAndLoss.netSurplus)}</span></div>
                  </div>
                )}
                {statementView === "BS" && (
                  <div className="space-y-3 text-[13px]">
                    <div className="flex justify-between"><span>إجمالي الأصول:</span><strong>{formatEGP(data.balanceSheet.totalAssets)}</strong></div>
                    <div className="flex justify-between"><span>إجمالي الالتزامات:</span><strong className="text-[#931A23]">{formatEGP(data.balanceSheet.totalLiabilities)}</strong></div>
                    <div className="flex justify-between"><span>حقوق الملكية والفائض:</span><strong className="text-[#008B9B]">{formatEGP(data.balanceSheet.totalLiabilitiesAndEquity - data.balanceSheet.totalLiabilities)}</strong></div>
                  </div>
                )}
                {statementView === "GL" && (
                  <table className="w-full text-[12px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                        <th className="text-right py-2 px-3">التاريخ</th>
                        <th className="text-right py-2 px-3">الحساب</th>
                        <th className="text-right py-2 px-3">المستند</th>
                        <th className="text-right py-2 px-3">مدين</th>
                        <th className="text-right py-2 px-3">دائن</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.glEntries.length === 0 ? (
                        <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">دفتر الأستاذ العام فارغ حالياً.</td></tr>
                      ) : (
                        data.glEntries.map((g: any) => (
                          <tr key={g.id}>
                            <td className="py-2 px-3 font-mono">{g.postingDate}</td>
                            <td className="py-2 px-3">{g.account?.name}</td>
                            <td className="py-2 px-3 font-mono text-[#931A23]">{g.voucherNo}</td>
                            <td className="py-2 px-3">{g.debit ? formatEGP(g.debit) : "—"}</td>
                            <td className="py-2 px-3">{g.credit ? formatEGP(g.credit) : "—"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* 5. EG Compliance (ERPNext ETA) */}
          {ws === "eg-compliance" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <KpiCard label="Submitted" value={data.etaStats.submitted} accentColor="#008B9B" icon={FileCheck2} />
                <KpiCard label="Valid" value={data.etaStats.valid} accentColor="#1F7A4D" icon={CheckCircle2} />
                <KpiCard label="Rejected" value={data.etaStats.rejected} accentColor="#931A23" icon={XCircle} />
                <KpiCard label="Cancelled" value={data.etaStats.cancelled} accentColor="#6B7787" icon={XCircle} />
                <KpiCard label="Invalid" value={data.etaStats.invalid} accentColor="#B45309" icon={XCircle} />
              </div>

              <div className="nmu-card p-5">
                <SectionHeader title="حالة الفواتير الإلكترونية (ETA Sales Invoices Status)" icon={FileCheck2} />
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                      <th className="text-right py-2.5 px-3 font-bold">الفاتورة</th>
                      <th className="text-right py-2.5 px-3 font-bold">العميل</th>
                      <th className="text-right py-2.5 px-3 font-bold">الإجمالي</th>
                      <th className="text-right py-2.5 px-3 font-bold">حالة ETA</th>
                      <th className="text-right py-2.5 px-3 font-bold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8ECF2]">
                    {data.salesInvoices.length === 0 ? (
                      <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد فواتير إلكترونية مسجلة حالياً.</td></tr>
                    ) : (
                      data.salesInvoices.map((si: any) => (
                        <tr key={si.id}>
                          <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{si.code}</td>
                          <td className="py-2.5 px-3 font-bold">{si.customerName}</td>
                          <td className="py-2.5 px-3 font-bold">{formatEGP(si.totalAmount)}</td>
                          <td className="py-2.5 px-3"><StatusBadge tone={si.etaStatus === "VALID" ? "success" : si.etaStatus === "REJECTED" ? "danger" : "info"}>{ETA_STATUS_LABELS[si.etaStatus] || si.etaStatus}</StatusBadge></td>
                          <td className="py-2.5 px-3">
                            {si.etaStatus !== "VALID" && (
                              <button type="button" onClick={() => handleEtaStatus(si.id, "VALID")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold">تأكيد Valid</button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <WorkspaceDirectorySection
            workspaceId={ws}
            onNotify={(m, t) => notify(m, t || "success")}
            onAction={(item) => {
              if (ws === "accounting") {
                if (item.linkTo === "Account") { setAccSubTab("coa"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Journal Entry" || item.linkTo === "Payment Entry") { setAccSubTab("vouchers"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Budget") { setAccSubTab("budgets"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
              }
              if (ws === "payables" && item.linkTo === "Purchase Invoice") {
                setPinvModal(true);
                return true;
              }
              if (ws === "receivables" && item.linkTo === "Sales Invoice") {
                setSinvModal(true);
                return true;
              }
              if (ws === "financial-reports") {
                if (item.linkTo === "Trial Balance") { setStatementView("TB"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Profit and Loss Statement") { setStatementView("PL"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Balance Sheet") { setStatementView("BS"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "General Ledger" || item.linkTo.includes("دفتر استاذ عام")) { setStatementView("GL"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
              }
              return false;
            }}
          />
        </div>
      )}

      <Toast message={toast?.msg || null} tone={toast?.tone} onClose={() => setToast(null)} />
    </NmuShell>
  );
}

export default function AccountingModulePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-[#6B7787]">جاري التحميل...</div>}>
      <AccountingWorkspacesInner />
    </Suspense>
  );
}
