"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpLeft,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  LayoutGrid,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  WORKSPACE_CATALOG,
  type WorkspaceLinkItem,
  type WorkspaceShortcutItem,
} from "@/lib/workspaceCatalog";
import { FieldLabel, StatusBadge } from "@/components/UiPrimitives";
import { formatEGP } from "@/lib/format";

interface RecordRow {
  id: string;
  code: string;
  title: string;
  partyName?: string | null;
  refDate?: string | null;
  amount?: number | null;
  status: string;
  notes?: string | null;
  source: "CORE" | "CUSTOM";
}

interface OpenDocTab {
  id: string;
  label: string;
  linkTo: string;
  type: string;
}

/**
 * Cross-workspace smart route map so clicking a shortcut or Reports & Masters link
 * that belongs to another dedicated NMU ERP workspace navigates straight to it!
 */
const CROSS_WORKSPACE_ROUTES: Record<string, string> = {
  "Shift Type": "/hr?ws=shift-attendance",
  "Shift Assignment": "/hr?ws=shift-attendance",
  "Shift Request": "/hr?ws=shift-attendance",
  "Shift Schedule": "/hr?ws=shift-attendance",
  "Shift Assignment Tool": "/hr?ws=shift-attendance",
  "Employee Checkin": "/hr?ws=shift-attendance",
  "Attendance": "/hr?ws=shift-attendance",
  "Attendance Request": "/hr?ws=shift-attendance",
  "Employee Attendance Tool": "/hr?ws=shift-attendance",
  "Upload Attendance": "/hr?ws=shift-attendance",
  "Monthly Attendance Sheet": "/hr?ws=shift-attendance",
  "Employees working on a holiday": "/hr?ws=shift-attendance",
  "Timesheet": "/hr?ws=shift-attendance",
  "Employee Permission": "/hr?ws=employee-permission",
  "Permission Settings": "/hr?ws=employee-permission",
  "Leave Application": "/hr?ws=leaves",
  "Leave Allocation": "/hr?ws=leaves",
  "Leave Type": "/hr?ws=leaves",
  "Expense Claim": "/hr?ws=expense-claims",
  "Job Opening": "/hr?ws=recruitment",
  "Job Applicant": "/hr?ws=recruitment",
  "Job Offer": "/hr?ws=recruitment",
  "Employee Onboarding": "/hr?ws=employee-lifecycle",
  "Employee Grievance": "/hr?ws=employee-lifecycle",
  "Appraisal": "/hr?ws=performance",
  "Goal": "/hr?ws=performance",
  "Manual Attendance Entry": "/hr?ws=penalty-partially-paid",
  "Penalty Settings": "/hr?ws=penalty-partially-paid",
  "Penalty Type": "/hr?ws=penalty-partially-paid",
  "Employee Penalty": "/hr?ws=penalty-partially-paid",
  "Salary Slip": "/hr?ws=salary-payout",
  "Payroll Entry": "/hr?ws=payroll",
  "Salary Register": "/hr?ws=salary-payout",
  "Salary Register_Net Pay": "/hr?ws=salary-payout",
  "Income Tax Slab": "/hr?ws=tax-benefits",
  "Income Tax Computation": "/hr?ws=tax-benefits",
  "Purchase Invoice": "/accounting?ws=payables",
  "Sales Invoice": "/accounting?ws=receivables",
  "POS Invoice": "/accounting?ws=receivables",
  "Journal Entry": "/accounting?ws=accounting",
  "Payment Entry": "/accounting?ws=accounting",
  "Account": "/accounting?ws=accounting",
  "Cost Center": "/accounting?ws=accounting",
  "Budget": "/accounting?ws=accounting",
  "Trial Balance": "/accounting?ws=financial-reports",
  "General Ledger": "/accounting?ws=financial-reports",
  "Profit and Loss Statement": "/accounting?ws=financial-reports",
  "Balance Sheet": "/accounting?ws=financial-reports",
  "ETA Sales Invoices Status": "/accounting?ws=eg-compliance",
  "طباعة نموذج 41": "/accounting?ws=payables",
  "Purchase Order": "/stock?ws=buying",
  "Stock Entry": "/stock?ws=stock",
  "Item Card": "/stock?ws=stock",
  "Employee Custody Balance": "/stock?ws=stock",
  "Custody Transfer": "/stock?ws=stock",
  "Warehouse": "/stock?ws=stock",
  "Asset": "/stock?ws=assets",
  "User": "/workspace/users",
  "HR Settings": "/workspace/tools",
  "Accounts Settings": "/workspace/tools",
  "Stock Settings": "/workspace/tools",
  "Buying Settings": "/workspace/tools",
  "Support Settings": "/workspace/tools",
  "Quality Goal": "/workspace/quality",
  "Quality Procedure": "/workspace/quality",
  "Issue": "/workspace/support",
  "Service Level Agreement": "/workspace/support",
};

