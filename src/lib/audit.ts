import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/auth";

export async function logAudit(params: {
  docType: string;
  docId: string;
  docCode?: string | null;
  action:
    | "CREATED"
    | "UPDATED"
    | "DELETED"
    | "SUBMITTED"
    | "APPROVED"
    | "REJECTED"
    | "CANCELLED"
    | "ATTACHMENT_ADDED"
    | "ATTACHMENT_DELETED"
    | "CONVERTED"
    | "AUTO_GL_POSTED"
    | "WORKFLOW_STARTED"
    | "DEPRECIATION_POSTED"
    | "LOGIN"
    | "LOGOUT";
  session?: SessionPayload | null;
  actorNameOverride?: string | null;
  details?: string | null;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        docType: params.docType,
        docId: params.docId,
        docCode: params.docCode || null,
        action: params.action,
        actorUserId: params.session?.userId || null,
        actorName: params.actorNameOverride || params.session?.fullName || "مستخدم النظام",
        actorRole: params.session?.role || "SUPER_ADMIN",
        details: params.details || null,
      },
    });
  } catch (err) {
    console.error("logAudit error:", err);
  }
}

export async function pushNotification(params: {
  recipientRole?: string;
  recipientUserId?: string | null;
  title: string;
  message: string;
  docType?: string | null;
  docCode?: string | null;
  href?: string | null;
}) {
  try {
    await prisma.notification.create({
      data: {
        recipientRole: params.recipientRole || "ALL",
        recipientUserId: params.recipientUserId || null,
        title: params.title,
        message: params.message,
        docType: params.docType || null,
        docCode: params.docCode || null,
        href: params.href || null,
      },
    });
  } catch (err) {
    console.error("pushNotification error:", err);
  }
}

export function defaultApproverRoleForDocType(docType: string): {
  step1Role: string;
  totalSteps: number;
} {
  const dt = docType.toLowerCase();
  if (
    dt.includes("leave") ||
    dt.includes("permission") ||
    dt.includes("employee") ||
    dt.includes("shift") ||
    dt.includes("attendance") ||
    dt.includes("penalty") ||
    dt.includes("payroll")
  ) {
    return { step1Role: "HR_MANAGER", totalSteps: 2 };
  }
  if (
    dt.includes("stock") ||
    dt.includes("material") ||
    dt.includes("purchase order") ||
    dt.includes("asset") ||
    dt.includes("custody") ||
    dt.includes("delivery")
  ) {
    return { step1Role: "STOCK_MANAGER", totalSteps: 2 };
  }
  if (
    dt.includes("invoice") ||
    dt.includes("journal") ||
    dt.includes("payment") ||
    dt.includes("budget")
  ) {
    return { step1Role: "ACCOUNTANT", totalSteps: 2 };
  }
  return { step1Role: "SUPER_ADMIN", totalSteps: 1 };
}
