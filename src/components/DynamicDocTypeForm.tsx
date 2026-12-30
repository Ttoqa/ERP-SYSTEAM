"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Filter,
  History,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import type {
  DocTypeChildColumnSchema,
  DocTypeFieldSchema,
  DocTypeSchema,
  FieldAuditEntry,
  LinkOption,
  SelectOptionItem,
} from "@/lib/doctypeSchemaTypes";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface DynamicDocTypeFormProps {
  docType: string;
  titleAr?: string;
  initialValues?: Record<string, any>;
  fieldAudit?: Record<string, FieldAuditEntry>;
  /** Optional scoped Logs view rendered as an inline tab inside this document's own tab strip */
  auditTabContent?: React.ReactNode;
  readOnly?: boolean;
  isExisting?: boolean;
  submitLabel?: string;
  submitting?: boolean;
  onSubmit: (values: Record<string, any>, schema: DocTypeSchema) => Promise<void> | void;
  onCancel?: () => void;
}

interface ParsedSection {
  id: string;
  label: string;
  collapsible: boolean;
  dependsOn?: string;
  columns: DocTypeFieldSchema[][];
}

interface ParsedTab {
  id: string;
  label: string;
  sections: ParsedSection[];
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeISO(): string {
  return new Date().toTimeString().slice(0, 8);
}

function normalizeSelectOption(opt: SelectOptionItem): { value: string; label: string } {
  if (typeof opt === "string") return { value: opt, label: opt };
  return { value: opt.v, label: opt.l || opt.v };
}

/**
 * Safe, zero-eval Frappe `depends_on` evaluator.
 * Handles common Frappe patterns:
 * - `doc.field` / `!doc.field`
 * - `eval:doc.field == 'X'` / `eval:doc.field != 'X'`
 * - `eval:in_list(["A","B"], doc.field)`
 * - Simple `&&` / `||` combinations
 * Falls back to `true` (visible) for unknown custom JS functions so users are never blocked.
 */
function evaluateDependsOn(expr: string | undefined, doc: Record<string, any>): boolean {
  if (!expr || !expr.trim()) return true;
  let s = expr.trim();
  if (s.startsWith("eval:")) s = s.slice(5).trim();

  // Handle OR clauses
  if (s.includes("||") && !s.includes("(")) {
    return s.split("||").some((part) => evaluateDependsOn(part, doc));
  }
  // Handle AND clauses
  if (s.includes("&&") && !s.includes("(")) {
    return s.split("&&").every((part) => evaluateDependsOn(part, doc));
  }

  // `in_list([...], doc.field)`
  const inListMatch = s.match(/^(!?)in_list\(\s*\[([^\]]+)\]\s*,\s*doc\.([a-zA-Z0-9_]+)\s*\)$/);
  if (inListMatch) {
    const neg = inListMatch[1] === "!";
    const items = inListMatch[2]
      .split(",")
      .map((x) => x.trim().replace(/^['"]|['"]$/g, ""));
    const val = String(doc[inListMatch[3]] ?? "");
    const found = items.includes(val);
    return neg ? !found : found;
  }

  // `doc.field == 'value'` or `doc.field === 'value'` or `!=` / `!==`
  const cmpMatch = s.match(/^doc\.([a-zA-Z0-9_]+)\s*(===|==|!==|!=)\s*(['"]?)([^'"]*)\3$/);
  if (cmpMatch) {
    const actual = doc[cmpMatch[1]];
    const op = cmpMatch[2];
    const expected = cmpMatch[4];
    const eq = String(actual ?? "") === expected || (expected === "1" && actual === true) || (expected === "0" && !actual);
    return op.startsWith("!") ? !eq : eq;
  }

  // `!doc.field` or `doc.field` or bare `field`
  const boolMatch = s.match(/^(!?)(?:doc\.)?([a-zA-Z0-9_]+)$/);
  if (boolMatch) {
    const neg = boolMatch[1] === "!";
    const val = doc[boolMatch[2]];
    const truthy = Boolean(val) && val !== "0" && val !== 0;
    return neg ? !truthy : truthy;
  }

  // Unknown complex expression -> keep visible so fields are accessible
  return true;
}

function buildTabsFromSchema(schema: DocTypeSchema): ParsedTab[] {
  const tabs: ParsedTab[] = [];
  let currentTab: ParsedTab | null = null;
  let currentSection: ParsedSection | null = null;
  let currentColIdx = 0;

  const ensureTab = (label = "تفاصيل", id = "__default_tab") => {
    if (!currentTab) {
      currentTab = { id, label, sections: [] };
      tabs.push(currentTab);
    }
  };

  const ensureSection = (label = "", id = "__default_sec", collapsible = false, dependsOn?: string) => {
    ensureTab();
    if (!currentSection) {
      currentSection = { id, label, collapsible, dependsOn, columns: [[]] };
      currentTab!.sections.push(currentSection);
      currentColIdx = 0;
    }
  };

  for (const field of schema.f) {
    if (field.t === "Tab Break") {
      currentTab = {
        id: field.n,
        label: field.l || field.le || field.n,
        sections: [],
      };
      tabs.push(currentTab);
      currentSection = null;
      currentColIdx = 0;
      continue;
    }

    if (field.t === "Section Break") {
      ensureTab();
      currentSection = {
        id: field.n,
        label: field.l || "",
        collapsible: Boolean(field.col),
        dependsOn: field.dep,
        columns: [[]],
      };
      currentTab!.sections.push(currentSection);
      currentColIdx = 0;
      continue;
    }

    if (field.t === "Column Break") {
      ensureSection();
      currentSection!.columns.push([]);
      currentColIdx = currentSection!.columns.length - 1;
      continue;
    }

    ensureSection();
    currentSection!.columns[currentColIdx].push(field);
  }

  // Strip empty columns, empty sections, and empty tabs (like empty Connections / Dashboard on new docs)
  return tabs
    .map((tab) => ({
      ...tab,
      sections: tab.sections
        .map((sec) => ({
          ...sec,
          columns: sec.columns.filter((col) => col.length > 0),
        }))
        .filter((sec) => sec.columns.length > 0),
    }))
    .filter((tab) => tab.sections.length > 0);
}

function buildInitialValues(
  schema: DocTypeSchema,
  initialValues?: Record<string, any>
): Record<string, any> {
  const vals: Record<string, any> = {};

  for (const f of schema.f) {
    if (f.t === "Tab Break" || f.t === "Section Break" || f.t === "Column Break") continue;

    if (f.t === "Table" || f.t === "Table MultiSelect") {
      vals[f.n] = [];
      continue;
    }

    if (f.t === "Check") {
      vals[f.n] = f.d === "1" || f.d === "true";
      continue;
    }

    if (f.d) {
      if (f.d === "Today" || f.d === "today") {
        vals[f.n] = todayISO();
      } else if (f.d === "Now" || f.d === "now") {
        vals[f.n] = f.t === "Time" ? nowTimeISO() : `${todayISO()}T${nowTimeISO().slice(0, 5)}`;
      } else if (f.d === "__user") {
        vals[f.n] = "";
      } else {
        vals[f.n] = f.d;
      }
      continue;
    }

    // Smart NMU defaults for key institutional fields
    if (f.n === "company") {
      vals[f.n] = "جامعة المنصورة الجديدة";
    } else if (f.n === "currency" || f.n === "price_list_currency") {
      vals[f.n] = "EGP";
    } else if (f.n === "conversion_rate" || f.n === "plc_conversion_rate") {
      vals[f.n] = "1";
    } else if (f.n === "posting_date" || f.n === "transaction_date") {
      vals[f.n] = todayISO();
    } else if (f.t === "Select" && Array.isArray(f.o) && f.o.length > 0 && f.r) {
      vals[f.n] = normalizeSelectOption(f.o[0]).value;
    } else {
      vals[f.n] = "";
    }
  }

  return { ...vals, ...(initialValues || {}) };
}

export function DynamicDocTypeForm({
  docType,
  titleAr,
  initialValues,
  fieldAudit,
  auditTabContent,
  readOnly = false,
  isExisting = false,
  submitLabel = "حفظ",
  submitting = false,
  onSubmit,
  onCancel,
}: DynamicDocTypeFormProps) {
  const [schema, setSchema] = useState<DocTypeSchema | null>(null);
  const [linkOptions, setLinkOptions] = useState<Record<string, LinkOption[]>>({});
  const [loading, setLoading] = useState(true);
  const [values, setValues] = useState<Record<string, any>>({});
  const [activeTabId, setActiveTabId] = useState<string>("");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [freeTextLinks, setFreeTextLinks] = useState<Record<string, boolean>>({});
  const [mandatoryOnly, setMandatoryOnly] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [missingFieldNames, setMissingFieldNames] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setValidationError(null);
    setMissingFieldNames(new Set());

    fetch(`/api/doctype-schema?doctype=${encodeURIComponent(docType)}`)
      .then((r) => r.json())
      .then((json) => {
        if (!alive) return;
        const sc: DocTypeSchema | null = json.schema || null;
        setSchema(sc);
        setLinkOptions(json.linkOptions || {});
        if (sc) {
          const parsedTabs = buildTabsFromSchema(sc);
          setActiveTabId(parsedTabs[0]?.id || "");
          const colMap: Record<string, boolean> = {};
          for (const tb of parsedTabs) {
            for (const sec of tb.sections) {
              if (sec.collapsible) colMap[sec.id] = true;
            }
          }
          setCollapsedSections(colMap);
          setValues(buildInitialValues(sc, initialValues));
        }
      })
      .catch(() => {
        if (alive) setSchema(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [docType, initialValues]);

  const tabs = useMemo(() => (schema ? buildTabsFromSchema(schema) : []), [schema]);

  // Count missing required fields per tab (for red dot indicator on tabs)
  const tabMissingCount = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tab of tabs) {
      let count = 0;
      for (const sec of tab.sections) {
        if (!evaluateDependsOn(sec.dependsOn, values)) continue;
        for (const col of sec.columns) {
          for (const f of col) {
            if (!f.r || f.ro) continue;
            if (!evaluateDependsOn(f.dep, values)) continue;
            const v = values[f.n];
            if (f.t === "Table") {
              if (!Array.isArray(v) || v.length === 0) count++;
            } else if (v === undefined || v === null || String(v).trim() === "") {
              count++;
            }
          }
        }
      }
      map[tab.id] = count;
    }
    return map;
  }, [tabs, values]);

  function setFieldValue(fieldname: string, val: any) {
    setValues((prev) => {
      const next = { ...prev, [fieldname]: val };
      if (
        docType === "Employee" &&
        (fieldname === "first_name" || fieldname === "middle_name" || fieldname === "last_name")
      ) {
        next.employee_name = [next.first_name, next.middle_name, next.last_name]
          .map((x) => (x ? String(x).trim() : ""))
          .filter(Boolean)
          .join(" ");
      }

      // Smart Org Hierarchy auto-sync inside Employee profile:
      // Selecting a manager in "معتمد النفقات" or "إرسال التقارير إلى" syncs empty approver fields cleanly
      if (docType === "Employee") {
        const isDefaultOrEmpty = (v: unknown) => {
          const s = String(v ?? "").trim();
          return !s || s === "مدير الموارد البشرية";
        };
        if (fieldname === "expense_approver" && val) {
          const opt = (linkOptions["User"] || []).find((o) => o.value === val);
          if (isDefaultOrEmpty(next.leave_approver)) next.leave_approver = val;
          if (isDefaultOrEmpty(next.shift_request_approver)) next.shift_request_approver = val;
          if (!next.reports_to && opt?.meta?.employeeId) {
            next.reports_to = String(opt.meta.employeeId);
          }
        } else if (fieldname === "leave_approver" && val) {
          const opt = (linkOptions["User"] || []).find((o) => o.value === val);
          if (!next.reports_to && opt?.meta?.employeeId) {
            next.reports_to = String(opt.meta.employeeId);
          }
        } else if (fieldname === "reports_to" && val) {
          const opt = (linkOptions["Employee"] || []).find((o) => o.value === val);
          const approverKey = opt?.meta?.approverKey ? String(opt.meta.approverKey) : "";
          if (approverKey) {
            if (isDefaultOrEmpty(next.expense_approver)) next.expense_approver = approverKey;
            if (isDefaultOrEmpty(next.leave_approver)) next.leave_approver = approverKey;
            if (isDefaultOrEmpty(next.shift_request_approver)) next.shift_request_approver = approverKey;
          }
        }
      }

      // Auto-populate assigned manager/approver & department on Leave Application, Employee Permission, Expense Claim
      if (
        fieldname === "employee" &&
        val &&
        (docType === "Leave Application" ||
          docType === "Employee Permission" ||
          docType === "Expense Claim")
      ) {
        const empOpt = (linkOptions["Employee"] || []).find((o) => o.value === val);
        if (empOpt?.meta) {
          if (empOpt.meta.departmentId && "department" in next) {
            next.department = String(empOpt.meta.departmentId);
          }
          if (
            (docType === "Leave Application" || docType === "Employee Permission") &&
            empOpt.meta.leaveApprover
          ) {
            next.leave_approver = String(empOpt.meta.leaveApprover);
          }
          if (docType === "Expense Claim" && empOpt.meta.expenseApprover) {
            next.expense_approver = String(empOpt.meta.expenseApprover);
          }
        }
      }

      return next;
    });
    if (missingFieldNames.has(fieldname)) {
      setMissingFieldNames((prev) => {
        const next = new Set(prev);
        next.delete(fieldname);
        return next;
      });
    }
  }

  function addTableRow(fieldname: string, childDoctype: string) {
    const cols = schema?.tables?.[childDoctype] || [];
    const newRow: Record<string, any> = {
      __rowKey: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    for (const col of cols) {
      if (col.d === "Today") newRow[col.n] = todayISO();
      else if (col.d) newRow[col.n] = col.d;
      else if (col.n === "qty") newRow[col.n] = 1;
      else newRow[col.n] = "";
    }
    setValues((prev) => ({
      ...prev,
      [fieldname]: [...(Array.isArray(prev[fieldname]) ? prev[fieldname] : []), newRow],
    }));
  }

  function updateTableCell(
    fieldname: string,
    rowIdx: number,
    col: DocTypeChildColumnSchema,
    val: any
  ) {
    setValues((prev) => {
      const list = Array.isArray(prev[fieldname]) ? [...prev[fieldname]] : [];
      const row = { ...(list[rowIdx] || {}), [col.n]: val };

      // Auto-populate item metadata when choosing an Item in a child table
      if (col.t === "Link" && col.o === "Item") {
        const opt = (linkOptions["Item"] || []).find((o) => o.value === val);
        if (opt?.meta) {
          if (opt.meta.name && row.item_name !== undefined) row.item_name = opt.meta.name;
          if (opt.meta.uom && row.uom !== undefined) row.uom = opt.meta.uom;
          if (opt.meta.standardRate !== undefined && (row.rate !== undefined || row.basic_rate !== undefined)) {
            if (row.rate !== undefined) row.rate = opt.meta.standardRate;
            if (row.basic_rate !== undefined) row.basic_rate = opt.meta.standardRate;
          }
          if (opt.meta.defaultWarehouseId && row.warehouse !== undefined && !row.warehouse) {
            row.warehouse = opt.meta.defaultWarehouseId;
          }
        }
      }

      // Auto-compute amount = qty * rate
      if (col.n === "qty" || col.n === "rate" || col.n === "basic_rate") {
        const q = Number(row.qty || 0);
        const rt = Number(row.rate ?? row.basic_rate ?? 0);
        if (!Number.isNaN(q) && !Number.isNaN(rt)) {
          const amt = Math.round(q * rt * 100) / 100;
          if ("amount" in row) row.amount = amt;
          if ("basic_amount" in row) row.basic_amount = amt;
        }
      }

      list[rowIdx] = row;
      return { ...prev, [fieldname]: list };
    });
  }

  function removeTableRow(fieldname: string, rowIdx: number) {
    setValues((prev) => {
      const list = Array.isArray(prev[fieldname]) ? [...prev[fieldname]] : [];
      list.splice(rowIdx, 1);
      return { ...prev, [fieldname]: list };
    });
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!schema || readOnly) return;

    // Validate mandatory fields across all visible sections
    const missing: Array<{ tabId: string; fieldname: string; label: string }> = [];
    for (const tab of tabs) {
      for (const sec of tab.sections) {
        if (!evaluateDependsOn(sec.dependsOn, values)) continue;
        for (const col of sec.columns) {
          for (const f of col) {
            if (!f.r || f.ro) continue;
            if (!evaluateDependsOn(f.dep, values)) continue;
            // Skip computed read-only totals that ERPNext marks reqd on Sales Invoice (computed server-side)
            if (
              ["base_net_total", "base_grand_total", "grand_total", "debit_to", "credit_to", "selling_price_list", "price_list_currency", "plc_conversion_rate"].includes(
                f.n
              )
            ) {
              continue;
            }
            const v = values[f.n];
            const empty =
              f.t === "Table"
                ? !Array.isArray(v) || v.length === 0
                : v === undefined || v === null || String(v).trim() === "";
            if (empty) {
              missing.push({ tabId: tab.id, fieldname: f.n, label: f.l || f.le || f.n });
            }
          }
        }
      }
    }

    if (missing.length > 0) {
      setMissingFieldNames(new Set(missing.map((m) => m.fieldname)));
      setActiveTabId(missing[0].tabId);
      setValidationError(
        `يرجى استكمال الحقول الإلزامية التالية: ${missing
          .slice(0, 5)
          .map((m) => m.label)
          .join("، ")}${missing.length > 5 ? ` (+${missing.length - 5})` : ""}`
      );
      return;
    }

    setValidationError(null);
    setMissingFieldNames(new Set());
    await onSubmit(values, schema);
  }

  function renderFieldAuditMeta(fieldname: string) {
    const info = fieldAudit?.[fieldname];
    if (!info) return null;
    const formattedDate = (() => {
      try {
        return new Date(info.at).toLocaleString("ar-EG", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      } catch {
        return info.at;
      }
    })();
    const hasDiff = info.oldVal !== undefined || info.newVal !== undefined;
    const oldText = info.oldVal ? info.oldVal : "فارغ";
    const newText = info.newVal ? info.newVal : "فارغ";
    const shortOld = oldText.length > 22 ? `${oldText.slice(0, 19)}...` : oldText;
    const shortNew = newText.length > 22 ? `${newText.slice(0, 19)}...` : newText;

    return (
      <p
        className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-[#6B7787] pt-0.5 leading-snug"
        title={hasDiff ? `السابق: ${oldText} ← الجديد: ${newText}` : undefined}
      >
        <History className="w-3 h-3 text-[#931A23]/70 shrink-0" />
        <span>
          آخر تعديل:{" "}
          <strong className="font-semibold text-[#0F2239]">{info.by}</strong>
        </span>
        <span className="text-[#CBD5E1]">•</span>
        <span className="font-mono text-[10px] text-[#6B7787]">{formattedDate}</span>
        {hasDiff && (
          <span className="text-[10px] text-[#94A0B0]">
            ({shortOld} ← {shortNew})
          </span>
        )}
      </p>
    );
  }

  function renderInputControl(f: DocTypeFieldSchema) {
    const val = values[f.n] ?? "";
    const isDisabled = readOnly || Boolean(f.ro);
    const hasErr = missingFieldNames.has(f.n);
    const baseCls = `nmu-input text-[12.5px] ${
      isDisabled ? "bg-[#F3F5F8] text-[#475569] cursor-not-allowed" : "bg-white"
    } ${hasErr ? "border-[#931A23] ring-1 ring-[#931A23]/40" : ""}`;

    // 1. Checkbox
    if (f.t === "Check") {
      return (
        <label className="flex items-center gap-2.5 pt-1 cursor-pointer text-[12.5px] text-[#0F2239]">
          <input
            type="checkbox"
            checked={Boolean(val)}
            disabled={isDisabled}
            onChange={(e) => setFieldValue(f.n, e.target.checked)}
            className="w-4 h-4 accent-[#931A23]"
          />
          <span className="font-semibold">
            {f.l || f.le || f.n}
            {f.r ? <span className="text-[#931A23] mr-1">*</span> : null}
          </span>
        </label>
      );
    }

    // 2. Select
    if (f.t === "Select" && Array.isArray(f.o)) {
      const opts = f.o.map(normalizeSelectOption);
      return (
        <select
          value={String(val)}
          disabled={isDisabled}
          onChange={(e) => setFieldValue(f.n, e.target.value)}
          className={baseCls}
        >
          <option value="">اختر...</option>
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }

    // 3. Link (live Prisma dropdown + optional free-text toggle!)
    if (f.t === "Link") {
      const targetDt = typeof f.o === "string" ? f.o : "";
      const opts = linkOptions[targetDt] || [];
      const useFreeText = freeTextLinks[f.n] || opts.length === 0;

      if (!useFreeText) {
        const strVal = String(val);
        const hasCurrentInOpts = !strVal || opts.some((o) => o.value === strVal);
        return (
          <div className="flex items-center gap-1">
            <select
              value={strVal}
              disabled={isDisabled}
              onChange={(e) => setFieldValue(f.n, e.target.value)}
              className={`${baseCls} flex-1`}
            >
              <option value="">اختر {f.l || targetDt}...</option>
              {!hasCurrentInOpts && (
                <option key="__current__" value={strVal}>
                  {strVal}
                </option>
              )}
              {opts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {!isDisabled && (
              <button
                type="button"
                title="كتابة قيمة يدوياً"
                onClick={() => setFreeTextLinks((p) => ({ ...p, [f.n]: true }))}
                className="p-2 rounded-[6px] border border-[#DCE2EB] bg-[#F7F8FA] text-[#6B7787] hover:text-[#0F2239]"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      }

      return (
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={String(val)}
            disabled={isDisabled}
            onChange={(e) => setFieldValue(f.n, e.target.value)}
            placeholder={targetDt ? `${f.l || targetDt}` : ""}
            className={`${baseCls} flex-1`}
          />
          {!isDisabled && opts.length > 0 && (
            <button
              type="button"
              title="العودة للقائمة"
              onClick={() => setFreeTextLinks((p) => ({ ...p, [f.n]: false }))}
              className="px-2 py-2 rounded-[6px] border border-[#DCE2EB] bg-[#F7F8FA] text-[11px] text-[#0F2239]"
            >
              قائمة
            </button>
          )}
        </div>
      );
    }

    // 4. Child Table (Multi-row editable grid!)
    if (f.t === "Table" || f.t === "Table MultiSelect") {
      const childDt = typeof f.o === "string" ? f.o : "";
      const cols = schema?.tables?.[childDt] || [];
      const rowList: any[] = Array.isArray(val) ? val : [];

      return (
        <div className="space-y-2">
          <div className="overflow-x-auto border border-[#DCE2EB] rounded-[8px]">
            <table className="w-full text-[12px] min-w-[540px]">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#DCE2EB]">
                  <th className="py-2 px-2 text-center w-8">#</th>
                  {cols.length === 0 ? (
                    <th className="py-2 px-3 text-right font-bold">البيان / القيمة</th>
                  ) : (
                    cols.map((col) => (
                      <th key={col.n} className="py-2 px-2 text-right font-bold whitespace-nowrap">
                        {col.l || col.n}
                        {col.r ? <span className="text-[#931A23] mr-0.5">*</span> : null}
                      </th>
                    ))
                  )}
                  {!isDisabled && <th className="py-2 px-2 text-center w-12">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2] bg-white">
                {rowList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(2, cols.length + (isDisabled ? 1 : 2))}
                      className="py-5 text-center text-[#6B7787]"
                    >
                      لا توجد صفوف بعد — اضغط &quot;+ إضافة صف&quot; بالأسفل.
                    </td>
                  </tr>
                ) : (
                  rowList.map((row, rIdx) => (
                    <tr key={row.__rowKey || rIdx} className="hover:bg-[#FAFBFD]">
                      <td className="py-1.5 px-2 text-center font-mono text-[#6B7787]">{rIdx + 1}</td>
                      {cols.length === 0 ? (
                        <td className="py-1.5 px-2">
                          <input
                            value={row.value || ""}
                            disabled={isDisabled}
                            onChange={(e) =>
                              updateTableCell(
                                f.n,
                                rIdx,
                                { n: "value", t: "Data" },
                                e.target.value
                              )
                            }
                            className="nmu-input py-1 text-[12px]"
                          />
                        </td>
                      ) : (
                        cols.map((col) => {
                          const cellVal = row[col.n] ?? "";
                          const cellOpts =
                            col.t === "Link" && typeof col.o === "string"
                              ? linkOptions[col.o] || []
                              : [];
                          return (
                            <td key={col.n} className="py-1.5 px-1.5 min-w-[110px]">
                              {col.t === "Select" && Array.isArray(col.o) ? (
                                <select
                                  value={String(cellVal)}
                                  disabled={isDisabled || Boolean(col.ro)}
                                  onChange={(e) => updateTableCell(f.n, rIdx, col, e.target.value)}
                                  className="nmu-input py-1 text-[11.5px]"
                                >
                                  <option value="">—</option>
                                  {col.o.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : col.t === "Link" && cellOpts.length > 0 ? (
                                <select
                                  value={String(cellVal)}
                                  disabled={isDisabled || Boolean(col.ro)}
                                  onChange={(e) => updateTableCell(f.n, rIdx, col, e.target.value)}
                                  className="nmu-input py-1 text-[11.5px]"
                                >
                                  <option value="">اختر...</option>
                                  {cellOpts.map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                              ) : col.t === "Check" ? (
                                <input
                                  type="checkbox"
                                  checked={Boolean(cellVal)}
                                  disabled={isDisabled || Boolean(col.ro)}
                                  onChange={(e) => updateTableCell(f.n, rIdx, col, e.target.checked)}
                                  className="w-4 h-4 accent-[#931A23]"
                                />
                              ) : (
                                <input
                                  type={
                                    col.t === "Date"
                                      ? "date"
                                      : ["Int", "Float", "Currency", "Percent"].includes(col.t)
                                        ? "number"
                                        : "text"
                                  }
                                  step={col.t === "Int" ? "1" : "any"}
                                  value={String(cellVal)}
                                  disabled={isDisabled || Boolean(col.ro)}
                                  onChange={(e) => updateTableCell(f.n, rIdx, col, e.target.value)}
                                  className={`nmu-input py-1 text-[11.5px] ${
                                    ["Int", "Float", "Currency", "Percent"].includes(col.t)
                                      ? "font-mono"
                                      : ""
                                  }`}
                                />
                              )}
                            </td>
                          );
                        })
                      )}
                      {!isDisabled && (
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeTableRow(f.n, rIdx)}
                            className="p-1 rounded text-[#931A23] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {!isDisabled && (
            <button
              type="button"
              onClick={() => addTableRow(f.n, childDt)}
              className="nmu-btn-secondary py-1 px-3 text-[11.5px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#931A23]" />
              <span>إضافة صف</span>
            </button>
          )}
        </div>
      );
    }

    // 5. Multiline Text
    if (["Small Text", "Text", "Text Editor", "Long Text", "Code"].includes(f.t)) {
      return (
        <textarea
          rows={f.t === "Small Text" ? 2 : 3}
          value={String(val)}
          disabled={isDisabled}
          onChange={(e) => setFieldValue(f.n, e.target.value)}
          className={baseCls}
        />
      );
    }

    // 6. Date / Datetime / Time / Numeric / Data
    const inputType =
      f.t === "Date"
        ? "date"
        : f.t === "Datetime"
          ? "datetime-local"
          : f.t === "Time"
            ? "time"
            : ["Int", "Float", "Currency", "Percent"].includes(f.t)
              ? "number"
              : f.t === "Password"
                ? "password"
                : "text";

    return (
      <input
        type={inputType}
        step={f.t === "Int" ? "1" : ["Float", "Currency", "Percent"].includes(f.t) ? "any" : undefined}
        value={String(val)}
        disabled={isDisabled}
        onChange={(e) => setFieldValue(f.n, e.target.value)}
        placeholder={f.t === "Attach" || f.t === "Attach Image" ? "رابط أو اسم الملف المرفق..." : ""}
        className={`${baseCls} ${
          ["Date", "Time", "Datetime", "Int", "Float", "Currency", "Percent", "Barcode"].includes(f.t)
            ? "font-mono"
            : ""
        }`}
      />
    );
  }

  if (loading) {
    return (
      <div className="nmu-card p-8 flex items-center justify-center gap-2 text-[13px] text-[#6B7787]">
        <Loader2 className="w-4 h-4 animate-spin text-[#931A23]" />
        <span>جاري تحميل حقول نموذج «{titleAr || docType}» من تعريف النظام...</span>
      </div>
    );
  }

  if (!schema || tabs.length === 0) {
    return (
      <div className="nmu-card p-6 text-center text-[13px] text-[#6B7787]">
        لم يتم العثور على تعريف حقول للنموذج ({docType}).
      </div>
    );
  }

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const totalRequiredCount = Object.values(tabMissingCount).reduce((s, n) => s + n, 0);

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4">
      {/* Top Document Header Bar (matching erp.nmu.edu.eg screenshot!) */}
      <div className="nmu-card p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h3 className="text-[16px] font-extrabold text-[#0F2239]">
            {readOnly || isExisting ? titleAr || schema.ar : `${titleAr || schema.ar} جديد`}
          </h3>
          {!readOnly && (
            isExisting ? (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#1F7A4D] border border-[#1F7A4D]/30">
                محفوظ • قابل للتعديل
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74]/50">
                لم يتم الحفظ
              </span>
            )
          )}
          <span className="text-[11px] font-mono text-[#6B7787] bg-[#F7F8FA] px-2 py-0.5 rounded border border-[#E8ECF2]">
            {schema.dt} • {tabs.length} {tabs.length === 1 ? "تبويب" : "تبويبات"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMandatoryOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-bold border transition-colors ${
              mandatoryOnly
                ? "bg-[#931A23]/10 border-[#931A23] text-[#931A23]"
                : "bg-white border-[#DCE2EB] text-[#475569] hover:border-[#0F2239]"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>
              {mandatoryOnly
                ? "عرض كل الحقول"
                : `الحقول الإلزامية فقط${totalRequiredCount > 0 ? ` (${totalRequiredCount})` : ""}`}
            </span>
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="nmu-btn-secondary py-1.5 px-3 text-[12px]"
            >
              {readOnly ? "إغلاق" : "إلغاء"}
            </button>
          )}

          {!readOnly && (
            <button
              type="submit"
              disabled={submitting}
              className="nmu-btn-primary py-1.5 px-4 text-[12.5px]"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{submitting ? "جاري الحفظ..." : submitLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Validation Alert */}
      {validationError && (
        <div className="rounded-[8px] border border-[#931A23]/40 bg-[#FEF2F2] px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[#931A23]">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Multi-Tab Form Card (Exact Frappe Tab Strip matching screenshot) */}
      <div className="nmu-card overflow-hidden bg-white">
        {(tabs.length > 1 || Boolean(auditTabContent)) && (
          <div className="flex flex-wrap items-center gap-1 px-4 pt-2.5 border-b border-[#E8ECF2] bg-[#FAFBFD]">
            {tabs.map((tab) => {
              const isActive = activeTabId !== "__doc_audit_logs__" && tab.id === activeTab.id;
              const missingCnt = tabMissingCount[tab.id] || 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[12.5px] font-bold border-b-2 transition-colors -mb-[1px] ${
                    isActive
                      ? "border-[#931A23] text-[#931A23] bg-white rounded-t-[6px]"
                      : "border-transparent text-[#556171] hover:text-[#0F2239]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {!readOnly && missingCnt > 0 && (
                    <span
                      title={`${missingCnt} حقول إلزامية لم تُستكمل`}
                      className="w-2 h-2 rounded-full bg-[#931A23]"
                    />
                  )}
                  {!readOnly && missingCnt === 0 && (
                    <CheckCircle2 className="w-3 h-3 text-[#1F7A4D]/60" />
                  )}
                </button>
              );
            })}
            {auditTabContent && (
              <button
                type="button"
                onClick={() => setActiveTabId("__doc_audit_logs__")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[12.5px] font-bold border-b-2 transition-colors -mb-[1px] ${
                  activeTabId === "__doc_audit_logs__"
                    ? "border-[#931A23] text-[#931A23] bg-white rounded-t-[6px]"
                    : "border-transparent text-[#0F2239] hover:text-[#931A23]"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>نشاط (Logs)</span>
              </button>
            )}
          </div>
        )}

        {/* Active Tab Sections or Scoped Document Audit Logs */}
        {activeTabId === "__doc_audit_logs__" && auditTabContent ? (
          <div className="p-5">{auditTabContent}</div>
        ) : (
        <div className="p-5 space-y-5">
          {activeTab.sections.map((sec, sIdx) => {
            if (!evaluateDependsOn(sec.dependsOn, values)) return null;

            // Filter visible columns & fields
            const visibleColumns = sec.columns
              .map((col) =>
                col.filter((f) => {
                  if (!evaluateDependsOn(f.dep, values)) return false;
                  if (mandatoryOnly && !f.r) return false;
                  return true;
                })
              )
              .filter((col) => col.length > 0);

            if (visibleColumns.length === 0) return null;

            const isCollapsed = !mandatoryOnly && sec.collapsible && collapsedSections[sec.id];
            const colGridClass =
              visibleColumns.length === 1
                ? "grid-cols-1"
                : visibleColumns.length === 2
                  ? "grid-cols-1 md:grid-cols-2"
                  : visibleColumns.length === 3
                    ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                    : "grid-cols-1 md:grid-cols-2 lg:grid-cols-4";

            return (
              <div
                key={sec.id}
                className={sIdx > 0 ? "pt-4 border-t border-[#E8ECF2] space-y-3" : "space-y-3"}
              >
                {sec.label && (
                  <div className="flex items-center justify-between">
                    {sec.collapsible ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedSections((p) => ({ ...p, [sec.id]: !p[sec.id] }))
                        }
                        className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-[#0F2239] hover:text-[#931A23]"
                      >
                        <span>{sec.label}</span>
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4 text-[#6B7787]" />
                        ) : (
                          <ChevronUp className="w-4 h-4 text-[#6B7787]" />
                        )}
                      </button>
                    ) : (
                      <h4 className="text-[13.5px] font-extrabold text-[#0F2239]">{sec.label}</h4>
                    )}
                  </div>
                )}

                {!isCollapsed && (
                  <div className={`grid ${colGridClass} gap-x-5 gap-y-3.5`}>
                    {visibleColumns.map((colFields, cIdx) => (
                      <div key={cIdx} className="space-y-3">
                        {colFields.map((f) => {
                          if (f.t === "Check") {
                            return (
                              <div key={f.n} className="space-y-0.5">
                                {renderInputControl(f)}
                                {renderFieldAuditMeta(f.n)}
                              </div>
                            );
                          }
                          return (
                            <div key={f.n} className="space-y-1">
                              <label className="flex items-center justify-between gap-1 text-[12px] font-bold text-[#334155]">
                                <span>
                                  {f.l || f.le || f.n}
                                  {f.r ? <span className="text-[#931A23] mr-1">*</span> : null}
                                </span>
                                {f.c === 1 && (
                                  <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded bg-[#931A23]/10 text-[#931A23]">
                                    NMU
                                  </span>
                                )}
                              </label>
                              {renderInputControl(f)}
                              {renderFieldAuditMeta(f.n)}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </div>
    </form>
  );
}
