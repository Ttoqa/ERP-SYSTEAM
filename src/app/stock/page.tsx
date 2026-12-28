"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Package,
  Warehouse as WarehouseIcon,
  ArrowLeftRight,
  CreditCard,
  UserCheck,
  ShoppingCart,
  Building2,
  Plus,
  Printer,
  Search,
  FileSpreadsheet,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import * as XLSX from "xlsx";
import { NmuShell } from "@/components/NmuShell";
import { PageBanner } from "@/components/PageBanner";
import {
  KpiCard,
  SectionHeader,
  StatusBadge,
  FieldLabel,
  PrintHeader,
  Toast,
} from "@/components/UiPrimitives";
import {
  formatEGP,
  WAREHOUSE_CATEGORY_LABELS,
  ITEM_ATTRIBUTE_LABELS,
  STOCK_ENTRY_TYPE_LABELS,
  PROCUREMENT_METHOD_LABELS,
} from "@/lib/format";
import { WorkspaceDirectorySection } from "@/components/WorkspaceDirectorySection";

type StockWsId = "buying" | "stock" | "assets";
type StockSubTab =
  | "overview"
  | "warehouses"
  | "entries"
  | "item-card"
  | "custody"
  | "new-receipt"
  | "new-issue"
  | "new-transfer"
  | "new-item"
  | "new-custody"
  | "preview-entry";

type BuyingSubTab = "orders" | "items" | "new-po";
type AssetsSubTab = "list" | "new-asset";

const WS_META: Record<StockWsId, { title: string; breadcrumb: string; subtitle: string; badge: string }> = {
  buying: {
    title: "المشتريات (Buying)",
    breadcrumb: "المشتريات",
    subtitle: "طلبات الأصناف، أوامر الشراء وفق قانون التعاقدات 182/2018، والموردون المعتمدون",
    badge: "Buying",
  },
  stock: {
    title: "المخازن (Stock)",
    breadcrumb: "المخازن",
    subtitle: "الـ 26 مخزنًا متخصصًا، الأصناف، أذون الإضافة والصرف، بطاقة الصنف (Item Card)، وعُهد الموظفين",
    badge: "Stock & Item Card",
  },
  assets: {
    title: "الأصول (Assets)",
    breadcrumb: "الأصول",
    subtitle: "سجل الأصول الثابتة، المواقع، الفئات، حركة الأصول، الإهلاك، والصيانة",
    badge: "Assets",
  },
};

const STOCK_PERMANENT_TABS: Array<{ id: StockSubTab; label: string; icon: typeof Package }> = [
  { id: "overview", label: "رصيد المخزون والقيمة", icon: Package },
  { id: "warehouses", label: "المخازن والأصناف", icon: WarehouseIcon },
  { id: "entries", label: "سجل الأذون المخزنية", icon: ArrowLeftRight },
  { id: "item-card", label: "بطاقة الصنف (Item Card)", icon: CreditCard },
  { id: "custody", label: "عُهد الموظفين", icon: UserCheck },
];

