"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  History,
  RefreshCw,
  Search,
  User,
} from "lucide-react";
import * as XLSX from "xlsx";
import { StatusBadge } from "@/components/UiPrimitives";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import { AUDIT_ACTION_LABELS, AUDIT_ACTION_TONE } from "@/lib/auditMeta";

interface ScopedLogItem {
  id: string;
  docType: string;
  docTypeLabel: string;
  docId: string;
  docCode: string | null;
  action: string;
  actionLabel: string;
  actorName: string;
  actorRole: string;
  details: string | null;
  createdAt: string;
}

interface ScopedTabLogsProps {
  /** Exact DocType name(s) for THIS tab only — never mixes logs from other modules/tabs */
  docTypes: string | string[];
  /** Optional specific record ID to scope logs to a single document */
  docId?: string;
  /** Arabic heading for this tab's log section */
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
  title = "سجل التعديلات والحركات (Logs)",
  refreshKey = 0,
  onSelectDocId,
  defaultExpanded = true,
}: ScopedTabLogsProps) {
  const docTypesKey = useMemo(
    () => (Array.isArray(docTypes) ? docTypes.filter(Boolean).join(",") : docTypes),
    [docTypes]
  );

  const [logs, setLogs] = useState<ScopedLogItem[]>([]);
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
        limit: "100",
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
      التاريخ_والوقت: new Date(l.createdAt).toLocaleString("ar-EG"),
      المستند: l.docTypeLabel,
      الكود: l.docCode || "—",
      العملية: l.actionLabel,
      المستخدم: l.actorName,
      الصلاحية: ROLE_LABELS[l.actorRole as UserRole] || l.actorRole,
      التفاصيل: l.details || "—",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Logs");
    const safeName = docTypesKey.replace(/[^a-zA-Z0-9\u0600-\u06FF]+/g, "_").slice(0, 40);
    XLSX.writeFile(wb, `nmu_logs_${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="rounded-[10px] border border-[#E8ECF2] bg-[#FAFBFD] overflow-hidden print:hidden">
      {/* Header Bar */}
      <div className="px-4 py-3 bg-white border-b border-[#E8ECF2] flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-2 text-right"
        >
          <div className="w-7 h-7 rounded-[6px] bg-[#931A23]/10 text-[#931A23] flex items-center justify-center shrink-0">
            <History className="w-3.5 h-3.5" />
          </div>
          <span className="text-[13.5px] font-extrabold text-[#0F2239]">{title}</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#F1F5F9] text-[#0F2239] border border-[#DCE2EB]">
            {total}
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[#6B7787]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#6B7787]" />
          )}
        </button>

        {expanded && (
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search className="w-3 h-3 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث في السجل..."
                className="nmu-input pr-7 py-1 text-[11.5px] w-40 bg-white"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="nmu-input py-1 text-[11.5px] w-32 bg-white"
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
              title="تحديث السجل"
              className="nmu-btn-secondary py-1 px-2 text-[11.5px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0F2239] ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={logs.length === 0}
              title="تصدير Excel"
              className="nmu-btn-secondary py-1 px-2 text-[11.5px]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#1F7A4D]" />
            </button>
          </div>
        )}
      </div>

      {/* Scoped Table Body */}
      {expanded && (
        <div className="p-3">
          {loading && logs.length === 0 ? (
            <p className="py-5 text-center text-[12px] text-[#6B7787]">جاري تحميل السجل...</p>
          ) : logs.length === 0 ? (
            <p className="py-5 text-center text-[12px] text-[#6B7787]">
              لا توجد تعديلات أو حركات مسجلة في هذا التبويب بعد — أي إضافة أو تعديل أو اعتماد سيظهر هنا فوراً.
            </p>
          ) : (
            <div className="overflow-x-auto border border-[#E8ECF2] rounded-[8px] bg-white max-h-[340px] overflow-y-auto">
              <table className="w-full text-[11.5px]">
                <thead className="sticky top-0 bg-[#F7F8FA] z-10">
                  <tr className="text-[#0F2239] border-b border-[#E8ECF2]">
                    <th className="text-right py-2 px-3 font-bold whitespace-nowrap">الوقت</th>
                    {!docId && (
                      <th className="text-right py-2 px-3 font-bold whitespace-nowrap">الكود / المستند</th>
                    )}
                    <th className="text-right py-2 px-3 font-bold whitespace-nowrap">العملية</th>
                    <th className="text-right py-2 px-3 font-bold whitespace-nowrap">المستخدم</th>
                    <th className="text-right py-2 px-3 font-bold">التفاصيل والتعديلات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECF2]">
                  {logs.map((row) => {
                    const tone = AUDIT_ACTION_TONE[row.action] || "neutral";
                    return (
                      <tr key={row.id} className="hover:bg-[#FAFBFD] align-top">
                        <td className="py-2 px-3 whitespace-nowrap font-mono text-[10.5px] text-[#556171]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#94A0B0] shrink-0" />
                            {new Date(row.createdAt).toLocaleString("ar-EG", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </td>
                        {!docId && (
                          <td className="py-2 px-3 whitespace-nowrap">
                            {row.docCode && onSelectDocId && row.docId ? (
                              <button
                                type="button"
                                onClick={() => onSelectDocId(row.docId)}
                                className="font-mono font-bold text-[#931A23] hover:underline"
                              >
                                {row.docCode}
                              </button>
                            ) : (
                              <span className="font-mono font-bold text-[#931A23]">
                                {row.docCode || row.docTypeLabel}
                              </span>
                            )}
                          </td>
                        )}
                        <td className="py-2 px-3 whitespace-nowrap">
                          <StatusBadge tone={tone}>{row.actionLabel}</StatusBadge>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-bold text-[#0F2239]">
                            <User className="w-3 h-3 text-[#6B7787] shrink-0" />
                            {row.actorName}
                          </span>
                          <span className="block text-[10px] text-[#6B7787]">
                            {ROLE_LABELS[row.actorRole as UserRole] || row.actorRole}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-[#3E4A59] min-w-[240px]">
                          <p className="whitespace-pre-line leading-relaxed">{row.details || "—"}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
