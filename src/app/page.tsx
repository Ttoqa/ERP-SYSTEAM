import React from "react";
import Link from "next/link";
import {
  Users,
  Package,
  Landmark,
  ChevronLeft,
  Clock,
  Wallet,
  Building2,
  FileCheck2,
  ClipboardList,
  ShieldCheck,
  ArrowLeft,
  ShoppingCart,
  Award,
  Headphones,
  UserCog,
  Wrench,
  Layers,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { NmuShell } from "@/components/NmuShell";
import { NMU_WORKSPACES, type WorkspaceGroup } from "@/lib/workspaces";
import { formatEGP } from "@/lib/format";

export const dynamic = "force-dynamic";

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

export default async function HomePage() {
  let stats = {
    employeeCount: 0,
    pendingPermissions: 0,
    warehouseCount: 0,
    itemCount: 0,
    accountCount: 0,
    costCenterCount: 0,
    totalMonthlyNetPay: 0,
    totalStockValue: 0,
    totalForm41Withheld: 0,
    validEtaInvoices: 0,
    totalSalesInvoices: 0,
    totalRevenue: 0,
  };

  try {
    const [
      employeeCount,
      pendingPermissions,
      warehouseCount,
      itemCount,
      accountCount,
      costCenterCount,
      slips,
      sle,
      pinvs,
      sinvs,
      gls,
    ] = await Promise.all([
      prisma.employee.count({ where: { status: "ACTIVE" } }),
      prisma.employeePermission.count({
        where: { status: { in: ["DRAFT", "WAITING_SECOND_APPROVAL"] } },
      }),
      prisma.warehouse.count({ where: { isGroup: false } }),
      prisma.item.count(),
      prisma.account.count(),
      prisma.costCenter.count(),
      prisma.salarySlip.findMany({ where: { month: "2026-12" } }),
      prisma.stockLedgerEntry.findMany(),
      prisma.purchaseInvoice.findMany(),
      prisma.salesInvoice.findMany(),
      prisma.gLEntry.findMany({
        where: { isCancelled: false },
        include: { account: { select: { rootType: true } } },
      }),
    ]);

    stats = {
      employeeCount,
      pendingPermissions,
      warehouseCount,
      itemCount,
      accountCount,
      costCenterCount,
      totalMonthlyNetPay: slips.reduce((s, r) => s + r.netPay, 0),
      totalStockValue: sle.reduce((s, r) => s + r.stockValueDifference, 0),
      totalForm41Withheld: pinvs.reduce((s, r) => s + r.withholdingTaxAmount, 0),
      validEtaInvoices: sinvs.filter((i) => i.etaStatus === "VALID").length,
      totalSalesInvoices: sinvs.length,
      totalRevenue: gls
        .filter((g) => g.account.rootType === "REVENUE")
        .reduce((s, g) => s + (g.credit - g.debit), 0),
    };
  } catch {
    // fallback zeros
  }

  const portals = [
    {
      href: "/hr?ws=shift-attendance",
      title: "الموارد البشرية والحضور والانصراف (HR)",
      subtitle: "التوظيف، دورة الحياة، الأداء، الحضور، الإجازات، الأذونات، التقارير",
      icon: Users,
      accent: "#931A23",
    },
    {
      href: "/hr?ws=payroll",
      title: "دفع الرواتب وصرف المرتبات (Payroll)",
      subtitle: "Penalty and Partially Paid • صرف المرتبات • الضرائب والفوائد",
      icon: Wallet,
      accent: "#B45309",
    },
    {
      href: "/stock?ws=stock",
      title: "المشتريات والمخازن والأصول (Stock & Buying)",
      subtitle: "المشتريات • المخازن الـ 26 وبطاقة الصنف والعُهد • الأصول الثابتة",
      icon: Package,
      accent: "#1F7A4D",
    },
    {
      href: "/accounting?ws=accounting",
      title: "المحاسبة و EG Compliance (Accounting)",
      subtitle: "الدائنة • المدينة • التقارير المحاسبية • نموذج 41 • الفاتورة ETA",
      icon: Landmark,
      accent: "#0F2239",
    },
  ];

  return (
    <NmuShell
      showSidebar
      banner={
        /* 1. Executive Navy & Crimson Campus Hero Card (Design 01) */
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-5">
          <section
            className="relative overflow-hidden rounded-[16px] border border-[#0B192C]/15 shadow-[0_10px_30px_rgba(11,25,44,0.14)]"
            style={{
              backgroundImage: `linear-gradient(125deg, rgba(11, 25, 44, 0.94) 0%, rgba(15, 34, 57, 0.85) 54%, rgba(122, 20, 28, 0.84) 128%), url('/images/nmu-campus-hero.jpg')`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="px-6 sm:px-8 py-8 lg:py-9 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
              <div className="lg:col-span-7 text-right">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#931A23] text-white text-[11px] font-bold tracking-[0.2px] border border-white/15 shadow-sm">
                  الخدمات الإلكترونية والإدارية • NMU ERP
                </span>

                <h1 className="text-[26px] sm:text-[32px] font-extrabold text-white leading-[1.35] mt-3.5">
                  منظومة تخطيط موارد
                  <br />
                  جامعة المنصورة الجديدة
                </h1>

                <p className="text-[14px] font-semibold text-[#E2E8F0] mt-2.5">
                  جامعة المنصورة الجديدة — New Mansoura University
                </p>

                <p className="text-[12.5px] text-[#CBD5E1] mt-2.5 leading-relaxed max-w-xl">
                  بنفس تقسيمة الأقسام الـ 26 في نظام الجامعة (المحاسبة، EG Compliance، المشتريات، المخازن،
                  الأصول، الموارد البشرية، دفع الرواتب، الجودة، الدعم، المستخدمين، الأدوات، وبناء البرمجيات)
                </p>

                <div className="flex flex-wrap items-center gap-3 mt-5">
                  <Link href="/hr?ws=shift-attendance" className="nmu-btn-primary">
                    <span>الحضور والانصراف والموارد البشرية</span>
                    <ArrowLeft className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/accounting?ws=accounting"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] border border-white/25 bg-white/10 backdrop-blur-sm text-white text-[12.5px] font-bold hover:bg-white/20 transition-colors"
                  >
                    <Landmark className="w-4 h-4" />
                    <span>المحاسبة والضرائب</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="bg-white rounded-[14px] border border-[#E6EAF1] shadow-hero-portal overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E6EAF1] flex items-center justify-between bg-[#F8FAFC]">
                    <h2 className="text-[15.5px] font-extrabold text-[#0B192C]">بوابات الدخول</h2>
                    <span className="text-[11px] font-extrabold text-[#931A23] bg-[#FFF5F6] px-2.5 py-0.5 rounded-full border border-[#931A23]/25">
                      26 قسمًا مطابقًا
                    </span>
                  </div>

                  <div className="divide-y divide-[#EEF2F6]">
                    {portals.map((portal) => {
                      const Icon = portal.icon;
                      return (
                        <Link
                          key={portal.href}
                          href={portal.href}
                          style={{ ["--row-accent" as string]: portal.accent }}
                          className="nmu-portal-row flex items-center justify-between gap-3.5 px-5 py-3.5"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div
                              className="nmu-portal-icon w-[40px] h-[40px] rounded-[10px] bg-[#F4F6FA] flex items-center justify-center shrink-0 transition-colors"
                              style={{ color: portal.accent }}
                            >
                              <Icon className="w-[20px] h-[20px]" strokeWidth={1.9} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-bold text-[#0B192C] truncate">
                                {portal.title}
                              </p>
                              <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                                {portal.subtitle}
                              </p>
                            </div>
                          </div>
                          <ChevronLeft className="nmu-portal-chevron w-4 h-4 text-[#94A3B8] shrink-0 transition-colors" />
                        </Link>
                      );
                    })}
                  </div>

                  <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-[#E6EAF1] flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>للدعم الفني والاستفسارات: info@nmu.edu.eg</span>
                    <Link href="/login" className="text-[#931A23] font-bold hover:underline">
                      تسجيل الدخول
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      }
    >
      {/* 2. Live Executive KPI Strip + Directory (Design 01) */}
      <section className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="relative overflow-hidden bg-white border border-[#E6EAF1] rounded-[14px] p-4 shadow-[0_2px_10px_rgba(11,25,44,0.04)] flex items-start justify-between">
            <span className="w-[3.5px] h-9 rounded-full bg-[#931A23] absolute right-0 top-4" />
            <div className="pr-1.5">
              <p className="text-[12px] font-semibold text-[#64748B]">الموظفون النشطون بالجامعة</p>
              <p className="text-[26px] font-extrabold text-[#931A23] mt-1">{stats.employeeCount}</p>
              <p className="text-[11px] text-[#64748B] mt-1">
                {stats.pendingPermissions} إذن حضور/انصراف قيد الاعتماد
              </p>
            </div>
            <div className="w-10 h-10 rounded-[11px] bg-[#931A23]/10 text-[#931A23] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="relative overflow-hidden bg-white border border-[#E6EAF1] rounded-[14px] p-4 shadow-[0_2px_10px_rgba(11,25,44,0.04)] flex items-start justify-between">
            <span className="w-[3.5px] h-9 rounded-full bg-[#0B192C] absolute right-0 top-4" />
            <div className="pr-1.5">
              <p className="text-[12px] font-semibold text-[#64748B]">صافي مرتبات الشهر</p>
              <p className="text-[22px] font-extrabold text-[#0B192C] mt-2">
                {formatEGP(stats.totalMonthlyNetPay)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">شامل التأمينات وضريبة كسب العمل والجزاءات</p>
            </div>
            <div className="w-10 h-10 rounded-[11px] bg-[#0B192C]/10 text-[#0B192C] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          <div className="relative overflow-hidden bg-white border border-[#E6EAF1] rounded-[14px] p-4 shadow-[0_2px_10px_rgba(11,25,44,0.04)] flex items-start justify-between">
            <span className="w-[3.5px] h-9 rounded-full bg-[#1F7A4D] absolute right-0 top-4" />
            <div className="pr-1.5">
              <p className="text-[12px] font-semibold text-[#64748B]">قيمة المخزون الحالية ({stats.warehouseCount} مخزن)</p>
              <p className="text-[22px] font-extrabold text-[#1F7A4D] mt-2">
                {formatEGP(stats.totalStockValue)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">{stats.itemCount} صنف معرّف (مستهلك / مستديم)</p>
            </div>
            <div className="w-10 h-10 rounded-[11px] bg-[#1F7A4D]/10 text-[#1F7A4D] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
          </div>

          <div className="relative overflow-hidden bg-white border border-[#E6EAF1] rounded-[14px] p-4 shadow-[0_2px_10px_rgba(11,25,44,0.04)] flex items-start justify-between">
            <span className="w-[3.5px] h-9 rounded-full bg-[#008B9B] absolute right-0 top-4" />
            <div className="pr-1.5">
              <p className="text-[12px] font-semibold text-[#64748B]">إجمالي الإيرادات (GL)</p>
              <p className="text-[22px] font-extrabold text-[#008B9B] mt-2">
                {formatEGP(stats.totalRevenue)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">
                {stats.accountCount} حساب • {stats.costCenterCount} مركز تكلفة
              </p>
            </div>
            <div className="w-10 h-10 rounded-[11px] bg-[#008B9B]/10 text-[#008B9B] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
          </div>

          <div className="relative overflow-hidden bg-white border border-[#E6EAF1] rounded-[14px] p-4 shadow-[0_2px_10px_rgba(11,25,44,0.04)] flex items-start justify-between">
            <span className="w-[3.5px] h-9 rounded-full bg-[#B45309] absolute right-0 top-4" />
            <div className="pr-1.5">
              <p className="text-[12px] font-semibold text-[#64748B]">مستقطعات نموذج 41</p>
              <p className="text-[22px] font-extrabold text-[#B45309] mt-2">
                {formatEGP(stats.totalForm41Withheld)}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">خصم وتحصيل تحت حساب الضريبة</p>
            </div>
            <div className="w-10 h-10 rounded-[11px] bg-[#B45309]/10 text-[#B45309] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
          </div>

          <div className="relative overflow-hidden bg-white border border-[#E6EAF1] rounded-[14px] p-4 shadow-[0_2px_10px_rgba(11,25,44,0.04)] flex items-start justify-between">
            <span className="w-[3.5px] h-9 rounded-full bg-[#1F7A4D] absolute right-0 top-4" />
            <div className="pr-1.5">
              <p className="text-[12px] font-semibold text-[#64748B]">الفواتير الإلكترونية (EG Compliance)</p>
              <p className="text-[26px] font-extrabold text-[#1F7A4D] mt-1">
                {stats.validEtaInvoices} / {stats.totalSalesInvoices}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">منظومة الضرائب المصرية ETA</p>
            </div>
            <div className="w-10 h-10 rounded-[11px] bg-[#1F7A4D]/10 text-[#1F7A4D] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* 3. Exact 12-Section / 26-Workspace Directory matching erp.nmu.edu.eg */}
        <div className="nmu-card mt-8 overflow-hidden">
          <div className="px-6 py-5 border-b border-[#E8ECF2] flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold text-[#931A23]">
                تقسيمة الأقسام المطابقة 100% لنظام الجامعة (erp.nmu.edu.eg)
              </span>
              <h2 className="text-[19px] font-extrabold text-[#0F2239] mt-1">
                دليل الأقسام الرئيسية والفرعية (12 قسمًا رئيسيًا • 26 مساحة عمل)
              </h2>
            </div>
            <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#1F7A4D] bg-[#ECFDF5] border border-[#1F7A4D]/30 px-3 py-1.5 rounded-[6px]">
              <ShieldCheck className="w-4 h-4" />
              <span>مطابق لهيكل Intlaq ERP</span>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {NMU_WORKSPACES.map((group, idx) => {
              const Icon = ICON_MAP[group.iconName];
              return (
                <div
                  key={group.id}
                  className="rounded-[12px] border border-[#E6EAF1] bg-white hover:border-[#931A23]/40 hover:shadow-[0_4px_14px_rgba(11,25,44,0.05)] transition-all flex flex-col overflow-hidden"
                >
                  <Link
                    href={group.href}
                    className="p-4 flex items-center justify-between gap-3 bg-[#F8FAFC] border-b border-[#E8ECF2] hover:bg-[#FFF5F6] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${group.accent}15`, color: group.accent }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14px] font-extrabold text-[#0F2239] truncate">
                          {group.label}
                        </p>
                        <p className="text-[11px] text-[#6B7787]">{group.labelEn}</p>
                      </div>
                    </div>
                    <span className="text-[12px] font-mono font-extrabold text-[#931A23]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                  </Link>

                  <div className="p-3.5 flex-1">
                    {group.children && group.children.length > 0 ? (
                      <div className="space-y-1.5">
                        {group.children.map((ch) => (
                          <Link
                            key={ch.id}
                            href={ch.href}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[6px] text-[12px] text-[#3E4A59] hover:bg-[#F7F8FA] hover:text-[#931A23] font-semibold transition-colors"
                          >
                            <span className="truncate">• {ch.label}</span>
                            {ch.custom ? (
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#FFF5F6] text-[#931A23] border border-[#931A23]/25">
                                مخصص
                              </span>
                            ) : (
                              <ChevronLeft className="w-3.5 h-3.5 text-[#9AA5B4] shrink-0" />
                            )}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[12px] text-[#6B7787] py-1">
                        <span>قسم مستقل جاهز للتشغيل المباشر</span>
                        <Link
                          href={group.href}
                          className="text-[#931A23] font-bold hover:underline inline-flex items-center gap-1"
                        >
                          <span>فتح القسم</span>
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-6 py-4 bg-[#F7F8FA] border-t border-[#E8ECF2] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[12px] text-[#6B7787]">
              <Clock className="w-4 h-4 text-[#0F2239]" />
              <span>القائمة الجانبية الكاملة بجميع الـ 26 قسمًا متاحة داخل كل صفحة للتنقل الفوري</span>
            </div>
            <Link href="/login" className="nmu-btn-secondary">
              <span>إدارة الحسابات والصلاحيات</span>
            </Link>
          </div>
        </div>
      </section>
    </NmuShell>
  );
}
