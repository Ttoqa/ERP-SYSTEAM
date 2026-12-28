"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpLeft,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  WORKSPACE_CATALOG,
  type WorkspaceLinkItem,
  type WorkspaceShortcutItem,
} from "@/lib/workspaceCatalog";
import { FieldLabel, Modal, StatusBadge } from "@/components/UiPrimitives";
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
   * (e.g. switched a sub-tab, opened a dedicated modal, or changed a report filter).
   */
  onAction?: (item: { label: string; linkTo: string; type: string }) => boolean;
  /** Hide the top Shortcuts strip if the page already renders it above */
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

  const [activeDoc, setActiveDoc] = useState<{ label: string; linkTo: string; type: string } | null>(null);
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
    if (activeDoc) {
      fetchDocRecords(activeDoc.linkTo);
    }
  }, [activeDoc, fetchDocRecords]);

  if (!entry || (entry.shortcuts.length === 0 && entry.cards.length === 0)) {
    return null;
  }

  function handleSelectItem(item: { label: string; linkTo: string; type: string; url?: string }) {
    // External documentation URLs
    if (item.url && item.url.startsWith("http")) {
      window.open(item.url, "_blank", "noopener,noreferrer");
      return;
    }

    // 1. Give the current workspace page first chance to handle it locally (switch tab / open dedicated modal)
    if (onAction && onAction(item)) {
      return;
    }

    // 2. If this DocType belongs to a DIFFERENT dedicated workspace, navigate straight to it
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

    // 3. Otherwise open the interactive Workspace Record / Report modal right here!
    setSearchQuery("");
    setShowAddForm(false);
    setActiveDoc({ label: item.label, linkTo: item.linkTo, type: item.type });
  }

  async function handleCreateRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDoc || !newForm.title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/workspace-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          docType: activeDoc.linkTo,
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
      onNotify?.(`تم حفظ السجل في «${activeDoc.label}» بنجاح`, "success");
      fetchDocRecords(activeDoc.linkTo);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRecord(id: string) {
    if (!activeDoc) return;
    const res = await fetch(`/api/workspace-records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onNotify?.("تم حذف السجل بنجاح", "success");
      fetchDocRecords(activeDoc.linkTo);
    }
  }

  function handleExportExcel() {
    if (!activeDoc) return;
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
    XLSX.writeFile(wb, `nmu_${activeDoc.linkTo.replace(/[^a-zA-Z0-9\u0600-\u06FF]+/g, "_")}.xlsx`);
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
    activeDoc?.type.toLowerCase() === "report" ||
    activeDoc?.linkTo.toLowerCase().includes("report") ||
    activeDoc?.linkTo.toLowerCase().includes("analytics") ||
    activeDoc?.linkTo.toLowerCase().includes("summary") ||
    activeDoc?.linkTo.toLowerCase().includes("trends");

  return (
    <section className="space-y-5 mt-8 pt-6 border-t border-[#E8ECF2] print:hidden">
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

      {/* 3. Interactive Master / Report Modal backed by Prisma + WorkspaceRecord */}
      <Modal
        open={Boolean(activeDoc)}
        onClose={() => setActiveDoc(null)}
        title={activeDoc?.label || ""}
        subtitle={
          docSubtitle ||
          `${activeDoc?.linkTo || ""} • ${isReport ? "تقرير تحليلي مباشر" : "سجل مستندات وبيانات رئيسية"}`
        }
        maxWidth="max-w-4xl"
      >
        {activeDoc && (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#F8FAFC] p-3 rounded-[8px] border border-[#E8ECF2]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`بحث داخل ${activeDoc.label}...`}
                  className="nmu-input pr-8 py-1.5 text-[12px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!readOnlyCore && !isReport && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="nmu-btn-primary py-1.5 px-3 text-[12px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddForm ? "إغلاق النموذج" : `إضافة ${activeDoc.label}`}</span>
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
              </div>
            </div>

            {/* Inline Create Form for extended DocTypes */}
            {showAddForm && !readOnlyCore && (
              <form
                onSubmit={handleCreateRecord}
                className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3"
              >
                <p className="text-[12.5px] font-extrabold text-[#931A23]">
                  تسجيل سجل جديد — {activeDoc.label} ({activeDoc.linkTo})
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

            {/* Live Records Table */}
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
                    {!readOnlyCore && <th className="text-center py-2.5 px-2 font-bold">حذف</th>}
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
                        لا توجد سجلات مسجلة حالياً في «{activeDoc.label}»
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
                          <td className="py-2 px-2 text-center">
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
        )}
      </Modal>
    </section>
  );
}
