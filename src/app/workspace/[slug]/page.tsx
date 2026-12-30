"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  UserCog,
  Wrench,
  Layers,
  Plus,
  Save,
  ShieldCheck,
  Database,
  CheckCircle2,
  Download,
} from "lucide-react";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import { KpiCard, SectionHeader, StatusBadge, FieldLabel, Toast } from "@/components/UiPrimitives";
import { ROLE_LABELS, type UserRole } from "@/lib/format";
import { NMU_WORKSPACES } from "@/lib/workspaces";
import { ErpWorkspaceView, type ErpOpenTab } from "@/components/ErpWorkspaceView";
import { ScopedTabLogs } from "@/components/ScopedTabLogs";
import { DocumentActivityPanel } from "@/components/DocumentActivityPanel";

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
    subtitle: "طلبات الصيانة، اتفاقيات مستوى الخدمة (SLA)، الضمانة، وتقارير سرعة الاستجابة",
    badge: "Support",
  },
  users: {
    title: "المستخدمين (Users & Permissions)",
    breadcrumb: "المستخدمين",
    subtitle: "إدارة حسابات المستخدمين، الأدوار والصلاحيات (RBAC)، وملف المستخدم",
    badge: "Users",
  },
  tools: {
    title: "أدوات (Tools)",
    breadcrumb: "أدوات",
    subtitle: "قائمة المهام، التقويم، الملاحظات، الملفات، البريد الإلكتروني، والتشغيل الآلي",
    badge: "Tools",
  },
  build: {
    title: "بناء برمجيات (Build)",
    breadcrumb: "بناء برمجيات",
    subtitle: "التقارير، مساحات العمل الـ 26، الوحدات البرمجية، وسجلات النظام",
    badge: "Build",
  },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function AdminWorkspacePage() {
  const params = useParams();
  const rawSlug = String(params?.slug || "users");
  const slug: AdminSlug = (rawSlug in SLUG_META ? rawSlug : "users") as AdminSlug;
  const meta = SLUG_META[slug];

  const [openTabs, setOpenTabs] = useState<ErpOpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [showCreateUser, setShowCreateUser] = useState(false);

  const [sysData, setSysData] = useState<any>(null);
  const [userForm, setUserForm] = useState({ fullName: "", email: "", password: "", role: "EMPLOYEE" });
  const [editingScopeUser, setEditingScopeUser] = useState<any>(null);
  const [scopeRole, setScopeRole] = useState("EMPLOYEE");
  const [scopeDepts, setScopeDepts] = useState<string[]>([]);
  const [scopeWarehouses, setScopeWarehouses] = useState<string[]>([]);
  const [settingsForm, setSettingsForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [exportingSql, setExportingSql] = useState(false);
  const [logRefreshKey, setLogRefreshKey] = useState(0);
  const [inspectedUser, setInspectedUser] = useState<any>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  useEffect(() => {
    setOpenTabs([]);
    setActiveTabId(null);
    setShowCreateUser(false);
    setInspectedUser(null);
  }, [slug]);

  const notify = useCallback((msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  }, []);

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

  const handleOpenTab = useCallback((tab: ErpOpenTab) => {
    setOpenTabs((prev) => (prev.some((t) => t.id === tab.id) ? prev : [...prev, tab]));
    setActiveTabId(tab.id);
    setShowCreateUser(false);
  }, []);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setOpenTabs((prev) => {
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          setActiveTabId(next.length > 0 ? next[next.length - 1].id : null);
        }
        return next;
      });
    },
    [activeTabId]
  );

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
    setShowCreateUser(false);
    setUserForm({ fullName: "", email: "", password: "", role: "EMPLOYEE" });
    notify(`تم إنشاء المستخدم ${out.user.email}`);
    setLogRefreshKey((k) => k + 1);
    loadSystem();
  }

  async function handleSaveUserScope(e: React.FormEvent) {
    e.preventDefault();
    if (!editingScopeUser) return;
    setSaving(true);
    const res = await fetch("/api/system", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_USER_RBAC",
        id: editingScopeUser.id,
        role: scopeRole,
        allowedDepartmentIds: scopeDepts,
        allowedWarehouseIds: scopeWarehouses,
      }),
    });
    setSaving(false);
    if (!res.ok) return notify("تعذر تحديث صلاحيات ونطاق المستخدم", "danger");
    setEditingScopeUser(null);
    notify("تم تحديث صلاحيات الدور ونطاق الكليات والمخازن بنجاح");
    setLogRefreshKey((k) => k + 1);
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
    setLogRefreshKey((k) => k + 1);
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
    setLogRefreshKey((k) => k + 1);
    loadSystem();
  }

  async function handleExportMysql(mode: "full" | "schema") {
    setExportingSql(true);
    try {
      const res = await fetch(`/api/system/export-mysql?mode=${mode}`);
      if (!res.ok) {
        const out = await res.json().catch(() => ({}));
        return notify(out.error || "تعذر تصدير ملف MySQL", "danger");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const today = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download =
        mode === "schema"
          ? `nmu_erp_mysql_schema_${today}.sql`
          : `nmu_erp_mysql_backup_${today}.sql`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(
        mode === "schema"
          ? "تم تحميل ملف هيكل جداول MySQL (.sql) بنجاح"
          : "تم تحميل النسخة الكاملة لقاعدة بيانات MySQL (.sql) — جاهزة للاستيراد على سيرفر الجامعة أو MySQL Workbench"
      );
      setLogRefreshKey((k) => k + 1);
    } finally {
      setExportingSql(false);
    }
  }

  function renderNativeTab(tab: ErpOpenTab) {
    // 1. المستخدم (Users & RBAC)
    if (tab.linkTo === "User") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="حسابات المستخدمين والصلاحيات (Users & RBAC)"
            icon={UserCog}
            actions={
              <button type="button" onClick={() => setShowCreateUser((v) => !v)} className="nmu-btn-primary py-1.5 text-[12px]">
                <Plus className="w-4 h-4" /><span>{showCreateUser ? "إغلاق النموذج" : "إضافة مستخدم جديد"}</span>
              </button>
            }
          />
          {showCreateUser && (
            <form onSubmit={handleCreateUser} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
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
              <div className="flex justify-end"><button type="submit" disabled={saving} className="nmu-btn-primary"><ShieldCheck className="w-4 h-4" /><span>إنشاء الحساب</span></button></div>
            </form>
          )}
          {editingScopeUser && (
            <form onSubmit={handleSaveUserScope} className="p-4 rounded-[8px] bg-[#FAFBFD] border border-[#0F2239]/25 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[13px] font-extrabold text-[#0F2239]">
                  تخصيص صلاحيات ونطاق الوصول (RBAC Scope): {editingScopeUser.fullName} ({editingScopeUser.email})
                </p>
                <button type="button" onClick={() => setEditingScopeUser(null)} className="text-[12px] text-[#6B7787]">إغلاق ✕</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FieldLabel label="الدور الوظيفي (Role)">
                  <select value={scopeRole} onChange={(e) => setScopeRole(e.target.value)} className="nmu-input">
                    {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </FieldLabel>
                <div className="space-y-1.5">
                  <p className="text-[12px] font-bold text-[#334155]">نطاق الإدارات والكليات (فارغ = الكل)</p>
                  <div className="max-h-36 overflow-y-auto border border-[#DCE2EB] rounded-[6px] p-2 bg-white space-y-1">
                    {(sysData?.departments || []).map((d: any) => (
                      <label key={d.id} className="flex items-center gap-2 text-[11.5px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scopeDepts.includes(d.id)}
                          onChange={(e) =>
                            setScopeDepts((prev) =>
                              e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)
                            )
                          }
                          className="accent-[#931A23]"
                        />
                        <span>{d.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[12px] font-bold text-[#334155]">نطاق المخازن المسموحة (فارغ = الكل)</p>
                  <div className="max-h-36 overflow-y-auto border border-[#DCE2EB] rounded-[6px] p-2 bg-white space-y-1">
                    {(sysData?.warehouses || []).map((w: any) => (
                      <label key={w.id} className="flex items-center gap-2 text-[11.5px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scopeWarehouses.includes(w.id)}
                          onChange={(e) =>
                            setScopeWarehouses((prev) =>
                              e.target.checked ? [...prev, w.id] : prev.filter((x) => x !== w.id)
                            )
                          }
                          className="accent-[#931A23]"
                        />
                        <span>{w.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingScopeUser(null)} className="nmu-btn-secondary py-1.5 text-[12px]">إلغاء</button>
                <button type="submit" disabled={saving} className="nmu-btn-primary py-1.5 text-[12px]"><Save className="w-3.5 h-3.5" /><span>حفظ الصلاحيات والنطاق</span></button>
              </div>
            </form>
          )}
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">الاسم</th>
                <th className="text-right py-2.5 px-4 font-bold">البريد الجامعي</th>
                <th className="text-right py-2.5 px-4 font-bold">الدور</th>
                <th className="text-right py-2.5 px-4 font-bold">نطاق الوصول (RBAC)</th>
                <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                <th className="text-right py-2.5 px-4 font-bold">تحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {(sysData?.users || []).map((u: any) => {
                const deptCnt = u.allowedDepartmentIds ? u.allowedDepartmentIds.split(",").filter(Boolean).length : 0;
                const whCnt = u.allowedWarehouseIds ? u.allowedWarehouseIds.split(",").filter(Boolean).length : 0;
                return (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 font-bold text-[#0F2239]">
                      <button
                        type="button"
                        onClick={() => setInspectedUser(inspectedUser?.id === u.id ? null : u)}
                        className="hover:text-[#931A23] hover:underline text-right"
                        title="عرض نشاط هذا المستخدم"
                      >
                        {u.fullName}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[12px]" dir="ltr">{u.email}</td>
                    <td className="py-2.5 px-4"><StatusBadge tone="info">{ROLE_LABELS[u.role as UserRole] || u.role}</StatusBadge></td>
                    <td className="py-2.5 px-4 text-[11.5px] text-[#556171]">
                      {deptCnt === 0 && whCnt === 0 ? "كل الكليات والمخازن" : `${deptCnt || "كل"} إدارات • ${whCnt || "كل"} مخازن`}
                    </td>
                    <td className="py-2.5 px-4"><StatusBadge tone={u.isActive ? "success" : "danger"}>{u.isActive ? "نشط" : "موقوف"}</StatusBadge></td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingScopeUser(u);
                            setScopeRole(u.role);
                            setScopeDepts(u.allowedDepartmentIds ? u.allowedDepartmentIds.split(",").filter(Boolean) : []);
                            setScopeWarehouses(u.allowedWarehouseIds ? u.allowedWarehouseIds.split(",").filter(Boolean) : []);
                          }}
                          className="nmu-btn-secondary py-1 px-2.5 text-[11px]"
                        >
                          نطاق الصلاحيات
                        </button>
                        <button type="button" onClick={() => handleToggleUser(u.id, !u.isActive)} className="nmu-btn-secondary py-1 px-2.5 text-[11px]">
                          {u.isActive ? "إيقاف" : "تفعيل"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {inspectedUser && (
            <div className="pt-4 border-t border-[#E8ECF2] space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[12.5px] font-extrabold text-[#0F2239]">
                  نشاط حساب المستخدم — {inspectedUser.fullName} ({inspectedUser.email})
                </span>
                <button type="button" onClick={() => setInspectedUser(null)} className="text-[12px] text-[#6B7787] hover:text-[#931A23]">إغلاق ✕</button>
              </div>
              <DocumentActivityPanel
                docType="User"
                docId={inspectedUser.id}
                docCode={inspectedUser.email}
                docTitle={inspectedUser.fullName}
                href="/workspace/users"
                refreshKey={logRefreshKey}
                onNotify={notify}
                onStatusChanged={loadSystem}
              />
            </div>
          )}
        </div>
      );
    }

    // 2. مساحات العمل والوحدات البرمجية (Build -> Workspace / Module Def)
    if (tab.linkTo === "Workspace" || tab.linkTo === "Module Def") {
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <KpiCard label="مساحات العمل" value={26} accentColor="#931A23" icon={Layers} />
            <KpiCard label="المخازن" value={sysData?.schemaStats?.warehouses ?? 0} accentColor="#1F7A4D" icon={Database} />
            <KpiCard label="الحسابات" value={sysData?.schemaStats?.accounts ?? 0} accentColor="#0F2239" icon={Database} />
            <KpiCard label="مراكز التكلفة" value={sysData?.schemaStats?.costCenters ?? 0} accentColor="#008B9B" icon={Database} />
            <KpiCard label="الورديات" value={sysData?.schemaStats?.shifts ?? 0} accentColor="#B45309" icon={Database} />
          </div>
          <div className="nmu-card p-5 space-y-3 bg-[#FAFBFD] border-[#0F2239]/20">
            <SectionHeader
              title="النسخ الاحتياطي ونقل قاعدة بيانات MySQL لسيرفر الجامعة (.sql)"
              subtitle="حمّلي ملف SQL قياسي يحتوي على كل الجداول الـ 56 والبيانات الحية لاستيراده في MySQL Workbench أو phpMyAdmin أو على سيرفركم المستقل بعيداً عن Railway"
              icon={Database}
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={exportingSql}
                onClick={() => handleExportMysql("full")}
                className="nmu-btn-primary py-2 text-[12.5px]"
              >
                <Download className="w-4 h-4" />
                <span>{exportingSql ? "جاري التصدير..." : "تحميل نسخة MySQL كاملة (.sql — الجداول + كل البيانات)"}</span>
              </button>
              <button
                type="button"
                disabled={exportingSql}
                onClick={() => handleExportMysql("schema")}
                className="nmu-btn-secondary py-2 text-[12px]"
              >
                <Database className="w-4 h-4 text-[#0F2239]" />
                <span>تحميل هيكل الجداول فقط (Schema .sql)</span>
              </button>
            </div>
            <p className="text-[11.5px] text-[#556171]">
              للنقل على سيرفر الجامعة: شغّلي <code className="px-1.5 py-0.5 rounded bg-white border border-[#DCE2EB] font-mono text-[11px]" dir="ltr">docker compose up -d --build</code> ثم استوردي الملف في phpMyAdmin (منفذ <span className="font-mono">8080</span>) أو MySQL Workbench.
            </p>
          </div>

          <div className="nmu-card p-5">
            <SectionHeader title="هيكل مساحات العمل الـ 26 المطابق لـ Intlaq ERP" icon={Layers} />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[12px]">
              {NMU_WORKSPACES.map((g) => (
                <div key={g.id} className="p-3 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC]">
                  <p className="font-extrabold text-[#0F2239] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1F7A4D]" />
                    <span>{g.label} ({g.labelEn})</span>
                  </p>
                  {g.children ? <p className="text-[11px] text-[#6B7787] mt-1">الفروع: {g.children.map((c) => c.label).join(" • ")}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 3. إعدادات النظام (Support Settings / System Settings)
    if (tab.linkTo.includes("Settings") && settingsForm) {
      return (
        <div className="space-y-4">
          <div className="nmu-card p-6">
            <SectionHeader title={`إعدادات الجامعة والنظام (${tab.label})`} icon={Wrench} />
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FieldLabel label="اسم الجهة بالعربية"><input value={settingsForm.companyName || ""} onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="رقم التسجيل الضريبي (ETA Tax ID)"><input value={settingsForm.etaTaxId || ""} onChange={(e) => setSettingsForm({ ...settingsForm, etaTaxId: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
                <FieldLabel label="الحد الشهري لأذونات الحضور والانصراف"><input type="number" value={settingsForm.maxPermissionsPerMonth ?? 2} onChange={(e) => setSettingsForm({ ...settingsForm, maxPermissionsPerMonth: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="المعتمد الثاني للأذونات"><input value={settingsForm.permissionSecondApprover || ""} onChange={(e) => setSettingsForm({ ...settingsForm, permissionSecondApprover: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="الحد الأقصى لأيام الجزاءات شهرياً"><input type="number" value={settingsForm.maxPenaltyDaysPerMonth ?? 5} onChange={(e) => setSettingsForm({ ...settingsForm, maxPenaltyDaysPerMonth: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="الحد الأقصى لقيمة الجزاءات شهرياً (EGP)"><input type="number" value={settingsForm.maxPenaltyAmountPerMonth ?? 5000} onChange={(e) => setSettingsForm({ ...settingsForm, maxPenaltyAmountPerMonth: e.target.value })} className="nmu-input" /></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={saving} className="nmu-btn-primary"><Save className="w-4 h-4" /><span>{saving ? "جاري الحفظ..." : "حفظ الإعدادات"}</span></button></div>
            </form>
          </div>
          <div className="nmu-card p-5 space-y-3 bg-[#FAFBFD] border-[#0F2239]/20">
            <SectionHeader
              title="تصدير قاعدة بيانات MySQL المستقلة (.sql)"
              subtitle="تحميل نسخة MySQL كاملة (56 جدول + كل البيانات الحية) لمراجعتها في MySQL Workbench / phpMyAdmin أو نقلها لسيرفر الجامعة المستقل"
              icon={Database}
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={exportingSql}
                onClick={() => handleExportMysql("full")}
                className="nmu-btn-primary py-2 text-[12.5px]"
              >
                <Download className="w-4 h-4" />
                <span>{exportingSql ? "جاري التصدير..." : "تحميل نسخة MySQL كاملة (.sql — الجداول + كل البيانات)"}</span>
              </button>
              <button
                type="button"
                disabled={exportingSql}
                onClick={() => handleExportMysql("schema")}
                className="nmu-btn-secondary py-2 text-[12px]"
              >
                <Database className="w-4 h-4 text-[#0F2239]" />
                <span>تحميل هيكل الجداول فقط (Schema .sql)</span>
              </button>
            </div>
          </div>

          <ScopedTabLogs
            docTypes="CompanySettings"
            docId="nmu-default"
            title="سجل تعديلات إعدادات النظام"
            refreshKey={logRefreshKey}
          />
        </div>
      );
    }

    return null;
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
              <button
                type="button"
                onClick={() => {
                  handleOpenTab({ id: "User::المستخدم", label: "المستخدم", linkTo: "User", type: "DocType" });
                  setShowCreateUser(true);
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>إضافة مستخدم جديد</span>
              </button>
            ) : slug === "tools" || slug === "build" ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingSql}
                  onClick={() => handleExportMysql("full")}
                  className="nmu-btn-secondary"
                >
                  <Download className="w-4 h-4 text-[#931A23]" />
                  <span>{exportingSql ? "جاري التصدير..." : "تحميل نسخة MySQL (.sql)"}</span>
                </button>
                {slug === "tools" && (
                  <button
                    type="button"
                    onClick={() => handleOpenTab({ id: "System Settings::إعدادات النظام", label: "إعدادات النظام", linkTo: "System Settings", type: "DocType" })}
                    className="nmu-btn-primary"
                  >
                    <Wrench className="w-4 h-4" /><span>إعدادات النظام والجامعة</span>
                  </button>
                )}
              </div>
            ) : undefined
          }
        />
      }
    >
      <ErpWorkspaceView
        workspaceId={slug}
        openTabs={openTabs}
        activeTabId={activeTabId}
        onOpenTab={handleOpenTab}
        onSelectTab={setActiveTabId}
        onCloseTab={handleCloseTab}
        renderNativeTab={renderNativeTab}
        onNotify={notify}
      />

      <Toast message={toast?.msg || null} tone={toast?.tone} onClose={() => setToast(null)} />
    </NmuShell>
  );
}
