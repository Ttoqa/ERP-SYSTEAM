"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LogIn, ShieldCheck } from "lucide-react";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";

const ROLE_PRESETS = [
  {
    key: "ADMIN",
    label: "الإدارة العليا (Admin)",
    email: "admin@nmu.edu.eg",
    target: "/",
  },
  {
    key: "HR",
    label: "الموارد البشرية (HR)",
    email: "hr@nmu.edu.eg",
    target: "/hr",
  },
  {
    key: "STOCK",
    label: "المخازن (Stock)",
    email: "stock@nmu.edu.eg",
    target: "/stock",
  },
  {
    key: "ACC",
    label: "الحسابات (Finance)",
    email: "accounts@nmu.edu.eg",
    target: "/accounting",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [selectedPreset, setSelectedPreset] = useState("ADMIN");
  const [email, setEmail] = useState("admin@nmu.edu.eg");
  const [password, setPassword] = useState("NMU@2026");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectRole(presetKey: string) {
    const found = ROLE_PRESETS.find((r) => r.key === presetKey);
    if (!found) return;
    setSelectedPreset(presetKey);
    setEmail(found.email);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "فشل تسجيل الدخول");
        setLoading(false);
        return;
      }
      const preset = ROLE_PRESETS.find((r) => r.email === email);
      router.push(preset?.target || "/");
      router.refresh();
    } catch {
      setError("تعذر الاتصال بالخادم");
      setLoading(false);
    }
  }

  return (
    <NmuShell>
      <PageBanner
        breadcrumb="تسجيل الدخول"
        title="تسجيل الدخول لمنظومة NMU ERP"
        subtitle="الدخول بصلاحيات الأدوار لإدارة الموارد البشرية والمخازن والحسابات"
      />

      <section className="max-w-[920px] mx-auto px-6 py-10">
        {/* Exact Split-Card Login matching 192.168.1.20 Screenshot 3 */}
        <div className="bg-white border border-[#E8ECF2] rounded-[10px] shadow-split-card overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Right Panel: Form */}
          <div className="md:col-span-7 p-7 sm:p-9 flex flex-col justify-center">
            <h2 className="text-[20px] font-extrabold text-[#0F2239]">بيانات الدخول الجامعية</h2>
            <p className="text-[12px] text-[#6B7787] mt-1">
              اختر القطاع الوظيفي أو أدخل بريدك الجامعي للدخول المباشر
            </p>

            {/* Segmented Role Switcher (#F2F4F8 track + #FFFFFF active pill) */}
            <div className="mt-5 p-1 bg-[#F2F4F8] rounded-[8px] grid grid-cols-2 sm:grid-cols-4 gap-1">
              {ROLE_PRESETS.map((r) => {
                const active = selectedPreset === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => selectRole(r.key)}
                    className={`py-2 px-2 rounded-[6px] text-[11px] font-bold transition-all ${
                      active
                        ? "bg-white text-[#0F2239] shadow-segmented-pill"
                        : "text-[#6B7787] hover:text-[#0F2239]"
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-[12px] font-semibold text-[#0F2239] mb-1.5">
                  البريد الجامعي
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="nmu-input text-left"
                  placeholder="name@nmu.edu.eg"
                  required
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#0F2239] mb-1.5">
                  كلمة المرور
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    autoComplete="current-password"
                    type={showPass ? "text" : "password"}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="nmu-input text-left !pl-11"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7787] hover:text-[#0F2239]"
                    aria-label="إظهار كلمة المرور"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error ? (
                <div className="p-3 rounded-[6px] bg-[#FEF2F2] border border-[#FCA5A5] text-[#931A23] text-[12px] font-semibold">
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="nmu-btn-primary w-full py-3 mt-2"
              >
                <LogIn className="w-4 h-4" />
                <span>{loading ? "جاري التحقق..." : "تسجيل الدخول"}</span>
              </button>
            </form>

            {/* Quick Read-Only Account Hint */}
            <div className="mt-6 p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#E8ECF2] text-[11.5px] text-[#3E4A59]">
              <div className="flex items-center gap-1.5 font-bold text-[#0F2239] mb-1.5">
                <ShieldCheck className="w-4 h-4 text-[#1F7A4D]" />
                <span>حسابات النظام الأساسية (كلمة المرور الافتراضية: NMU@2026)</span>
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("readonly@nmu.edu.eg");
                    setSelectedPreset("");
                  }}
                  className="px-2.5 py-1 rounded-[5px] bg-white border border-[#DCE2EB] hover:border-[#931A23] text-[11px] font-semibold"
                >
                  استعراض فقط: readonly@nmu.edu.eg
                </button>
              </div>
            </div>
          </div>

          {/* Left Panel: Campus Gate Image + Deep Navy Scrim + Circular NMU Emblem */}
          <div
            className="md:col-span-5 relative min-h-[280px] md:min-h-[440px] p-6 flex flex-col justify-between text-white"
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(15, 34, 57, 0.68) 0%, rgba(11, 24, 41, 0.92) 100%), url('/images/nmu-campus-gate.jpg')`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="flex justify-end">
              <img
                src="/images/nmu-emblem.svg"
                alt="شعار جامعة المنصورة الجديدة"
                className="w-16 h-16 drop-shadow"
              />
            </div>

            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-[4px] bg-[#931A23] text-[10.5px] font-bold mb-2">
                بوابة موحّدة • صلاحيات RBAC
              </span>
              <h3 className="text-[18px] font-extrabold leading-snug">جامعة المنصورة الجديدة</h3>
              <p className="text-[12.5px] text-[#D2DCE8] mt-1">
                نظام NMU ERP الموحّد للموظفين والمخازن والحسابات
              </p>
            </div>
          </div>
        </div>
      </section>
    </NmuShell>
  );
}
