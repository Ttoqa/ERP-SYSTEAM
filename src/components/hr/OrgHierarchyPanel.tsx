"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  GitBranch,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/UiPrimitives";
import { PERMISSION_STATUS_LABELS } from "@/lib/format";
import {
  doesRequestBelongToManager,
  getEmployeeManager,
  wouldCreateHierarchyCycle,
  type HierarchyEmployeeLike,
} from "@/lib/employeeHierarchy";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface OrgHierarchyPanelProps {
  employees: any[];
  leaveApplications: any[];
  permissions: any[];
  onOpenEmployee: (emp: any) => void;
  onSetManager: (employeeId: string, managerId: string) => Promise<void>;
  onApproveLeave: (leaveId: string, status: "APPROVED" | "REJECTED", actingManagerId?: string) => Promise<void>;
  onPermissionAction: (
    permId: string,
    action: "SUBMIT_FIRST" | "APPROVE_SECOND" | "REJECT",
    actingManagerId?: string
  ) => Promise<void>;
  busy?: boolean;
}

export function OrgHierarchyPanel({
  employees,
  leaveApplications,
  permissions,
  onOpenEmployee,
  onSetManager,
  onApproveLeave,
  onPermissionAction,
  busy = false,
}: OrgHierarchyPanelProps) {
  const [selectedManagerId, setSelectedManagerId] = useState<string>("");
  const [savingEmpId, setSavingEmpId] = useState<string | null>(null);

  const { managerMap, childrenMap, roots, managersWithTeams } = useMemo(() => {
    const mMap = new Map<string, any | null>();
    const cMap = new Map<string, any[]>();
    for (const e of employees) cMap.set(e.id, []);

    for (const e of employees) {
      const mgr = getEmployeeManager(e as HierarchyEmployeeLike, employees as HierarchyEmployeeLike[]);
      mMap.set(e.id, mgr);
      if (mgr && cMap.has(mgr.id)) {
        cMap.get(mgr.id)!.push(e);
      }
    }

    const rootList = employees.filter((e) => !mMap.get(e.id));
    const mgrs = employees.filter((e) => (cMap.get(e.id)?.length || 0) > 0);
    return { managerMap: mMap, childrenMap: cMap, roots: rootList, managersWithTeams: mgrs };
  }, [employees]);

  const activeManager = useMemo(() => {
    if (selectedManagerId) {
      return employees.find((e) => e.id === selectedManagerId) || null;
    }
    return managersWithTeams[0] || null;
  }, [employees, managersWithTeams, selectedManagerId]);

  const pendingCountsByManager = useMemo(() => {
    const map = new Map<string, { leaves: number; perms: number }>();
    for (const mgr of employees) {
      const lCnt = leaveApplications.filter(
        (la) =>
          la.status === "OPEN" &&
          doesRequestBelongToManager({
            employeeId: la.employeeId,
            approverText: la.approverName,
            manager: mgr,
            employees,
          })
      ).length;
      const pCnt = permissions.filter(
        (p) =>
          ["DRAFT", "WAITING_SECOND_APPROVAL"].includes(p.status) &&
          doesRequestBelongToManager({
            employeeId: p.employeeId,
            approverText: p.firstApprover,
            manager: mgr,
            employees,
          })
      ).length;
      map.set(mgr.id, { leaves: lCnt, perms: pCnt });
    }
    return map;
  }, [employees, leaveApplications, permissions]);

  const teamLeaves = useMemo(() => {
    if (!activeManager) return [];
    return leaveApplications.filter((la) =>
      doesRequestBelongToManager({
        employeeId: la.employeeId,
        approverText: la.approverName,
        manager: activeManager,
        employees,
      })
    );
  }, [activeManager, leaveApplications, employees]);

  const teamPermissions = useMemo(() => {
    if (!activeManager) return [];
    return permissions.filter((p) =>
      doesRequestBelongToManager({
        employeeId: p.employeeId,
        approverText: p.firstApprover,
        manager: activeManager,
        employees,
      })
    );
  }, [activeManager, permissions, employees]);

  async function handleManagerSelect(empId: string, nextManagerId: string) {
    setSavingEmpId(empId);
    try {
      await onSetManager(empId, nextManagerId);
    } finally {
      setSavingEmpId(null);
    }
  }

  function renderTreeNode(emp: any, depth: number, visited: Set<string>): React.ReactNode {
    if (visited.has(emp.id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(emp.id);

    const directReports = childrenMap.get(emp.id) || [];
    const currentMgr = managerMap.get(emp.id);
    const counts = pendingCountsByManager.get(emp.id) || { leaves: 0, perms: 0 };
    const totalPending = counts.leaves + counts.perms;
    const isSelectedMgr = activeManager?.id === emp.id;

    return (
      <div key={emp.id} className={depth > 0 ? "mr-6 pr-4 border-r-2 border-[#DCE2EB] mt-2.5" : "mt-2.5"}>
        <div
          className={`p-3.5 rounded-[8px] border transition-colors ${
            isSelectedMgr
              ? "bg-[#FFFDFD] border-[#931A23]/45 shadow-sm"
              : "bg-white border-[#E8ECF2] hover:border-[#0F2239]/30"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenEmployee(emp)}
                  className="text-[13.5px] font-extrabold text-[#0F2239] hover:text-[#931A23] hover:underline"
                >
                  {emp.fullName}
                </button>
                <span className="font-mono text-[11px] font-bold text-[#931A23] bg-[#FFF5F6] border border-[#931A23]/20 px-1.5 py-0.5 rounded">
                  {emp.employeeCode}
                </span>
                {directReports.length > 0 && (
                  <StatusBadge tone="crimson">يدير {directReports.length} موظف</StatusBadge>
                )}
                {totalPending > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedManagerId(emp.id)}
                    className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/30 hover:bg-[#FDE68A]"
                  >
                    {totalPending} طلب بانتظار موافقته
                  </button>
                )}
              </div>
              <p className="text-[11.5px] text-[#6B7787] mt-0.5">
                {emp.designation}
                {emp.department?.name ? ` • ${emp.department.name}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#556171] whitespace-nowrap">المدير المباشر:</span>
                <select
                  value={currentMgr?.id || ""}
                  disabled={busy || savingEmpId === emp.id}
                  onChange={(e) => handleManagerSelect(emp.id, e.target.value)}
                  className="nmu-input py-1 text-[11.5px] w-48 bg-[#FAFBFD]"
                >
                  <option value="">— بدون مدير (مستوى أعلى) —</option>
                  {employees
                    .filter(
                      (cand) =>
                        cand.id !== emp.id &&
                        !wouldCreateHierarchyCycle(emp.id, cand.id, employees)
                    )
                    .map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {cand.fullName} ({cand.employeeCode})
                      </option>
                    ))}
                </select>
              </div>

              {(directReports.length > 0 || totalPending > 0) && (
                <button
                  type="button"
                  onClick={() => setSelectedManagerId(emp.id)}
                  className={`py-1 px-2.5 rounded-[6px] text-[11.5px] font-bold border transition-colors ${
                    isSelectedMgr
                      ? "bg-[#0F2239] text-white border-[#0F2239]"
                      : "bg-white text-[#0F2239] border-[#DCE2EB] hover:border-[#931A23]"
                  }`}
                >
                  اعتمادات الفريق
                </button>
              )}
            </div>
          </div>
        </div>

        {directReports.length > 0 && (
          <div>{directReports.map((child) => renderTreeNode(child, depth + 1, nextVisited))}</div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Interactive Org Hierarchy Tree */}
      <div className="rounded-[10px] border border-[#E8ECF2] bg-[#FAFBFD] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E8ECF2]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[7px] bg-[#931A23]/10 text-[#931A23] flex items-center justify-center">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[14.5px] font-extrabold text-[#0F2239]">
                الهرم الوظيفي (Org Hierarchy)
              </h3>
              <p className="text-[11.5px] text-[#6B7787]">
                عيّني المدير المباشر لأي موظف من هنا أو من «معتمد النفقات / المخول بالموافقة» داخل ملفه ليصبح مسؤولاً عن اعتماد إجازاته وأذوناته تلقائياً
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
            <StatusBadge tone="neutral">{employees.length} موظف</StatusBadge>
            <StatusBadge tone="crimson">{managersWithTeams.length} مدير</StatusBadge>
          </div>
        </div>

        {employees.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-[#6B7787]">
            لا يوجد موظفون مسجلون بعد — أضيفي موظفين أولاً لبناء الهرم الوظيفي.
          </p>
        ) : (
          <div>{roots.map((r) => renderTreeNode(r, 0, new Set()))}</div>
        )}
      </div>

      {/* 2. Manager Approval Inbox (اعتمادات المدير المباشر للإجازات والأذونات) */}
      <div className="rounded-[10px] border border-[#0F2239]/20 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8ECF2]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[7px] bg-[#0F2239]/10 text-[#0F2239] flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[14.5px] font-extrabold text-[#0F2239]">
                صندوق اعتمادات المدير (الإجازات والأذونات)
              </h3>
              <p className="text-[11.5px] text-[#6B7787]">
                اختاري المدير لمراجعة واعتماد طلبات الإجازات والأذونات الخاصة بالموظفين التابعين له
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[12px] font-bold text-[#0F2239]">الموافقة بصفتي المدير:</span>
            <select
              value={activeManager?.id || ""}
              onChange={(e) => setSelectedManagerId(e.target.value)}
              className="nmu-input py-1.5 text-[12px] w-60"
            >
              <option value="">اختر المدير...</option>
              {employees.map((e) => {
                const subCnt = childrenMap.get(e.id)?.length || 0;
                const pend =
                  (pendingCountsByManager.get(e.id)?.leaves || 0) +
                  (pendingCountsByManager.get(e.id)?.perms || 0);
                return (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode}){subCnt > 0 ? ` — ${subCnt} تابع` : ""}
                    {pend > 0 ? ` • ${pend} معلق` : ""}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {!activeManager ? (
          <p className="py-5 text-center text-[12.5px] text-[#6B7787]">
            عيّني مديراً مباشراً لموظف من الهرم الوظيفي بالأعلى لتظهر هنا طلبات الإجازات والأذونات الخاصة بفريقه.
          </p>
        ) : (
          <div className="space-y-4">
            {/* Manager's Team Summary */}
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-[8px] bg-[#F8FAFC] border border-[#E8ECF2] text-[12px]">
              <Users className="w-4 h-4 text-[#931A23] shrink-0" />
              <span className="font-bold text-[#0F2239]">
                فريق «{activeManager.fullName}»:
              </span>
              {(childrenMap.get(activeManager.id) || []).length === 0 ? (
                <span className="text-[#6B7787]">لا يوجد موظفون مرؤوسون حالياً.</span>
              ) : (
                (childrenMap.get(activeManager.id) || []).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onOpenEmployee(sub)}
                    className="px-2 py-0.5 rounded bg-white border border-[#DCE2EB] text-[#0F2239] font-semibold hover:border-[#931A23]"
                  >
                    {sub.fullName} ({sub.employeeCode})
                  </button>
                ))
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Team Leave Applications */}
              <div className="border border-[#E8ECF2] rounded-[8px] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#F7F8FA] border-b border-[#E8ECF2] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#0F2239]">
                    <CalendarDays className="w-4 h-4 text-[#931A23]" />
                    <span>طلبات إجازات الفريق ({teamLeaves.length})</span>
                  </span>
                </div>
                <div className="divide-y divide-[#E8ECF2]">
                  {teamLeaves.length === 0 ? (
                    <p className="p-4 text-center text-[12px] text-[#6B7787]">
                      لا توجد طلبات إجازات تابعة لهذا المدير حالياً.
                    </p>
                  ) : (
                    teamLeaves.map((la) => (
                      <div key={la.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <div>
                          <p className="font-bold text-[#0F2239]">
                            {la.employee?.fullName}{" "}
                            <span className="font-mono text-[11px] text-[#931A23]">({la.code})</span>
                          </p>
                          <p className="text-[11px] text-[#6B7787]">
                            {la.leaveType?.name} • {la.fromDate} ← {la.toDate} ({la.totalDays} يوم)
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {la.status === "OPEN" ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onApproveLeave(la.id, "APPROVED", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold hover:bg-[#bbf7d0]"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>اعتماد</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onApproveLeave(la.id, "REJECTED", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold hover:bg-[#fecaca]"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>رفض</span>
                              </button>
                            </>
                          ) : (
                            <StatusBadge tone={la.status === "APPROVED" ? "success" : "danger"}>
                              {la.status === "APPROVED" ? "معتمدة" : "مرفوضة"}
                            </StatusBadge>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Team Employee Permissions */}
              <div className="border border-[#E8ECF2] rounded-[8px] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#F7F8FA] border-b border-[#E8ECF2] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#0F2239]">
                    <ShieldCheck className="w-4 h-4 text-[#008B9B]" />
                    <span>أذونات الحضور والانصراف للفريق ({teamPermissions.length})</span>
                  </span>
                </div>
                <div className="divide-y divide-[#E8ECF2]">
                  {teamPermissions.length === 0 ? (
                    <p className="p-4 text-center text-[12px] text-[#6B7787]">
                      لا توجد أذونات حضور أو انصراف تابعة لهذا المدير حالياً.
                    </p>
                  ) : (
                    teamPermissions.map((p) => (
                      <div key={p.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <div>
                          <p className="font-bold text-[#0F2239]">
                            {p.employee?.fullName}{" "}
                            <span className="font-mono text-[11px] text-[#931A23]">({p.code})</span>
                          </p>
                          <p className="text-[11px] text-[#6B7787]">
                            {p.permissionType === "MORNING" ? "إذن صباحي" : "إذن مسائي"} • {p.permissionDate} ({p.fromTime} – {p.toTime})
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {p.status === "DRAFT" ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onPermissionAction(p.id, "SUBMIT_FIRST", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#E0F7FA] text-[#008B9B] text-[11px] font-bold hover:bg-[#b2ebf2]"
                              >
                                <Send className="w-3 h-3" />
                                <span>اعتماد المدير</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onPermissionAction(p.id, "APPROVE_SECOND", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold hover:bg-[#bbf7d0]"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>اعتماد نهائي</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onPermissionAction(p.id, "REJECT", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>رفض</span>
                              </button>
                            </>
                          ) : p.status === "WAITING_SECOND_APPROVAL" ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onPermissionAction(p.id, "APPROVE_SECOND", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#DCFCE7] text-[#1F7A4D] text-[11px] font-bold"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>اعتماد نهائي</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => onPermissionAction(p.id, "REJECT", activeManager.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FEE2E2] text-[#931A23] text-[11px] font-bold"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>رفض</span>
                              </button>
                            </>
                          ) : (
                            <StatusBadge tone={p.status === "APPROVED" ? "success" : "danger"}>
                              {PERMISSION_STATUS_LABELS[p.status] || p.status}
                            </StatusBadge>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
