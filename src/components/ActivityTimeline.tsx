"use client";

import React from "react";
import { Lock, Paperclip } from "lucide-react";
import { AUDIT_ACTION_LABELS } from "@/lib/auditMeta";

export interface ActivityTimelineEntry {
  id: string;
  docType: string;
  docTypeLabel?: string;
  docId: string;
  docCode?: string | null;
  action: string;
  actionLabel?: string;
  actorName: string;
  actorRole?: string;
  details?: string | null;
  createdAt: string | Date;
}

interface ParsedDiff {
  label: string;
  oldVal: string;
  newVal: string;
}

export function formatFrappeDateTime(input: string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function parseFieldDiffs(details?: string | null): ParsedDiff[] {
  if (!details) return [];
  const lines = details
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const diffs: ParsedDiff[] = [];
  for (const line of lines) {
    const m = line.match(/^(.+?):\s*\((.*)\)$/);
    if (!m) continue;
    const label = m[1].trim();
    const inner = m[2].trim();
    const parts = inner.split(/\s*←\s*/);
    if (parts.length !== 2) continue;
    let oldVal = parts[0].trim();
    let newVal = parts[1].trim();
    if (oldVal.startsWith("تم تحديث الصفوف:")) {
      oldVal = `${oldVal.replace("تم تحديث الصفوف:", "").trim()} صف`;
      newVal = `${newVal} صف`;
    }
    diffs.push({ label, oldVal, newVal });
  }
  return diffs;
}

function extractAttachmentName(details?: string | null): string | null {
  if (!details) return null;
  const m1 = details.match(/تم إرفاق الملف:\s*(.+?)(?:\s*\(\d+\s*KB\))?$/);
  if (m1) return m1[1].trim();
  const m2 = details.match(/تم حذف المرفق:\s*(.+)$/);
  if (m2) return m2[1].trim();
  return null;
}

function renderDiffValue(val: string) {
  if (!val || val === "فارغ" || val === '""' || val === "null") {
    return (
      <span dir="ltr" className="text-[#52525B] font-normal inline-block">
        &quot;&quot;
      </span>
    );
  }
  return <strong className="font-bold text-[#1F272E]">{val}</strong>;
}

interface ActivityTimelineProps {
  entries: ActivityTimelineEntry[];
  /** True when scoped to a single open document (renders Frappe phrasing like "أنشأ هذا المستند") */
  scopedToDoc?: boolean;
  /** Optional callback when clicking a document code in a multi-document tab list */
  onSelectDocId?: (docId: string) => void;
  loading?: boolean;
  emptyMessage?: string;
}

/**
 * Exact ERPNext / Frappe-style "نشاط" vertical timeline:
 * - Vertical right-side rail with crisp dots for field/document changes and circular paperclip icon for attachments
 * - Exact phrasing: "<Actor> غيّر قيمة <الحقل> من <قديم> إلى <جديد> · YYYY-MM-DD HH:mm:ss"
 */
export function ActivityTimeline({
  entries,
  scopedToDoc = false,
  onSelectDocId,
  loading = false,
  emptyMessage = "لا يوجد نشاط مسجل هنا بعد — أي إضافة أو تعديل أو مرفق أو اعتماد سيظهر هنا فوراً.",
}: ActivityTimelineProps) {
  if (loading && entries.length === 0) {
    return <p className="py-6 text-center text-[12.5px] text-[#687178]">جاري تحميل النشاط...</p>;
  }

  if (entries.length === 0) {
    return <p className="py-6 text-center text-[12.5px] text-[#687178]">{emptyMessage}</p>;
  }

  return (
    <div className="relative" dir="rtl">
      {/* Continuous vertical timeline rail */}
      <div
        className="pointer-events-none absolute top-3 bottom-3 right-[13px] w-px bg-[#E2E8F0]"
        aria-hidden="true"
      />

      <ul className="space-y-1">
        {entries.map((entry) => {
          const isAttachment =
            entry.action === "ATTACHMENT_ADDED" || entry.action === "ATTACHMENT_DELETED";
          const diffs = entry.action === "UPDATED" ? parseFieldDiffs(entry.details) : [];
          const attachmentName = isAttachment ? extractAttachmentName(entry.details) : null;

          const docBadge =
            !scopedToDoc && entry.docCode ? (
              onSelectDocId && entry.docId ? (
                <button
                  type="button"
                  onClick={() => onSelectDocId(entry.docId)}
                  className="mx-1 inline-flex items-center px-1.5 py-0.2 rounded bg-[#FFF5F6] border border-[#931A23]/20 font-mono text-[11.5px] font-bold text-[#931A23] hover:underline"
                >
                  {entry.docCode}
                </button>
              ) : (
                <span className="mx-1 inline-flex items-center px-1.5 py-0.2 rounded bg-[#F3F4F6] border border-[#E5E7EB] font-mono text-[11.5px] font-bold text-[#1F272E]">
                  {entry.docCode}
                </span>
              )
            ) : null;

          let body: React.ReactNode;

          if (entry.action === "UPDATED" && diffs.length > 0) {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                {docBadge && (
                  <>
                    <span> في</span>
                    {docBadge}
                  </>
                )}
                <span> غيّر قيمة </span>
                {diffs.map((d, i) => (
                  <React.Fragment key={`${entry.id}-diff-${i}`}>
                    {i > 0 && <span>، </span>}
                    <span>{d.label} من </span>
                    {renderDiffValue(d.oldVal)}
                    <span> إلى </span>
                    {renderDiffValue(d.newVal)}
                  </React.Fragment>
                ))}
              </>
            );
          } else if (entry.action === "UPDATED") {
            const cleanDetails = (entry.details || "").trim();
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                {docBadge && (
                  <>
                    <span> في</span>
                    {docBadge}
                  </>
                )}
                {cleanDetails ? (
                  <span> عدّل البيانات — {cleanDetails}</span>
                ) : (
                  <span> آخر تعديل لهذا</span>
                )}
              </>
            );
          } else if (entry.action === "CREATED") {
            body = scopedToDoc ? (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> أنشأ هذا المستند</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> أنشأ</span>
                {docBadge || <span> مستنداً جديداً</span>}
                {entry.details ? <span className="text-[#52525B]"> — {entry.details}</span> : null}
              </>
            );
          } else if (entry.action === "ATTACHMENT_ADDED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                {docBadge}
                <span> أرفق </span>
                <strong className="font-semibold text-[#1F272E]">
                  {attachmentName || entry.details || "ملف"}
                </strong>
                <Lock className="w-3 h-3 inline text-[#D97706] mx-1 -mt-0.5" />
              </>
            );
          } else if (entry.action === "ATTACHMENT_DELETED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                {docBadge}
                <span> حذف المرفق </span>
                <strong className="font-semibold text-[#1F272E]">
                  {attachmentName || entry.details || "ملف"}
                </strong>
              </>
            );
          } else if (entry.action === "SUBMITTED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> اعتمد ورحّل </span>
                {scopedToDoc ? <span>هذا المستند</span> : docBadge || <span>المستند</span>}
                {entry.details ? <span className="text-[#52525B]"> — {entry.details}</span> : null}
              </>
            );
          } else if (entry.action === "APPROVED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> وافق على </span>
                {scopedToDoc ? <span>هذا المستند</span> : docBadge || <span>المستند</span>}
                {entry.details ? <span className="text-[#52525B]"> — {entry.details}</span> : null}
              </>
            );
          } else if (entry.action === "REJECTED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> رفض </span>
                {scopedToDoc ? <span>هذا المستند</span> : docBadge || <span>المستند</span>}
                {entry.details ? <span className="text-[#52525B]"> — {entry.details}</span> : null}
              </>
            );
          } else if (entry.action === "CANCELLED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> ألغى </span>
                {scopedToDoc ? <span>هذا المستند</span> : docBadge || <span>المستند</span>}
                {entry.details ? <span className="text-[#52525B]"> — {entry.details}</span> : null}
              </>
            );
          } else if (entry.action === "DELETED") {
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                <span> حذف </span>
                {docBadge || <span>المستند</span>}
                {entry.details ? <span className="text-[#52525B]"> — {entry.details}</span> : null}
              </>
            );
          } else {
            const label = entry.actionLabel || AUDIT_ACTION_LABELS[entry.action] || entry.action;
            body = (
              <>
                <span className="font-semibold text-[#1F272E]">{entry.actorName}</span>
                {docBadge}
                <span> — {label}</span>
                {entry.details ? <span className="text-[#52525B]">: {entry.details}</span> : null}
              </>
            );
          }

          return (
            <li key={entry.id} className="relative flex items-start gap-3 py-2">
              <div className="w-[28px] shrink-0 flex justify-center relative z-10">
                {isAttachment ? (
                  <span className="mt-[1px] w-[26px] h-[26px] rounded-full bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center text-[#52525B]">
                    <Paperclip className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <span className="mt-[10px] w-[5.5px] h-[5.5px] rounded-full bg-[#1F272E] ring-[4px] ring-white" />
                )}
              </div>

              <div className="flex-1 min-w-0 text-[13px] leading-[1.9] text-[#383F47] break-words">
                {body}
                <span className="text-[#94A0B0] mx-1.5">·</span>
                <span
                  dir="ltr"
                  className="text-[#687178] text-[12px] font-normal tabular-nums inline-block"
                >
                  {formatFrappeDateTime(entry.createdAt)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
