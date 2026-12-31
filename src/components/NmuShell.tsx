"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  LogIn,
  PanelRight,
  Search,
  CornerDownLeft,
  Phone,
  Mail,
  X,
} from "lucide-react";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import { NMU_WORKSPACES } from "@/lib/workspaces";
import { ErpSidebar } from "@/components/ErpSidebar";
import { NotificationBell } from "@/components/NotificationBell";

interface CurrentUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface QuickJumpItem {
  id: string;
  label: string;
  sublabel: string;
  href: string;
  keywords: string;
}

function buildQuickJumpItems(): QuickJumpItem[] {
  const items: QuickJumpItem[] = [
    {
      id: "home",
      label: "الصفحة الرئيسية",
      sublabel: "لوحة القيادة العامة والمؤشرات",
      href: "/",
      keywords: "home dashboard الرئيسية لوحة القيادة",
    },
  ];

  for (const ws of NMU_WORKSPACES) {
    items.push({
      id: ws.id,
      label: ws.label,
      sublabel: ws.labelEn,
      href: ws.href,
      keywords: `${ws.label} ${ws.labelEn} ${ws.id}`.toLowerCase(),
    });
    if (ws.children) {
      for (const ch of ws.children) {
        items.push({
          id: `${ws.id}-${ch.id}`,
          label: ch.label,
          sublabel: `${ws.label} • ${ch.labelEn}`,
          href: ch.href,
          keywords: `${ch.label} ${ch.labelEn} ${ws.label} ${ch.id}`.toLowerCase(),
        });
      }
    }
  }

  // High-frequency operational shortcuts
  items.push(
    {
      id: "quick-employees",
      label: "سجل الموظفين والهيكل الوظيفي",
      sublabel: "الموارد البشرية • ملف الموظف والمدير المباشر",
      href: "/hr?ws=hr",
      keywords: "موظف موظفين الموظفين employee hr هرم وظيفي معتمد النفقات",
    },
    {
      id: "quick-form41",
      label: "نموذج 41 والفاتورة الإلكترونية (ETA)",
      sublabel: "EG Compliance • الضرائب المصرية",
      href: "/accounting?ws=eg-compliance",
      keywords: "ضرائب نموذج 41 فاتورة eta compliance",
    },
    {
      id: "quick-stock-entry",
      label: "أذونات الصرف والإضافة ونقل المخزون",
      sublabel: "المخازن • 26 مخزن معتمد",
      href: "/stock?ws=stock",
      keywords: "صرف اضافة مخزن مخازن عهدة stock entry",
    }
  );

  return items;
}

