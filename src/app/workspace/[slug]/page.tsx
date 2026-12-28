"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Award,
  Headphones,
  UserCog,
  Wrench,
  Layers,
  Plus,
  Save,
  ShieldCheck,
  Database,
  CheckCircle2,
} from "lucide-react";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import { KpiCard, SectionHeader, StatusBadge, FieldLabel, InlineTabPanel, Toast } from "@/components/UiPrimitives";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import { NMU_WORKSPACES } from "@/lib/workspaces";
import { WorkspaceDirectorySection } from "@/components/WorkspaceDirectorySection";

type AdminSlug = "quality" | "support" | "users" | "tools" | "build";

const SLUG_META: Record<AdminSlug, { title: string; breadcrumb: string; subtitle: string; badge: string }> = {
  quality: {
    title: "جودة (Quality Management)",
    breadcrumb: "جودة",
    subtitle: "أهداف الجودة، إجراءات الجودة، مراجعات الجودة، وفحوصات مطابقة الأصناف والمعامل",
    badge: "Quality",
  },
  support: {
    title: "الدعم (Support)",
    breadcrumb: "الدعم",
    subtitle: "تذاكر الدعم الفني والإداري، اتفاقيات مستوى الخدمة (SLA)، ومتابعة الأعطال والطلبات",
    badge: "Support",
  },
  users: {
    title: "المستخدمين (Users & Permissions)",
    breadcrumb: "المستخدمين",
    subtitle: "إدارة حسابات المستخدمين، الأدوار والصلاحيات (RBAC)، وتفعيل أو إيقاف الحسابات",
    badge: "Users",
  },
  tools: {
    title: "أدوات وإعدادات النظام (Tools)",
    breadcrumb: "أدوات",
    subtitle: "إعدادات جامعة المنصورة الجديدة، إعدادات أذونات الحضور، إعدادات الجزاءات، وبيانات ETA",
    badge: "Tools",
  },
  build: {
    title: "بناء برمجيات (Build & System Architecture)",
    breadcrumb: "بناء برمجيات",
    subtitle: "سجل التطبيقات والـ 26 مساحة عمل، هيكلة قاعدة البيانات، وإحصائيات الجداول الحية",
    badge: "Build",
  },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function AdminWorkspacePage() {
  const params = useParams();
  const rawSlug = String(params?.slug || "users");
  const slug: AdminSlug = (rawSlug in SLUG_META ? rawSlug : "users") as AdminSlug;
  const meta = SLUG_META[slug];

  const [sysData, setSysData] = useState<any>(null);
  const [userModal, setUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ fullName: "", email: "", password: "", role: "EMPLOYEE" });
  const [settingsForm, setSettingsForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  // Interactive operational lists for Quality & Support
  const [qualityItems, setQualityItems] = useState<Array<{ id: string; title: string; type: string; status: string }>>([]);
  const [qTitle, setQTitle] = useState("");
  const [qType, setQType] = useState("إجراء جودة");

  const [tickets, setTickets] = useState<Array<{ id: string; subject: string; priority: string; status: string; date: string }>>([]);
  const [tSubject, setTSubject] = useState("");
  const [tPriority, setTPriority] = useState("متوسطة");

  const notify = (msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  };

  const loadSystem = useCallback(async () => {
    const res = await fetch("/api/system");
    if (res.ok) {
      const json = await res.json();
      setSysData(json);
      if (json.settings) setSettingsForm(json.settings);
    }
  }, []);

  useEffect(() => {
    loadSystem();
  }, [loadSystem]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/system", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_USER", ...userForm }),
    });
    const out = await res.json();
    setSaving(false);
    if (!res.ok) return notify(out.error || "تعذر إنشاء المستخدم", "danger");
    setUserModal(false);
    setUserForm({ fullName: "", email: "", password: "", role: "EMPLOYEE" });
    notify(`تم إنشاء المستخدم ${out.user.email}`);
    loadSystem();
  }

  async function handleToggleUser(id: string, isActive: boolean) {
    const res = await fetch("/api/system", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TOGGLE_USER", id, isActive }),
    });
    if (!res.ok) return notify("تعذر تحديث حالة الحساب", "danger");
    notify(isActive ? "تم تفعيل الحساب" : "تم إيقاف الحساب");
    loadSystem();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/system", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "UPDATE_SETTINGS", ...settingsForm }),
    });
    setSaving(false);
    if (!res.ok) return notify("تعذر حفظ الإعدادات", "danger");
    notify("تم حفظ إعدادات النظام بنجاح");
    loadSystem();
  }

  return (
    <NmuShell
      showSidebar
      activeWorkspaceId={slug}
      banner={
        <PageBanner
          breadcrumb={meta.breadcrumb}
          title={meta.title}
          subtitle={meta.subtitle}
          badge={meta.badge}
          actions={
            slug === "users" ? (
              <button type="button" onClick={() => setUserModal(true)} className="nmu-btn-primary">
                <Plus className="w-4 h-4" /><span>إضافة مستخدم جديد</span>
              </button>
            ) : undefined
          }
        />
      }
    >
      <div className="space-y-6">
        <InlineTabPanel open={userModal} onClose={() => setUserModal(false)} title="إضافة مستخدم جديد للنظام">
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <FieldLabel label="الاسم الكامل" required><input value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} className="nmu-input" required /></FieldLabel>
              <FieldLabel label="البريد الجامعي" required><input type="email" dir="ltr" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className="nmu-input text-left" required /></FieldLabel>
              <FieldLabel label="كلمة المرور" required><input type="password" dir="ltr" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className="nmu-input text-left" required /></FieldLabel>
              <FieldLabel label="الصلاحية (Role)">
                <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} className="nmu-input">
                  {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </FieldLabel>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setUserModal(false)} className="nmu-btn-secondary">إلغاء</button>
              <button type="submit" disabled={saving} className="nmu-btn-primary"><ShieldCheck className="w-4 h-4" /><span>إنشاء الحساب</span></button>
            </div>
          </form>
        </InlineTabPanel>
        {/* 1. جودة (Quality) */}
        {slug === "quality" && (
          <div className="nmu-card p-5">
            <SectionHeader title="إدارة الجودة والمطابقة (Quality Goals, Procedures & Reviews)" icon={Award} />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!qTitle.trim()) return;
                setQualityItems((prev) => [{ id: `QM-${prev.length + 1}`, title: qTitle.trim(), type: qType, status: "نشط" }, ...prev]);
                setQTitle("");
                notify("تم إضافة سجل الجودة");
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]"
            >
              <input value={qTitle} onChange={(e) => setQTitle(e.target.value)} placeholder="اسم الهدف / الإجراء / الفحص..." className="nmu-input" required />
              <select value={qType} onChange={(e) => setQType(e.target.value)} className="nmu-input">
                <option value="إجراء جودة">إجراء جودة (Quality Procedure)</option>
                <option value="هدف جودة">هدف جودة (Quality Goal)</option>
                <option value="مراجعة داخلية">مراجعة جودة (Quality Review)</option>
                <option value="فحص أصناف">فحص جودة مخزني (Inspection)</option>
              </select>
              <button type="submit" className="nmu-btn-primary"><Plus className="w-4 h-4" /><span>إضافة سجل جودة</span></button>
            </form>
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                  <th className="text-right py-2.5 px-4 font-bold">المرجع</th>
                  <th className="text-right py-2.5 px-4 font-bold">البيان</th>
                  <th className="text-right py-2.5 px-4 font-bold">التصنيف</th>
                  <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {qualityItems.length === 0 ? (
                  <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد سجلات جودة مضافة بعد.</td></tr>
                ) : (
                  qualityItems.map((q) => (
                    <tr key={q.id}>
                      <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{q.id}</td>
                      <td className="py-2.5 px-4 font-bold">{q.title}</td>
                      <td className="py-2.5 px-4">{q.type}</td>
                      <td className="py-2.5 px-4"><StatusBadge tone="success">{q.status}</StatusBadge></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. الدعم (Support) */}
        {slug === "support" && (
          <div className="nmu-card p-5">
            <SectionHeader title="تذاكر الدعم الفني والإداري (Issues & Service Level Agreements)" icon={Headphones} />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tSubject.trim()) return;
                setTickets((prev) => [{ id: `ISS-${prev.length + 1}`, subject: tSubject.trim(), priority: tPriority, status: "مفتوحة", date: new Date().toISOString().slice(0, 10) }, ...prev]);
                setTSubject("");
                notify("تم فتح تذكرة الدعم بنجاح");
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2]"
            >
              <input value={tSubject} onChange={(e) => setTSubject(e.target.value)} placeholder="عنوان المشكلة أو طلب الدعم..." className="nmu-input" required />
              <select value={tPriority} onChange={(e) => setTPriority(e.target.value)} className="nmu-input">
                <option value="عاجلة">أولوية عاجلة</option>
                <option value="متوسطة">أولوية متوسطة</option>
                <option value="عادية">أولوية عادية</option>
              </select>
              <button type="submit" className="nmu-btn-primary"><Plus className="w-4 h-4" /><span>فتح تذكرة دعم</span></button>
            </form>
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E8ECF2]">
                  <th className="text-right py-2.5 px-4 font-bold">رقم التذكرة</th>
                  <th className="text-right py-2.5 px-4 font-bold">الموضوع</th>
                  <th className="text-right py-2.5 px-4 font-bold">الأولوية</th>
                  <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {tickets.length === 0 ? (
                  <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد تذاكر دعم مفتوحة حالياً.</td></tr>
                ) : (
                  tickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{t.id}</td>
                      <td className="py-2.5 px-4 font-bold">{t.subject}</td>
                      <td className="py-2.5 px-4"><StatusBadge tone={t.priority === "عاجلة" ? "danger" : "warning"}>{t.priority}</StatusBadge></td>
                      <td className="py-2.5 px-4"><StatusBadge tone="info">{t.status}</StatusBadge></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 3. المستخدمين (Users) */}
        {slug === "users" && (
          <div className="nmu-card p-5">
            <SectionHeader title="حسابات المستخدمين والأدوار (Users & RBAC)" icon={UserCog} />
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                    <th className="text-right py-2.5 px-4 font-bold">الاسم</th>
                    <th className="text-right py-2.5 px-4 font-bold">البريد الجامعي</th>
                    <th className="text-right py-2.5 px-4 font-bold">الدور / الصلاحية</th>
                    <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                    <th className="text-right py-2.5 px-4 font-bold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECF2]">
                  {(sysData?.users || []).map((u: any) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4 font-bold text-[#0F2239]">{u.fullName}</td>
                      <td className="py-2.5 px-4 font-mono" dir="ltr">{u.email}</td>
                      <td className="py-2.5 px-4"><StatusBadge tone="info">{ROLE_LABELS[u.role as UserRole] || u.role}</StatusBadge></td>
                      <td className="py-2.5 px-4"><StatusBadge tone={u.isActive ? "success" : "danger"}>{u.isActive ? "نشط" : "موقوف"}</StatusBadge></td>
                      <td className="py-2.5 px-4">
                        <button type="button" onClick={() => handleToggleUser(u.id, !u.isActive)} className="nmu-btn-secondary py-1 px-2.5 text-[11px]">
                          {u.isActive ? "إيقاف" : "تفعيل"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. أدوات (Tools & System Settings) */}
        {slug === "tools" && settingsForm && (
          <div className="nmu-card p-5">
            <SectionHeader title="إعدادات الجامعة والأذونات والجزاءات والضرائب (Company & Policy Settings)" icon={Wrench} />
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FieldLabel label="اسم الجهة / الجامعة">
                  <input value={settingsForm.companyName || ""} onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })} className="nmu-input" />
                </FieldLabel>
                <FieldLabel label="الرقم الضريبي (ETA Tax ID)">
                  <input value={settingsForm.etaTaxId || ""} onChange={(e) => setSettingsForm({ ...settingsForm, etaTaxId: e.target.value })} className="nmu-input font-mono" />
                </FieldLabel>
                <FieldLabel label="الحد الشهري لأذونات الموظف">
                  <input type="number" value={settingsForm.maxPermissionsPerMonth ?? 2} onChange={(e) => setSettingsForm({ ...settingsForm, maxPermissionsPerMonth: e.target.value })} className="nmu-input" />
                </FieldLabel>
                <FieldLabel label="المعتمد الثاني للأذونات">
                  <input value={settingsForm.permissionSecondApprover || ""} onChange={(e) => setSettingsForm({ ...settingsForm, permissionSecondApprover: e.target.value })} className="nmu-input" />
                </FieldLabel>
                <FieldLabel label="الحد الأقصى لأيام الجزاءات شهرياً">
                  <input type="number" value={settingsForm.maxPenaltyDaysPerMonth ?? 5} onChange={(e) => setSettingsForm({ ...settingsForm, maxPenaltyDaysPerMonth: e.target.value })} className="nmu-input" />
                </FieldLabel>
                <FieldLabel label="الحد الأقصى لقيمة الجزاءات شهرياً (EGP)">
                  <input type="number" value={settingsForm.maxPenaltyAmountPerMonth ?? 5000} onChange={(e) => setSettingsForm({ ...settingsForm, maxPenaltyAmountPerMonth: e.target.value })} className="nmu-input" />
                </FieldLabel>
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="nmu-btn-primary">
                  <Save className="w-4 h-4" /><span>{saving ? "جاري الحفظ..." : "حفظ الإعدادات"}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* 5. بناء برمجيات (Build) */}
        {slug === "build" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <KpiCard label="مساحات العمل" value={26} accentColor="#931A23" icon={Layers} />
              <KpiCard label="المخازن" value={sysData?.schemaStats?.warehouses ?? 0} accentColor="#1F7A4D" icon={Database} />
              <KpiCard label="الحسابات" value={sysData?.schemaStats?.accounts ?? 0} accentColor="#0F2239" icon={Database} />
              <KpiCard label="مراكز التكلفة" value={sysData?.schemaStats?.costCenters ?? 0} accentColor="#008B9B" icon={Database} />
              <KpiCard label="الورديات" value={sysData?.schemaStats?.shifts ?? 0} accentColor="#B45309" icon={Database} />
            </div>

            <div className="nmu-card p-5">
              <SectionHeader title="هيكل الأقسام الـ 26 المطابق لـ Intlaq ERP" icon={Layers} />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[12px]">
                {NMU_WORKSPACES.map((g) => (
                  <div key={g.id} className="p-3 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC]">
                    <p className="font-extrabold text-[#0F2239] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1F7A4D]" />
                      <span>{g.label} ({g.labelEn})</span>
                    </p>
                    {g.children ? (
                      <p className="text-[11px] text-[#6B7787] mt-1">
                        الفروع: {g.children.map((c) => c.label).join(" • ")}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <WorkspaceDirectorySection
          workspaceId={slug}
          onNotify={(m, t) => notify(m, t || "success")}
          onAction={(item) => {
            if (slug === "users" && item.linkTo === "User") {
              setUserModal(true);
              return true;
            }
            return false;
          }}
        />
      </div>

      <Toast message={toast?.msg || null} tone={toast?.tone} onClose={() => setToast(null)} />
    </NmuShell>
  );
}
