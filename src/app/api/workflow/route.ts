import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { canApproveForRole } from "@/lib/rbac";
import { defaultApproverRoleForDocType, logAudit, pushNotification } from "@/lib/audit";

/**
 * Unified Enterprise Workflow, Notifications & Audit Trail API:
 * - GET ?mode=header -> pending approvals + notifications + unreadCount for top bell
 * - GET ?docType=...&docId=... -> document-level audit trail, approval requests, and attachments
 * - POST -> submit a document into multi-step approval workflow
 * - PATCH -> APPROVE / REJECT workflow step OR MARK_READ / MARK_ALL_READ notification
 */
export async function GET(req: Request) {
  try {
    const session = await getSession();
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "header";
    const docType = searchParams.get("docType") || "";
    const docId = searchParams.get("docId") || "";

    if (docType && docId) {
      const [audits, approvals, attachments] = await Promise.all([
        prisma.auditLog.findMany({
          where: { docType, docId },
          orderBy: { createdAt: "desc" },
          take: 150,
        }),
        prisma.approvalRequest.findMany({
          where: { docType, docId },
          orderBy: { createdAt: "desc" },
        }),
        prisma.documentAttachment.findMany({
          where: { docType, docId },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return NextResponse.json({ audits, approvals, attachments });
    }

    if (mode === "audit_recent") {
      const audits = await prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return NextResponse.json({ audits });
    }

    const role = session?.role || "SUPER_ADMIN";
    const notifWhere =
      role === "SUPER_ADMIN"
        ? {}
        : { OR: [{ recipientRole: "ALL" }, { recipientRole: role }] };
    const approvalWhere =
      role === "SUPER_ADMIN"
        ? { status: "PENDING" }
        : { status: "PENDING", currentApproverRole: role };

    const [notifications, unreadCount, pendingApprovals] = await Promise.all([
      prisma.notification.findMany({
        where: notifWhere,
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.notification.count({
        where: { ...notifWhere, isRead: false },
      }),
      prisma.approvalRequest.findMany({
        where: approvalWhere,
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return NextResponse.json({
      notifications,
      unreadCount,
      pendingApprovals,
      pendingCount: pendingApprovals.length,
    });
  } catch (err) {
    console.error("Workflow GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات سير العمل" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإرسال للاعتماد" }, { status: 403 });
    }
    const body = await req.json();
    const docType = String(body.docType || "").trim();
    const docId = String(body.docId || "").trim();
    const docCode = String(body.docCode || docId).trim();
    const title = String(body.title || `${docType} — ${docCode}`).trim();
    const amount = Number(body.amount || 0);

    if (!docType || !docId) {
      return NextResponse.json({ error: "بيانات المستند غير مكتملة" }, { status: 400 });
    }

    const existingPending = await prisma.approvalRequest.findFirst({
      where: { docType, docId, status: "PENDING" },
    });
    if (existingPending) {
      return NextResponse.json({ approval: existingPending, alreadyPending: true });
    }

    const { step1Role, totalSteps } = defaultApproverRoleForDocType(docType);
    const approval = await prisma.approvalRequest.create({
      data: {
        docType,
        docId,
        docCode,
        title,
        requestedBy: session?.fullName || "مستخدم النظام",
        currentStep: 1,
        totalSteps,
        currentApproverRole: step1Role,
        status: "PENDING",
        amount,
      },
    });

    await Promise.all([
      logAudit({
        docType,
        docId,
        docCode,
        action: "WORKFLOW_STARTED",
        session,
        details: `تم إرسال المستند لمسار الاعتماد (${totalSteps} مرحلة — بانتظار ${step1Role})`,
      }),
      pushNotification({
        recipientRole: step1Role,
        title: `طلب اعتماد جديد — ${docCode}`,
        message: `${title} مرسل من ${approval.requestedBy} للاعتماد (المرحلة 1 من ${totalSteps})`,
        docType,
        docCode,
        href: body.href || null,
      }),
    ]);

    return NextResponse.json({ approval }, { status: 201 });
  } catch (err) {
    console.error("Workflow POST error:", err);
    return NextResponse.json({ error: "تعذر بدء مسار الاعتماد" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    const body = await req.json();

    // Notification read operations (allowed for any logged-in user)
    if (body.action === "MARK_READ" && body.id) {
      await prisma.notification.update({
        where: { id: String(body.id) },
        data: { isRead: true },
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "MARK_ALL_READ") {
      const role = session?.role || "SUPER_ADMIN";
      const where = role === "SUPER_ADMIN" ? {} : { OR: [{ recipientRole: "ALL" }, { recipientRole: role }] };
      await prisma.notification.updateMany({ where, data: { isRead: true } });
      return NextResponse.json({ ok: true });
    }

    // Approval Decision (APPROVE / REJECT)
    if (body.action === "APPROVE" || body.action === "REJECT") {
      if (session?.role === "READ_ONLY") {
        return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الاعتماد" }, { status: 403 });
      }
      const approval = await prisma.approvalRequest.findUnique({ where: { id: String(body.id) } });
      if (!approval) return NextResponse.json({ error: "طلب الاعتماد غير موجود" }, { status: 404 });
      if (approval.status !== "PENDING") {
        return NextResponse.json({ error: "تم البت في هذا الطلب بالفعل" }, { status: 400 });
      }
      if (!canApproveForRole(session?.role, approval.currentApproverRole)) {
        return NextResponse.json(
          { error: `هذه المرحلة تتطلب صلاحية (${approval.currentApproverRole}) أو مدير النظام العام` },
          { status: 403 }
        );
      }

      const notes = String(body.decisionNotes || "").trim() || null;

      if (body.action === "REJECT") {
        const updated = await prisma.approvalRequest.update({
          where: { id: approval.id },
          data: { status: "REJECTED", decisionNotes: notes },
        });
        await Promise.all([
          logAudit({
            docType: approval.docType,
            docId: approval.docId,
            docCode: approval.docCode,
            action: "REJECTED",
            session,
            details: notes ? `تم رفض الطلب: ${notes}` : "تم رفض الطلب في مسار الاعتماد",
          }),
          pushNotification({
            recipientRole: "ALL",
            title: `تم رفض المستند ${approval.docCode}`,
            message: `${approval.title} — ${notes || "مرفوض من جهة الاعتماد"}`,
            docType: approval.docType,
            docCode: approval.docCode,
          }),
        ]);
        return NextResponse.json({ approval: updated });
      }

      // APPROVE: either advance to Final Step (SUPER_ADMIN / أمين عام الجامعة) or mark APPROVED
      if (approval.currentStep < approval.totalSteps && session?.role !== "SUPER_ADMIN") {
        const nextStep = approval.currentStep + 1;
        const updated = await prisma.approvalRequest.update({
          where: { id: approval.id },
          data: {
            currentStep: nextStep,
            currentApproverRole: "SUPER_ADMIN",
            decisionNotes: notes,
          },
        });
        await Promise.all([
          logAudit({
            docType: approval.docType,
            docId: approval.docId,
            docCode: approval.docCode,
            action: "APPROVED",
            session,
            details: `اعتماد المرحلة ${approval.currentStep} وتحويله للاعتماد النهائي (أمين عام الجامعة / الإدارة العليا)`,
          }),
          pushNotification({
            recipientRole: "SUPER_ADMIN",
            title: `بانتظار الاعتماد النهائي — ${approval.docCode}`,
            message: `${approval.title} اجتاز المرحلة الأولى وبانتظار الاعتماد النهائي`,
            docType: approval.docType,
            docCode: approval.docCode,
          }),
        ]);
        return NextResponse.json({ approval: updated });
      }

      // Final Approval!
      const updated = await prisma.approvalRequest.update({
        where: { id: approval.id },
        data: {
          currentStep: approval.totalSteps,
          status: "APPROVED",
          decisionNotes: notes,
        },
      });

      // Automatically sync status on WorkspaceRecord if applicable
      await prisma.workspaceRecord
        .updateMany({
          where: { id: approval.docId },
          data: { status: "معتمد" },
        })
        .catch(() => {});

      await Promise.all([
        logAudit({
          docType: approval.docType,
          docId: approval.docId,
          docCode: approval.docCode,
          action: "APPROVED",
          session,
          details: notes ? `اعتماد نهائي: ${notes}` : "تم الاعتماد النهائي للمستند بنجاح",
        }),
        pushNotification({
          recipientRole: "ALL",
          title: `تم الاعتماد النهائي — ${approval.docCode}`,
          message: `${approval.title} تم اعتماده نهائياً بواسطة ${session?.fullName || "مدير النظام"}`,
          docType: approval.docType,
          docCode: approval.docCode,
        }),
      ]);

      return NextResponse.json({ approval: updated });
    }

    return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Workflow PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث سير العمل" }, { status: 400 });
  }
}