const STOCK_DYNAMIC_TAB_LABELS: Partial<Record<StockSubTab, string>> = {
  "new-receipt": "إذن إضافة جديد",
  "new-issue": "إذن صرف / عُهدة",
  "new-transfer": "نقل أصناف بين المخازن",
  "new-item": "إضافة صنف جديد",
  "new-custody": "محضر نقل عُهدة",
  "preview-entry": "معاينة وطباعة الإذن",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function StockWorkspacesInner() {
  const searchParams = useSearchParams();
  const rawWs = searchParams.get("ws") || "stock";
  const ws: StockWsId = (rawWs in WS_META ? rawWs : "stock") as StockWsId;
  const meta = WS_META[ws];

  // Inline Tabs state (ZERO popups!)
  const [subTab, setSubTab] = useState<StockSubTab>("overview");
  const [openStockTabs, setOpenStockTabs] = useState<StockSubTab[]>([]);
  const [buyingTab, setBuyingTab] = useState<BuyingSubTab>("orders");
  const [assetsTab, setAssetsTab] = useState<AssetsSubTab>("list");

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  const [whCatFilter, setWhCatFilter] = useState("");
  const [itemSearch, setItemSearch] = useState("");

  // Item Card state
  const [cardItemId, setCardItemId] = useState("");
  const [cardWarehouseId, setCardWarehouseId] = useState("");
  const [cardFrom, setCardFrom] = useState("2026-01-01");
  const [cardTo, setCardTo] = useState("2026-12-31");
  const [cardIncludeOpening] = useState(true);
  const [cardData, setCardData] = useState<any>(null);

  const [printEntry, setPrintEntry] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const [entryForm, setEntryForm] = useState({
    entryType: "MATERIAL_ISSUE",
    postingDate: "2026-12-28",
    sourceWarehouseId: "",
    targetWarehouseId: "",
    employeeId: "",
    sourceEmployeeId: "",
    itemsAttribute: "DURABLE",
    paperPermitNo: "",
    itemId: "",
    qty: "1",
    valuationRate: "",
    serialNo: "",
    remarks: "",
  });

  const [itemForm, setItemForm] = useState({
    itemCode: "",
    name: "",
    uom: "جهاز",
    itemAttribute: "DURABLE",
    standardRate: "0",
    reorderLevel: "5",
    defaultWarehouseId: "",
    etaItemCode: "",
  });

  const [custodyForm, setCustodyForm] = useState({
    fromEmployeeId: "",
    toEmployeeId: "",
    itemId: "",
    warehouseId: "",
    qty: "1",
    serialNo: "",
    condition: "جيدة",
    postingDate: "2026-12-28",
    remarks: "",
  });

  const [poForm, setPoForm] = useState({
    supplierId: "",
    procurementMethod: "DIRECT_ORDER",
    costCenterId: "",
    itemId: "",
    warehouseId: "",
    qty: "1",
    rate: "0",
    orderDate: "2026-12-28",
    remarks: "",
  });

  const [assetForm, setAssetForm] = useState({
    name: "",
    category: "أجهزة معامل وطبية",
    location: "المبنى الجامعي الرئيسي",
    departmentId: "",
    costCenterId: "",
    custodianEmployeeId: "",
    purchaseDate: "2026-12-28",
    grossPurchaseAmount: "0",
    accumulatedDepreciation: "0",
  });

  const notify = useCallback((msg: string, tone: "navy" | "success" | "danger" = "success") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/stock/overview");
      const json = await res.json();
      setData(json);
      if (json.items?.length) setCardItemId((prev) => prev || json.items[0].id);
    } catch {
      notify("تعذر تحميل بيانات المخازن", "danger");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadItemCard = useCallback(async () => {
    if (!cardItemId) return;
    const qs = new URLSearchParams({
      itemId: cardItemId,
      fromDate: cardFrom,
      toDate: cardTo,
      includeOpening: String(cardIncludeOpening),
      ...(cardWarehouseId ? { warehouseId: cardWarehouseId } : {}),
    });
    const res = await fetch(`/api/stock/item-card?${qs.toString()}`);
    if (res.ok) setCardData(await res.json());
  }, [cardItemId, cardWarehouseId, cardFrom, cardTo, cardIncludeOpening]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (ws === "stock" && subTab === "item-card" && cardItemId) loadItemCard();
  }, [ws, subTab, cardItemId, loadItemCard]);

  const totalStockValue = useMemo(() => (data?.stockBalances || []).reduce((s: number, r: any) => s + r.stockValue, 0), [data]);
  const totalCustodyValue = useMemo(() => (data?.custodyBalances || []).reduce((s: number, r: any) => s + r.totalValue, 0), [data]);
  const totalAssetValue = useMemo(() => (data?.assets || []).reduce((s: number, r: any) => s + r.currentValue, 0), [data]);
  const leafWarehouses = useMemo(() => (data?.warehouses || []).filter((w: any) => !w.isGroup), [data]);

  function openDynamicStockTab(tab: StockSubTab) {
    setOpenStockTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]));
    setSubTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeDynamicStockTab(tab: StockSubTab, fallback: StockSubTab = "entries") {
    setOpenStockTabs((prev) => prev.filter((t) => t !== tab));
    if (subTab === tab) setSubTab(fallback);
  }

  function openReceiptTab() {
    setEntryForm((f) => ({
      ...f,
      entryType: "MATERIAL_RECEIPT",
      targetWarehouseId: f.targetWarehouseId || leafWarehouses[0]?.id || "",
      itemId: f.itemId || data?.items?.[0]?.id || "",
    }));
    openDynamicStockTab("new-receipt");
  }

  function openIssueTab() {
    setEntryForm((f) => ({
      ...f,
      entryType: "MATERIAL_ISSUE",
      sourceWarehouseId: f.sourceWarehouseId || leafWarehouses[0]?.id || "",
      employeeId: f.employeeId || data?.employees?.[0]?.id || "",
      itemId: f.itemId || data?.items?.[0]?.id || "",
    }));
    openDynamicStockTab("new-issue");
  }

  function openTransferTab() {
    setEntryForm((f) => ({
      ...f,
      entryType: "MATERIAL_TRANSFER",
      sourceWarehouseId: f.sourceWarehouseId || leafWarehouses[0]?.id || "",
      targetWarehouseId: f.targetWarehouseId || leafWarehouses[1]?.id || leafWarehouses[0]?.id || "",
      itemId: f.itemId || data?.items?.[0]?.id || "",
    }));
    openDynamicStockTab("new-transfer");
  }

  function openNewItemTab() {
    setItemForm((f) => ({
      ...f,
      defaultWarehouseId: f.defaultWarehouseId || leafWarehouses[0]?.id || "",
    }));
    openDynamicStockTab("new-item");
  }

  function openNewCustodyTab() {
    setCustodyForm((f) => ({
      ...f,
      fromEmployeeId: f.fromEmployeeId || data?.employees?.[0]?.id || "",
      toEmployeeId: f.toEmployeeId || data?.employees?.[1]?.id || data?.employees?.[0]?.id || "",
      itemId: f.itemId || data?.items?.[0]?.id || "",
    }));
    openDynamicStockTab("new-custody");
  }

  function openNewPoTab() {
    setPoForm((f) => ({
      ...f,
      supplierId: f.supplierId || data?.suppliers?.[0]?.id || "",
      costCenterId: f.costCenterId || data?.costCenters?.[0]?.id || "",
      itemId: f.itemId || data?.items?.[0]?.id || "",
      warehouseId: f.warehouseId || leafWarehouses[0]?.id || "",
    }));
    setBuyingTab("new-po");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openNewAssetTab() {
    setAssetForm((f) => ({
      ...f,
      departmentId: f.departmentId || data?.departments?.[0]?.id || "",
      costCenterId: f.costCenterId || data?.costCenters?.[0]?.id || "",
      custodianEmployeeId: f.custodianEmployeeId || data?.employees?.[0]?.id || "",
    }));
    setAssetsTab("new-asset");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleCreateStockEntry(e: React.FormEvent, activeTabId: StockSubTab) {
    e.preventDefault();
    setSubmitting(true);
    const selectedItem = data.items.find((i: any) => i.id === entryForm.itemId);
    const res = await fetch("/api/stock/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...entryForm,
        items: [
          {
            itemId: entryForm.itemId,
            sourceWarehouseId: entryForm.sourceWarehouseId || undefined,
            targetWarehouseId: entryForm.targetWarehouseId || undefined,
            qty: Number(entryForm.qty),
            valuationRate: entryForm.valuationRate ? Number(entryForm.valuationRate) : selectedItem?.standardRate || 0,
            serialNo: entryForm.serialNo || undefined,
          },
        ],
      }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    closeDynamicStockTab(activeTabId, "entries");
    notify(`تم ترحيل المستند ${out.stockEntry.code}`);
    loadData();
  }

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/stock/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_ITEM", ...itemForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setItemForm({ itemCode: "", name: "", uom: "جهاز", itemAttribute: "DURABLE", standardRate: "0", reorderLevel: "5", defaultWarehouseId: "", etaItemCode: "" });
    closeDynamicStockTab("new-item", "warehouses");
    notify(`تم إضافة الصنف ${out.item.name}`);
    loadData();
  }

  async function handleCustodyTransfer(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/stock/custody", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(custodyForm),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    closeDynamicStockTab("new-custody", "custody");
    notify(`تم نقل العُهدة برقم ${out.transfer.code}`);
    loadData();
  }

  async function handleCreatePO(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/stock/buying-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "PURCHASE_ORDER", ...poForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setBuyingTab("orders");
    notify(`تم إصدار أمر الشراء ${out.purchaseOrder.code}`);
    loadData();
  }

  async function handleCreateAsset(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await fetch("/api/stock/buying-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "ASSET", ...assetForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return notify(out.error || "خطأ", "danger");
    setAssetsTab("list");
    notify(`تم تسجيل الأصل ${out.asset.code}`);
    loadData();
  }

  function exportItemCardExcel() {
    if (!cardData) return;
    const rows = (cardData.rows || []).map((r: any) => ({
      التاريخ: r.postingDate,
      المستند: r.voucherNo,
      المخزن: r.warehouseName,
      وارد: r.inQty,
      منصرف: r.outQty,
      الرصيد: r.balanceQty,
      القيمة: r.balanceValue,
    }));
    const wb = XLSX.utils.book_new();
    const wsSheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, wsSheet, "ItemCard");
    XLSX.writeFile(wb, `nmu_item_card_${cardData.item.itemCode}.xlsx`);
  }

  return (
    <NmuShell
      showSidebar
      activeWorkspaceId={ws}
      banner={
        <PageBanner
          breadcrumb={meta.breadcrumb}
          title={meta.title}
          subtitle={meta.subtitle}
          badge={meta.badge}
          actions={
            ws === "buying" ? (
              <button type="button" onClick={openNewPoTab} className="nmu-btn-primary">
                <Plus className="w-4 h-4" />
                <span>أمر شراء جديد</span>
              </button>
            ) : ws === "assets" ? (
              <button type="button" onClick={openNewAssetTab} className="nmu-btn-primary">
                <Plus className="w-4 h-4" />
                <span>تسجيل أصل ثابت</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={openNewItemTab}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-white/15 border border-white/30 text-white text-[12px] font-bold hover:bg-white/25"
                >
                  <Package className="w-4 h-4" /><span>صنف جديد</span>
                </button>
                <button
                  type="button"
                  onClick={openReceiptTab}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-white/15 border border-white/30 text-white text-[12px] font-bold hover:bg-white/25"
                >
                  <Plus className="w-4 h-4" /><span>إذن إضافة</span>
                </button>
                <button type="button" onClick={openIssueTab} className="nmu-btn-primary">
                  <Plus className="w-4 h-4" /><span>إذن صرف / عُهدة</span>
                </button>
              </div>
            )
          }
        />
      }
    >
      {loading || !data ? (
        <div className="nmu-card p-10 text-center text-[13px] text-[#6B7787]">جاري تحميل بيانات القسم...</div>
      ) : (
        <div className="space-y-6">
          {/* WORKSPACE 1: المشتريات (Buying) — All Tabs Inline! */}
          {ws === "buying" && (
            <>
              <div className="nmu-card p-2 flex flex-wrap gap-1.5 print:hidden">
                {[
                  { id: "orders" as const, label: "أوامر الشراء وطلبات الأصناف", icon: ShoppingCart },
                  { id: "items" as const, label: "الأصناف والأسعار", icon: Package },
                  { id: "new-po" as const, label: "+ أمر شراء جديد (قانون 182)", icon: Plus },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = buyingTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => (t.id === "new-po" ? openNewPoTab() : setBuyingTab(t.id))}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-[12px] font-bold transition-colors ${
                        active ? "bg-[#931A23] text-white" : "text-[#3E4A59] hover:bg-[#F7F8FA]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /><span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {buyingTab === "orders" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard label="أوامر الشراء (قانون 182)" value={data.purchaseOrders.length} accentColor="#B45309" icon={ShoppingCart} />
                    <KpiCard label="طلبات الأصناف (Material Requests)" value={data.materialRequests.length} accentColor="#0F2239" icon={Package} />
                    <KpiCard label="الموردون المعتمدون" value={data.suppliers.length} accentColor="#1F7A4D" icon={UserCheck} />
                  </div>

                  <div className="nmu-card p-5">
                    <SectionHeader
                      title="أوامر الشراء وفق قانون التعاقدات 182/2018 (Purchase Orders)"
                      icon={ShoppingCart}
                      actions={
                        <button type="button" onClick={openNewPoTab} className="nmu-btn-primary py-1.5 text-[12px]">
                          <Plus className="w-3.5 h-3.5" /><span>أمر شراء جديد</span>
                        </button>
                      }
                    />
                    <div className="overflow-x-auto">
                      <table className="w-full text-[12.5px]">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                            <th className="text-right py-2.5 px-4 font-bold">رقم الأمر</th>
                            <th className="text-right py-2.5 px-4 font-bold">المورد</th>
                            <th className="text-right py-2.5 px-4 font-bold">طريقة التعاقد</th>
                            <th className="text-right py-2.5 px-4 font-bold">مركز التكلفة</th>
                            <th className="text-right py-2.5 px-4 font-bold">الإجمالي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8ECF2]">
                          {data.purchaseOrders.length === 0 ? (
                            <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد أوامر شراء مسجلة حالياً.</td></tr>
                          ) : (
                            data.purchaseOrders.map((po: any) => (
                              <tr key={po.id}>
                                <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{po.code}</td>
                                <td className="py-2.5 px-4 font-bold">{po.supplier?.name}</td>
                                <td className="py-2.5 px-4"><StatusBadge tone="crimson">{PROCUREMENT_METHOD_LABELS[po.procurementMethod] || po.procurementMethod}</StatusBadge></td>
                                <td className="py-2.5 px-4 text-[#6B7787]">{po.costCenter?.name || "—"}</td>
                                <td className="py-2.5 px-4 font-extrabold">{formatEGP(po.totalAmount)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="nmu-card p-5">
                    <SectionHeader title="طلبات الأصناف (Material Requests)" icon={Package} />
                    <table className="w-full text-[12.5px]">
                      <thead>
                        <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                          <th className="text-right py-2.5 px-4 font-bold">الرقم</th>
                          <th className="text-right py-2.5 px-4 font-bold">النوع</th>
                          <th className="text-right py-2.5 px-4 font-bold">الإدارة</th>
                          <th className="text-right py-2.5 px-4 font-bold">الحالة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8ECF2]">
                        {data.materialRequests.length === 0 ? (
                          <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد طلبات أصناف مسجلة حالياً.</td></tr>
                        ) : (
                          data.materialRequests.map((mr: any) => (
                            <tr key={mr.id}>
                              <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{mr.code}</td>
                              <td className="py-2.5 px-4">{mr.requestType === "PURCHASE" ? "شراء" : "صرف"}</td>
                              <td className="py-2.5 px-4">{mr.department?.name || "—"}</td>
                              <td className="py-2.5 px-4"><StatusBadge tone="info">{mr.status}</StatusBadge></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {buyingTab === "items" && (
                <div className="nmu-card p-5">
                  <SectionHeader
                    title="دليل الأصناف والأسعار (Items & Pricing)"
                    icon={Package}
                    actions={
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
                        <input value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="بحث بالاسم أو الكود..." className="nmu-input pr-8 py-1.5 text-[12px] w-56" />
                      </div>
                    }
                  />
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-3 font-bold">الكود</th>
                        <th className="text-right py-2.5 px-3 font-bold">الصنف</th>
                        <th className="text-right py-2.5 px-3 font-bold">الوحدة</th>
                        <th className="text-right py-2.5 px-3 font-bold">الطبيعة</th>
                        <th className="text-right py-2.5 px-3 font-bold">السعر المعياري</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.items.length === 0 ? (
                        <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد أصناف مسجلة بعد.</td></tr>
                      ) : (
                        data.items
                          .filter((it: any) => !itemSearch || it.name.includes(itemSearch) || it.itemCode.includes(itemSearch))
                          .map((it: any) => (
                            <tr key={it.id}>
                              <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{it.itemCode}</td>
                              <td className="py-2.5 px-3 font-bold">{it.name}</td>
                              <td className="py-2.5 px-3">{it.uom}</td>
                              <td className="py-2.5 px-3"><StatusBadge tone={it.itemAttribute === "DURABLE" ? "info" : "warning"}>{ITEM_ATTRIBUTE_LABELS[it.itemAttribute]}</StatusBadge></td>
                              <td className="py-2.5 px-3 font-bold">{formatEGP(it.standardRate)}</td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {buyingTab === "new-po" && (
                <div className="nmu-card p-6">
                  <SectionHeader
                    title="إصدار أمر شراء جديد (قانون التعاقدات 182 لسنة 2018)"
                    subtitle="يتم تسجيل أمر الشراء مباشرة داخل الموديول"
                    icon={ShoppingCart}
                    actions={
                      <button type="button" onClick={() => setBuyingTab("orders")} className="nmu-btn-secondary py-1.5 text-[12px]">
                        العودة لأوامر الشراء ✕
                      </button>
                    }
                  />
                  <form onSubmit={handleCreatePO} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FieldLabel label="المورد" required>
                        <select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="nmu-input" required>
                          <option value="">اختر المورد</option>
                          {(data?.suppliers || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="طريقة التعاقد (قانون 182)">
                        <select value={poForm.procurementMethod} onChange={(e) => setPoForm({ ...poForm, procurementMethod: e.target.value })} className="nmu-input">
                          {Object.entries(PROCUREMENT_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="تاريخ الأمر">
                        <input type="date" value={poForm.orderDate} onChange={(e) => setPoForm({ ...poForm, orderDate: e.target.value })} className="nmu-input" required />
                      </FieldLabel>
                      <FieldLabel label="الصنف" required>
                        <select value={poForm.itemId} onChange={(e) => setPoForm({ ...poForm, itemId: e.target.value })} className="nmu-input" required>
                          <option value="">اختر الصنف</option>
                          {(data?.items || []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="الكمية" required>
                        <input type="number" min="1" value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: e.target.value })} className="nmu-input" required />
                      </FieldLabel>
                      <FieldLabel label="سعر الوحدة (EGP)">
                        <input type="number" step="0.01" value={poForm.rate} onChange={(e) => setPoForm({ ...poForm, rate: e.target.value })} className="nmu-input" />
                      </FieldLabel>
                      <FieldLabel label="مركز التكلفة">
                        <select value={poForm.costCenterId} onChange={(e) => setPoForm({ ...poForm, costCenterId: e.target.value })} className="nmu-input">
                          <option value="">اختر مركز التكلفة</option>
                          {(data?.costCenters || []).map((cc: any) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="ملاحظات">
                        <input value={poForm.remarks} onChange={(e) => setPoForm({ ...poForm, remarks: e.target.value })} className="nmu-input" />
                      </FieldLabel>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => setBuyingTab("orders")} className="nmu-btn-secondary">إلغاء</button>
                      <button type="submit" disabled={submitting} className="nmu-btn-primary">إصدار أمر الشراء</button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}

          {/* WORKSPACE 2: المخازن (Stock) — Full Multi-Tab Module (NO POPUPS!) */}
          {ws === "stock" && (
            <>
              <div className="nmu-card p-2 flex flex-wrap items-center gap-1.5 print:hidden">
                {STOCK_PERMANENT_TABS.map((t) => {
                  const Icon = t.icon;
                  const active = subTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSubTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-[12px] font-bold transition-colors ${
                        active ? "bg-[#931A23] text-white" : "text-[#3E4A59] hover:bg-[#F7F8FA]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /><span>{t.label}</span>
                    </button>
                  );
                })}

                {/* Dynamic Open Tabs (إذن إضافة / إذن الصرف / نقل أصناف / صنف جديد / نقل عُهدة / طباعة إذن) */}
                {openStockTabs.map((dt) => {
                  const active = subTab === dt;
                  return (
                    <div
                      key={dt}
                      className={`inline-flex items-center gap-1 pr-3 pl-1.5 py-1.5 rounded-[6px] text-[12px] font-bold transition-colors ${
                        active
                          ? "bg-[#0F2239] text-white shadow-sm"
                          : "bg-[#FFF5F6] text-[#931A23] border border-[#931A23]/30"
                      }`}
                    >
                      <button type="button" onClick={() => setSubTab(dt)}>
                        {STOCK_DYNAMIC_TAB_LABELS[dt] || dt}
                      </button>
                      <button
                        type="button"
                        onClick={() => closeDynamicStockTab(dt, dt === "new-item" ? "warehouses" : dt === "new-custody" ? "custody" : "entries")}
                        className={`p-0.5 rounded ${active ? "hover:bg-white/20 text-white" : "hover:bg-[#931A23]/15 text-[#931A23]"}`}
                        title="إغلاق التبويب"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {subTab === "overview" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard label="إجمالي قيمة المخزون" value={formatEGP(totalStockValue)} sublabel={`${leafWarehouses.length} مخزن فرعي`} accentColor="#1F7A4D" icon={Package} />
                    <KpiCard label="قيمة العُهد لدى الموظفين" value={formatEGP(totalCustodyValue)} accentColor="#931A23" icon={UserCheck} />
                    <KpiCard label="الأصناف المعرّفة" value={data.items.length} accentColor="#0F2239" icon={WarehouseIcon} />
                  </div>

                  <div className="nmu-card p-5">
                    <SectionHeader title="توزيع قيمة المخزون حسب المخزن (Warehouse wise Stock Value)" icon={WarehouseIcon} />
                    <div className="h-[240px] w-full" dir="ltr">
                      {data.warehouseValues.length === 0 ? (
                        <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[13px] text-[#6B7787]">
                          لا توجد حركات مخزنية بعد — ابدأ بفتح تبويب «صنف جديد» أو «إذن إضافة» أو «إذن صرف» من الأعلى
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.warehouseValues.slice(0, 8)}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
                            <XAxis dataKey="warehouseName" tick={{ fontSize: 10 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="value" name="القيمة (EGP)" fill="#0F2239" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {subTab === "warehouses" && (
                <div className="space-y-6">
                  <div className="nmu-card p-5">
                    <SectionHeader
                      title={`شجرة مخازن جامعة المنصورة الجديدة (${leafWarehouses.length} مخزنًا متخصصًا)`}
                      icon={WarehouseIcon}
                      actions={
                        <select value={whCatFilter} onChange={(e) => setWhCatFilter(e.target.value)} className="nmu-input w-auto text-[12px]">
                          <option value="">كل التصنيفات</option>
                          <option value="IT_OFFICE">تكنولوجيا ومكتبي</option>
                          <option value="LABS_MEDICAL">المعامل والطبي</option>
                          <option value="FURNITURE_FACILITIES">الأثاث والمرافق</option>
                          <option value="CONTROL_SCRAP">الرقابة والمرتجعات والكهنة</option>
                        </select>
                      }
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {leafWarehouses
                        .filter((w: any) => !whCatFilter || w.category === whCatFilter)
                        .map((w: any) => (
                          <div key={w.id} className="p-3 rounded-[8px] border border-[#E8ECF2] bg-[#F8FAFC] flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[12.5px] font-bold text-[#0F2239]">{w.name}</p>
                              <p className="text-[11px] text-[#6B7787]">{w.code} • {WAREHOUSE_CATEGORY_LABELS[w.category]}</p>
                            </div>
                            {w.isReturnsWarehouse ? <StatusBadge tone="warning">مرتجعات</StatusBadge> : w.isScrapWarehouse ? <StatusBadge tone="danger">كهنة</StatusBadge> : <StatusBadge tone="neutral">نشط</StatusBadge>}
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="nmu-card p-5">
                    <SectionHeader
                      title="دليل الأصناف (Items)"
                      icon={Package}
                      actions={
                        <div className="flex gap-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
                            <input value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="بحث..." className="nmu-input pr-8 py-1.5 text-[12px] w-44" />
                          </div>
                          <button type="button" onClick={openNewItemTab} className="nmu-btn-primary py-1.5 text-[12px]">
                            <Plus className="w-4 h-4" /><span>صنف جديد</span>
                          </button>
                        </div>
                      }
                    />
                    <table className="w-full text-[12.5px]">
                      <thead>
                        <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                          <th className="text-right py-2.5 px-3 font-bold">الكود</th>
                          <th className="text-right py-2.5 px-3 font-bold">الصنف</th>
                          <th className="text-right py-2.5 px-3 font-bold">الطبيعة</th>
                          <th className="text-right py-2.5 px-3 font-bold">السعر</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8ECF2]">
                        {data.items.length === 0 ? (
                          <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد أصناف مسجلة بعد — اضغط &quot;صنف جديد&quot;.</td></tr>
                        ) : (
                          data.items
                            .filter((it: any) => !itemSearch || it.name.includes(itemSearch) || it.itemCode.includes(itemSearch))
                            .map((it: any) => (
                              <tr key={it.id}>
                                <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{it.itemCode}</td>
                                <td className="py-2.5 px-3 font-bold">{it.name}</td>
                                <td className="py-2.5 px-3"><StatusBadge tone={it.itemAttribute === "DURABLE" ? "info" : "warning"}>{ITEM_ATTRIBUTE_LABELS[it.itemAttribute]}</StatusBadge></td>
                                <td className="py-2.5 px-3 font-bold">{formatEGP(it.standardRate)}</td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {subTab === "entries" && (
                <div className="nmu-card p-5">
                  <SectionHeader
                    title="سجل أذون الإضافة والصرف والتحويل (Stock Entries)"
                    icon={ArrowLeftRight}
                    actions={
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={openReceiptTab} className="nmu-btn-secondary py-1.5 text-[12px]"><Plus className="w-3.5 h-3.5" /><span>إذن إضافة</span></button>
                        <button type="button" onClick={openIssueTab} className="nmu-btn-primary py-1.5 text-[12px]"><Plus className="w-3.5 h-3.5" /><span>إذن صرف / عُهدة</span></button>
                        <button type="button" onClick={openTransferTab} className="nmu-btn-secondary py-1.5 text-[12px]"><ArrowLeftRight className="w-3.5 h-3.5" /><span>نقل أصناف</span></button>
                      </div>
                    }
                  />
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">الرقم</th>
                        <th className="text-right py-2.5 px-4 font-bold">النوع</th>
                        <th className="text-right py-2.5 px-4 font-bold">التاريخ</th>
                        <th className="text-right py-2.5 px-4 font-bold">الإجمالي</th>
                        <th className="text-right py-2.5 px-4 font-bold">طباعة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.stockEntries.length === 0 ? (
                        <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد أذون مخزنية مسجلة حالياً.</td></tr>
                      ) : (
                        data.stockEntries.map((se: any) => (
                          <tr key={se.id}>
                            <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{se.code}</td>
                            <td className="py-2.5 px-4">{STOCK_ENTRY_TYPE_LABELS[se.entryType] || se.entryType}</td>
                            <td className="py-2.5 px-4 font-mono">{se.postingDate}</td>
                            <td className="py-2.5 px-4 font-bold">{formatEGP(se.totalValue)}</td>
                            <td className="py-2.5 px-4">
                              <button
                                type="button"
                                onClick={() => {
                                  setPrintEntry(se);
                                  openDynamicStockTab("preview-entry");
                                }}
                                className="nmu-btn-secondary py-1 px-2 text-[11px]"
                              >
                                <Printer className="w-3.5 h-3.5 text-[#931A23]" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {subTab === "item-card" && (
                <div className="space-y-5">
                  <PrintHeader docTitle="بطاقة الصنف — Item Card" docCode={cardData?.item?.itemCode} />
                  <div className="nmu-card p-4 print:hidden">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <FieldLabel label="الصنف">
                        <select value={cardItemId} onChange={(e) => setCardItemId(e.target.value)} className="nmu-input">
                          {data.items.length === 0 ? <option value="">لا توجد أصناف بعد</option> : data.items.map((it: any) => <option key={it.id} value={it.id}>{it.itemCode} — {it.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="المخزن">
                        <select value={cardWarehouseId} onChange={(e) => setCardWarehouseId(e.target.value)} className="nmu-input">
                          <option value="">كل المخازن</option>
                          {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="من"><input type="date" value={cardFrom} onChange={(e) => setCardFrom(e.target.value)} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="إلى"><input type="date" value={cardTo} onChange={(e) => setCardTo(e.target.value)} className="nmu-input" /></FieldLabel>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => window.print()} className="nmu-btn-primary flex-1"><Printer className="w-4 h-4" /><span>طباعة</span></button>
                        <button type="button" onClick={exportItemCardExcel} className="nmu-btn-secondary"><FileSpreadsheet className="w-4 h-4 text-[#1F7A4D]" /></button>
                      </div>
                    </div>
                  </div>
                  <div className="nmu-card p-5">
                    {!cardData ? (
                      <p className="text-center text-[13px] text-[#6B7787] py-6">اختر صنفاً لعرض بطاقة الصنف التفصيلية.</p>
                    ) : (
                      <table className="w-full text-[12.5px]">
                        <thead>
                          <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                            <th className="text-right py-2.5 px-3 font-bold">التاريخ</th>
                            <th className="text-right py-2.5 px-3 font-bold">المستند</th>
                            <th className="text-right py-2.5 px-3 font-bold">وارد</th>
                            <th className="text-right py-2.5 px-3 font-bold">منصرف</th>
                            <th className="text-right py-2.5 px-3 font-bold">الرصيد</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8ECF2]">
                          {cardData.rows.map((r: any) => (
                            <tr key={r.id}>
                              <td className="py-2 px-3 font-mono">{r.postingDate}</td>
                              <td className="py-2 px-3 font-mono font-bold text-[#931A23]">{r.voucherNo}</td>
                              <td className="py-2 px-3 text-[#1F7A4D] font-bold">{r.inQty || "—"}</td>
                              <td className="py-2 px-3 text-[#931A23] font-bold">{r.outQty || "—"}</td>
                              <td className="py-2 px-3 font-extrabold">{r.balanceQty}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {subTab === "custody" && (
                <div className="nmu-card p-5">
                  <SectionHeader
                    title="رصيد عُهد الموظفين ونقل العُهدة (Employee Custody Balance)"
                    icon={UserCheck}
                    actions={
                      <button type="button" onClick={openNewCustodyTab} className="nmu-btn-primary">
                        <ArrowLeftRight className="w-4 h-4" /><span>نقل عُهدة</span>
                      </button>
                    }
                  />
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                        <th className="text-right py-2.5 px-4 font-bold">الموظف</th>
                        <th className="text-right py-2.5 px-4 font-bold">الصنف</th>
                        <th className="text-right py-2.5 px-4 font-bold">الكمية</th>
                        <th className="text-right py-2.5 px-4 font-bold">القيمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {data.custodyBalances.length === 0 ? (
                        <tr><td colSpan={4} className="py-7 text-center text-[#6B7787]">لا توجد عُهد مسجلة على الموظفين حالياً.</td></tr>
                      ) : (
                        data.custodyBalances.map((c: any, idx: number) => (
                          <tr key={idx}>
                            <td className="py-2.5 px-4 font-bold">{c.employeeName}</td>
                            <td className="py-2.5 px-4">{c.itemName}</td>
                            <td className="py-2.5 px-4 font-bold text-[#931A23]">{c.qty}</td>
                            <td className="py-2.5 px-4 font-bold">{formatEGP(c.totalValue)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* INLINE TAB: إذن إضافة / إذن الصرف / نقل أصناف (NO POPUP!) */}
              {(subTab === "new-receipt" || subTab === "new-issue" || subTab === "new-transfer") && (
                <div className="nmu-card p-6">
                  <SectionHeader
                    title={STOCK_DYNAMIC_TAB_LABELS[subTab] || "إذن مخزني جديد"}
                    subtitle="إنشاء وترحيل مستند مخزني مباشرة داخل التبويب (Stock Entry)"
                    icon={ArrowLeftRight}
                    actions={
                      <button type="button" onClick={() => closeDynamicStockTab(subTab, "entries")} className="nmu-btn-secondary py-1.5 text-[12px]">
                        إغلاق التبويب ✕
                      </button>
                    }
                  />
                  <form onSubmit={(e) => handleCreateStockEntry(e, subTab)} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FieldLabel label="نوع الحركة">
                        <select value={entryForm.entryType} onChange={(e) => setEntryForm({ ...entryForm, entryType: e.target.value })} className="nmu-input">
                          <option value="MATERIAL_RECEIPT">إذن إضافة مخزني</option>
                          <option value="MATERIAL_ISSUE">إذن صرف / عُهدة</option>
                          <option value="MATERIAL_TRANSFER">تحويل / نقل أصناف بين المخازن</option>
                          <option value="CUSTODY_RETURN">إذن ارتجاع عُهدة</option>
                        </select>
                      </FieldLabel>
                      <FieldLabel label="التاريخ" required>
                        <input type="date" value={entryForm.postingDate} onChange={(e) => setEntryForm({ ...entryForm, postingDate: e.target.value })} className="nmu-input" required />
                      </FieldLabel>
                      <FieldLabel label="رقم الإذن الورقي">
                        <input value={entryForm.paperPermitNo} onChange={(e) => setEntryForm({ ...entryForm, paperPermitNo: e.target.value })} placeholder="اختياري..." className="nmu-input font-mono" />
                      </FieldLabel>

                      {entryForm.entryType !== "MATERIAL_RECEIPT" && (
                        <FieldLabel label="المخزن المصدر (صرف من)">
                          <select value={entryForm.sourceWarehouseId} onChange={(e) => setEntryForm({ ...entryForm, sourceWarehouseId: e.target.value })} className="nmu-input">
                            <option value="">اختر المخزن</option>
                            {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                          </select>
                        </FieldLabel>
                      )}

                      {entryForm.entryType !== "MATERIAL_ISSUE" && (
                        <FieldLabel label="المخزن المستهدف (إضافة إلى)">
                          <select value={entryForm.targetWarehouseId} onChange={(e) => setEntryForm({ ...entryForm, targetWarehouseId: e.target.value })} className="nmu-input">
                            <option value="">اختر المخزن</option>
                            {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                          </select>
                        </FieldLabel>
                      )}

                      {(entryForm.entryType === "MATERIAL_ISSUE" || entryForm.entryType === "CUSTODY_RETURN") && (
                        <FieldLabel label="الموظف المستلم / صاحب العُهدة">
                          <select value={entryForm.employeeId} onChange={(e) => setEntryForm({ ...entryForm, employeeId: e.target.value })} className="nmu-input">
                            <option value="">بدون ربط بموظف</option>
                            {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                          </select>
                        </FieldLabel>
                      )}

                      <FieldLabel label="الصنف" required>
                        <select value={entryForm.itemId} onChange={(e) => setEntryForm({ ...entryForm, itemId: e.target.value })} className="nmu-input" required>
                          <option value="">اختر الصنف</option>
                          {(data?.items || []).map((it: any) => <option key={it.id} value={it.id}>{it.itemCode} — {it.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="الكمية" required>
                        <input type="number" min="1" value={entryForm.qty} onChange={(e) => setEntryForm({ ...entryForm, qty: e.target.value })} className="nmu-input" required />
                      </FieldLabel>
                      <FieldLabel label="سعر التقييم (EGP)">
                        <input type="number" step="0.01" value={entryForm.valuationRate} onChange={(e) => setEntryForm({ ...entryForm, valuationRate: e.target.value })} placeholder="الافتراضي للصنف" className="nmu-input" />
                      </FieldLabel>
                      <FieldLabel label="الرقم التسلسلي (Serial No)">
                        <input value={entryForm.serialNo} onChange={(e) => setEntryForm({ ...entryForm, serialNo: e.target.value })} className="nmu-input font-mono" />
                      </FieldLabel>
                      <FieldLabel label="طبيعة الصنف">
                        <select value={entryForm.itemsAttribute} onChange={(e) => setEntryForm({ ...entryForm, itemsAttribute: e.target.value })} className="nmu-input">
                          <option value="DURABLE">مستديم (عُهدة)</option>
                          <option value="CONSUMABLE">مستهلك</option>
                        </select>
                      </FieldLabel>
                      <FieldLabel label="ملاحظات">
                        <input value={entryForm.remarks} onChange={(e) => setEntryForm({ ...entryForm, remarks: e.target.value })} className="nmu-input" />
                      </FieldLabel>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => closeDynamicStockTab(subTab, "entries")} className="nmu-btn-secondary">إلغاء</button>
                      <button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل الإذن المخزني</button>
                    </div>
                  </form>
                </div>
              )}

              {/* INLINE TAB: إضافة صنف جديد (NO POPUP!) */}
              {subTab === "new-item" && (
                <div className="nmu-card p-6">
                  <SectionHeader
                    title="إضافة صنف جديد إلى دليل الأصناف (New Item)"
                    subtitle="تعريف صنف مستديم أو مستهلك مع وحدة القياس وكود الضرائب ETA"
                    icon={Package}
                    actions={
                      <button type="button" onClick={() => closeDynamicStockTab("new-item", "warehouses")} className="nmu-btn-secondary py-1.5 text-[12px]">
                        إغلاق التبويب ✕
                      </button>
                    }
                  />
                  <form onSubmit={handleCreateItem} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <FieldLabel label="اسم الصنف" required><input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                      <FieldLabel label="كود الصنف"><input value={itemForm.itemCode} onChange={(e) => setItemForm({ ...itemForm, itemCode: e.target.value })} placeholder="يُولّد تلقائياً" className="nmu-input font-mono" /></FieldLabel>
                      <FieldLabel label="وحدة القياس"><input value={itemForm.uom} onChange={(e) => setItemForm({ ...itemForm, uom: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="طبيعة الصنف">
                        <select value={itemForm.itemAttribute} onChange={(e) => setItemForm({ ...itemForm, itemAttribute: e.target.value })} className="nmu-input">
                          <option value="DURABLE">مستديم</option>
                          <option value="CONSUMABLE">مستهلك</option>
                        </select>
                      </FieldLabel>
                      <FieldLabel label="السعر المعياري (EGP)"><input type="number" step="0.01" value={itemForm.standardRate} onChange={(e) => setItemForm({ ...itemForm, standardRate: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="حد إعادة الطلب"><input type="number" value={itemForm.reorderLevel} onChange={(e) => setItemForm({ ...itemForm, reorderLevel: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="المخزن الافتراضي">
                        <select value={itemForm.defaultWarehouseId} onChange={(e) => setItemForm({ ...itemForm, defaultWarehouseId: e.target.value })} className="nmu-input">
                          <option value="">اختر المخزن</option>
                          {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="كود ETA (EGS / GS1)"><input value={itemForm.etaItemCode} onChange={(e) => setItemForm({ ...itemForm, etaItemCode: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => closeDynamicStockTab("new-item", "warehouses")} className="nmu-btn-secondary">إلغاء</button>
                      <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الصنف</button>
                    </div>
                  </form>
                </div>
              )}

              {/* INLINE TAB: محضر نقل عُهدة (NO POPUP!) */}
              {subTab === "new-custody" && (
                <div className="nmu-card p-6">
                  <SectionHeader
                    title="محضر نقل عُهدة بين الموظفين (Custody Transfer)"
                    icon={UserCheck}
                    actions={
                      <button type="button" onClick={() => closeDynamicStockTab("new-custody", "custody")} className="nmu-btn-secondary py-1.5 text-[12px]">
                        إغلاق التبويب ✕
                      </button>
                    }
                  />
                  <form onSubmit={handleCustodyTransfer} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FieldLabel label="من الموظف" required>
                        <select value={custodyForm.fromEmployeeId} onChange={(e) => setCustodyForm({ ...custodyForm, fromEmployeeId: e.target.value })} className="nmu-input" required>
                          <option value="">اختر الموظف</option>
                          {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="إلى الموظف" required>
                        <select value={custodyForm.toEmployeeId} onChange={(e) => setCustodyForm({ ...custodyForm, toEmployeeId: e.target.value })} className="nmu-input" required>
                          <option value="">اختر الموظف</option>
                          {(data?.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="الصنف" required>
                        <select value={custodyForm.itemId} onChange={(e) => setCustodyForm({ ...custodyForm, itemId: e.target.value })} className="nmu-input" required>
                          <option value="">اختر الصنف</option>
                          {(data?.items || []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}
                        </select>
                      </FieldLabel>
                      <FieldLabel label="الكمية"><input type="number" min="1" value={custodyForm.qty} onChange={(e) => setCustodyForm({ ...custodyForm, qty: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="الحالة الفنية"><input value={custodyForm.condition} onChange={(e) => setCustodyForm({ ...custodyForm, condition: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="تاريخ النقل"><input type="date" value={custodyForm.postingDate} onChange={(e) => setCustodyForm({ ...custodyForm, postingDate: e.target.value })} className="nmu-input" /></FieldLabel>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => closeDynamicStockTab("new-custody", "custody")} className="nmu-btn-secondary">إلغاء</button>
                      <button type="submit" disabled={submitting} className="nmu-btn-primary">اعتماد محضر النقل</button>
                    </div>
                  </form>
                </div>
              )}

              {/* INLINE TAB: معاينة وطباعة الإذن المخزني (NO POPUP!) */}
              {subTab === "preview-entry" && printEntry && (
                <div className="nmu-card p-6 space-y-4">
                  <PrintHeader docTitle={STOCK_ENTRY_TYPE_LABELS[printEntry.entryType] || "إذن مخزني"} docCode={printEntry.code} />
                  <SectionHeader
                    title={`${STOCK_ENTRY_TYPE_LABELS[printEntry.entryType] || "إذن مخزني"} — ${printEntry.code}`}
                    subtitle={`التاريخ: ${printEntry.postingDate} • القيمة: ${formatEGP(printEntry.totalValue)}`}
                    icon={Printer}
                    actions={
                      <div className="flex gap-2 print:hidden">
                        <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1.5 text-[12px]"><Printer className="w-3.5 h-3.5" /><span>طباعة</span></button>
                        <button type="button" onClick={() => closeDynamicStockTab("preview-entry", "entries")} className="nmu-btn-secondary py-1.5 text-[12px]">إغلاق ✕</button>
                      </div>
                    }
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8FAFC] p-4 rounded-[8px] border border-[#E8ECF2] text-[12.5px]">
                    <div><span className="text-[#6B7787]">رقم المستند:</span> <strong className="font-mono text-[#931A23]">{printEntry.code}</strong></div>
                    <div><span className="text-[#6B7787]">نوع الحركة:</span> <strong>{STOCK_ENTRY_TYPE_LABELS[printEntry.entryType] || printEntry.entryType}</strong></div>
                    <div><span className="text-[#6B7787]">التاريخ:</span> <strong className="font-mono">{printEntry.postingDate}</strong></div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* WORKSPACE 3: الأصول (Assets) — Inline Tabs! */}
          {ws === "assets" && (
            <>
              <div className="nmu-card p-2 flex flex-wrap gap-1.5 print:hidden">
                {[
                  { id: "list" as const, label: "سجل الأصول الثابتة", icon: Building2 },
                  { id: "new-asset" as const, label: "+ تسجيل أصل ثابت جديد", icon: Plus },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = assetsTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => (t.id === "new-asset" ? openNewAssetTab() : setAssetsTab("list"))}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-[12px] font-bold transition-colors ${
                        active ? "bg-[#931A23] text-white" : "text-[#3E4A59] hover:bg-[#F7F8FA]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /><span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {assetsTab === "list" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <KpiCard label="إجمالي الأصول المسجلة" value={data.assets.length} accentColor="#0F2239" icon={Building2} />
                    <KpiCard label="صافي القيمة الدفترية" value={formatEGP(totalAssetValue)} accentColor="#1F7A4D" icon={Building2} />
                    <KpiCard label="أصول تحت الصيانة" value={data.assets.filter((a: any) => a.status === "IN_MAINTENANCE").length} accentColor="#B45309" icon={Building2} />
                  </div>

                  <div className="nmu-card p-5">
                    <SectionHeader
                      title="سجل الأصول الثابتة والإهلاك (Fixed Asset Register)"
                      icon={Building2}
                      actions={
                        <button type="button" onClick={openNewAssetTab} className="nmu-btn-primary py-1.5 text-[12px]">
                          <Plus className="w-3.5 h-3.5" /><span>تسجيل أصل جديد</span>
                        </button>
                      }
                    />
                    <table className="w-full text-[12.5px]">
                      <thead>
                        <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                          <th className="text-right py-2.5 px-4 font-bold">الكود</th>
                          <th className="text-right py-2.5 px-4 font-bold">الأصل والموقع</th>
                          <th className="text-right py-2.5 px-4 font-bold">مركز التكلفة</th>
                          <th className="text-right py-2.5 px-4 font-bold">التكلفة</th>
                          <th className="text-right py-2.5 px-4 font-bold">صافي القيمة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8ECF2]">
                        {data.assets.length === 0 ? (
                          <tr><td colSpan={5} className="py-7 text-center text-[#6B7787]">لا توجد أصول ثابتة مسجلة حالياً.</td></tr>
                        ) : (
                          data.assets.map((a: any) => (
                            <tr key={a.id}>
                              <td className="py-2.5 px-4 font-mono font-bold text-[#931A23]">{a.code}</td>
                              <td className="py-2.5 px-4 font-bold">{a.name}<span className="block text-[11px] font-normal text-[#6B7787]">{a.location}</span></td>
                              <td className="py-2.5 px-4">{a.costCenter?.name || "—"}</td>
                              <td className="py-2.5 px-4">{formatEGP(a.grossPurchaseAmount)}</td>
                              <td className="py-2.5 px-4 font-extrabold text-[#1F7A4D]">{formatEGP(a.currentValue)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {assetsTab === "new-asset" && (
                <div className="nmu-card p-6">
                  <SectionHeader
                    title="تسجيل أصل ثابت جديد (New Fixed Asset)"
                    icon={Building2}
                    actions={
                      <button type="button" onClick={() => setAssetsTab("list")} className="nmu-btn-secondary py-1.5 text-[12px]">
                        العودة لسجل الأصول ✕
                      </button>
                    }
                  />
                  <form onSubmit={handleCreateAsset} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FieldLabel label="اسم الأصل" required><input value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                      <FieldLabel label="الفئة"><input value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="الموقع"><input value={assetForm.location} onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="تاريخ الشراء"><input type="date" value={assetForm.purchaseDate} onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="التكلفة (EGP)"><input type="number" step="0.01" value={assetForm.grossPurchaseAmount} onChange={(e) => setAssetForm({ ...assetForm, grossPurchaseAmount: e.target.value })} className="nmu-input" /></FieldLabel>
                      <FieldLabel label="مركز التكلفة">
                        <select value={assetForm.costCenterId} onChange={(e) => setAssetForm({ ...assetForm, costCenterId: e.target.value })} className="nmu-input">
                          <option value="">اختر مركز التكلفة</option>
                          {(data?.costCenters || []).map((cc: any) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}
                        </select>
                      </FieldLabel>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => setAssetsTab("list")} className="nmu-btn-secondary">إلغاء</button>
                      <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الأصل الثابت</button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}

          <WorkspaceDirectorySection
            workspaceId={ws}
            onNotify={(m, t) => notify(m, t || "success")}
            onAction={(item) => {
              if (ws === "buying") {
                if (item.linkTo === "Purchase Order") { openNewPoTab(); return true; }
                if (item.linkTo === "Item") { setBuyingTab("items"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
              }
              if (ws === "assets" && item.linkTo === "Asset") {
                openNewAssetTab();
                return true;
              }
              if (ws === "stock") {
                if (item.label === "إذن الصرف") { openIssueTab(); return true; }
                if (item.label === "إذن إضافة") { openReceiptTab(); return true; }
                if (item.label === "نقل أصناف") { openTransferTab(); return true; }
                if (item.linkTo === "Stock Entry") { setSubTab("entries"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Item" || item.linkTo === "Warehouse") { setSubTab("warehouses"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Item Card") { setSubTab("item-card"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Custody Transfer") { openNewCustodyTab(); return true; }
                if (item.linkTo === "Employee Custody Balance") { setSubTab("custody"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
                if (item.linkTo === "Stock Balance") { setSubTab("overview"); window.scrollTo({ top: 0, behavior: "smooth" }); return true; }
              }
              return false;
            }}
          />
        </div>
      )}

      <Toast message={toast?.msg || null} tone={toast?.tone} onClose={() => setToast(null)} />
    </NmuShell>
  );
}

export default function StockModulePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-[#6B7787]">جاري التحميل...</div>}>
      <StockWorkspacesInner />
    </Suspense>
  );
}
