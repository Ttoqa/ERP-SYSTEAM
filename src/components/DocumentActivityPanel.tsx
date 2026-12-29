"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  History,
  Paperclip,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/UiPrimitives";
import { ROLE_LABELS, type UserRole } from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface DocumentActivityPanelProps {
  docType: string;
  docId: string;
  docCode: string;
  docTitle?: string;
  amount?: number;
  href?: string;
  onNotify?: (msg: string, tone?: "navy" | "success" | "danger") => void;
  onStatusChanged?: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  CREATED: "إنشاء المستند",
  UPDATED: "تعديل البيانات",
  SUBMITTED: "ترحيل واعتماد",
  APPROVED: "اعتماد مرحلة",
  REJECTED: "رفض المستند",
  CANCELLED: "إلغاء المستند",
  ATTACHMENT_ADDED: "إضافة مرفق",
  ATTACHMENT_DELETED: "حذف مرفق",
  CONVERTED: "تحويل آلي بين الموديولات",
  AUTO_GL_POSTED: "ترحيل قيد محاسبي آلي",
  WORKFLOW_STARTED: "إرسال لمسار الاعتماد",
  DEPRECIATION_POSTED: "ترحيل الإهلاك الشهري",
  LOGIN: "تسجيل دخول",
};

export function DocumentActivityPanel({
  docType,
  docId,
  docCode,
  docTitle,
  amount = 0,
  href,
  onNotify,
  onStatusChanged,
}: DocumentActivityPanelProps) {
  const [audits, setAudits] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [decisionNotes, setDecisionNotes] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ docType, docId });
      const res = await fetch(`/api/workflow?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setAudits(json.audits || []);
        setApprovals(json.approvals || []);
        setAttachments(json.attachments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [docType, docId]);

  useEffect(() => {
    if (docType && docId) loadActivity();
  }, [docType, docId, loadActivity]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("docType", docType);
      fd.append("docId", docId);
      fd.append("docCode", docCode);
      const res = await fetch("/api/attachments", { method: "POST", body: fd });
      const out = await res.json();
      if (!res.ok) {
        onNotify?.(out.error || "تعذر رفع المرفق", "danger");
        return;
      }
      onNotify?.(`تم إرفاق الملف «${file.name}» بنجاح`, "success");
      loadActivity();
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleDeleteAttachment(id: string) {
    const res = await fetch(`/api/attachments?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onNotify?.("تم حذف المرفق", "navy");
      loadActivity();
    }
  }

  async function handleStartWorkflow() {
    setBusy(true);
    try {
      const res = await fetch("/api/workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType,
          docId,
          docCode,
          title: docTitle || `${docType} — ${docCode}`,
          amount,
          href,
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        onNotify?.(out.error || "تعذر الإرسال للاعتماد", "danger");
        return;
      }
      onNotify?.(
        out.alreadyPending
          ? "هذا المستند قيد الاعتماد بالفعل"
          : "تم إرسال المستند إلى مسار الاعتماد وإشعار الجهة المختصة",
        "success"
      );
      loadActivity();
      onStatusChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function handleWorkflowDecision(approvalId: string, action: "APPROVE" | "REJECT") {
    setBusy(true);
    try {
      const res = await fetch("/api/workflow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: approvalId, action, decisionNotes }),
      });
      const out = await res.json();
      if (!res.ok) {
        onNotify?.(out.error || "تعذر تسجيل القرار", "danger");
        return;
      }
      setDecisionNotes("");
      onNotify?.(
        action === "APPROVE" ? "تم تسجيل الاعتماد بنجاح" : "تم رفض الطلب وتسجيل الملاحظة",
        action === "APPROVE" ? "success" : "navy"
      );
      loadActivity();
      onStatusChanged?.();
    } finally {
      setBusy(false);
    }
  }

  const activeApproval = approvals[0] || null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:hidden">
      {/* 1. Approval Workflow Card */}
      <div className="nmu-card p-4 space-y-3 bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECF2] pb-2">
          <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0F2239]">
            <ShieldCheck className="w-4 h-4 text-[#931A23]" />
            <span>مسار الاعتماد (Workflow)</span>
          </div>
          {!activeApproval && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartWorkflow}
              className="nmu-btn-primary py-1 px-2.5 text-[11px]"
            >
              <Send className="w-3 h-3" />
              <span>إرسال للاعتماد</span>
            </button>
          )}
        </div>

        {loading ? (
          <p className="text-[12px] text-[#6B7787]">جاري التحميل...</p>
        ) : !activeApproval ? (
          <p className="text-[12px] text-[#6B7787]">
            لم يُرسل هذا المستند لمسار الاعتماد بعد — اضغط «إرسال للاعتماد» لتحويله للمسؤول المختص.
          </p>
        ) : (
          <div className="space-y-2.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0F2239]">
                المرحلة {activeApproval.currentStep} من {activeApproval.totalSteps}
              </span>
              <StatusBadge
                tone={
                  activeApproval.status === "APPROVED"
                    ? "success"
                    : activeApproval.status === "REJECTED"
                      ? "danger"
                      : "warning"
                }
              >
                {activeApproval.status === "APPROVED"
                  ? "معتمد نهائياً"
                  : activeApproval.status === "REJECTED"
                    ? "مرفوض"
                    : "بانتظار الاعتماد"}
              </StatusBadge>
            </div>
            <p className="text-[11.5px] text-[#556171]">
              الجهة المختصة:{" "}
              <strong>
                {ROLE_LABELS[activeApproval.currentApproverRole as UserRole] ||
                  activeApproval.currentApproverRole}
              </strong>
            </p>
            {activeApproval.decisionNotes && (
              <p className="text-[11.5px] text-[#475569] bg-[#F8FAFC] p-2 rounded border border-[#E8ECF2]">
                ملاحظة القرار: {activeApproval.decisionNotes}
              </p>
            )}
            {activeApproval.status === "PENDING" && (
              <div className="space-y-2 pt-1">
                <input
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="ملاحظة الاعتماد أو سبب الرفض (اختياري)..."
                  className="nmu-input py-1.5 text-[11.5px]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleWorkflowDecision(activeApproval.id, "APPROVE")}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-[6px] bg-[#1F7A4D] text-white text-[11.5px] font-bold hover:bg-[#17613d]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>اعتماد</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleWorkflowDecision(activeApproval.id, "REJECT")}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-[6px] bg-[#FEF2F2] text-[#931A23] border border-[#931A23]/30 text-[11.5px] font-bold hover:bg-[#FEE2E2]"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>رفض</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Real File Attachments Card */}
      <div className="nmu-card p-4 space-y-3 bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECF2] pb-2">
          <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0F2239]">
            <Paperclip className="w-4 h-4 text-[#008B9B]" />
            <span>المرفقات ({attachments.length})</span>
          </div>
          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#F7F8FA] border border-[#DCE2EB] hover:border-[#931A23] text-[11px] font-bold text-[#0F2239]">
            <Upload className="w-3 h-3 text-[#931A23]" />
            <span>{uploading ? "جاري الرفع..." : "رفع ملف"}</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv,.doc,.docx,.txt"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>

        {attachments.length === 0 ? (
          <p className="text-[12px] text-[#6B7787]">
            لا توجد مرفقات بعد — يمكنك رفع الفواتير، محاضر الفحص، الصور، أو ملفات PDF (حتى 10 MB).
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-[175px] overflow-y-auto">
            {attachments.map((att) => (
              <li
                key={att.id}
                className="flex items-center justify-between gap-2 p-2 rounded-[6px] bg-[#FAFBFD] border border-[#E8ECF2] text-[11.5px]"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[#931A23] shrink-0" />
                  <span className="truncate font-semibold text-[#0F2239]">{att.fileName}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={`/api/attachments/${att.id}`}
                    target="_blank"
                    rel="noreferrer"
                    title="فتح / تحميل"
                    className="p-1 rounded hover:bg-[#E8ECF2] text-[#008B9B]"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(att.id)}
                    title="حذف المرفق"
                    className="p-1 rounded hover:bg-[#FEE2E2] text-[#931A23]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 3. Audit Trail Timeline Card */}
      <div className="nmu-card p-4 space-y-3 bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECF2] pb-2">
          <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0F2239]">
            <History className="w-4 h-4 text-[#0F2239]" />
            <span>سجل التدقيق (Audit Trail)</span>
          </div>
          <span className="text-[11px] font-mono text-[#6B7787]">{audits.length}</span>
        </div>

        {audits.length === 0 ? (
          <p className="text-[12px] text-[#6B7787]">سيتم تسجيل كل تعديل واعتماد ومرفق تلقائياً هنا.</p>
        ) : (
          <ul className="space-y-2 max-h-[175px] overflow-y-auto">
            {audits.map((a) => (
              <li key={a.id} className="text-[11.5px] border-r-2 border-[#931A23]/50 pr-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F2239]">
                    {ACTION_LABELS[a.action] || a.action}
                  </span>
                  <span className="text-[10px] font-mono text-[#6B7787] inline-flex items-center gap-0.5">
                    <Clock className="w-2.5 h-2.5" />
                    {new Date(a.createdAt).toLocaleString("ar-EG", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="text-[#556171]">{a.details || "—"}</p>
                <p className="text-[10px] text-[#94A0B0]">بواسطة: {a.actorName}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
