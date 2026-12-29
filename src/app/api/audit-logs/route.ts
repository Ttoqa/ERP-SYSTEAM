import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_MODULE_MAP,
  AUDIT_MODULES,
  DOCTYPE_AR_LABELS,
  classifyDocTypeModule,
  getAuditRecordHref,
  type AuditModuleId,
} from "@/lib/auditMeta";

/**
 * Unified Enterprise Audit Logs API across ALL ERP modules:
 * GET /api/audit-logs?module=all|hr|payroll|accounting|buying|stock|assets|users|other
 *   &action=CREATED|UPDATED|...&docType=...&actor=...&q=...&fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD&limit=150
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const moduleFilter = (searchParams.get("module") || "all").trim().toLowerCase();
    const actionFilter = (searchParams.get("action") || "").trim();
    const docTypeFilter = (searchParams.get("docType") || "").trim();
    const docTypesParam = (searchParams.get("docTypes") || "").trim();
    const docIdFilter = (searchParams.get("docId") || "").trim();
    const actorFilter = (searchParams.get("actor") || "").trim();
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const fromDate = (searchParams.get("fromDate") || "").trim();
    const toDate = (searchParams.get("toDate") || "").trim();
    const limitRaw = Number(searchParams.get("limit") || 150);
    const limit = Math.min(500, Math.max(10, Number.isNaN(limitRaw) ? 150 : limitRaw));

    // Build DB where clause for indexed/direct fields
    const where: Prisma.AuditLogWhereInput = {};
    if (actionFilter) where.action = actionFilter;
    if (docTypesParam) {
      const list = docTypesParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length === 1) where.docType = list[0];
      else if (list.length > 1) where.docType = { in: list };
    } else if (docTypeFilter) {
      where.docType = docTypeFilter;
    }
    if (docIdFilter) where.docId = docIdFilter;
    if (actorFilter) where.actorName = actorFilter;

    if (fromDate || toDate) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        createdAt.gte = new Date(`${fromDate}T00:00:00.000Z`);
      }
      if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        createdAt.lte = new Date(`${toDate}T23:59:59.999Z`);
      }
      if (createdAt.gte || createdAt.lte) where.createdAt = createdAt;
    }

    const [groupedByDocType, distinctActors, exactWhereCount, rawLogs] = await Promise.all([
      prisma.auditLog.groupBy({
        by: ["docType"],
        _count: { _all: true },
      }),
      prisma.auditLog.findMany({
        select: { actorName: true },
        distinct: ["actorName"],
        orderBy: { actorName: "asc" },
      }),
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: moduleFilter !== "all" || q ? 2000 : limit,
      }),
    ]);

    // Compute exact global counts per module across the entire AuditLog table
    const moduleCounts: Record<string, number> = { all: 0 };
    for (const m of AUDIT_MODULES) moduleCounts[m.id] = 0;

    const availableDocTypesSet = new Set<string>();
    for (const g of groupedByDocType) {
      const cnt = g._count._all;
      const mod = classifyDocTypeModule(g.docType);
      moduleCounts[mod] = (moduleCounts[mod] || 0) + cnt;
      moduleCounts.all += cnt;
      availableDocTypesSet.add(g.docType);
    }

    // Enrich and apply module + free-text search filters
    const enrichedAll = rawLogs
      .map((row) => {
        const mod: AuditModuleId = classifyDocTypeModule(row.docType);
        const modInfo = AUDIT_MODULE_MAP[mod];
        const docTypeLabel = DOCTYPE_AR_LABELS[row.docType] || row.docType;
        const actionLabel = AUDIT_ACTION_LABELS[row.action] || row.action;
        return {
          id: row.id,
          docType: row.docType,
          docTypeLabel,
          docId: row.docId,
          docCode: row.docCode,
          action: row.action,
          actionLabel,
          actorUserId: row.actorUserId,
          actorName: row.actorName,
          actorRole: row.actorRole,
          details: row.details,
          createdAt: row.createdAt.toISOString(),
          module: mod,
          moduleLabel: modInfo.labelAr,
          href: getAuditRecordHref(row.docType, row.docId),
        };
      })
      .filter((item) => {
        if (moduleFilter !== "all" && item.module !== moduleFilter) return false;
        if (!q) return true;
        return (
          item.docType.toLowerCase().includes(q) ||
          item.docTypeLabel.toLowerCase().includes(q) ||
          (item.docCode || "").toLowerCase().includes(q) ||
          item.actorName.toLowerCase().includes(q) ||
          (item.details || "").toLowerCase().includes(q) ||
          item.action.toLowerCase().includes(q) ||
          item.actionLabel.toLowerCase().includes(q) ||
          item.moduleLabel.toLowerCase().includes(q)
        );
      });

    const logs = enrichedAll.slice(0, limit);
    const total = moduleFilter !== "all" || q ? enrichedAll.length : exactWhereCount;

    return NextResponse.json({
      logs,
      total,
      moduleCounts,
      availableDocTypes: Array.from(availableDocTypesSet)
        .sort()
        .map((dt) => ({
          value: dt,
          label: DOCTYPE_AR_LABELS[dt] ? `${DOCTYPE_AR_LABELS[dt]} (${dt})` : dt,
          module: classifyDocTypeModule(dt),
        })),
      availableActors: distinctActors.map((a) => a.actorName).filter(Boolean),
    });
  } catch (err) {
    console.error("Audit logs GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل سجل التعديلات والنشاط" }, { status: 500 });
  }
}
