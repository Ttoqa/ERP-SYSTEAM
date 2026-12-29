import type { UserRole } from "@/lib/format";

export type ModuleDomain = "HR" | "STOCK" | "BUYING" | "ASSETS" | "ACCOUNTING" | "ADMIN";

export interface RoleCapabilities {
  label: string;
  canWrite: ModuleDomain[];
  canApprove: ModuleDomain[];
  canManageUsers: boolean;
  canViewAudit: boolean;
}

export const ROLE_MATRIX: Record<UserRole, RoleCapabilities> = {
  SUPER_ADMIN: {
    label: "مدير النظام العام (صلاحية كاملة)",
    canWrite: ["HR", "STOCK", "BUYING", "ASSETS", "ACCOUNTING", "ADMIN"],
    canApprove: ["HR", "STOCK", "BUYING", "ASSETS", "ACCOUNTING", "ADMIN"],
    canManageUsers: true,
    canViewAudit: true,
  },
  HR_MANAGER: {
    label: "مدير الموارد البشرية والرواتب",
    canWrite: ["HR"],
    canApprove: ["HR"],
    canManageUsers: false,
    canViewAudit: true,
  },
  STOCK_MANAGER: {
    label: "مدير المخازن والمشتريات والأصول",
    canWrite: ["STOCK", "BUYING", "ASSETS"],
    canApprove: ["STOCK", "BUYING", "ASSETS"],
    canManageUsers: false,
    canViewAudit: true,
  },
  ACCOUNTANT: {
    label: "مدير الحسابات والمالية والضرائب",
    canWrite: ["ACCOUNTING"],
    canApprove: ["ACCOUNTING"],
    canManageUsers: false,
    canViewAudit: true,
  },
  EMPLOYEE: {
    label: "موظف (الخدمة الذاتية والطلبات)",
    canWrite: ["HR"],
    canApprove: [],
    canManageUsers: false,
    canViewAudit: false,
  },
  READ_ONLY: {
    label: "حساب استعراض ومراجعة فقط",
    canWrite: [],
    canApprove: [],
    canManageUsers: false,
    canViewAudit: true,
  },
};

export function hasWriteAccess(role: UserRole | undefined, domain: ModuleDomain): boolean {
  if (!role) return true; // Local institutional dev mode before login when no READ_ONLY cookie
  return ROLE_MATRIX[role]?.canWrite.includes(domain) ?? false;
}

export function canApproveForRole(
  userRole: UserRole | undefined,
  requiredApproverRole: string
): boolean {
  if (!userRole) return true;
  if (userRole === "SUPER_ADMIN") return true;
  if (userRole === "READ_ONLY") return false;
  return userRole === requiredApproverRole;
}

export function parseCsvIds(csv: string | null | undefined): string[] {
  if (!csv || !csv.trim()) return [];
  return csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * In-memory sliding-window login rate limiter (10 failed attempts / 15 min per email+IP).
 */
const loginAttemptStore = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttemptStore.get(key);
  if (!entry || entry.resetAt < now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= 10) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = loginAttemptStore.get(key);
  if (!entry || entry.resetAt < now) {
    loginAttemptStore.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogin(key: string): void {
  loginAttemptStore.delete(key);
}
