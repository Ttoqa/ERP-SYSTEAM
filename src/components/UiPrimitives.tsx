"use client";

import React from "react";
import { LucideIcon } from "lucide-react";

export type BadgeTone = "success" | "warning" | "info" | "danger" | "crimson" | "neutral";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  success: "bg-[#DCFCE7] text-[#1F7A4D] border-[#1F7A4D]/30",
  warning: "bg-[#FEF3C7] text-[#B45309] border-[#B45309]/30",
  info: "bg-[#E0F7FA] text-[#008B9B] border-[#008B9B]/30",
  danger: "bg-[#FEE2E2] text-[#931A23] border-[#931A23]/30",
  crimson: "bg-[#FFF5F6] text-[#931A23] border-[#931A23]/30",
  neutral: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
};

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[5px] border text-[11px] font-extrabold whitespace-nowrap ${BADGE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  accentColor = "#0F2239",
  icon: Icon,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accentColor?: string;
  icon: LucideIcon;
}) {
  return (
    <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between gap-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold text-[#6B7787] leading-snug">{label}</p>
        <p
          className="text-[19px] xl:text-[21px] font-extrabold leading-tight mt-1.5 tracking-tight whitespace-nowrap"
          style={{ color: accentColor }}
        >
          {value}
        </p>
        {sublabel ? (
          <p className="text-[11px] text-[#6B7787] mt-1 leading-snug">{sublabel}</p>
        ) : null}
      </div>
      <div
        className="w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${accentColor}14`, color: accentColor }}
      >
        <Icon className="w-[22px] h-[22px]" strokeWidth={1.85} />
      </div>
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8ECF2] mb-4">
      <div className="flex items-center gap-2.5">
        {Icon ? <Icon className="w-[18px] h-[18px] text-[#931A23] shrink-0" strokeWidth={2} /> : null}
        <div>
          <h2 className="text-[16px] font-extrabold text-[#0F2239]">{title}</h2>
          {subtitle ? <p className="text-[12px] text-[#6B7787] mt-0.5">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2 flex-wrap">{actions}</div> : null}
    </div>
  );
}

export function FieldLabel({
  label,
  required,
  children,
  hint,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-semibold text-[#0F2239]">
        {label}
        {required ? <span className="text-[#931A23] mr-1">*</span> : null}
      </label>
      {children}
      {hint ? <span className="text-[11px] text-[#6B7787]">{hint}</span> : null}
    </div>
  );
}

export function InlineTabPanel({
  open,
  onClose,
  title,
  subtitle,
  children,
  backLabel = "العودة للشاشة الرئيسية",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  backLabel?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (open && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [open, title]);

  if (!open) return null;
  return (
    <div ref={ref} className="space-y-3 scroll-mt-24">
      {/* Module Active Tab Bar */}
      <div className="nmu-card p-2 flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-bold text-[#3E4A59] bg-white border border-[#DCE2EB] hover:border-[#931A23] hover:text-[#931A23] transition-colors"
          >
            <span>→</span>
            <span>{backLabel}</span>
          </button>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[6px] bg-[#931A23] text-white text-[12px] font-extrabold shadow-sm">
            <span>{title}</span>
            <button
              type="button"
              onClick={onClose}
              className="w-4 h-4 rounded hover:bg-white/20 flex items-center justify-center text-[11px]"
              title="إغلاق التبويب"
            >
              ✕
            </button>
          </div>
        </div>
        <span className="text-[11px] text-[#6B7787] px-2">تبويب مفتوح داخل القسم</span>
      </div>

      {/* Inline Full-Width Tab Content */}
      <div className="bg-white border border-[#E8ECF2] rounded-[10px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8ECF2] flex items-center justify-between gap-3 bg-[#F7F8FA]">
          <div>
            <h3 className="text-[16px] font-extrabold text-[#0F2239]">{title}</h3>
            {subtitle ? <p className="text-[12px] text-[#6B7787] mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[6px] border border-[#DCE2EB] bg-white text-[#6B7787] hover:text-[#931A23] text-[12px] font-bold print:hidden"
          >
            إغلاق التبويب ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2239]/55 print:hidden">
      <div
        className={`bg-white border border-[#E8ECF2] rounded-[10px] w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden shadow-hero-portal`}
      >
        <div className="px-5 py-4 border-b border-[#E8ECF2] flex items-center justify-between gap-3 bg-[#F7F8FA]">
          <div>
            <h3 className="text-[16px] font-extrabold text-[#0F2239]">{title}</h3>
            {subtitle ? <p className="text-[12px] text-[#6B7787] mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[6px] border border-[#DCE2EB] bg-white text-[#6B7787] hover:text-[#931A23] flex items-center justify-center font-bold"
          >
            ✕
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function PrintHeader({
  docTitle,
  docCode,
  subtitle,
}: {
  docTitle: string;
  docCode?: string;
  subtitle?: string;
}) {
  return (
    <div className="hidden print:flex items-center justify-between border-b-2 border-[#931A23] pb-4 mb-5">
      <div className="flex items-center gap-3">
        <img src="/images/nmu-emblem.svg" alt="NMU" className="w-14 h-14" />
        <div>
          <p className="text-[15px] font-extrabold text-[#0F2239]">جامعة المنصورة الجديدة — New Mansoura University</p>
          <p className="text-[12px] text-[#3E4A59]">نظام تخطيط الموارد المؤسسية الموحّد (NMU ERP)</p>
        </div>
      </div>
      <div className="text-left">
        <p className="text-[15px] font-extrabold text-[#931A23]">{docTitle}</p>
        {docCode ? <p className="text-[11px] font-semibold text-[#0F2239]">رقم المستند: {docCode}</p> : null}
        {subtitle ? <p className="text-[11px] text-[#6B7787]">{subtitle}</p> : null}
        <p className="text-[10.5px] text-[#6B7787]">تاريخ الطباعة: {new Date().toISOString().slice(0, 10)}</p>
      </div>
    </div>
  );
}

export function Toast({
  message,
  tone = "navy",
  onClose,
}: {
  message: string | null;
  tone?: "navy" | "success" | "danger";
  onClose: () => void;
}) {
  if (!message) return null;
  const bg =
    tone === "success" ? "bg-[#1F7A4D]" : tone === "danger" ? "bg-[#931A23]" : "bg-[#0F2239]";
  return (
    <div className="fixed bottom-5 left-5 z-50 print:hidden">
      <div
        className={`${bg} text-white px-4 py-3 rounded-[6px] shadow-hero-portal flex items-center gap-3 text-[12.5px] font-semibold`}
      >
        <span>{message}</span>
        <button type="button" onClick={onClose} className="text-white/80 hover:text-white text-xs">
          ✕
        </button>
      </div>
    </div>
  );
}
