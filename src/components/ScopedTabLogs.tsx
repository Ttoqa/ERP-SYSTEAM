"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  RefreshCw,
  Search,
} from "lucide-react";
import * as XLSX from "xlsx";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import { AUDIT_ACTION_LABELS } from "@/lib/auditMeta";
import {
  ActivityTimeline,
  formatFrappeDateTime,
  type ActivityTimelineEntry,
} from "@/components/ActivityTimeline";

interface ScopedTabLogsProps {
  /** Exact DocType name(s) for THIS tab only — never mixes logs from other modules/tabs */
  docTypes: string | string[];
  /** Optional specific record ID to scope logs to a single document */
  docId?: string;
  /** Arabic heading or context subtitle for this tab's activity section */
  title?: string;
  /** Increment to force immediate refresh after a mutation inside this tab */
  refreshKey?: number;
  /** Optional click handler for clicking a document code (e.g. opening an employee profile tab) */
  onSelectDocId?: (docId: string) => void;
  /** Start expanded by default (default true) */
  defaultExpanded?: boolean;
}

export function ScopedTabLogs({
  docTypes,
  docId,
  title,
  refreshKey = 0,
  onSelectDocId,
  defaultExpanded = true,
}: ScopedTabLogsProps) {
  const docTypesKey = useMemo(
    () => (Array.isArray(docTypes) ? docTypes.filter(Boolean).join(",") : docTypes),
    [docTypes]
  );

  const [logs, setLogs] = useState<ActivityTimelineEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const loadLogs = useCallback(async () => {
    if (!docTypesKey) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        docTypes: docTypesKey,
        limit: "150",
      });
      if (docId) qs.set("docId", docId);
      if (actionFilter) qs.set("action", actionFilter);
      if (search.trim()) qs.set("q", search.trim());

      const res = await fetch(`/api/audit-logs?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setLogs(json.logs || []);
        setTotal(json.total ?? (json.logs || []).length);
      }
    } finally {
      setLoading(false);
    }
  }, [docTypesKey, docId, actionFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs();
    }, search ? 200 : 0);
    return () => clearTimeout(timer);
  }, [loadLogs, refreshKey, search]);

  function handleExportExcel() {
    const rows = logs.map((l) => ({
      التاريخ_والوقت: formatFrappeDateTime(l.createdAt),
      المستند: l.docTypeLabel || l.docType,
      الكود: l.docCode || "—",
      العملية: l.actionLabel || AUDIT_ACTION_LABELS[l.action] || l.action,
      المستخدم: l.actorName,
      الصلاحية: ROLE_LABELS[(l.actorRole || "") as UserRole] || l.actorRole || "—",
      التفاصيل: l.details || "—",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Activity");
    const safeName = docTypesKey.replace(/[^a-zA-Z0-9\u0600-\u06FF]+/g, "_").slice(0, 40);
    XLSX.writeFile(wb, `nmu_activity_${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <section className="rounded-[10px] border border-[#E8ECF2] bg-white px-5 py-4 sm:px-6 sm:py-5 print:hidden">
      {/* Frappe-style clean "نشاط" Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#F1F5F9]">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-2 text-right"
        >
          <h3 className="text-[16px] font-extrabold text-[#1F272E]">نشاط</h3>
          {title && !docId && (
            <span className="text-[12px] font-medium text-[#687178] hidden sm:inline">
              — {title}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[#F3F4F6] text-[#52525B]">
            {total}
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[#94A0B0]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#94A0B0]" />
          )}
        </button>

        {expanded && (
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search className="w-3 h-3 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث في النشاط..."
                className="nmu-input pr-7 py-1 text-[11.5px] w-36 sm:w-44 bg-[#F8FAFC]"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="nmu-input py-1 text-[11.5px] w-28 sm:w-32 bg-[#F8FAFC]"
            >
              <option value="">كل العمليات</option>
              {Object.entries(AUDIT_ACTION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={loadLogs}
              disabled={loading}
              title="تحديث النشاط"
              className="inline-flex items-center justify-center p-1.5 rounded-[6px] bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#383F47] transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={logs.length === 0}
              title="تصدير Excel"
              className="inline-flex items-center justify-center p-1.5 rounded-[6px] bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#1F7A4D] disabled:opacity-40 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Exact Frappe Vertical Activity Timeline */}
      {expanded && (
        <div className="max-h-[420px] overflow-y-auto pl-1">
          <ActivityTimeline
            entries={logs}
            scopedToDoc={Boolean(docId)}
            onSelectDocId={onSelectDocId}
            loading={loading}
          />
        </div>
      )}
    </section>
  );
}
