"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  History,
  Printer,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { PrintHeader, SectionHeader, StatusBadge } from "@/components/UiPrimitives";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_TONE,
  AUDIT_MODULE_MAP,
  AUDIT_MODULES,
  type AuditModuleId,
} from "@/lib/auditMeta";

export interface AuditLogRow {
  id: string;
  docType: string;
  docTypeLabel: string;
  docId: string;
  docCode: string | null;
  action: string;
  actionLabel: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  details: string | null;
  createdAt: string;
  module: AuditModuleId;
  moduleLabel: string;
  href: string | null;
}

interface DocTypeOption {
  value: string;
  label: string;
  module: AuditModuleId;
}

interface AuditLogsViewerProps {
  defaultModule?: AuditModuleId | "all";
  title?: string;
  subtitle?: string;
  compact?: boolean;
  onOpenEmployee?: (empId: string) => void;
}

export function AuditLogsViewer({
  defaultModule = "all",
  title = "سجل التعديلات والنشاط الشامل (Audit Logs)",
  subtitle = "متابعة جميع عمليات الإنشاء والتعديل والاعتماد والحذف والدخول عبر كافة أقسام المنظومة",
  compact = false,
  onOpenEmployee,
}: AuditLogsViewerProps) {
  const [selectedModule, setSelectedModule] = useState<AuditModuleId | "all">(defaultModule);
  const [actionFilter, setActionFilter] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(150);

  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [moduleCounts, setModuleCounts] = useState<Record<string, number>>({ all: 0 });
  const [availableDocTypes, setAvailableDocTypes] = useState<DocTypeOption[]>([]);
  const [availableActors, setAvailableActors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedModule(defaultModule);
    setDocTypeFilter("");
  }, [defaultModule]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        module: selectedModule,
        limit: String(limit),
      });
      if (actionFilter) qs.set("action", actionFilter);
      if (docTypeFilter) qs.set("docType", docTypeFilter);
      if (actorFilter) qs.set("actor", actorFilter);
      if (searchText.trim()) qs.set("q", searchText.trim());
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);

      const res = await fetch(`/api/audit-logs?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "تعذر تحميل السجلات");
        return;
      }
      setLogs(json.logs || []);
      setTotal(json.total ?? 0);
      setModuleCounts(json.moduleCounts || { all: 0 });
      setAvailableDocTypes(json.availableDocTypes || []);
      setAvailableActors(json.availableActors || []);
    } catch {
      setError("تعذر الاتصال بالخادم لتحميل سجل التعديلات");
    } finally {
      setLoading(false);
    }
  }, [selectedModule, actionFilter, docTypeFilter, actorFilter, searchText, fromDate, toDate, limit]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs();
    }, searchText ? 220 : 0);
    return () => clearTimeout(timer);
  }, [loadLogs, searchText]);

  const filteredDocTypes = useMemo(() => {
    if (selectedModule === "all") return availableDocTypes;
    return availableDocTypes.filter((dt) => dt.module === selectedModule);
  }, [availableDocTypes, selectedModule]);

  const hasActiveFilters = Boolean(
    actionFilter || docTypeFilter || actorFilter || searchText.trim() || fromDate || toDate
  );

  function clearFilters() {
    setActionFilter("");
    setDocTypeFilter("");
    setActorFilter("");
    setSearchText("");
    setFromDate("");
    setToDate("");
  }

  function handleExportExcel() {
    const rows = logs.map((l) => ({
      التاريخ_والوقت: new Date(l.createdAt).toLocaleString("ar-EG"),
      القسم: l.moduleLabel,
      نوع_المستند: l.docTypeLabel,
      الكود: l.docCode || "—",
      العملية: l.actionLabel,
      المستخدم: l.actorName,
      الصلاحية: ROLE_LABELS[l.actorRole as UserRole] || l.actorRole,
      التفاصيل: l.details || "—",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "AuditLogs");
    XLSX.writeFile(wb, `nmu_audit_logs_${selectedModule}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="nmu-card p-5 space-y-4">
      <PrintHeader
        docTitle={title}
        subtitle={
          selectedModule === "all"
            ? "كافة أقسام المنظومة"
            : `القسم: ${AUDIT_MODULE_MAP[selectedModule]?.labelAr || selectedModule}`
        }
      />

      <SectionHeader
        title={title}
        subtitle={subtitle}
        icon={History}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {compact && (
              <Link
                href={selectedModule === "all" ? "/audit-logs" : `/audit-logs?module=${selectedModule}`}
                className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#0F2239]" />
                <span>فتح الصفحة الكاملة</span>
              </Link>
            )}
            <button
              type="button"
              onClick={loadLogs}
              disabled={loading}
              className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0F2239] ${loading ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={logs.length === 0}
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
        }
      />

      {/* Module Selector Tabs (All Modules + Every ERP Module with live counts) */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#E8ECF2] print:hidden">
        <button
          type="button"
          onClick={() => {
            setSelectedModule("all");
            setDocTypeFilter("");
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-bold border transition-colors ${
            selectedModule === "all"
              ? "bg-[#931A23] text-white border-[#931A23] shadow-sm"
              : "bg-white text-[#0F2239] border-[#DCE2EB] hover:border-[#931A23]/50"
          }`}
        >
          <span>كل الأقسام</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-mono ${
              selectedModule === "all" ? "bg-white/20 text-white" : "bg-[#F3F5F8] text-[#475569]"
            }`}
          >
            {moduleCounts.all ?? 0}
          </span>
        </button>

        {AUDIT_MODULES.map((mod) => {
          const isActive = selectedModule === mod.id;
          const cnt = moduleCounts[mod.id] ?? 0;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                setSelectedModule(mod.id);
                setDocTypeFilter("");
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-bold border transition-colors ${
                isActive
                  ? "bg-[#0F2239] text-white border-[#0F2239] shadow-sm"
                  : "bg-white text-[#3E4A59] border-[#DCE2EB] hover:border-[#0F2239]/40"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: isActive ? "#FFFFFF" : mod.color }}
              />
              <span>{mod.labelAr}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-mono ${
                  isActive ? "bg-white/20 text-white" : "bg-[#F3F5F8] text-[#6B7787]"
                }`}
              >
                {cnt}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-[#F8FAFC] p-3 rounded-[8px] border border-[#E8ECF2] print:hidden">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="بحث بالكود، المستند، المستخدم، أو تفاصيل التعديل..."
            className="nmu-input pr-8 py-1.5 text-[12px] bg-white"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">كل العمليات</option>
          {Object.entries(AUDIT_ACTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={docTypeFilter}
          onChange={(e) => setDocTypeFilter(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">كل أنواع المستندات</option>
          {filteredDocTypes.map((dt) => (
            <option key={dt.value} value={dt.value}>
              {dt.label}
            </option>
          ))}
        </select>

        <select
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">كل المستخدمين</option>
          {availableActors.map((actor) => (
            <option key={actor} value={actor}>
              {actor}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="من تاريخ"
            className="nmu-input py-1.5 text-[11px] bg-white font-mono flex-1 min-w-0"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="إلى تاريخ"
            className="nmu-input py-1.5 text-[11px] bg-white font-mono flex-1 min-w-0"
          />
        </div>
      </div>

      {/* Results Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6B7787] print:hidden">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#931A23]" />
          <span>
            عرض <strong className="text-[#0F2239]">{logs.length}</strong> من أصل{" "}
            <strong className="text-[#0F2239]">{total}</strong> سجل مطابق
          </span>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-[#931A23] font-bold hover:underline"
          >
            <X className="w-3.5 h-3.5" />
            <span>مسح الفلاتر</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-[8px] bg-[#FEF2F2] border border-[#931A23]/30 text-[12.5px] text-[#931A23]">
          {error}
        </div>
      )}

      {/* Logs Table */}
      <div className="overflow-x-auto border border-[#E8ECF2] rounded-[8px]">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
              <th className="text-right py-2.5 px-3 font-bold whitespace-nowrap">التاريخ والوقت</th>
              <th className="text-right py-2.5 px-3 font-bold whitespace-nowrap">القسم</th>
              <th className="text-right py-2.5 px-3 font-bold whitespace-nowrap">المستند والكود</th>
              <th className="text-right py-2.5 px-3 font-bold whitespace-nowrap">العملية</th>
              <th className="text-right py-2.5 px-3 font-bold whitespace-nowrap">المستخدم</th>
              <th className="text-right py-2.5 px-3 font-bold">التفاصيل والتعديلات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8ECF2] bg-white">
            {loading && logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[#6B7787]">
                  جاري تحميل سجل التعديلات...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[#6B7787]">
                  لا توجد سجلات مطابقة لمعايير البحث الحالية.
                </td>
              </tr>
            ) : (
              logs.map((row) => {
                const modInfo = AUDIT_MODULE_MAP[row.module] || AUDIT_MODULE_MAP.other;
                const actionTone = AUDIT_ACTION_TONE[row.action] || "neutral";
                const isEmployeeRecord = row.docType === "Employee" && Boolean(row.docId);

                return (
                  <tr key={row.id} className="hover:bg-[#FAFBFD] align-top">
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-[#556171]">
                      <div className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#94A0B0] shrink-0" />
                        <span>
                          {new Date(row.createdAt).toLocaleString("ar-EG", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] text-[11px] font-bold border ${modInfo.bgClass} ${modInfo.textClass} ${modInfo.borderClass}`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: modInfo.color }}
                        />
                        <span>{row.moduleLabel}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <p className="font-bold text-[#0F2239]">{row.docTypeLabel}</p>
                      {row.docCode ? (
                        isEmployeeRecord && onOpenEmployee ? (
                          <button
                            type="button"
                            onClick={() => onOpenEmployee(row.docId)}
                            className="font-mono text-[11px] font-bold text-[#931A23] hover:underline"
                          >
                            {row.docCode}
                          </button>
                        ) : row.href ? (
                          <Link
                            href={row.href}
                            className="font-mono text-[11px] font-bold text-[#931A23] hover:underline"
                          >
                            {row.docCode}
                          </Link>
                        ) : (
                          <span className="font-mono text-[11px] text-[#931A23]">{row.docCode}</span>
                        )
                      ) : (
                        <span className="text-[10.5px] text-[#94A0B0] font-mono">{row.docType}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusBadge tone={actionTone}>{row.actionLabel}</StatusBadge>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-start gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#6B7787] mt-0.5 shrink-0" />
                        <div>
                          <p className="font-bold text-[#0F2239]">{row.actorName}</p>
                          <p className="text-[10.5px] text-[#6B7787]">
                            {ROLE_LABELS[row.actorRole as UserRole] || row.actorRole}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#3E4A59] min-w-[260px] max-w-[480px]">
                      <p className="whitespace-pre-line leading-relaxed text-[11.5px]">
                        {row.details || "—"}
                      </p>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {total > logs.length && limit < 500 && (
        <div className="flex justify-center pt-1 print:hidden">
          <button
            type="button"
            onClick={() => setLimit((prev) => Math.min(500, prev + 150))}
            className="nmu-btn-secondary py-1.5 px-4 text-[12px]"
          >
            عرض المزيد ({total - logs.length} سجل إضافي)
          </button>
        </div>
      )}
    </div>
  );
}
