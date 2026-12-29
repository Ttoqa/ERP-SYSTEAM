"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCircle2, ShieldAlert, XCircle } from "lucide-react";

/* eslint-disable @typescript-eslint/no-explicit-any */

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"approvals" | "notifications">("approvals");
  const [notifications, setNotifications] = useState<any[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch("/api/workflow?mode=header");
      if (!res.ok) return;
      const json = await res.json();
      setNotifications(json.notifications || []);
      setPendingApprovals(json.pendingApprovals || []);
      setUnreadCount(json.unreadCount || 0);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  async function handleQuickDecision(id: string, action: "APPROVE" | "REJECT") {
    setBusyId(id);
    try {
      const res = await fetch("/api/workflow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (res.ok) await loadFeed();
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    await fetch("/api/workflow", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "MARK_ALL_READ" }),
    });
    await loadFeed();
  }

  const totalBadge = unreadCount + pendingApprovals.length;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadFeed();
        }}
        title="الإشعارات وطلبات الاعتماد"
        className="relative p-2 rounded-[6px] border border-[#DCE2EB] text-[#0F2239] hover:border-[#931A23]/50 hover:text-[#931A23] transition-colors bg-[#F7F8FA]"
      >
        <Bell className="w-4 h-4" />
        {totalBadge > 0 && (
          <span className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#931A23] text-white text-[10px] font-extrabold flex items-center justify-center shadow">
            {totalBadge > 99 ? "99+" : totalBadge}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 mt-2 w-[340px] sm:w-[390px] bg-white border border-[#DCE2EB] rounded-[10px] shadow-xl z-50 overflow-hidden">
          <div className="bg-[#0F2239] text-white px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[12.5px] font-extrabold">مركز الاعتمادات والإشعارات</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] text-[#CBD5E1] hover:text-white inline-flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                <span>تحديد كمقروء</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 border-b border-[#E8ECF2] bg-[#FAFBFD] text-[12px] font-bold">
            <button
              type="button"
              onClick={() => setTab("approvals")}
              className={`py-2 text-center border-b-2 ${
                tab === "approvals"
                  ? "border-[#931A23] text-[#931A23] bg-white"
                  : "border-transparent text-[#6B7787]"
              }`}
            >
              طلبات الاعتماد ({pendingApprovals.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("notifications")}
              className={`py-2 text-center border-b-2 ${
                tab === "notifications"
                  ? "border-[#931A23] text-[#931A23] bg-white"
                  : "border-transparent text-[#6B7787]"
              }`}
            >
              الإشعارات ({unreadCount})
            </button>
          </div>

          <div className="max-h-[340px] overflow-y-auto divide-y divide-[#EEF2F6]">
            {tab === "approvals" ? (
              pendingApprovals.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7787]">
                  <ShieldAlert className="w-6 h-6 mx-auto mb-1.5 text-[#CBD5E1]" />
                  لا توجد طلبات اعتماد معلّقة حالياً.
                </div>
              ) : (
                pendingApprovals.map((ap) => (
                  <div key={ap.id} className="p-3 space-y-2 hover:bg-[#FAFBFD]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[12px] font-extrabold text-[#0F2239]">{ap.title}</p>
                        <p className="text-[11px] text-[#6B7787]">
                          <span className="font-mono text-[#931A23]">{ap.docCode}</span> • المرحلة{" "}
                          {ap.currentStep}/{ap.totalSteps} • بواسطة {ap.requestedBy}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === ap.id}
                        onClick={() => handleQuickDecision(ap.id, "APPROVE")}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded bg-[#1F7A4D] text-white text-[11px] font-bold"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>اعتماد</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ap.id}
                        onClick={() => handleQuickDecision(ap.id, "REJECT")}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded bg-[#FEF2F2] text-[#931A23] border border-[#931A23]/25 text-[11px] font-bold"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#6B7787]">
                لا توجد إشعارات جديدة حالياً.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3 space-y-1 ${n.isRead ? "bg-white" : "bg-[#FFF9FA]"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] font-bold text-[#0F2239]">{n.title}</p>
                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#931A23] shrink-0" />}
                  </div>
                  <p className="text-[11.5px] text-[#556171]">{n.message}</p>
                  {n.href && (
                    <Link
                      href={n.href}
                      onClick={() => setOpen(false)}
                      className="inline-block text-[11px] font-bold text-[#008B9B] hover:underline"
                    >
                      فتح المستند ↖
                    </Link>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
