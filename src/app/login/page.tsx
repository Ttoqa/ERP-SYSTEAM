"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LogIn, ShieldCheck, UserCheck } from "lucide-react";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import { ROLE_LABELS, type UserRole } from "@/lib/format";

interface AccountOption {
  id: string;
  fullName: string;
  email: string;
  role: string;
  employeeId?: string | null;
}

export default function LoginPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("NMU@2026");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/accounts")
      .then((r) => (r.ok ? r.json() : { accounts: [] }))
      .then((data) => {
        const list: AccountOption[] = data.accounts || [];
        setAccounts(list);
        if (list.length > 0) {
          setEmail((prev) => prev || list[0].email);
        }
      })
      .catch(() => {});
  }, []);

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
      router.push("/");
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
        subtitle="الدخول بحسابات الموظفين المسجلين وصلاحياتهم داخل المنظومة"
      />

      <section className="max-w-[920px] mx-auto px-6 py-8">
        <div className="bg-white border border-[#E6EAF1] rounded-[16px] shadow-[0_12px_32px_rgba(11,25,44,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Right Panel: Form */}
          <div className="md:col-span-7 p-7 sm:p-9 flex flex-col justify-center">
            <h2 className="text-[20px] font-extrabold text-[#0B192C]">بيانات الدخول</h2>
            <p className="text-[12px] text-[#64748B] mt-1">
              اختاري حساب الموظف المسجل أو أدخلي البريد الإلكتروني / كود الموظف
            </p>

            {/* Dynamic Real Employee Accounts Switcher */}
            {accounts.length > 0 && (
              <div className="mt-5 p-1.5 bg-[#F4F6FA] border border-[#E6EAF1] rounded-[12px] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {accounts.map((acc) => {
                  const active = email.trim().toLowerCase() === acc.email.toLowerCase();
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setError(null);
                      }}
                      className={`p-2.5 rounded-[9px] text-right transition-all flex items-center gap-2 ${
                        active
                          ? "bg-white text-[#0B192C] shadow-sm border border-[#931A23]/35"
                          : "text-[#475569] hover:text-[#0B192C] hover:bg-white/70"
                      }`}
                    >
                      <UserCheck
                        className={`w-4 h-4 shrink-0 ${active ? "text-[#931A23]" : "text-[#6B7787]"}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-extrabold truncate">{acc.fullName}</p>
                        <p className="text-[10.5px] text-[#6B7787] truncate">
                          {ROLE_LABELS[acc.role as UserRole] || acc.role}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-[12px] font-semibold text-[#0F2239] mb-1.5">
                  البريد الإلكتروني أو كود الموظف
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="nmu-input text-left"
                  placeholder="esraa@nmu.edu.eg"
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

            <div className="mt-5 p-3 rounded-[8px] bg-[#F8FAFC] border border-[#E8ECF2] text-[11.5px] text-[#3E4A59] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1F7A4D] shrink-0" />
              <span>كلمة المرور الافتراضية لحسابات الموظفين المسجلين: <strong dir="ltr" className="font-mono text-[#0F2239]">NMU@2026</strong></span>
            </div>
          </div>

          {/* Left Panel: Campus Gate Image + Executive Navy Scrim + Circular NMU Emblem */}
          <div
            className="md:col-span-5 relative min-h-[280px] md:min-h-[440px] p-6 flex flex-col justify-between text-white"
            style={{
              backgroundImage: `linear-gradient(175deg, rgba(11, 25, 44, 0.72) 0%, rgba(11, 25, 44, 0.94) 100%), url('/images/nmu-campus-gate.jpg')`,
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
