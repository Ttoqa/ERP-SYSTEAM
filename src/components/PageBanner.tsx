import React from "react";
import Link from "next/link";

export function PageBanner({
  breadcrumb,
  title,
  subtitle,
  badge,
  actions,
}: {
  breadcrumb: string;
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 print:hidden">
      <section
        className="relative overflow-hidden rounded-[16px] border border-[#0B192C]/15 shadow-[0_8px_24px_rgba(11,25,44,0.12)]"
        style={{
          backgroundImage: `linear-gradient(125deg, rgba(11, 25, 44, 0.95) 0%, rgba(20, 43, 71, 0.89) 60%, rgba(122, 20, 28, 0.85) 130%), url('/images/nmu-campus-hero.jpg')`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="px-6 py-5 sm:py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold text-[#CBD5E1]">
              <Link href="/" className="hover:text-white transition-colors">
                الرئيسية
              </Link>
              <span className="text-[#64748B]">/</span>
              <span className="text-white">{breadcrumb}</span>
              {badge ? (
                <span className="mr-1 px-2.5 py-0.5 rounded-full bg-[#931A23] text-white text-[10.5px] font-extrabold border border-white/15 shadow-sm">
                  {badge}
                </span>
              ) : null}
            </div>
            <h1 className="text-[20px] sm:text-[23px] font-extrabold text-white mt-1.5 leading-snug">
              {title}
            </h1>
            {subtitle ? (
              <p className="text-[12.5px] text-[#D8E2EE] mt-1 max-w-2xl leading-relaxed">
                {subtitle}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
