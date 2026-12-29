"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Landmark,
  FileCheck2,
  ShoppingCart,
  Package,
  Building2,
  Users,
  Award,
  Headphones,
  UserCog,
  Wallet,
  Wrench,
  Layers,
  ChevronDown,
  ChevronLeft,
  History,
  Home,
} from "lucide-react";
import { NMU_WORKSPACES, type WorkspaceGroup } from "@/lib/workspaces";

const ICON_MAP: Record<WorkspaceGroup["iconName"], typeof Landmark> = {
  Landmark,
  FileCheck2,
  ShoppingCart,
  Package,
  Building2,
  Users,
  Award,
  Headphones,
  UserCog,
  Wallet,
  Wrench,
  Layers,
};

export function ErpSidebar({
  activeWorkspaceId,
  onNavigate,
}: {
  activeWorkspaceId?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    accounting: true,
    hr: true,
    payroll: true,
  });

  function toggleGroup(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <aside className="w-full lg:w-[268px] shrink-0 bg-white border border-[#E8ECF2] rounded-[10px] overflow-hidden print:hidden self-start lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-96px)] lg:overflow-y-auto">
      <div className="px-4 py-3 bg-[#F7F8FA] border-b border-[#E8ECF2] flex items-center justify-between sticky top-0 z-10">
        <span className="text-[12px] font-extrabold text-[#0F2239]">فهرس الأقسام (جمهور)</span>
        <span className="text-[10.5px] font-bold text-[#931A23] bg-[#FFF5F6] border border-[#931A23]/25 px-2 py-0.5 rounded-[4px]">
          26 قسم
        </span>
      </div>

      <nav className="p-2 space-y-0.5">
        <Link
          href="/"
          onClick={onNavigate}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[12.5px] transition-colors ${
            pathname === "/"
              ? "bg-[#FFF5F6] text-[#931A23] font-extrabold border-r-[3px] border-[#931A23]"
              : "text-[#0F2239] font-semibold hover:bg-[#F8F9FC]"
          }`}
        >
          <Home className="w-4 h-4 text-[#6B7787] shrink-0" />
          <span>الصفحة الرئيسية</span>
        </Link>

        <Link
          href="/audit-logs"
          onClick={onNavigate}
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[6px] text-[12.5px] transition-colors ${
            pathname === "/audit-logs" || activeWorkspaceId === "audit-logs"
              ? "bg-[#FFF5F6] text-[#931A23] font-extrabold border-r-[3px] border-[#931A23]"
              : "text-[#0F2239] font-semibold hover:bg-[#F8F9FC]"
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <History
              className={`w-4 h-4 shrink-0 ${
                pathname === "/audit-logs" || activeWorkspaceId === "audit-logs"
                  ? "text-[#931A23]"
                  : "text-[#931A23]/80"
              }`}
            />
            <span className="truncate">سجل التعديلات (Logs)</span>
          </span>
          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#0F2239]/10 text-[#0F2239] shrink-0">
            الكل
          </span>
        </Link>

        <div className="my-1.5 border-t border-[#E8ECF2]" />

        {NMU_WORKSPACES.map((group) => {
          const Icon = ICON_MAP[group.iconName];
          const hasChildren = Boolean(group.children && group.children.length > 0);
          const isOpen = expanded[group.id] ?? true;
          const isGroupActive =
            activeWorkspaceId === group.id ||
            (!activeWorkspaceId && pathname === group.href.split("?")[0] && !hasChildren);
          const hasActiveChild = group.children?.some((c) => c.id === activeWorkspaceId);

          return (
            <div key={group.id} className="space-y-0.5">
              <div className="flex items-center">
                <Link
                  href={group.href}
                  onClick={onNavigate}
                  className={`flex-1 flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[12.5px] transition-colors ${
                    isGroupActive
                      ? "bg-[#FFF5F6] text-[#931A23] font-extrabold border-r-[3px] border-[#931A23]"
                      : hasActiveChild
                        ? "text-[#931A23] font-bold hover:bg-[#F8F9FC]"
                        : "text-[#0F2239] font-semibold hover:bg-[#F8F9FC]"
                  }`}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: isGroupActive || hasActiveChild ? "#931A23" : group.accent }}
                  />
                  <span className="truncate">{group.label}</span>
                </Link>

                {hasChildren && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="p-1.5 rounded-[5px] text-[#6B7787] hover:text-[#0F2239] hover:bg-[#F3F5F8]"
                    aria-label={`تبديل قائمة ${group.label}`}
                  >
                    {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {hasChildren && isOpen && (
                <div className="mr-4 pr-2.5 border-r border-[#E8ECF2] space-y-0.5 my-0.5">
                  {group.children!.map((child) => {
                    const isChildActive = activeWorkspaceId === child.id;
                    return (
                      <Link
                        key={child.id}
                        href={child.href}
                        onClick={onNavigate}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] transition-colors ${
                          isChildActive
                            ? "bg-[#FFF5F6] text-[#931A23] font-extrabold border-r-[2.5px] border-[#931A23]"
                            : "text-[#3E4A59] font-medium hover:bg-[#F8F9FC] hover:text-[#0F2239]"
                        }`}
                      >
                        <span className="truncate">{child.label}</span>
                        {child.custom ? (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#931A23]/10 text-[#931A23] shrink-0">
                            NMU
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
