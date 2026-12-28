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
    <section
      className="relative overflow-hidden print:hidden"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(15, 34, 57, 0.93) 0%, rgba(15, 34, 57, 0.86) 55%, rgba(11, 25, 43, 0.78) 100%), url('/images/nmu-campus-hero.jpg')`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="max-w-[1200px] mx-auto px-6 py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11.5px] font-semibold text-[#D2DCE8]">
            <Link href="/" className="hover:text-white transition-colors">
              الرئيسية
            </Link>
            <span className="text-[#8393AA]">/</span>
            <span className="text-white">{breadcrumb}</span>
            {badge ? (
              <span className="mr-2 px-2 py-0.5 rounded-[4px] bg-[#931A23] text-white text-[10.5px] font-bold">
                {badge}
              </span>
            ) : null}
          </div>
          <h1 className="text-[22px] sm:text-[24px] font-extrabold text-white mt-1.5 leading-snug">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-[13px] text-[#D2DCE8] mt-1 max-w-2xl">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex items-center gap-2 flex-wrap">{actions}</div> : null}
      </div>
    </section>
  );
}
