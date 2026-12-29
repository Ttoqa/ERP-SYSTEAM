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
  History,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { NmuShell } from "@/components/NmuShell";
import { NMU_WORKSPACES, type WorkspaceGroup } from "@/lib/workspaces";
import { formatEGP } from "@/lib/format";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_MODULE_MAP,
  DOCTYPE_AR_LABELS,
  classifyDocTypeModule,
  getAuditRecordHref,
} from "@/lib/auditMeta";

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
  let recentLogs: Array<{
    id: string;
    docType: string;
    docId: string;
    docCode: string | null;
    action: string;
    actorName: string;
    details: string | null;
    createdAt: Date;
  }> = [];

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
      latestAudits,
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
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
    ]);
    recentLogs = latestAudits;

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
        /* 1. Full-Bleed NMU Campus Hero matching 192.168.1.20 */
        <section
          className="relative overflow-hidden"
          style={{
            backgroundImage: `linear-gradient(90deg, rgba(11, 27, 46, 0.92) 0%, rgba(15, 34, 57, 0.76) 52%, rgba(11, 25, 43, 0.84) 100%), url('/images/nmu-campus-hero.jpg')`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="max-w-[1360px] mx-auto px-6 py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 text-right">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-[#931A23] text-white text-[11px] font-bold tracking-[0.2px]">
                الخدمات الإلكترونية والإدارية • NMU ERP
              </span>

              <h1 className="text-[28px] sm:text-[34px] font-extrabold text-white leading-[1.35] mt-4">
                منظومة تخطيط موارد
                <br />
                جامعة المنصورة الجديدة
              </h1>

              <p className="text-[14.5px] font-medium text-[#DCE4EF] mt-3">
                جامعة المنصورة الجديدة — New Mansoura University
              </p>

              <p className="text-[13px] text-[#D2DCE8] mt-3 leading-relaxed max-w-xl">
                بنفس تقسيمة الأقسام الـ 26 في نظام الجامعة (المحاسبة، EG Compliance، المشتريات، المخازن،
                الأصول، الموارد البشرية، دفع الرواتب، الجودة، الدعم، المستخدمين، الأدوات، وبناء البرمجيات)
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-6">
                <Link href="/hr?ws=shift-attendance" className="nmu-btn-primary">
                  <span>الحضور والانصراف والموارد البشرية</span>
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                <Link
                  href="/accounting?ws=accounting"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] border border-white/30 bg-white/10 text-white text-[12.5px] font-semibold hover:bg-white/20 transition-colors"
                >
                  <Landmark className="w-4 h-4" />
                  <span>المحاسبة والضرائب</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="bg-white rounded-[10px] border border-[#E8ECF2] shadow-hero-portal overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E8ECF2] flex items-center justify-between">
                  <h2 className="text-[16px] font-extrabold text-[#0F2239]">بوابات الدخول</h2>
                  <span className="text-[11px] font-bold text-[#931A23] bg-[#FFF5F6] px-2.5 py-0.5 rounded-[5px] border border-[#931A23]/25">
                    26 قسمًا مطابقًا
                  </span>
                </div>

                <div className="divide-y divide-[#E8ECF2]">
                  {portals.map((portal) => {
                    const Icon = portal.icon;
                    return (
                      <Link
                        key={portal.href}
                        href={portal.href}
                        style={{ ["--row-accent" as string]: portal.accent }}
                        className="nmu-portal-row flex items-center justify-between gap-3.5 px-5 py-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className="nmu-portal-icon w-[42px] h-[42px] rounded-[8px] bg-[#F3F5F8] flex items-center justify-center shrink-0 transition-colors"
                            style={{ color: portal.accent }}
                          >
                            <Icon className="w-[21px] h-[21px]" strokeWidth={1.9} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-bold text-[#0F2239] truncate">
                              {portal.title}
                            </p>
                            <p className="text-[11.5px] text-[#6B7787] truncate mt-0.5">
                              {portal.subtitle}
                            </p>
                          </div>
                        </div>
                        <ChevronLeft className="nmu-portal-chevron w-4 h-4 text-[#9AA5B4] shrink-0 transition-colors" />
                      </Link>
                    );
                  })}
                </div>

                <div className="px-5 py-3 bg-[#F7F8FA] border-t border-[#E8ECF2] flex items-center justify-between text-[11px] text-[#6B7787]">
                  <span>للدعم الفني والاستفسارات: info@nmu.edu.eg</span>
                  <Link href="/login" className="text-[#931A23] font-bold hover:underline">
                    تسجيل الدخول
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      }
    >
      {/* 2. Live Executive KPI Strip + Directory (alongside the right-hand Side Index!) */}
      <section className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between">
            <div>
              <p className="text-[12px] font-semibold text-[#6B7787]">الموظفون النشطون بالجامعة</p>
              <p className="text-[26px] font-extrabold text-[#931A23] mt-1">{stats.employeeCount}</p>
              <p className="text-[11px] text-[#6B7787] mt-1">
                {stats.pendingPermissions} إذن حضور/انصراف قيد الاعتماد
              </p>
            </div>
            <div className="w-10 h-10 rounded-[8px] bg-[#931A23]/10 text-[#931A23] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between">
            <div>
              <p className="text-[12px] font-semibold text-[#6B7787]">صافي مرتبات الشهر</p>
              <p className="text-[22px] font-extrabold text-[#0F2239] mt-2">
                {formatEGP(stats.totalMonthlyNetPay)}
              </p>
              <p className="text-[11px] text-[#6B7787] mt-1">شامل التأمينات وضريبة كسب العمل والجزاءات</p>
            </div>
            <div className="w-10 h-10 rounded-[8px] bg-[#0F2239]/10 text-[#0F2239] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between">
            <div>
              <p className="text-[12px] font-semibold text-[#6B7787]">قيمة المخزون الحالية ({stats.warehouseCount} مخزن)</p>
              <p className="text-[22px] font-extrabold text-[#1F7A4D] mt-2">
                {formatEGP(stats.totalStockValue)}
              </p>
              <p className="text-[11px] text-[#6B7787] mt-1">{stats.itemCount} صنف معرّف (مستهلك / مستديم)</p>
            </div>
            <div className="w-10 h-10 rounded-[8px] bg-[#1F7A4D]/10 text-[#1F7A4D] flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between">
            <div>
              <p className="text-[12px] font-semibold text-[#6B7787]">إجمالي الإيرادات (GL)</p>
              <p className="text-[22px] font-extrabold text-[#008B9B] mt-2">
                {formatEGP(stats.totalRevenue)}
              </p>
              <p className="text-[11px] text-[#6B7787] mt-1">
                {stats.accountCount} حساب • {stats.costCenterCount} مركز تكلفة
              </p>
            </div>
            <div className="w-10 h-10 rounded-[8px] bg-[#008B9B]/10 text-[#008B9B] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between">
            <div>
              <p className="text-[12px] font-semibold text-[#6B7787]">مستقطعات نموذج 41</p>
              <p className="text-[22px] font-extrabold text-[#B45309] mt-2">
                {formatEGP(stats.totalForm41Withheld)}
              </p>
              <p className="text-[11px] text-[#6B7787] mt-1">خصم وتحصيل تحت حساب الضريبة</p>
            </div>
            <div className="w-10 h-10 rounded-[8px] bg-[#B45309]/10 text-[#B45309] flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white border border-[#E8ECF2] rounded-[8px] p-4 flex items-start justify-between">
            <div>
              <p className="text-[12px] font-semibold text-[#6B7787]">الفواتير الإلكترونية (EG Compliance)</p>
              <p className="text-[26px] font-extrabold text-[#1F7A4D] mt-1">
                {stats.validEtaInvoices} / {stats.totalSalesInvoices}
              </p>
              <p className="text-[11px] text-[#6B7787] mt-1">منظومة الضرائب المصرية ETA</p>
            </div>
            <div className="w-10 h-10 rounded-[8px] bg-[#1F7A4D]/10 text-[#1F7A4D] flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* 3. Live Recent Audit Logs across ALL Modules */}
        <div className="nmu-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E8ECF2] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[8px] bg-[#931A23]/10 text-[#931A23] flex items-center justify-center">
                <History className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-[16px] font-extrabold text-[#0F2239]">
                  آخر التعديلات والنشاط في مختلف الأقسام (Audit Logs)
                </h2>
                <p className="text-[11.5px] text-[#6B7787]">
                  تتبع فوري للتعديلات في الموارد البشرية، الرواتب، المحاسبة، المشتريات، المخازن، الأصول، والمستخدمين
                </p>
              </div>
            </div>
            <Link href="/audit-logs" className="nmu-btn-primary py-1.5 px-3.5 text-[12px]">
              <History className="w-3.5 h-3.5" />
              <span>عرض كل السجلات (Logs)</span>
            </Link>
          </div>

          {recentLogs.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[#6B7787]">
              لا توجد سجلات نشاط مسجلة بعد — ستظهر هنا كل عمليات الإنشاء والتعديل والاعتماد تلقائياً.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                    <th className="text-right py-2.5 px-4 font-bold">الوقت</th>
                    <th className="text-right py-2.5 px-4 font-bold">القسم</th>
                    <th className="text-right py-2.5 px-4 font-bold">المستند</th>
                    <th className="text-right py-2.5 px-4 font-bold">العملية</th>
                    <th className="text-right py-2.5 px-4 font-bold">المستخدم</th>
                    <th className="text-right py-2.5 px-4 font-bold">التفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECF2]">
                  {recentLogs.map((log) => {
                    const mod = classifyDocTypeModule(log.docType);
                    const modInfo = AUDIT_MODULE_MAP[mod];
                    const href = getAuditRecordHref(log.docType, log.docId);
                    return (
                      <tr key={log.id} className="hover:bg-[#FAFBFD] align-top">
                        <td className="py-2 px-4 whitespace-nowrap font-mono text-[11px] text-[#6B7787]">
                          {new Date(log.createdAt).toLocaleString("ar-EG", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-2 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[11px] font-bold border ${modInfo.bgClass} ${modInfo.textClass} ${modInfo.borderClass}`}
                          >
                            {modInfo.labelAr}
                          </span>
                        </td>
                        <td className="py-2 px-4 whitespace-nowrap">
                          <span className="font-bold text-[#0F2239]">
                            {DOCTYPE_AR_LABELS[log.docType] || log.docType}
                          </span>
                          {log.docCode && (
                            <div className="font-mono text-[11px] text-[#931A23]">
                              {href ? (
                                <Link href={href} className="hover:underline">
                                  {log.docCode}
                                </Link>
                              ) : (
                                log.docCode
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-4 whitespace-nowrap font-semibold text-[#0F2239]">
                          {AUDIT_ACTION_LABELS[log.action] || log.action}
                        </td>
                        <td className="py-2 px-4 whitespace-nowrap font-bold text-[#334155]">
                          {log.actorName}
                        </td>
                        <td className="py-2 px-4 text-[#556171] max-w-[340px]">
                          <p className="whitespace-pre-line line-clamp-2 text-[11.5px]">
                            {log.details || "—"}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 4. Exact 12-Section / 26-Workspace Directory matching erp.nmu.edu.eg */}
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
                  className="rounded-[8px] border border-[#E8ECF2] bg-white hover:border-[#931A23]/40 transition-colors flex flex-col overflow-hidden"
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
