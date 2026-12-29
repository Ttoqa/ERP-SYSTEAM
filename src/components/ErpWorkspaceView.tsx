"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUpLeft,
  BarChart3,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  LayoutGrid,
  ListChecks,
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
  type WorkspaceBlockType,
  type WorkspaceLinkItem,
  type WorkspaceShortcutItem,
} from "@/lib/workspaceCatalog";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatEGP } from "@/lib/format";
import { DynamicDocTypeForm } from "@/components/DynamicDocTypeForm";
import { DocumentActivityPanel } from "@/components/DocumentActivityPanel";
import { ScopedTabLogs } from "@/components/ScopedTabLogs";
import type { FieldAuditEntry } from "@/lib/doctypeSchemaTypes";

function parseRecordJsonWithAudit(dataJson?: string | null): {
  values: Record<string, unknown>;
  fieldAudit?: Record<string, FieldAuditEntry>;
} {
  if (!dataJson) return { values: {} };
  try {
    const parsed = JSON.parse(dataJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return { values: {} };
    const values = { ...parsed };
    const rawAudit = values.__fieldAudit;
    delete values.__fieldAudit;
    const fieldAudit =
      rawAudit && typeof rawAudit === "object" && !Array.isArray(rawAudit)
        ? (rawAudit as Record<string, FieldAuditEntry>)
        : undefined;
    return { values, fieldAudit };
  } catch {
    return { values: {} };
  }
}

export interface ErpOpenTab {
  id: string;
  label: string;
  linkTo: string;
  type: string;
}

interface RecordRow {
  id: string;
  code: string;
  title: string;
  partyName?: string | null;
  refDate?: string | null;
  amount?: number | null;
  status: string;
  notes?: string | null;
  dataJson?: string | null;
  source: "CORE" | "CUSTOM";
}

interface ErpWorkspaceViewProps {
  workspaceId: string;
  /** Controlled open tabs & active tab so header buttons can also open tabs cleanly */
  openTabs: ErpOpenTab[];
  activeTabId: string | null;
  onOpenTab: (tab: ErpOpenTab) => void;
  onSelectTab: (tabId: string | null) => void;
  onCloseTab: (tabId: string) => void;
  /** Optional custom slot for exact Number Cards (rendered in exact erp.nmu.edu.eg position) */
  numberCardsSlot?: React.ReactNode;
  /** Optional custom slot for exact Chart block (rendered in exact erp.nmu.edu.eg position) */
  chartSlot?: React.ReactNode;
  /** Optional rich native screen renderer for an open Tab; return null to fall back to the universal live Prisma/SQLite tab */
  renderNativeTab?: (tab: ErpOpenTab, closeThisTab: () => void) => React.ReactNode | null;
  onNotify?: (msg: string, tone?: "navy" | "success" | "danger") => void;
}

/**
 * Exact Intlaq ERP (erp.nmu.edu.eg) Workspace Layout Engine:
 * - Renders Top Multi-Tab Strip: [ الرئيسية: <الموديول> ] [ التبويب 1 × ] [ التبويب 2 × ]
 * - On Home Tab (`activeTabId === null`), renders the EXACT top-to-bottom `blockOrder`
 *   of `erp.nmu.edu.eg` (`number_cards`, `chart`, `shortcuts` w/ row split, `quick_lists`, `cards`)!
 * - Clicking ANY shortcut, quick list, or `Reports & Masters` link opens it as an inline closeable Tab inside the module!
 */
export function ErpWorkspaceView({
  workspaceId,
  openTabs,
  activeTabId,
  onOpenTab,
  onSelectTab,
  onCloseTab,
  numberCardsSlot,
  chartSlot,
  renderNativeTab,
  onNotify,
}: ErpWorkspaceViewProps) {
  const entry = WORKSPACE_CATALOG[workspaceId];
  const activeTab = openTabs.find((t) => t.id === activeTabId) || null;

  // Universal fallback viewer state (when a Tab uses `/api/workspace-records`)
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [readOnlyCore, setReadOnlyCore] = useState(false);
  const [docSubtitle, setDocSubtitle] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RecordRow | null>(null);
  const [duplicateSeed, setDuplicateSeed] = useState<Record<string, unknown> | null>(null);
  const [inspectRecord, setInspectRecord] = useState<RecordRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [logsRefreshKey, setLogsRefreshKey] = useState(0);

  // Determine if the active tab has a rich native view
  const nativeContent =
    activeTab && renderNativeTab
      ? renderNativeTab(activeTab, () => onCloseTab(activeTab.id))
      : null;

  const needsUniversalFetch = Boolean(activeTab && nativeContent === null);

  const fetchUniversalRecords = useCallback(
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
    if (needsUniversalFetch && activeTab) {
      setSearchQuery("");
      setShowAddForm(false);
      setEditingRecord(null);
      setDuplicateSeed(null);
      setInspectRecord(null);
      fetchUniversalRecords(activeTab.linkTo);
    }
  }, [needsUniversalFetch, activeTab, fetchUniversalRecords]);

  if (!entry) return null;

  function triggerOpen(item: { label: string; linkTo: string; type: string; url?: string }) {
    if (item.url && item.url.startsWith("http")) {
      window.open(item.url, "_blank", "noopener,noreferrer");
      return;
    }
    const id = `${item.linkTo}::${item.label}`;
    onOpenTab({ id, label: item.label, linkTo: item.linkTo, type: item.type });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleCreateUniversalRecord(formValues: Record<string, unknown>) {
    if (!activeTab) return;
    setSaving(true);
    try {
      const isEdit = Boolean(editingRecord);
      const res = await fetch("/api/workspace-records", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? { id: editingRecord!.id, data: formValues }
            : { workspaceId, docType: activeTab.linkTo, data: formValues }
        ),
      });
      const out = await res.json();
      if (!res.ok) {
        onNotify?.(out.error || "تعذر حفظ السجل", "danger");
        return;
      }
      setShowAddForm(false);
      setEditingRecord(null);
      setDuplicateSeed(null);
      setLogsRefreshKey((k) => k + 1);
      onNotify?.(
        isEdit
          ? `تم تحديث السجل ${editingRecord!.code} بنجاح`
          : `تم حفظ السجل في «${activeTab.label}» بنجاح`,
        "success"
      );
      fetchUniversalRecords(activeTab.linkTo);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUniversalRecord(id: string) {
    if (!activeTab) return;
    const res = await fetch(`/api/workspace-records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setLogsRefreshKey((k) => k + 1);
      onNotify?.("تم حذف السجل بنجاح", "success");
      fetchUniversalRecords(activeTab.linkTo);
    }
  }

  function handleExportUniversalExcel() {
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

  function renderShortcutsBlock() {
    if (!entry.shortcuts.length) return null;
    const split = entry.shortcutSplitIndex;
    const firstRow = split ? entry.shortcuts.slice(0, split) : entry.shortcuts;
    const secondRow = split ? entry.shortcuts.slice(split) : [];

    return (
      <div key="shortcuts" className="nmu-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#931A23]" />
            <h3 className="text-[15px] font-extrabold text-[#0F2239]">{entry.shortcutsHeader}</h3>
          </div>
          <span className="text-[11px] text-[#6B7787]">{entry.shortcuts.length} اختصار</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {firstRow.map((sc: WorkspaceShortcutItem) => (
            <button
              key={`${sc.label}-${sc.linkTo}`}
              type="button"
              onClick={() => triggerOpen({ label: sc.label, linkTo: sc.linkTo, type: sc.type, url: sc.url })}
              className="group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[7px] bg-[#F8FAFC] hover:bg-[#FFF5F6] border border-[#E8ECF2] hover:border-[#931A23]/45 text-right transition-colors"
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

        {/* Exact Row 2 split (e.g. Stock's `إذن الصرف`, `إذن إضافة`, `نقل أصناف` from erp.nmu.edu.eg) */}
        {secondRow.length > 0 && (
          <div className="pt-3 border-t border-dashed border-[#DCE2EB]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {secondRow.map((sc: WorkspaceShortcutItem) => (
                <button
                  key={`${sc.label}-${sc.linkTo}`}
                  type="button"
                  onClick={() => triggerOpen({ label: sc.label, linkTo: sc.linkTo, type: sc.type, url: sc.url })}
                  className="group flex items-center justify-between gap-2 px-4 py-3 rounded-[7px] bg-[#FFF5F6] hover:bg-[#931A23] border border-[#931A23]/25 text-right transition-colors"
                >
                  <span className="text-[13px] font-extrabold text-[#931A23] group-hover:text-white">
                    {sc.label}
                  </span>
                  <ArrowUpLeft className="w-4 h-4 text-[#931A23] group-hover:text-white shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderQuickListsBlock() {
    if (!entry.quickLists?.length) return null;
    return (
      <div key="quick_lists" className={`grid grid-cols-1 ${entry.quickLists.length > 1 ? "md:grid-cols-3" : "md:grid-cols-2"} gap-4`}>
        {entry.quickLists.map((ql) => (
          <div key={ql.label} className="nmu-card p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between border-b border-[#EEF2F6] pb-2.5">
              <div className="flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-[#008B9B]" />
                <h4 className="text-[13px] font-extrabold text-[#0F2239]">{ql.label}</h4>
              </div>
              <button
                type="button"
                onClick={() => triggerOpen({ label: ql.label, linkTo: ql.docType, type: "DocType" })}
                className="text-[11px] font-bold text-[#931A23] hover:underline"
              >
                فتح كتَبويب ↖
              </button>
            </div>
            <p className="text-[12px] text-[#6B7787] py-4 text-center bg-[#F8FAFC] rounded-[6px] border border-dashed border-[#DCE2EB]">
              لا توجد عناصر مسجلة حالياً في هذه القائمة السريعة.
            </p>
          </div>
        ))}
      </div>
    );
  }

  function renderCardsBlock() {
    if (!entry.cards.length) return null;
    return (
      <div key="cards" className="nmu-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#E8ECF2]">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-4.5 h-4.5 text-[#931A23]" />
            <h3 className="text-[15.5px] font-extrabold text-[#0F2239]">{entry.cardsHeader}</h3>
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
                      onClick={() => triggerOpen({ label: lk.label, linkTo: lk.linkTo, type: lk.linkType })}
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
    );
  }

  function renderBlock(blockType: WorkspaceBlockType) {
    if (blockType === "number_cards" && numberCardsSlot) {
      return <div key="number_cards">{numberCardsSlot}</div>;
    }
    if (blockType === "chart" && (chartSlot || entry.chartTitle)) {
      if (chartSlot) return <div key="chart">{chartSlot}</div>;
      return (
        <div key="chart" className="nmu-card p-5">
          <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-[#E8ECF2]">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#931A23]" />
              <h3 className="text-[14.5px] font-extrabold text-[#0F2239]">{entry.chartTitle}</h3>
              {entry.chartTitleEn && (
                <span className="text-[11px] font-mono text-[#6B7787]">{entry.chartTitleEn}</span>
              )}
            </div>
          </div>
          <div className="h-[190px] flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[12.5px] text-[#6B7787]">
            لا توجد بيانات مسجلة لعرض الرسم البياني بعد — افتح أي مستند من «{entry.shortcutsHeader}» للبدء.
          </div>
        </div>
      );
    }
    if (blockType === "shortcuts") return renderShortcutsBlock();
    if (blockType === "quick_lists") return renderQuickListsBlock();
    if (blockType === "cards") return renderCardsBlock();
    return null;
  }

  return (
    <div className="space-y-5">
      {/* ALWAYS-ON MODULE MULTI-TAB BAR (Zero Popups!) */}
      <div className="nmu-card p-2 flex flex-wrap items-center gap-1.5 bg-[#F8FAFC] print:hidden">
        <button
          type="button"
          onClick={() => onSelectTab(null)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-[12.5px] font-extrabold transition-colors ${
            activeTabId === null
              ? "bg-[#931A23] text-white shadow-sm"
              : "bg-white text-[#0F2239] border border-[#DCE2EB] hover:border-[#931A23]/50"
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>الرئيسية — {entry.labelAr}</span>
        </button>

        {openTabs.map((tab) => {
          const isActive = activeTabId === tab.id;
          return (
            <div
              key={tab.id}
              className={`inline-flex items-center gap-1.5 pr-3 pl-1.5 py-1.5 rounded-[6px] text-[12px] font-bold transition-colors ${
                isActive
                  ? "bg-[#0F2239] text-white shadow-sm"
                  : "bg-white text-[#3E4A59] border border-[#DCE2EB] hover:border-[#0F2239]/50"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className="truncate max-w-[220px]"
              >
                {tab.label}
              </button>
              <button
                type="button"
                onClick={() => onCloseTab(tab.id)}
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

      {/* TAB 0: EXACT INTLAQ ERP WORKSPACE LANDING ORDER */}
      {!activeTab ? (
        <div className="space-y-5">{entry.blockOrder.map((b) => renderBlock(b))}</div>
      ) : nativeContent !== null ? (
        /* RICH NATIVE MODULE TAB */
        <div>{nativeContent}</div>
      ) : (
        /* UNIVERSAL LIVE PRISMA / WORKSPACE RECORD TAB */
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
                onClick={handleExportUniversalExcel}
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
                onClick={() => onCloseTab(activeTab.id)}
                className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
              >
                <span>إغلاق ✕</span>
              </button>
            </div>
          </div>

          <div className="relative max-w-md print:hidden">
            <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`بحث داخل ${activeTab.label}...`}
              className="nmu-input pr-8 py-1.5 text-[12px]"
            />
          </div>

          {(showAddForm || editingRecord) && !readOnlyCore && (() => {
            const parsedEdit = editingRecord ? parseRecordJsonWithAudit(editingRecord.dataJson) : null;
            return (
              <div className="print:hidden space-y-4">
                <DynamicDocTypeForm
                  key={editingRecord ? `edit-${editingRecord.id}-${logsRefreshKey}` : "new"}
                  docType={activeTab.linkTo}
                  titleAr={
                    editingRecord
                      ? `تعديل ${activeTab.label} — ${editingRecord.code}`
                      : duplicateSeed
                        ? `نسخ ${activeTab.label}`
                        : activeTab.label
                  }
                  initialValues={parsedEdit ? parsedEdit.values : duplicateSeed || undefined}
                  fieldAudit={parsedEdit?.fieldAudit}
                  isExisting={Boolean(editingRecord)}
                  auditTabContent={
                    editingRecord ? (
                      <ScopedTabLogs
                        docTypes={activeTab.linkTo}
                        docId={editingRecord.id}
                        title={`سجل تعديلات ${editingRecord.code}`}
                        refreshKey={logsRefreshKey}
                      />
                    ) : undefined
                  }
                  submitLabel={editingRecord ? "حفظ التعديلات" : "حفظ"}
                  submitting={saving}
                  onSubmit={handleCreateUniversalRecord}
                  onCancel={() => {
                    setShowAddForm(false);
                    setEditingRecord(null);
                    setDuplicateSeed(null);
                  }}
                />
                {editingRecord && (
                  <DocumentActivityPanel
                    docType={activeTab.linkTo}
                    docId={editingRecord.id}
                    docCode={editingRecord.code}
                    docTitle={editingRecord.title}
                    amount={editingRecord.amount ?? 0}
                    refreshKey={logsRefreshKey}
                    onNotify={onNotify}
                    onStatusChanged={() => {
                      setLogsRefreshKey((k) => k + 1);
                      fetchUniversalRecords(activeTab.linkTo);
                    }}
                  />
                )}
              </div>
            );
          })()}

          {inspectRecord && !editingRecord && (() => {
            const parsedInspect = parseRecordJsonWithAudit(inspectRecord.dataJson);
            return (
              <div className="print:hidden space-y-4">
                {inspectRecord.dataJson && (
                  <DynamicDocTypeForm
                    docType={activeTab.linkTo}
                    titleAr={`${activeTab.label} — ${inspectRecord.code}`}
                    initialValues={parsedInspect.values}
                    fieldAudit={parsedInspect.fieldAudit}
                    auditTabContent={
                      <ScopedTabLogs
                        docTypes={activeTab.linkTo}
                        docId={inspectRecord.id}
                        title={`سجل تعديلات ${inspectRecord.code}`}
                        refreshKey={logsRefreshKey}
                      />
                    }
                    readOnly
                    onSubmit={() => {}}
                    onCancel={() => setInspectRecord(null)}
                  />
                )}
                <DocumentActivityPanel
                  docType={activeTab.linkTo}
                  docId={inspectRecord.id}
                  docCode={inspectRecord.code}
                  docTitle={inspectRecord.title}
                  amount={inspectRecord.amount ?? 0}
                  refreshKey={logsRefreshKey}
                  onNotify={onNotify}
                  onStatusChanged={() => {
                    setLogsRefreshKey((k) => k + 1);
                    fetchUniversalRecords(activeTab.linkTo);
                  }}
                />
              </div>
            );
          })()}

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
                  {!readOnlyCore && <th className="text-center py-2.5 px-2 font-bold print:hidden">إجراءات</th>}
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
                      <td className="py-2 px-3 font-mono font-bold text-[#931A23]">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(null);
                            setInspectRecord(r);
                          }}
                          className="hover:underline"
                          title="عرض تفاصيل المستند والمرفقات وسجل التدقيق"
                        >
                          {r.code}
                        </button>
                      </td>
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
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectRecord(null);
                                  setShowAddForm(false);
                                  setEditingRecord(r);
                                }}
                                className="p-1 text-[#0F2239] hover:bg-[#E8ECF2] rounded"
                                title="تعديل السجل"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  let parsed: Record<string, unknown> = {};
                                  try {
                                    parsed = r.dataJson ? JSON.parse(r.dataJson) : {};
                                  } catch {
                                    parsed = {};
                                  }
                                  setInspectRecord(null);
                                  setEditingRecord(null);
                                  setDuplicateSeed(parsed);
                                  setShowAddForm(true);
                                }}
                                className="p-1 text-[#008B9B] hover:bg-[#E0F7FA] rounded"
                                title="نسخ كسجل جديد"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUniversalRecord(r.id)}
                                className="p-1 text-[#931A23] hover:bg-[#FEE2E2] rounded"
                                title="حذف السجل"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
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

          {!isReport && (
            <ScopedTabLogs
              docTypes={activeTab.linkTo}
              title={`سجل تعديلات وحركات «${activeTab.label}»`}
              refreshKey={logsRefreshKey}
            />
          )}
        </div>
      )}
    </div>
  );
}