export function NmuShell({
  children,
  showSidebar = false,
  activeWorkspaceId,
  banner,
}: {
  children: React.ReactNode;
  showSidebar?: boolean;
  activeWorkspaceId?: string;
  banner?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [mobileSidebar, setMobileSidebar] = useState(false);

  // Quick Command Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const quickItems = useMemo(() => buildQuickJumpItems(), []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quickItems.slice(0, 8);
    return quickItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.sublabel.toLowerCase().includes(q) ||
          item.keywords.includes(q)
      )
      .slice(0, 10);
  }, [quickItems, searchQuery]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => setUser(d.user ?? null))
      .catch(() => setUser(null));
  }, [pathname]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileSidebar(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    if (searchOpen) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [searchOpen]);

  function navigateToResult(href: string) {
    setSearchOpen(false);
    setSearchQuery("");
    router.push(href);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  }

  const userInitial = user?.fullName?.trim()?.charAt(0) || "م";

  // Standalone full-width shell (used by /login)
  if (!showSidebar) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F6FA]">
        <header className="bg-white/95 backdrop-blur-md border-b border-[#E6EAF1] sticky top-0 z-30 print:hidden">
          <div className="max-w-[1360px] mx-auto px-6 py-2.5 flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center shrink-0">
              <img
                src="/images/nmu-logo-ar.svg"
                alt="جامعة المنصورة الجديدة"
                className="h-[44px] w-auto"
              />
              <div className="hidden sm:block w-px h-[30px] bg-[#DDE3EC] mx-3.5" />
              <div className="hidden sm:flex flex-col">
                <span className="text-[13.5px] font-extrabold text-[#0B192C] leading-tight">
                  منظومة NMU ERP
                </span>
                <span className="text-[11px] font-medium text-[#64748B] mt-0.5">
                  تخطيط موارد جامعة المنصورة الجديدة
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2.5 text-[11.5px] text-[#64748B]">
              <span className="hidden md:inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#931A23]" />
                <span dir="ltr">info@nmu.edu.eg</span>
              </span>
              <Link href="/" className="nmu-btn-secondary text-[12px] py-2 px-3.5">
                الصفحة الرئيسية
              </Link>
            </div>
          </div>
        </header>

        {banner}
        <main className="flex-1">{children}</main>

        <footer className="mt-10 bg-white border-t border-[#E6EAF1] print:hidden">
          <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-[11.5px] text-[#64748B]">
            <div className="flex items-center gap-2.5">
              <img src="/images/nmu-emblem.svg" alt="NMU" className="w-7 h-7" />
              <span className="font-bold text-[#0B192C]">
                © 2026 جامعة المنصورة الجديدة — إدارة التحول الرقمي وتكنولوجيا المعلومات
              </span>
            </div>
            <span>متوافق مع قانون التعاقدات 182/2018 • منظومة الضرائب المصرية ETA</span>
          </div>
        </footer>
      </div>
    );
  }

  // Executive Navy & Crimson Full-App Shell (Design 01)
  return (
    <div className="min-h-screen flex bg-[#F4F6FA]">
      {/* Desktop Permanent Executive Navy Sidebar (RTL Right Side) */}
      <div className="hidden lg:block shrink-0 print:hidden">
        <ErpSidebar activeWorkspaceId={activeWorkspaceId} />
      </div>

      {/* Mobile Slide-Over Executive Navy Sidebar Drawer */}
      {mobileSidebar && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-[#0B192C]/60 backdrop-blur-[2px]"
            onClick={() => setMobileSidebar(false)}
          />
          <div className="relative z-10 h-full">
            <ErpSidebar
              activeWorkspaceId={activeWorkspaceId}
              onNavigate={() => setMobileSidebar(false)}
              onClose={() => setMobileSidebar(false)}
            />
          </div>
        </div>
      )}

      {/* Main Executive Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Single Unified Sleek Top Header */}
        <header className="bg-white/95 backdrop-blur-md border-b border-[#E6EAF1] sticky top-0 z-30 print:hidden">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-[64px] flex items-center justify-between gap-3">
            {/* Right: Mobile Toggle + Brand Context */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSidebar(true)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#0B192C] text-white text-[12px] font-bold shadow-sm"
                aria-label="فتح فهرس الأقسام"
              >
                <PanelRight className="w-4 h-4 text-[#FF9AA2]" />
                <span>الأقسام</span>
              </button>

              <Link href="/" className="lg:hidden flex items-center">
                <img
                  src="/images/nmu-emblem.svg"
                  alt="جامعة المنصورة الجديدة"
                  className="w-8 h-8"
                />
              </Link>

              <div className="hidden lg:flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[#931A23]" />
                <div className="leading-tight">
                  <p className="text-[13px] font-extrabold text-[#0B192C]">منظومة NMU ERP</p>
                  <p className="text-[10.5px] font-medium text-[#64748B]">
                    تخطيط موارد جامعة المنصورة الجديدة
                  </p>
                </div>
              </div>
            </div>

            {/* Center: Interactive Quick Command Search (Ctrl+K) */}
            <div ref={searchWrapRef} className="relative flex-1 max-w-[440px] hidden sm:block">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#94A3B8] absolute right-3.5 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    setSearchOpen(true);
                    setSelectedIndex(0);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                    setSelectedIndex(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setSelectedIndex((i) => Math.min(i + 1, Math.max(0, searchResults.length - 1)));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setSelectedIndex((i) => Math.max(0, i - 1));
                    } else if (e.key === "Enter" && searchResults[selectedIndex]) {
                      e.preventDefault();
                      navigateToResult(searchResults[selectedIndex].href);
                    }
                  }}
                  placeholder="بحث سريع في الأقسام والشاشات..."
                  className="w-full h-[38px] bg-[#F4F6FA] hover:bg-[#EEF2F7] focus:bg-white border border-[#DDE3EC] focus:border-[#931A23] rounded-[10px] pr-10 pl-16 text-[12.5px] text-[#0B192C] placeholder:text-[#94A3B8] outline-none transition-all focus:shadow-[0_0_0_3px_rgba(147,26,35,0.1)]"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute left-3 text-[#94A3B8] hover:text-[#0B192C]"
                    aria-label="مسح البحث"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="absolute left-2.5 text-[10px] font-mono font-bold text-[#64748B] bg-white border border-[#DDE3EC] px-1.5 py-0.5 rounded-[5px] pointer-events-none">
                    Ctrl+K
                  </span>
                )}
              </div>

              {searchOpen && (
                <div className="absolute right-0 left-0 mt-2 bg-white border border-[#E6EAF1] rounded-[14px] shadow-[0_14px_36px_rgba(11,25,44,0.14)] overflow-hidden z-50">
                  <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E6EAF1] flex items-center justify-between text-[11px] font-bold text-[#64748B]">
                    <span>الانتقال السريع بين الأقسام</span>
                    <span>{searchResults.length} نتيجة</span>
                  </div>
                  <div className="max-h-[320px] overflow-y-auto divide-y divide-[#F1F5F9]">
                    {searchResults.length === 0 ? (
                      <div className="p-4 text-center text-[12px] text-[#64748B]">
                        لا توجد نتائج مطابقة لـ «{searchQuery}»
                      </div>
                    ) : (
                      searchResults.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => navigateToResult(item.href)}
                          className={`w-full px-3.5 py-2.5 text-right flex items-center justify-between gap-2 transition-colors ${
                            idx === selectedIndex
                              ? "bg-[#FFF5F6] text-[#931A23]"
                              : "hover:bg-[#F8FAFC] text-[#0B192C]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-bold truncate">{item.label}</p>
                            <p className="text-[11px] text-[#64748B] truncate">{item.sublabel}</p>
                          </div>
                          <CornerDownLeft
                            className={`w-3.5 h-3.5 shrink-0 ${
                              idx === selectedIndex ? "text-[#931A23]" : "text-[#CBD5E1]"
                            }`}
                          />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Left: Notifications + Executive User Pill */}
            <div className="flex items-center gap-2 shrink-0">
              <NotificationBell />

              {user ? (
                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-2.5 bg-[#F8FAFC] border border-[#E6EAF1] rounded-[11px] pr-2 pl-3 py-1.5">
                    <div className="w-7 h-7 rounded-full bg-[#931A23] text-white text-[12px] font-extrabold flex items-center justify-center shrink-0 shadow-sm">
                      {userInitial}
                    </div>
                    <div className="leading-tight text-right">
                      <p className="text-[11.5px] font-extrabold text-[#0B192C] max-w-[165px] truncate">
                        {user.fullName}
                      </p>
                      <p className="text-[10px] font-semibold text-[#64748B]">
                        {ROLE_LABELS[user.role] || user.role}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="تسجيل الخروج"
                    className="p-2.5 rounded-[10px] border border-[#DDE3EC] bg-white text-[#64748B] hover:text-[#931A23] hover:border-[#931A23]/40 hover:bg-[#FFF5F6] transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <Link href="/login" className="nmu-btn-primary text-[12px] py-2 px-3.5">
                  <LogIn className="w-3.5 h-3.5" />
                  <span>تسجيل الدخول</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Page Banner / Executive Hero */}
        {banner}

        {/* Main Workspace Content */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
          {children}
        </main>

        {/* Sleek Institutional Executive Footer */}
        <footer className="mt-auto bg-white border-t border-[#E6EAF1] print:hidden">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="/images/nmu-emblem.svg"
                alt="شعار جامعة المنصورة الجديدة"
                className="w-9 h-9 shrink-0"
              />
              <div>
                <p className="text-[12.5px] font-extrabold text-[#0B192C]">
                  جامعة المنصورة الجديدة — New Mansoura University
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#64748B] mt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3 text-[#931A23]" />
                    <span dir="ltr">01070004148</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3 h-3 text-[#931A23]" />
                    <span dir="ltr">info@nmu.edu.eg</span>
                  </span>
                  <span className="hidden sm:inline text-[#CBD5E1]">|</span>
                  <span>© 2026 إدارة التحول الرقمي وتكنولوجيا المعلومات</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px] font-semibold text-[#64748B]">
              <Link href="/accounting?ws=accounting" className="hover:text-[#931A23] transition-colors">
                المحاسبة
              </Link>
              <Link href="/accounting?ws=eg-compliance" className="hover:text-[#931A23] transition-colors">
                EG Compliance
              </Link>
              <Link href="/stock?ws=stock" className="hover:text-[#931A23] transition-colors">
                المخازن
              </Link>
              <Link href="/hr?ws=hr" className="hover:text-[#931A23] transition-colors">
                الموارد البشرية
              </Link>
              <Link href="/hr?ws=payroll" className="hover:text-[#931A23] transition-colors">
                دفع الرواتب
              </Link>
              <Link href="/workspace/users" className="hover:text-[#931A23] transition-colors">
                المستخدمين
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