interface WorkspaceDirectorySectionProps {
  workspaceId: string;
  /**
   * Optional parent handler: return `true` if the parent page handled the click
   * by opening a native inline Tab inside the module.
   */
  onAction?: (item: { label: string; linkTo: string; type: string }) => boolean;
  hideShortcuts?: boolean;
  onNotify?: (msg: string, tone?: "navy" | "success" | "danger") => void;
}

export function WorkspaceDirectorySection({
  workspaceId,
  onAction,
  hideShortcuts = false,
  onNotify,
}: WorkspaceDirectorySectionProps) {
  const router = useRouter();
  const entry = WORKSPACE_CATALOG[workspaceId];
  const sectionRef = useRef<HTMLElement>(null);

  // Multi-tab state inside the module (ZERO popups!)
  const [openTabs, setOpenTabs] = useState<OpenDocTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const [records, setRecords] = useState<RecordRow[]>([]);
  const [readOnlyCore, setReadOnlyCore] = useState(false);
  const [docSubtitle, setDocSubtitle] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newForm, setNewForm] = useState({
    title: "",
    partyName: "",
    refDate: new Date().toISOString().slice(0, 10),
    amount: "0",
    status: "نشط",
    notes: "",
  });

  // Reset open tabs when switching between workspaces
  useEffect(() => {
    setOpenTabs([]);
    setActiveTabId(null);
    setShowAddForm(false);
    setSearchQuery("");
  }, [workspaceId]);

  const activeTab = openTabs.find((t) => t.id === activeTabId) || null;

  const fetchDocRecords = useCallback(
    async (docType: string) => {
      setLoadingDocs(true);
      try {
        const qs = new URLSearchParams({ docType, workspaceId });
        const res = await fetch(`/api/workspace-records?${qs.toString()}`);
        const json = await res.json();
        setRecords(json.records || []);
        setReadOnlyCore(Boolean(json.readOnlyCore));
        setDocSubtitle(json.subtitle || "");
      } catch {
        setRecords([]);
      } finally {
        setLoadingDocs(false);
      }
    },
    [workspaceId]
  );

  useEffect(() => {
    if (activeTab) {
      fetchDocRecords(activeTab.linkTo);
    }
  }, [activeTab, fetchDocRecords]);

  if (!entry || (entry.shortcuts.length === 0 && entry.cards.length === 0)) {
    return null;
  }

  function handleSelectItem(item: { label: string; linkTo: string; type: string; url?: string }) {
    if (item.url && item.url.startsWith("http")) {
      window.open(item.url, "_blank", "noopener,noreferrer");
      return;
    }

    // 1. Let the current module open its native inline Tab if applicable
    if (onAction && onAction(item)) {
      return;
    }

    // 2. Navigate if this belongs to another dedicated NMU ERP workspace
    const targetRoute = CROSS_WORKSPACE_ROUTES[item.linkTo];
    const currentWsQuery = `ws=${workspaceId}`;
    const currentAdminPath = `/workspace/${workspaceId}`;
    if (
      targetRoute &&
      !targetRoute.includes(currentWsQuery) &&
      targetRoute !== currentAdminPath
    ) {
      router.push(targetRoute);
      return;
    }

    // 3. Open or activate as an inline Tab inside this module (NO POPUP!)
    const tabId = `${item.linkTo}::${item.label}`;
    setOpenTabs((prev) =>
      prev.some((t) => t.id === tabId)
        ? prev
        : [...prev, { id: tabId, label: item.label, linkTo: item.linkTo, type: item.type }]
    );
    setActiveTabId(tabId);
    setSearchQuery("");
    setShowAddForm(false);
    setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
  }

  function closeTab(tabId: string) {
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t.id !== tabId);
      if (activeTabId === tabId) {
        setActiveTabId(next.length > 0 ? next[next.length - 1].id : null);
      }
      return next;
    });
  }

  async function handleCreateRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTab || !newForm.title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/workspace-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          docType: activeTab.linkTo,
          ...newForm,
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        onNotify?.(out.error || "تعذر حفظ السجل", "danger");
        return;
      }
      setNewForm({
        title: "",
        partyName: "",
        refDate: new Date().toISOString().slice(0, 10),
        amount: "0",
        status: "نشط",
        notes: "",
      });
      setShowAddForm(false);
      onNotify?.(`تم حفظ السجل في «${activeTab.label}» بنجاح`, "success");
      fetchDocRecords(activeTab.linkTo);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRecord(id: string) {
    if (!activeTab) return;
    const res = await fetch(`/api/workspace-records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onNotify?.("تم حذف السجل بنجاح", "success");
      fetchDocRecords(activeTab.linkTo);
    }
  }

  function handleExportExcel() {
    if (!activeTab) return;
    const exportRows = filteredRecords.map((r) => ({
      الكود: r.code,
      "الاسم / البيان": r.title,
      "الطرف / التصنيف": r.partyName || "—",
      التاريخ: r.refDate || "—",
      القيمة: r.amount ?? 0,
      الحالة: r.status,
      ملاحظات: r.notes || "",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    XLSX.utils.book_append_sheet(wb, ws, "Records");
    XLSX.writeFile(wb, `nmu_${activeTab.linkTo.replace(/[^a-zA-Z0-9\u0600-\u06FF]+/g, "_")}.xlsx`);
  }

  const filteredRecords = records.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.code.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      (r.partyName || "").toLowerCase().includes(q) ||
      (r.status || "").toLowerCase().includes(q)
    );
  });

  const isReport =
    activeTab?.type.toLowerCase() === "report" ||
    activeTab?.linkTo.toLowerCase().includes("report") ||
    activeTab?.linkTo.toLowerCase().includes("analytics") ||
    activeTab?.linkTo.toLowerCase().includes("summary") ||
    activeTab?.linkTo.toLowerCase().includes("trends");

  return (
    <section ref={sectionRef} className="space-y-5 mt-8 pt-6 border-t border-[#E8ECF2] scroll-mt-24">
      {/* Multi-Tab Strip when any Reports & Masters tab is open */}
      {openTabs.length > 0 && (
        <div className="nmu-card p-2 flex flex-wrap items-center gap-1.5 bg-[#F8FAFC] print:hidden">
          <button
            type="button"
            onClick={() => setActiveTabId(null)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-bold transition-colors ${
              activeTabId === null
                ? "bg-[#0F2239] text-white"
                : "bg-white text-[#3E4A59] border border-[#DCE2EB] hover:border-[#0F2239]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>الدليل والاختصارات</span>
          </button>

          {openTabs.map((tab) => {
            const isActive = activeTabId === tab.id;
            return (
              <div
                key={tab.id}
                className={`inline-flex items-center gap-1.5 pr-3 pl-1.5 py-1.5 rounded-[6px] text-[12px] font-bold transition-colors ${
                  isActive
                    ? "bg-[#931A23] text-white shadow-sm"
                    : "bg-white text-[#0F2239] border border-[#DCE2EB] hover:border-[#931A23]/50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setShowAddForm(false);
                    setSearchQuery("");
                  }}
                  className="truncate max-w-[200px]"
                >
                  {tab.label}
                </button>
                <button
                  type="button"
                  onClick={() => closeTab(tab.id)}
                  className={`p-0.5 rounded transition-colors ${
                    isActive ? "hover:bg-white/20 text-white" : "hover:bg-[#FEE2E2] text-[#6B7787] hover:text-[#931A23]"
                  }`}
                  title="إغلاق التبويب"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ACTIVE INLINE TAB VIEW (Replaces Popup completely!) */}
      {activeTab ? (
        <div className="nmu-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8ECF2]">
            <div>
              <h3 className="text-[16px] font-extrabold text-[#0F2239]">{activeTab.label}</h3>
              <p className="text-[12px] text-[#6B7787] mt-0.5">
                {docSubtitle ||
                  `${activeTab.linkTo} • ${isReport ? "تقرير تحليلي مباشر" : "سجل مستندات وبيانات رئيسية"}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {!readOnlyCore && !isReport && (
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="nmu-btn-primary py-1.5 px-3 text-[12px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAddForm ? "إغلاق النموذج" : `إضافة ${activeTab.label}`}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportExcel}
                className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#1F7A4D]" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
              >
                <Printer className="w-3.5 h-3.5 text-[#931A23]" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={() => closeTab(activeTab.id)}
                className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
              >
                <span>إغلاق ✕</span>
              </button>
            </div>
          </div>

          {/* Search toolbar */}
          <div className="relative max-w-md print:hidden">
            <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`بحث داخل ${activeTab.label}...`}
              className="nmu-input pr-8 py-1.5 text-[12px]"
            />
          </div>

          {/* Inline Create Form (NO Popup!) */}
          {showAddForm && !readOnlyCore && (
            <form
              onSubmit={handleCreateRecord}
              className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3 print:hidden"
            >
              <p className="text-[12.5px] font-extrabold text-[#931A23]">
                تسجيل سجل جديد — {activeTab.label} ({activeTab.linkTo})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <FieldLabel label="العنوان / البيان" required>
                  <input
                    value={newForm.title}
                    onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                    className="nmu-input text-[12px]"
                    required
                  />
                </FieldLabel>
                <FieldLabel label="الجهة / الطرف / التصنيف">
                  <input
                    value={newForm.partyName}
                    onChange={(e) => setNewForm({ ...newForm, partyName: e.target.value })}
                    className="nmu-input text-[12px]"
                  />
                </FieldLabel>
                <FieldLabel label="التاريخ">
                  <input
                    type="date"
                    value={newForm.refDate}
                    onChange={(e) => setNewForm({ ...newForm, refDate: e.target.value })}
                    className="nmu-input text-[12px]"
                  />
                </FieldLabel>
                <FieldLabel label="القيمة / المبلغ (إن وجد)">
                  <input
                    type="number"
                    step="0.01"
                    value={newForm.amount}
                    onChange={(e) => setNewForm({ ...newForm, amount: e.target.value })}
                    className="nmu-input text-[12px]"
                  />
                </FieldLabel>
                <FieldLabel label="الحالة">
                  <select
                    value={newForm.status}
                    onChange={(e) => setNewForm({ ...newForm, status: e.target.value })}
                    className="nmu-input text-[12px]"
                  >
                    <option value="نشط">نشط</option>
                    <option value="مسودة">مسودة</option>
                    <option value="معتمد">معتمد</option>
                    <option value="مكتمل">مكتمل</option>
                  </select>
                </FieldLabel>
                <FieldLabel label="ملاحظات">
                  <input
                    value={newForm.notes}
                    onChange={(e) => setNewForm({ ...newForm, notes: e.target.value })}
                    className="nmu-input text-[12px]"
                  />
                </FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="nmu-btn-secondary py-1.5 text-[12px]"
                >
                  إلغاء
                </button>
                <button type="submit" disabled={saving} className="nmu-btn-primary py-1.5 text-[12px]">
                  {saving ? "جاري الحفظ..." : "حفظ السجل"}
                </button>
              </div>
            </form>
          )}

          {/* Full-Width Records Table */}
          <div className="overflow-x-auto border border-[#E8ECF2] rounded-[8px]">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                  <th className="text-right py-2.5 px-3 font-bold">الكود / المرجع</th>
                  <th className="text-right py-2.5 px-3 font-bold">البيان / الاسم</th>
                  <th className="text-right py-2.5 px-3 font-bold">الطرف / التصنيف</th>
                  <th className="text-right py-2.5 px-3 font-bold">التاريخ</th>
                  <th className="text-right py-2.5 px-3 font-bold">القيمة</th>
                  <th className="text-right py-2.5 px-3 font-bold">الحالة</th>
                  {!readOnlyCore && <th className="text-center py-2.5 px-2 font-bold print:hidden">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {loadingDocs ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#6B7787]">
                      جاري تحميل البيانات...
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#6B7787]">
                      لا توجد سجلات مسجلة حالياً في «{activeTab.label}»
                      {!readOnlyCore && !isReport
                        ? " — اضغط على زر الإضافة بالأعلى لتسجيل أول سجل."
                        : "."}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8F9FC]">
                      <td className="py-2 px-3 font-mono font-bold text-[#931A23]">{r.code}</td>
                      <td className="py-2 px-3">
                        <p className="font-bold text-[#0F2239]">{r.title}</p>
                        {r.notes && <p className="text-[11px] text-[#6B7787]">{r.notes}</p>}
                      </td>
                      <td className="py-2 px-3 text-[#3E4A59]">{r.partyName || "—"}</td>
                      <td className="py-2 px-3 font-mono text-[#6B7787]">{r.refDate || "—"}</td>
                      <td className="py-2 px-3 font-bold">
                        {r.amount !== null && r.amount !== undefined && r.amount !== 0
                          ? formatEGP(r.amount)
                          : "—"}
                      </td>
                      <td className="py-2 px-3">
                        <StatusBadge tone="info">{r.status}</StatusBadge>
                      </td>
                      {!readOnlyCore && (
                        <td className="py-2 px-2 text-center print:hidden">
                          {r.source === "CUSTOM" ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(r.id)}
                              className="p-1 text-[#931A23] hover:bg-[#FEE2E2] rounded"
                              title="حذف السجل"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          {/* 1. اختصاراتك (Your Shortcuts) */}
          {!hideShortcuts && entry.shortcuts.length > 0 && (
            <div className="nmu-card p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#931A23]" />
                  <h3 className="text-[14.5px] font-extrabold text-[#0F2239]">اختصاراتك</h3>
                  <span className="text-[11px] font-mono text-[#6B7787] bg-[#F7F8FA] border border-[#E8ECF2] px-2 py-0.5 rounded-full">
                    Your Shortcuts
                  </span>
                </div>
                <span className="text-[11px] text-[#6B7787]">{entry.shortcuts.length} اختصار سريع</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {entry.shortcuts.map((sc: WorkspaceShortcutItem) => (
                  <button
                    key={`${sc.label}-${sc.linkTo}`}
                    type="button"
                    onClick={() =>
                      handleSelectItem({
                        label: sc.label,
                        linkTo: sc.linkTo,
                        type: sc.type,
                        url: sc.url,
                      })
                    }
                    className="group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[7px] bg-[#F8FAFC] hover:bg-[#FFF5F6] border border-[#E8ECF2] hover:border-[#931A23]/40 text-right transition-colors"
                  >
                    <span className="text-[12.5px] font-bold text-[#0F2239] group-hover:text-[#931A23] truncate">
                      {sc.label}
                    </span>
                    {sc.url ? (
                      <ExternalLink className="w-3.5 h-3.5 text-[#94A0B0] group-hover:text-[#931A23] shrink-0" />
                    ) : (
                      <ArrowUpLeft className="w-3.5 h-3.5 text-[#94A0B0] group-hover:text-[#931A23] shrink-0 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2. Reports & Masters — Exact Intlaq ERP Multi-Column Directory */}
          {entry.cards.length > 0 && (
            <div className="nmu-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#E8ECF2]">
                <div className="flex items-center gap-2.5">
                  <FolderOpen className="w-4.5 h-4.5 text-[#931A23]" />
                  <h3 className="text-[15px] font-extrabold text-[#0F2239]">
                    {entry.cardsHeader}
                  </h3>
                  <span className="text-[11px] font-semibold text-[#6B7787]">
                    — التقارير والبيانات الرئيسية ({entry.labelAr})
                  </span>
                </div>
                <span className="text-[11px] text-[#6B7787]">
                  {entry.cards.length} مجموعات •{" "}
                  {entry.cards.reduce((sum, c) => sum + c.links.length, 0)} مستند وتقرير
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-7">
                {entry.cards.map((card, idx) => (
                  <div key={`${card.label}-${idx}`} className="space-y-2.5">
                    <h4 className="text-[13.5px] font-extrabold text-[#0F2239] pb-1.5 border-b border-[#EEF2F6] flex items-center justify-between">
                      <span>{card.label}</span>
                      <span className="text-[10.5px] font-mono font-semibold text-[#94A0B0]">
                        {card.links.length}
                      </span>
                    </h4>
                    <ul className="space-y-1">
                      {card.links.map((lk: WorkspaceLinkItem, lIdx: number) => (
                        <li key={`${lk.linkTo}-${lIdx}`}>
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectItem({
                                label: lk.label,
                                linkTo: lk.linkTo,
                                type: lk.linkType,
                              })
                            }
                            className="group w-full flex items-center justify-between gap-2 py-1.5 px-2 rounded-[6px] text-right hover:bg-[#F7F8FA] transition-colors"
                          >
                            <span className="text-[12.5px] font-medium text-[#3E4A59] group-hover:text-[#931A23] transition-colors">
                              {lk.label}
                            </span>
                            <ArrowUpLeft className="w-3.5 h-3.5 text-[#CBD5E1] group-hover:text-[#931A23] shrink-0 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
