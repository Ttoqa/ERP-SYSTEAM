"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Phone,
  Mail,
  Clock,
  History,
  LogOut,
  LogIn,
  ShieldCheck,
  PanelRight,
  X,
} from "lucide-react";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import { ErpSidebar } from "@/components/ErpSidebar";
import { NotificationBell } from "@/components/NotificationBell";

interface CurrentUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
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

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => setUser(d.user ?? null))
      .catch(() => setUser(null));
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA]">
      {/* 1. Top Dark Navy Utility Bar — exact match to 192.168.1.20 */}
      <div className="bg-[#0F2239] text-[#E4EAF2] text-[11px] print:hidden">
        <div className="max-w-[1360px] mx-auto px-6 py-[7px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#B8C4D4]" />
              <span dir="ltr">01070004148 - 01070004149</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#B8C4D4]" />
              <span dir="ltr">info@nmu.edu.eg</span>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-2 text-[#E4EAF2]">
            <Clock className="w-3.5 h-3.5 text-[#B8C4D4]" />
            <span>السبت - الخميس: 9:00 ص - 4:00 م</span>
            <span className="text-[#8393AA] mx-1">|</span>
            <span>مدينة المنصورة الجديدة</span>
          </div>
        </div>
      </div>

      {/* 2. Clean Institutional Header (Logo + Title on right, User/Login on left — navigation handled by the side index) */}
      <header className="bg-white border-b border-[#E8ECF2] sticky top-0 z-30 print:hidden">
        <div className="max-w-[1360px] mx-auto px-6 py-2.5 flex items-center justify-between gap-4">
          {/* RTL Brand Lockup */}
          <Link href="/" className="flex items-center shrink-0">
            <img
              src="/images/nmu-logo-ar.svg"
              alt="جامعة المنصورة الجديدة"
              className="h-[44px] w-auto"
            />
            <div className="hidden sm:block w-px h-[30px] bg-[#DCE2EB] mx-3.5" />
            <div className="hidden sm:flex flex-col">
              <span className="text-[13.5px] font-extrabold text-[#0F2239] leading-tight">
                منظومة NMU ERP
              </span>
              <span className="text-[11px] font-medium text-[#6B7787] mt-0.5">
                تخطيط موارد جامعة المنصورة الجديدة
              </span>
            </div>
          </Link>

          {/* Left Controls: Mobile Sidebar Toggle + User Session */}
          <div className="flex items-center gap-2">
            {showSidebar && (
              <button
                type="button"
                onClick={() => setMobileSidebar((v) => !v)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#DCE2EB] text-[#0F2239] text-[12px] font-bold hover:border-[#931A23]"
              >
                {mobileSidebar ? (
                  <X className="w-4 h-4 text-[#931A23]" />
                ) : (
                  <PanelRight className="w-4 h-4 text-[#931A23]" />
                )}
                <span>فهرس الأقسام</span>
              </button>
            )}

            <Link
              href="/audit-logs"
              title="سجل التعديلات والنشاط في جميع الأقسام"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[6px] border text-[12px] font-bold transition-colors ${
                pathname === "/audit-logs"
                  ? "bg-[#FFF5F6] border-[#931A23]/40 text-[#931A23]"
                  : "border-[#DCE2EB] text-[#0F2239] hover:border-[#931A23]/40 hover:text-[#931A23]"
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">السجلات (Logs)</span>
            </Link>

            <NotificationBell />

            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex text-left bg-[#F7F8FA] border border-[#E8ECF2] rounded-[6px] px-3 py-1.5 items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#931A23] shrink-0" />
                  <div className="leading-tight">
                    <p className="text-[11.5px] font-bold text-[#0F2239] max-w-[180px] truncate">
                      {user.fullName}
                    </p>
                    <p className="text-[10px] text-[#6B7787]">
                      {ROLE_LABELS[user.role] || user.role}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="تسجيل الخروج"
                  className="p-2 rounded-[6px] border border-[#DCE2EB] text-[#6B7787] hover:text-[#931A23] hover:border-[#931A23]/40 transition-colors"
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

      {/* Optional Full-Bleed Page Banner */}
      {banner}

      {/* Main Content Area with Sticky Side Index (الفهرس الجانبي) */}
      <main className="flex-1">
        {showSidebar ? (
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6 items-start">
            <div className={`${mobileSidebar ? "block" : "hidden"} lg:block w-full lg:w-auto shrink-0`}>
              <ErpSidebar
                activeWorkspaceId={activeWorkspaceId}
                onNavigate={() => setMobileSidebar(false)}
              />
            </div>
            <div className="flex-1 min-w-0 w-full">{children}</div>
          </div>
        ) : (
          children
        )}
      </main>

      {/* 3. Two-Tier Institutional Dark Navy Footer — exact match to 192.168.1.20 */}
      <footer className="mt-12 print:hidden">
        <div className="bg-[#0E1A2B] text-white">
          <div className="max-w-[1360px] mx-auto px-6 py-[32px] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <img
                src="/images/nmu-emblem.svg"
                alt="شعار جامعة المنصورة الجديدة"
                className="w-14 h-14 shrink-0"
              />
              <div>
                <h3 className="text-[15px] font-extrabold text-white">
                  جامعة المنصورة الجديدة — New Mansoura University
                </h3>
                <p className="text-[12px] text-[#B8C4D4] mt-1">
                  منظومة تخطيط الموارد المؤسسية الموحّدة (26 قسمًا متكاملًا بنفس هيكل Intlaq ERP)
                </p>
                <p className="text-[11px] text-[#8393AA] mt-0.5">
                  مدينة المنصورة الجديدة، محافظة الدقهلية، جمهورية مصر العربية
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-[#8393AA]">
              <Link href="/accounting?ws=accounting" className="hover:text-white transition-colors">
                المحاسبة
              </Link>
              <Link href="/accounting?ws=eg-compliance" className="hover:text-white transition-colors">
                EG Compliance
              </Link>
              <Link href="/stock?ws=buying" className="hover:text-white transition-colors">
                المشتريات
              </Link>
              <Link href="/stock?ws=stock" className="hover:text-white transition-colors">
                المخازن
              </Link>
              <Link href="/stock?ws=assets" className="hover:text-white transition-colors">
                الأصول
              </Link>
              <Link href="/hr?ws=hr" className="hover:text-white transition-colors">
                الموارد البشرية
              </Link>
              <Link href="/hr?ws=payroll" className="hover:text-white transition-colors">
                دفع الرواتب
              </Link>
              <Link href="/workspace/users" className="hover:text-white transition-colors">
                المستخدمين
              </Link>
              <Link href="/audit-logs" className="hover:text-white transition-colors">
                سجل التعديلات (Logs)
              </Link>
            </div>
          </div>
        </div>
        <div className="bg-[#0A1320] text-[#8393AA] text-[11px]">
          <div className="max-w-[1360px] mx-auto px-6 py-[13px] flex flex-wrap items-center justify-between gap-2">
            <span>© 2026 جامعة المنصورة الجديدة — إدارة التحول الرقمي وتكنولوجيا المعلومات</span>
            <span>متوافق مع قانون التعاقدات 182/2018 • منظومة الضرائب المصرية ETA ونموذج 41</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
