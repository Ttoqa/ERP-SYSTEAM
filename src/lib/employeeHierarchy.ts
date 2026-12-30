export interface HierarchyEmployeeLike {
  id: string;
  employeeCode: string;
  fullName: string;
  email?: string | null;
  designation?: string | null;
  departmentId?: string | null;
  department?: { id?: string; name: string } | null;
  leaveApprover?: string | null;
  extraFieldsJson?: string | null;
  status?: string;
}

export interface ParsedEmployeeApprovers {
  reportsTo: string;
  expenseApprover: string;
  leaveApprover: string;
  shiftRequestApprover: string;
}

export const DEFAULT_GENERIC_APPROVER = "مدير الموارد البشرية";

export function formatEmployeeApproverKey(emp: Pick<HierarchyEmployeeLike, "employeeCode" | "fullName">): string {
  return `${emp.employeeCode} — ${emp.fullName}`;
}

export function parseEmployeeApprovers(emp: Pick<HierarchyEmployeeLike, "leaveApprover" | "extraFieldsJson">): ParsedEmployeeApprovers {
  let extra: Record<string, unknown> = {};
  if (emp.extraFieldsJson) {
    try {
      const parsed = JSON.parse(emp.extraFieldsJson);
      if (parsed && typeof parsed === "object") extra = parsed as Record<string, unknown>;
    } catch {
      extra = {};
    }
  }
  const str = (v: unknown) => (v !== undefined && v !== null ? String(v).trim() : "");
  const rawLeave = str(extra.leave_approver) || str(emp.leaveApprover);
  return {
    reportsTo: str(extra.reports_to),
    expenseApprover: str(extra.expense_approver),
    leaveApprover: rawLeave,
    shiftRequestApprover: str(extra.shift_request_approver),
  };
}

export function resolveEmployeeByRef<T extends HierarchyEmployeeLike>(
  ref: string | null | undefined,
  employees: T[]
): T | null {
  const s = (ref || "").trim();
  if (!s) return null;
  const lower = s.toLowerCase();

  // 1. Exact ID / code / email / fullName / formatted key match
  for (const e of employees) {
    if (e.id === s) return e;
    if (e.employeeCode.toLowerCase() === lower) return e;
    if (e.email && e.email.toLowerCase() === lower) return e;
    if (e.fullName.trim().toLowerCase() === lower) return e;
    if (formatEmployeeApproverKey(e).toLowerCase() === lower) return e;
  }

  // 2. Prefix match on "HR-EMP-00001 — ..." or "(HR-EMP-00001...)"
  for (const e of employees) {
    const codeLower = e.employeeCode.toLowerCase();
    if (lower.startsWith(`${codeLower} `) || lower.startsWith(`${codeLower}—`) || lower.includes(`(${codeLower}`)) {
      return e;
    }
  }

  return null;
}

/**
 * Resolves an employee's direct manager in the org hierarchy:
 * Priority: reports_to -> expense_approver -> leave_approver (ignoring generic defaults & self).
 */
export function getEmployeeManager<T extends HierarchyEmployeeLike>(
  emp: T,
  employees: T[]
): T | null {
  const approvers = parseEmployeeApprovers(emp);
  const candidates = [
    approvers.reportsTo,
    approvers.expenseApprover,
    approvers.leaveApprover !== DEFAULT_GENERIC_APPROVER ? approvers.leaveApprover : "",
    approvers.shiftRequestApprover,
  ];
  for (const c of candidates) {
    if (!c) continue;
    const found = resolveEmployeeByRef(c, employees);
    if (found && found.id !== emp.id) return found;
  }
  return null;
}

export function getEffectiveApprover<T extends HierarchyEmployeeLike>(
  emp: T,
  employees: T[],
  kind: "leave" | "permission" | "expense" | "shift" = "leave"
): { label: string; manager: T | null } {
  const approvers = parseEmployeeApprovers(emp);
  const specific =
    kind === "expense"
      ? approvers.expenseApprover
      : kind === "shift"
        ? approvers.shiftRequestApprover
        : approvers.leaveApprover;

  // Prefer an explicit non-generic approver first
  const orderedRefs = [
    specific && specific !== DEFAULT_GENERIC_APPROVER ? specific : "",
    approvers.expenseApprover,
    approvers.reportsTo,
    approvers.leaveApprover && approvers.leaveApprover !== DEFAULT_GENERIC_APPROVER
      ? approvers.leaveApprover
      : "",
    specific,
  ].filter(Boolean);

  for (const ref of orderedRefs) {
    const empMatch = resolveEmployeeByRef(ref, employees);
    if (empMatch && empMatch.id !== emp.id) {
      return { label: formatEmployeeApproverKey(empMatch), manager: empMatch };
    }
    if (ref && ref !== DEFAULT_GENERIC_APPROVER) {
      return { label: ref, manager: null };
    }
  }

  return { label: DEFAULT_GENERIC_APPROVER, manager: null };
}

export function doesRequestBelongToManager<T extends HierarchyEmployeeLike>(params: {
  employeeId?: string | null;
  approverText?: string | null;
  manager: T;
  employees: T[];
}): boolean {
  const { employeeId, approverText, manager, employees } = params;
  // Direct match on the stored approver string
  const resolvedApprover = resolveEmployeeByRef(approverText, employees);
  if (resolvedApprover && resolvedApprover.id === manager.id) return true;

  // Also check the employee's live manager in the org hierarchy
  if (employeeId) {
    const emp = employees.find((e) => e.id === employeeId);
    if (emp) {
      const empMgr = getEmployeeManager(emp, employees);
      if (empMgr && empMgr.id === manager.id) return true;
    }
  }
  return false;
}

export function wouldCreateHierarchyCycle<T extends HierarchyEmployeeLike>(
  empId: string,
  candidateManagerId: string,
  employees: T[]
): boolean {
  if (!candidateManagerId || empId === candidateManagerId) return true;
  const visited = new Set<string>([empId]);
  let cursor = employees.find((e) => e.id === candidateManagerId) || null;
  while (cursor) {
    if (visited.has(cursor.id)) return true;
    visited.add(cursor.id);
    cursor = getEmployeeManager(cursor, employees);
  }
  return false;
}
