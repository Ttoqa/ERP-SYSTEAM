"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Landmark,
  BookOpen,
  Building2,
  Receipt,
  FileCheck2,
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
  PrintHeader,
  Toast,
} from "@/components/UiPrimitives";
import { formatEGP, ACCOUNT_ROOT_LABELS, ETA_STATUS_LABELS } from "@/lib/format";
import { ErpWorkspaceView, type ErpOpenTab } from "@/components/ErpWorkspaceView";

type AccWsId = "accounting" | "payables" | "receivables" | "financial-reports" | "eg-compliance";

const WS_META: Record<AccWsId, { title: string; breadcrumb: string; subtitle: string; badge: string }> = {
  accounting: {
    title: "المحاسبة (Accounting)",
    breadcrumb: "المحاسبة",
    subtitle: "الشجرة المحاسبية المرقمة بـ 7 أرقام، مراكز التكلفة الـ 13، قيود اليومية، المدفوعات، والموازنات",
    badge: "Accounting",
  },
  payables: {
    title: "الواجب دفعها (دائنة) — Payables",
    breadcrumb: "المحاسبة / الواجب دفعها (دائنة)",
    subtitle: "فواتير الموردين، المدفوعات، ونموذج 41 خصم وتحصيل تحت حساب الضريبة",
    badge: "Payables & Form 41",
  },
  receivables: {
    title: "المستحقات للغير (مدينة) — Receivables",
    breadcrumb: "المحاسبة / المستحقات للغير (مدينة)",
    subtitle: "فواتير المبيعات ونقاط البيع، سندات القبض، ومتابعة مستحقات العملاء والجهات",
    badge: "Receivables",
  },
  "financial-reports": {
    title: "التقارير المحاسبية (Financial Reports)",
    breadcrumb: "المحاسبة / التقارير المحاسبية",
    subtitle: "دفتر الأستاذ العام، ميزان المراجعة، الأرباح والخسائر، المركز المالي، والتقارير المخصصة",
    badge: "Financial Reports",
  },
  "eg-compliance": {
    title: "EG Compliance — الفاتورة الإلكترونية المصرية (ETA)",
    breadcrumb: "EG Compliance",
    subtitle: "إحصائيات الربط مع مصلحة الضرائب المصرية، أكواد الأصناف، وحالة الفواتير الإلكترونية",
    badge: "ERPNext ETA",
  },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function AccountingWorkspacesInner() {
  const searchParams = useSearchParams();
  const rawWs = searchParams.get("ws") || "accounting";
  const ws: AccWsId = (rawWs in WS_META ? rawWs : "accounting") as AccWsId;
  const meta = WS_META[ws];

  const [openTabs, setOpenTabs] = useState<ErpOpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState<string | null>(null);

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [rootFilter, setRootFilter] = useState("");
  const [whtNotice, setWhtNotice] = useState<any>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [jeForm, setJeForm] = useState({ postingDate: "2026-12-28", voucherType: "JOURNAL", referenceNo: "", remarks: "", debitAccountId: "", creditAccountId: "", costCenterId: "", amount: "0" });
  const [pinvForm, setPinvForm] = useState({ supplierId: "", supplierInvoiceNo: "", postingDate: "2026-12-28", costCenterId: "", subtotal: "0", vatRate: "14", withholdingTaxRate: "1", taxNature: "توريدات", description: "" });
  const [sinvForm, setSinvForm] = useState({ customerName: "", customerTaxId: "", customerType: "B", postingDate: "2026-12-28", costCenterId: "", subtotal: "0", vatRate: "14", submitToEta: true, description: "" });
  const [payForm, setPayForm] = useState({ paymentType: "PAY", postingDate: "2026-12-28", partyName: "", paidFromAccountId: "", paidToAccountId: "", modeOfPayment: "تحويل بنكي", amount: "0", remarks: "" });
  const [accForm, setAccForm] = useState({ accountNumber: "", name: "", rootType: "EXPENSE", isGroup: false });
  const [budgetForm, setBudgetForm] = useState({ fiscalYear: "2026-2027", costCenterId: "", accountId: "", budgetAmount: "0", remarks: "" });

  useEffect(() => {
    setOpenTabs([]);
    setActiveTabId(null);
    setShowCreate(null);
    setWhtNotice(null);
  }, [ws]);

  const notify = useCallback((msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  }, []);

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
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const leafAccounts = useMemo(() => (data?.accounts || []).filter((a: any) => !a.isGroup), [data]);
  const totalForm41 = useMemo(() => (data?.form41Rows || []).reduce((s: number, r: any) => s + r.withholdingTaxAmount, 0), [data]);
  const totalOutgoingBills = useMemo(() => (data?.salesInvoices || []).reduce((s: number, r: any) => s + r.totalAmount, 0), [data]);
  const totalIncomingBills = useMemo(() => (data?.purchaseInvoices || []).reduce((s: number, r: any) => s + r.netPayable, 0), [data]);
  const totalIncomingPay = useMemo(() => (data?.paymentEntries || []).filter((p: any) => p.paymentType === "RECEIVE").reduce((s: number, p: any) => s + p.amount, 0), [data]);
  const totalOutgoingPay = useMemo(() => (data?.paymentEntries || []).filter((p: any) => p.paymentType === "PAY").reduce((s: number, p: any) => s + p.amount, 0), [data]);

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

  async function postTransaction(payload: Record<string, unknown>, successMsg: string) {
    setSubmitting(true);
    const res = await fetch("/api/accounting/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "تعذر تنفيذ العملية", "danger");
    setShowCreate(null);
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

  // Exact Home Slots matching erp.nmu.edu.eg order
  const numberCardsSlot =
    ws === "accounting" && data ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Total Outgoing Bills (المبيعات)" value={formatEGP(totalOutgoingBills)} accentColor="#1F7A4D" icon={Landmark} />
        <KpiCard label="Total Incoming Bills (المشتريات)" value={formatEGP(totalIncomingBills)} accentColor="#931A23" icon={Receipt} />
        <KpiCard label="Total Incoming Payment (المقبوضات)" value={formatEGP(totalIncomingPay)} accentColor="#008B9B" icon={ArrowLeftRight} />
        <KpiCard label="Total Outgoing Payment (المدفوعات)" value={formatEGP(totalOutgoingPay)} accentColor="#0F2239" icon={FileCheck2} />
      </div>
    ) : ws === "eg-compliance" && data ? (
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard label="Submitted Invoices" value={data.etaStats.submitted} accentColor="#008B9B" icon={FileCheck2} />
        <KpiCard label="Valid Invoices" value={data.etaStats.valid} accentColor="#1F7A4D" icon={CheckCircle2} />
        <KpiCard label="Invalid Invoices" value={data.etaStats.invalid} accentColor="#B45309" icon={XCircle} />
        <KpiCard label="Rejected Invoices" value={data.etaStats.rejected} accentColor="#931A23" icon={XCircle} />
        <KpiCard label="ألغيت (Cancelled)" value={data.etaStats.cancelled} accentColor="#6B7787" icon={XCircle} />
      </div>
    ) : null;

  const chartSlot =
    ws === "accounting" && data ? (
      <div className="nmu-card p-5">
        <SectionHeader title="الربح والخسارة — Profit and Loss" subtitle={`صافي الفائض: ${formatEGP(data.profitAndLoss.netSurplus)} • مستقطعات نموذج 41: ${formatEGP(totalForm41)}`} icon={Landmark} />
        <div className="h-[220px] w-full" dir="ltr">
          {data.costCenters.filter((c: any) => !c.isGroup && (c.revenue > 0 || c.expense > 0)).length === 0 ? (
            <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[12.5px] text-[#6B7787]">
              لا توجد قيود أو فواتير مرحّلة بعد — افتح «القيود اليومية» أو «فاتورة مشتريات» من الاختصارات بالأسفل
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
      </div>
    ) : ws === "eg-compliance" && data ? (
      <div className="nmu-card p-5">
        <SectionHeader title="ETA Integration Insights — إحصائيات الفاتورة الإلكترونية المصرية" icon={FileCheck2} />
        <div className="h-[200px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[
                { name: "Submitted", count: data.etaStats.submitted },
                { name: "Valid", count: data.etaStats.valid },
                { name: "Invalid", count: data.etaStats.invalid },
                { name: "Rejected", count: data.etaStats.rejected },
                { name: "Cancelled", count: data.etaStats.cancelled },
              ]}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="عدد الفواتير" fill="#008B9B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    ) : null;

  function renderNativeTab(tab: ErpOpenTab) {
    if (!data) return null;

    // 1. الشجرة المحاسبية (Account — 7-digit COA)
    if (tab.linkTo === "Account") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="الشجرة المحاسبية المخصصة (7 أرقام — account_chart_custom)"
            icon={BookOpen}
            actions={
              <div className="flex flex-wrap gap-2">
                <select value={rootFilter} onChange={(e) => setRootFilter(e.target.value)} className="nmu-input w-auto text-[12px]">
                  <option value="">كل المجموعات</option>
                  <option value="ASSET">1000000 — الأصول</option>
                  <option value="LIABILITY">2000000 — الالتزامات</option>
                  <option value="EXPENSE">3000000 — المصروفات</option>
                  <option value="REVENUE">4000000 — الإيرادات</option>
                  <option value="EQUITY">5000000 — حقوق الملكية</option>
                </select>
                <button type="button" onClick={() => setShowCreate(showCreate === "acc" ? null : "acc")} className="nmu-btn-primary py-1.5 text-[12px]">
                  <Plus className="w-4 h-4" /><span>{showCreate === "acc" ? "إغلاق النموذج" : "حساب جديد"}</span>
                </button>
              </div>
            }
          />
          {showCreate === "acc" && (
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "CREATE_ACCOUNT", ...accForm }, "تم إضافة الحساب"); }} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FieldLabel label="رقم الحساب" required><input value={accForm.accountNumber} onChange={(e) => setAccForm({ ...accForm, accountNumber: e.target.value })} className="nmu-input font-mono" required /></FieldLabel>
                <FieldLabel label="اسم الحساب" required><input value={accForm.name} onChange={(e) => setAccForm({ ...accForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="التصنيف"><select value={accForm.rootType} onChange={(e) => setAccForm({ ...accForm, rootType: e.target.value })} className="nmu-input"><option value="ASSET">الأصول</option><option value="LIABILITY">الالتزامات</option><option value="EXPENSE">المصروفات</option><option value="REVENUE">الإيرادات</option><option value="EQUITY">حقوق الملكية</option></select></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الحساب</button></div>
            </form>
          )}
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
      );
    }

    // 2. دليل مراكز التكلفة (13 NMU Cost Centers)
    if (tab.linkTo === "Cost Center") {
      return (
        <div className="nmu-card p-5">
          <SectionHeader title="دليل مراكز التكلفة للجامعة والكليات السبع (13 مركز تكلفة)" icon={Building2} />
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
      );
    }

    // 3. القيود اليومية (Journal Entry)
    if (tab.linkTo === "Journal Entry") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="القيود اليومية (Journal Entries)"
            icon={ArrowLeftRight}
            actions={
              <button
                type="button"
                onClick={() => {
                  setJeForm((f) => ({ ...f, debitAccountId: f.debitAccountId || leafAccounts[0]?.id || "", creditAccountId: f.creditAccountId || leafAccounts[1]?.id || "", costCenterId: f.costCenterId || data.costCenters[0]?.id || "" }));
                  setShowCreate(showCreate === "je" ? null : "je");
                }}
                className="nmu-btn-primary py-1.5 text-[12px]"
              >
                <Plus className="w-4 h-4" /><span>{showCreate === "je" ? "إغلاق النموذج" : "قيد يومية جديد"}</span>
              </button>
            }
          />
          {showCreate === "je" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(jeForm.amount);
                postTransaction({ kind: "JOURNAL_ENTRY", postingDate: jeForm.postingDate, voucherType: jeForm.voucherType, remarks: jeForm.remarks, lines: [{ accountId: jeForm.debitAccountId, costCenterId: jeForm.costCenterId, debit: amt, credit: 0 }, { accountId: jeForm.creditAccountId, costCenterId: jeForm.costCenterId, debit: 0, credit: amt }] }, "تم ترحيل القيد اليومي");
              }}
              className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <FieldLabel label="نوع القيد (voucher_type)">
                  <select value={jeForm.voucherType} onChange={(e) => setJeForm({ ...jeForm, voucherType: e.target.value })} className="nmu-input">
                    <option value="JOURNAL">قيد يومية (Journal Entry)</option>
                    <option value="BANK">حركة بنكية (Bank Entry)</option>
                    <option value="CASH">حركة نقدية (Cash Entry)</option>
                    <option value="OPENING">قيد افتتاحي (Opening Entry)</option>
                  </select>
                </FieldLabel>
                <FieldLabel label="تاريخ الترحيل"><input type="date" value={jeForm.postingDate} onChange={(e) => setJeForm({ ...jeForm, postingDate: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="المبلغ (EGP)"><input type="number" min="1" value={jeForm.amount} onChange={(e) => setJeForm({ ...jeForm, amount: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="الحساب المدين"><select value={jeForm.debitAccountId} onChange={(e) => setJeForm({ ...jeForm, debitAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
                <FieldLabel label="الحساب الدائن"><select value={jeForm.creditAccountId} onChange={(e) => setJeForm({ ...jeForm, creditAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
              </div>
              <FieldLabel label="البيان" required><input value={jeForm.remarks} onChange={(e) => setJeForm({ ...jeForm, remarks: e.target.value })} className="nmu-input" required /></FieldLabel>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل القيد</button></div>
            </form>
          )}
          {data.journalEntries.length === 0 ? (
            <p className="py-7 text-center text-[12.5px] text-[#6B7787]">لا توجد قيود يومية مسجلة حالياً.</p>
          ) : (
            data.journalEntries.map((je: any) => (
              <div key={je.id} className="border border-[#E8ECF2] rounded-[8px] p-3 flex justify-between text-[12.5px]">
                <span className="font-mono font-bold text-[#931A23]">{je.code} ({je.postingDate}) — {je.remarks}</span>
                <strong className="text-[#1F7A4D]">{formatEGP(je.totalDebit)}</strong>
              </div>
            ))
          )}
        </div>
      );
    }

    // 4. تدوينات المدفوعات (Payment Entry)
    if (tab.linkTo === "Payment Entry") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="سندات القبض والصرف (Payment Entries)"
            icon={Landmark}
            actions={
              <button
                type="button"
                onClick={() => {
                  setPayForm((f) => ({ ...f, paidFromAccountId: f.paidFromAccountId || leafAccounts[0]?.id || "", paidToAccountId: f.paidToAccountId || leafAccounts[1]?.id || "" }));
                  setShowCreate(showCreate === "pay" ? null : "pay");
                }}
                className="nmu-btn-primary py-1.5 text-[12px]"
              >
                <Plus className="w-4 h-4" /><span>{showCreate === "pay" ? "إغلاق النموذج" : "سند قبض / صرف جديد"}</span>
              </button>
            }
          />
          {showCreate === "pay" && (
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "PAYMENT_ENTRY", ...payForm }, "تم ترحيل السند"); }} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="النوع"><select value={payForm.paymentType} onChange={(e) => setPayForm({ ...payForm, paymentType: e.target.value })} className="nmu-input"><option value="PAY">صرف (Pay)</option><option value="RECEIVE">قبض (Receive)</option></select></FieldLabel>
                <FieldLabel label="المبلغ (EGP)"><input type="number" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="من حساب"><select value={payForm.paidFromAccountId} onChange={(e) => setPayForm({ ...payForm, paidFromAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
                <FieldLabel label="إلى حساب"><select value={payForm.paidToAccountId} onChange={(e) => setPayForm({ ...payForm, paidToAccountId: e.target.value })} className="nmu-input" required>{leafAccounts.map((a: any) => <option key={a.id} value={a.id}>{a.accountNumber} — {a.name}</option>)}</select></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل السند</button></div>
            </form>
          )}
          {data.paymentEntries.length === 0 ? (
            <p className="py-7 text-center text-[12.5px] text-[#6B7787]">لا توجد سندات قبض أو صرف مسجلة حالياً.</p>
          ) : (
            data.paymentEntries.map((p: any) => (
              <div key={p.id} className="border-b border-[#E8ECF2] py-2.5 flex justify-between text-[12.5px]">
                <span><strong className="font-mono text-[#931A23]">{p.code}</strong> — {p.partyName || p.remarks}</span>
                <strong>{formatEGP(p.amount)}</strong>
              </div>
            ))
          )}
        </div>
      );
    }

    // 5. الموازنات والانحرافات (Budget & Budget Variance)
    if (tab.linkTo === "Budget" || tab.linkTo === "Budget Variance Report") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="الموازنات السنوية ومقارنة الانحرافات (Budget Variance)"
            icon={PieChart}
            actions={
              <button
                type="button"
                onClick={() => {
                  setBudgetForm((f) => ({ ...f, costCenterId: f.costCenterId || data.costCenters[1]?.id || "", accountId: f.accountId || leafAccounts.find((a: any) => a.rootType === "EXPENSE")?.id || "" }));
                  setShowCreate(showCreate === "budget" ? null : "budget");
                }}
                className="nmu-btn-primary py-1.5 text-[12px]"
              >
                <Plus className="w-4 h-4" /><span>{showCreate === "budget" ? "إغلاق النموذج" : "إضافة موازنة"}</span>
              </button>
            }
          />
          {showCreate === "budget" && (
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "CREATE_BUDGET", ...budgetForm }, "تم حفظ الموازنة"); }} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FieldLabel label="مركز التكلفة"><select value={budgetForm.costCenterId} onChange={(e) => setBudgetForm({ ...budgetForm, costCenterId: e.target.value })} className="nmu-input" required>{data.costCenters.filter((c: any) => !c.isGroup).map((cc: any) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}</select></FieldLabel>
                <FieldLabel label="الحساب"><select value={budgetForm.accountId} onChange={(e) => setBudgetForm({ ...budgetForm, accountId: e.target.value })} className="nmu-input" required>{leafAccounts.filter((a: any) => a.rootType === "EXPENSE").map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></FieldLabel>
                <FieldLabel label="القيمة (EGP)" required><input type="number" value={budgetForm.budgetAmount} onChange={(e) => setBudgetForm({ ...budgetForm, budgetAmount: e.target.value })} className="nmu-input" required /></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الموازنة</button></div>
            </form>
          )}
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
      );
    }

    // 6. فاتورة مشتريات ونموذج 41 (Purchase Invoice & Form 41)
    if (tab.linkTo === "Purchase Invoice" || tab.linkTo === "طباعة نموذج 41" || tab.linkTo === "Accounts Payable") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <PrintHeader docTitle="نموذج 41 — خصم وتحصيل تحت حساب الضريبة" />
          <SectionHeader
            title="فواتير الموردين ونموذج 41 (Purchase Invoices & Form 41)"
            subtitle={`إجمالي مستقطعات نموذج 41: ${formatEGP(totalForm41)}`}
            icon={Receipt}
            actions={
              <div className="flex flex-wrap gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setPinvForm((f) => ({ ...f, supplierId: f.supplierId || data.suppliers[0]?.id || "", costCenterId: f.costCenterId || data.costCenters[0]?.id || "" }));
                    setShowCreate(showCreate === "pinv" ? null : "pinv");
                  }}
                  className="nmu-btn-primary py-1.5 text-[12px]"
                >
                  <Plus className="w-4 h-4" /><span>{showCreate === "pinv" ? "إغلاق النموذج" : "فاتورة مشتريات جديدة"}</span>
                </button>
                <button type="button" onClick={exportForm41Excel} className="nmu-btn-secondary py-1.5 text-[12px]"><FileSpreadsheet className="w-4 h-4 text-[#1F7A4D]" /><span>Excel</span></button>
                <button type="button" onClick={() => window.print()} className="nmu-btn-secondary py-1.5 text-[12px]"><Printer className="w-4 h-4 text-[#931A23]" /><span>طباعة نموذج 41</span></button>
              </div>
            }
          />
          {showCreate === "pinv" && (
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "PURCHASE_INVOICE", ...pinvForm }, "تم ترحيل فاتورة المشتريات"); }} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3 print:hidden">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="المورد" required><select value={pinvForm.supplierId} onChange={(e) => setPinvForm({ ...pinvForm, supplierId: e.target.value })} className="nmu-input" required><option value="">اختر المورد</option>{(data.suppliers || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></FieldLabel>
                <FieldLabel label="القيمة قبل الضريبة" required><input type="number" value={pinvForm.subtotal} onChange={(e) => setPinvForm({ ...pinvForm, subtotal: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="فئة حجب الضرائب (نموذج 41)"><select value={pinvForm.withholdingTaxRate} onChange={(e) => setPinvForm({ ...pinvForm, withholdingTaxRate: e.target.value })} className="nmu-input"><option value="1">1% توريدات</option><option value="3">3% مقاولات وخدمات</option><option value="5">5% مهن حرة</option></select></FieldLabel>
                <FieldLabel label="ضريبة ق.م (%)"><input type="number" value={pinvForm.vatRate} onChange={(e) => setPinvForm({ ...pinvForm, vatRate: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <FieldLabel label="البيان" required><input value={pinvForm.description} onChange={(e) => setPinvForm({ ...pinvForm, description: e.target.value })} className="nmu-input" required /></FieldLabel>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل الفاتورة</button></div>
            </form>
          )}
          {whtNotice && (
            <div className="p-4 rounded-[8px] bg-[#F8FAFC] border border-[#931A23]/30 flex items-center justify-between text-[12.5px]">
              <div>
                <strong>إشعار خصم تحت حساب الضريبة (نموذج 41):</strong> {whtNotice.supplier?.name} — مبلغ الخصم:{" "}
                <strong className="text-[#931A23]">{formatEGP(whtNotice.withholdingTaxAmount)}</strong>
              </div>
              <div className="flex gap-2 print:hidden">
                <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1 text-[11.5px]"><Printer className="w-3.5 h-3.5" /><span>طباعة</span></button>
                <button type="button" onClick={() => setWhtNotice(null)} className="nmu-btn-secondary py-1 text-[11.5px]">إغلاق ✕</button>
              </div>
            </div>
          )}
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
                    <td className="py-2.5 px-3 print:hidden"><button type="button" onClick={() => setWhtNotice(pi)} className="nmu-btn-secondary py-1 px-2 text-[11px]">طباعة</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    // 7. فاتورة مبيعات و ETA (Sales Invoice & ETA Status)
    if (tab.linkTo === "Sales Invoice" || tab.linkTo === "POS Invoice" || tab.linkTo === "ETA Sales Invoices Status" || tab.linkTo === "Accounts Receivable") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="فواتير المبيعات والفاتورة الإلكترونية المصرية (Sales Invoices & ETA)"
            icon={FileCheck2}
            actions={
              <button
                type="button"
                onClick={() => {
                  setSinvForm((f) => ({ ...f, costCenterId: f.costCenterId || data.costCenters[0]?.id || "" }));
                  setShowCreate(showCreate === "sinv" ? null : "sinv");
                }}
                className="nmu-btn-primary py-1.5 text-[12px]"
              >
                <Plus className="w-4 h-4" /><span>{showCreate === "sinv" ? "إغلاق النموذج" : "فاتورة مبيعات / ETA جديدة"}</span>
              </button>
            }
          />
          {showCreate === "sinv" && (
            <form onSubmit={(e) => { e.preventDefault(); postTransaction({ kind: "SALES_INVOICE", ...sinvForm }, "تم إصدار الفاتورة الإلكترونية"); }} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FieldLabel label="العميل / الجهة" required><input value={sinvForm.customerName} onChange={(e) => setSinvForm({ ...sinvForm, customerName: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="القيمة (EGP)" required><input type="number" value={sinvForm.subtotal} onChange={(e) => setSinvForm({ ...sinvForm, subtotal: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="البيان" required><input value={sinvForm.description} onChange={(e) => setSinvForm({ ...sinvForm, description: e.target.value })} className="nmu-input" required /></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">إصدار وإرسال لـ ETA</button></div>
            </form>
          )}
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
                <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد فواتير مبيعات مسجلة حالياً.</td></tr>
              ) : (
                data.salesInvoices.map((si: any) => (
                  <tr key={si.id}>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{si.code}</td>
                    <td className="py-2.5 px-3 font-bold">{si.customerName}</td>
                    <td className="py-2.5 px-3 font-bold">{formatEGP(si.totalAmount)}</td>
                    <td className="py-2.5 px-3"><StatusBadge tone={si.etaStatus === "VALID" ? "success" : si.etaStatus === "REJECTED" ? "danger" : "info"}>{ETA_STATUS_LABELS[si.etaStatus] || si.etaStatus}</StatusBadge></td>
                    <td className="py-2.5 px-3">{si.etaStatus !== "VALID" && <button type="button" onClick={() => handleEtaStatus(si.id, "VALID")} className="px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold">تأكيد Valid</button>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    // 8. التقارير المالية الحية (Trial Balance / P&L / Balance Sheet / General Ledger)
    if (tab.linkTo === "Trial Balance") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <PrintHeader docTitle="ميزان المراجعة — Trial Balance" />
          <SectionHeader title="ميزان المراجعة (Trial Balance)" actions={<button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-4 h-4" /><span>طباعة</span></button>} />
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
        </div>
      );
    }

    if (tab.linkTo === "Profit and Loss Statement") {
      return (
        <div className="nmu-card p-5 space-y-3 text-[13px]">
          <PrintHeader docTitle="الأرباح والخسائر — Profit & Loss" />
          <SectionHeader title="قائمة الأرباح والخسائر (Profit & Loss Statement)" actions={<button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-4 h-4" /><span>طباعة</span></button>} />
          <div className="flex justify-between"><span>إجمالي الإيرادات:</span><strong className="text-[#1F7A4D]">{formatEGP(data.profitAndLoss.totalRevenue)}</strong></div>
          <div className="flex justify-between"><span>إجمالي المصروفات:</span><strong className="text-[#931A23]">{formatEGP(data.profitAndLoss.totalExpense)}</strong></div>
          <div className="flex justify-between font-extrabold border-t pt-3 text-[15px]"><span>صافي الفائض / (العجز):</span><span>{formatEGP(data.profitAndLoss.netSurplus)}</span></div>
        </div>
      );
    }

    if (tab.linkTo === "Balance Sheet") {
      return (
        <div className="nmu-card p-5 space-y-3 text-[13px]">
          <PrintHeader docTitle="المركز المالي — Balance Sheet" />
          <SectionHeader title="قائمة المركز المالي (Balance Sheet)" actions={<button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-4 h-4" /><span>طباعة</span></button>} />
          <div className="flex justify-between"><span>إجمالي الأصول:</span><strong>{formatEGP(data.balanceSheet.totalAssets)}</strong></div>
          <div className="flex justify-between"><span>إجمالي الالتزامات:</span><strong className="text-[#931A23]">{formatEGP(data.balanceSheet.totalLiabilities)}</strong></div>
          <div className="flex justify-between"><span>حقوق الملكية والفائض:</span><strong className="text-[#008B9B]">{formatEGP(data.balanceSheet.totalLiabilitiesAndEquity - data.balanceSheet.totalLiabilities)}</strong></div>
        </div>
      );
    }

    if (tab.linkTo === "General Ledger" || tab.linkTo.includes("دفتر استاذ عام")) {
      return (
        <div className="nmu-card p-5 space-y-4">
          <PrintHeader docTitle={tab.label} />
          <SectionHeader title={tab.label} actions={<button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-4 h-4" /><span>طباعة</span></button>} />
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
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  handleOpenTab({ id: "Journal Entry::القيود اليومية", label: "القيود اليومية", linkTo: "Journal Entry", type: "DocType" });
                  setShowCreate("je");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-white/15 border border-white/30 text-white text-[12px] font-bold hover:bg-white/25"
              >
                <Plus className="w-4 h-4" /><span>قيد يومية</span>
              </button>
              {ws === "receivables" || ws === "eg-compliance" ? (
                <button
                  type="button"
                  onClick={() => {
                    handleOpenTab({ id: "Sales Invoice::فاتورة مبيعات", label: "فاتورة مبيعات", linkTo: "Sales Invoice", type: "DocType" });
                    setShowCreate("sinv");
                  }}
                  className="nmu-btn-primary"
                >
                  <Plus className="w-4 h-4" /><span>فاتورة مبيعات / ETA</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleOpenTab({ id: "Purchase Invoice::فاتورة مشتريات", label: "فاتورة مشتريات", linkTo: "Purchase Invoice", type: "DocType" });
                    setShowCreate("pinv");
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
        <ErpWorkspaceView
          workspaceId={ws}
          openTabs={openTabs}
          activeTabId={activeTabId}
          onOpenTab={handleOpenTab}
          onSelectTab={setActiveTabId}
          onCloseTab={handleCloseTab}
          numberCardsSlot={numberCardsSlot}
          chartSlot={chartSlot}
          renderNativeTab={renderNativeTab}
          onNotify={notify}
        />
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
