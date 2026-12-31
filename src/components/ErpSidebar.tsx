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
  Home,
  X,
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
  onClose,
}: {
  activeWorkspaceId?: string;
  onNavigate?: () => void;
  onClose?: () => void;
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
    <aside className="w-[272px] lg:w-[266px] h-screen bg-[#0B192C] text-[#CBD5E1] flex flex-col border-l border-white/[0.08] shadow-[4px_0_24px_rgba(7,16,30,0.14)] print:hidden lg:sticky lg:top-0">
      {/* Official New Mansoura University Brand Header (Dark-Surface Lockup) */}
      <div className="px-4 py-3.5 border-b border-white/[0.08] bg-[#081322]/75 flex items-center justify-between gap-2 shrink-0">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center min-w-0 hover:opacity-95 transition-opacity"
        >
          <img
            src="/images/nmu-logo-ar-dark.svg"
            alt="جامعة المنصورة الجديدة"
            className="h-[44px] w-auto"
          />
        </Link>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة"
            className="lg:hidden p-1.5 rounded-[8px] text-[#94A3B8] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {/* Section Index Meta Strip */}
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between shrink-0">
        <span className="text-[11px] font-bold tracking-wide text-[#94A3B8]">
          فهرس الأقسام (جمهور)
        </span>
        <span className="text-[10px] font-extrabold text-[#FFB4BA] bg-[#931A23]/35 border border-[#E14B56]/30 px-2 py-0.5 rounded-full">
          26 قسم
        </span>
      </div>

      {/* Scrollable Workspace Navigation */}
      <nav className="flex-1 overflow-y-auto nmu-navy-scroll px-3 py-3 space-y-1">
        <Link
          href="/"
          onClick={onNavigate}
          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[9px] text-[12.5px] transition-all ${
            pathname === "/"
              ? "bg-[#931A23]/30 text-white font-extrabold border-r-[3px] border-[#E14B56] shadow-sm"
              : "text-[#CBD5E1] font-semibold hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          <Home
            className={`w-4 h-4 shrink-0 ${
              pathname === "/" ? "text-[#FF9AA2]" : "text-[#94A3B8]"
            }`}
          />
          <span>الصفحة الرئيسية</span>
        </Link>

        <div className="my-2 border-t border-white/[0.07]" />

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
              <div className="flex items-center gap-0.5">
                <Link
                  href={group.href}
                  onClick={onNavigate}
                  className={`group flex-1 flex items-center gap-2.5 px-3 py-2 rounded-[9px] text-[12.5px] transition-all min-w-0 ${
                    isGroupActive
                      ? "bg-[#931A23]/30 text-white font-extrabold border-r-[3px] border-[#E14B56] shadow-sm"
                      : hasActiveChild
                        ? "bg-white/[0.06] text-white font-bold"
                        : "text-[#CBD5E1] font-semibold hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isGroupActive || hasActiveChild
                        ? "text-[#FF9AA2]"
                        : "text-[#8FA3BE] group-hover:text-white"
                    }`}
                  />
                  <span className="truncate">{group.label}</span>
                </Link>

                {hasChildren && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="p-1.5 rounded-[7px] text-[#7E92AE] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                    aria-label={`تبديل قائمة ${group.label}`}
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronLeft className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {hasChildren && isOpen && (
                <div className="mr-4 pr-2.5 border-r border-white/[0.11] space-y-0.5 my-1">
                  {group.children!.map((child) => {
                    const isChildActive = activeWorkspaceId === child.id;
                    return (
                      <Link
                        key={child.id}
                        href={child.href}
                        onClick={onNavigate}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] text-[12px] transition-all ${
                          isChildActive
                            ? "bg-[#931A23]/28 text-[#FFB4BA] font-extrabold border-r-[2.5px] border-[#E14B56]"
                            : "text-[#94A3B8] font-medium hover:bg-white/[0.05] hover:text-white"
                        }`}
                      >
                        <span className="truncate">{child.label}</span>
                        {child.custom ? (
                          <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-[#931A23]/35 text-[#FFBEC4] border border-[#E14B56]/30 shrink-0">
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

      {/* Bottom Executive Status Strip */}
      <div className="px-4 py-3 border-t border-white/[0.08] bg-[#081322]/80 flex items-center justify-between text-[10.5px] text-[#7E92AE] shrink-0">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="w-2 h-2 rounded-full bg-[#22C55E] shadow-[0_0_6px_rgba(34,197,94,0.7)]" />
          <span>NMU ERP</span>
        </span>
        <span className="font-mono text-[10px] text-[#64748B]">2026 • MySQL</span>
      </div>
    </aside>
  );
}
