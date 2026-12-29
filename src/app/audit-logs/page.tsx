"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import { AuditLogsViewer } from "@/components/AuditLogsViewer";
import { AUDIT_MODULE_MAP, type AuditModuleId } from "@/lib/auditMeta";

function AuditLogsPageInner() {
  const searchParams = useSearchParams();
  const rawModule = (searchParams.get("module") || "all").toLowerCase();
  const defaultModule: AuditModuleId | "all" =
    rawModule in AUDIT_MODULE_MAP ? (rawModule as AuditModuleId) : "all";

  return (
    <NmuShell
      showSidebar
      activeWorkspaceId="audit-logs"
      banner={
        <PageBanner
          breadcrumb="سجل التعديلات والنشاط (Audit Logs)"
          title="سجل التعديلات والنشاط عبر جميع الأقسام"
          subtitle="عرض موحّد لكل حركات الإنشاء، التعديل، الاعتماد، الرفض، الحذف، وتسجيل الدخول في الموارد البشرية، الرواتب، المحاسبة، المشتريات، المخازن، الأصول، والمستخدمين"
          badge="System Audit Trail"
        />
      }
    >
      <AuditLogsViewer defaultModule={defaultModule} />
    </NmuShell>
  );
}

export default function AuditLogsPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-[#6B7787]">جاري تحميل السجلات...</div>}>
      <AuditLogsPageInner />
    </Suspense>
  );
}
