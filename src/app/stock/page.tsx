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
import { ErpWorkspaceView, type ErpOpenTab } from "@/components/ErpWorkspaceView";

type StockWsId = "buying" | "stock" | "assets";

const WS_META: Record<StockWsId, { title: string; breadcrumb: string; subtitle: string; badge: string }> = {
  buying: {
    title: "المشتريات (Buying)",
    breadcrumb: "المشتريات",
    subtitle: "طلبات الأصناف، أوامر الشراء وفق قانون التعاقدات 182/2018، الموردون، وتقارير المشتريات",
    badge: "Buying",
  },
  stock: {
    title: "المخازن (Stock)",
    breadcrumb: "المخازن",
    subtitle: "الـ 26 مخزنًا متخصصًا، الأصناف، أذون الإضافة والصرف ونقل الأصناف، بطاقة الصنف، وعُهد الموظفين",
    badge: "Stock & Item Card",
  },
  assets: {
    title: "الأصول (Assets)",
    breadcrumb: "الأصول",
    subtitle: "سجل الأصول الثابتة، المواقع، الفئات، حركة الأصول، الصيانة، والإهلاك",
    badge: "Assets",
  },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function StockWorkspacesInner() {
  const searchParams = useSearchParams();
  const rawWs = searchParams.get("ws") || "stock";
  const ws: StockWsId = (rawWs in WS_META ? rawWs : "stock") as StockWsId;
  const meta = WS_META[ws];

  // Unified Multi-Tab state for Stock / Buying / Assets (EXACT Intlaq ERP home -> Tabs)
  const [openTabs, setOpenTabs] = useState<ErpOpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: "navy" | "success" | "danger" } | null>(null);

  const [whCatFilter, setWhCatFilter] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [showInlineCreate, setShowInlineCreate] = useState<string | null>(null);

  // Item Card state
  const [cardItemId, setCardItemId] = useState("");
  const [cardWarehouseId, setCardWarehouseId] = useState("");
  const [cardFrom, setCardFrom] = useState("2026-01-01");
  const [cardTo, setCardTo] = useState("2026-12-31");
  const [cardData, setCardData] = useState<any>(null);

  const [printEntry, setPrintEntry] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  // Exact Stock Entry fields (matching erp.nmu.edu.eg custom NMU fields)
  const [entryForm, setEntryForm] = useState({
    entryType: "MATERIAL_ISSUE",
    postingDate: "2026-12-28",
    sourceWarehouseId: "",
    targetWarehouseId: "",
    employeeId: "",
    departmentId: "",
    itemsAttribute: "DURABLE",
    paperPermitNo: "",
    supplierInvoiceNo: "",
    itemId: "",
    qty: "1",
    qtyRequired: "1",
    valuationRate: "",
    serialNo: "",
    remarks: "",
  });

  // Exact Item fields (matching erp.nmu.edu.eg ETA/GPC + Item Group)
  const [itemForm, setItemForm] = useState({
    itemCode: "",
    name: "",
    uom: "جهاز",
    itemAttribute: "DURABLE",
    standardRate: "0",
    reorderLevel: "5",
    defaultWarehouseId: "",
    etaCodeType: "EGS",
    etaItemCode: "",
    gpc: "",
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

  // Exact Purchase Order fields (Law 182/2018 custom_purchase_order_type)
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

  // Reset open tabs cleanly when switching between Buying / Stock / Assets
  useEffect(() => {
    setOpenTabs([]);
    setActiveTabId(null);
    setShowInlineCreate(null);
  }, [ws]);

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
      includeOpening: "true",
      ...(cardWarehouseId ? { warehouseId: cardWarehouseId } : {}),
    });
    const res = await fetch(`/api/stock/item-card?${qs.toString()}`);
    if (res.ok) setCardData(await res.json());
  }, [cardItemId, cardWarehouseId, cardFrom, cardTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeTabObj = openTabs.find((t) => t.id === activeTabId) || null;
  useEffect(() => {
    if (activeTabObj?.linkTo === "Item Card" && cardItemId) {
      loadItemCard();
    }
  }, [activeTabObj, cardItemId, loadItemCard]);

  const totalStockValue = useMemo(() => (data?.stockBalances || []).reduce((s: number, r: any) => s + r.stockValue, 0), [data]);
  const totalAssetValue = useMemo(() => (data?.assets || []).reduce((s: number, r: any) => s + r.currentValue, 0), [data]);
  const leafWarehouses = useMemo(() => (data?.warehouses || []).filter((w: any) => !w.isGroup), [data]);

  const handleOpenTab = useCallback(
    (tab: ErpOpenTab) => {
      // Pre-fill defaults when opening Stock Entry tabs (`إذن إضافة`, `إذن الصرف`, `نقل أصناف`)
      if (tab.label === "إذن إضافة") {
        setEntryForm((f) => ({
          ...f,
          entryType: "MATERIAL_RECEIPT",
          targetWarehouseId: f.targetWarehouseId || leafWarehouses[0]?.id || "",
          itemId: f.itemId || data?.items?.[0]?.id || "",
        }));
      } else if (tab.label === "إذن الصرف" || tab.label === "إذن صرف / عُهدة") {
        setEntryForm((f) => ({
          ...f,
          entryType: "MATERIAL_ISSUE",
          sourceWarehouseId: f.sourceWarehouseId || leafWarehouses[0]?.id || "",
          employeeId: f.employeeId || data?.employees?.[0]?.id || "",
          itemId: f.itemId || data?.items?.[0]?.id || "",
        }));
      } else if (tab.label === "نقل أصناف") {
        setEntryForm((f) => ({
          ...f,
          entryType: "MATERIAL_TRANSFER",
          sourceWarehouseId: f.sourceWarehouseId || leafWarehouses[0]?.id || "",
          targetWarehouseId: f.targetWarehouseId || leafWarehouses[1]?.id || leafWarehouses[0]?.id || "",
          itemId: f.itemId || data?.items?.[0]?.id || "",
        }));
      }
      setOpenTabs((prev) => (prev.some((t) => t.id === tab.id) ? prev : [...prev, tab]));
      setActiveTabId(tab.id);
      setShowInlineCreate(null);
    },
    [data, leafWarehouses]
  );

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

  async function handleCreateStockEntry(e: React.FormEvent) {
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
    setShowInlineCreate(null);
    notify(`تم ترحيل المستند ${out.stockEntry.code} بنجاح`);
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
    setItemForm({ itemCode: "", name: "", uom: "جهاز", itemAttribute: "DURABLE", standardRate: "0", reorderLevel: "5", defaultWarehouseId: "", etaCodeType: "EGS", etaItemCode: "", gpc: "" });
    setShowInlineCreate(null);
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
    setShowInlineCreate(null);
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
    setShowInlineCreate(null);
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
    setShowInlineCreate(null);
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

  // Exact Home Slots matching erp.nmu.edu.eg order
  const numberCardsSlot =
    ws === "stock" && data ? (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="إجمالي قيمة المخزون (Total Stock Value)" value={formatEGP(totalStockValue)} accentColor="#1F7A4D" icon={Package} />
        <KpiCard label="إجمالي المخازن (Total Warehouses)" value={leafWarehouses.length} sublabel="شجرة مخازن جامعة المنصورة الجديدة" accentColor="#0F2239" icon={WarehouseIcon} />
        <KpiCard label="الأصناف النشطة (Total Active Items)" value={data.items.length} accentColor="#931A23" icon={CreditCard} />
      </div>
    ) : null;

  const chartSlot =
    ws === "stock" && data ? (
      <div className="nmu-card p-5">
        <SectionHeader title="Warehouse wise Stock Value — قيمة المخزون حسب المخزن" icon={WarehouseIcon} />
        <div className="h-[220px] w-full" dir="ltr">
          {data.warehouseValues.length === 0 ? (
            <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[12.5px] text-[#6B7787]">
              لا توجد حركات مخزنية بعد — افتح «الأصناف» أو «إذن إضافة» أو «إذن الصرف» من الوصول السريع بالأسفل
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
    ) : ws === "buying" && data ? (
      <div className="nmu-card p-5">
        <SectionHeader title="اتجهات امر الشراء (Purchase Order Trends)" icon={ShoppingCart} />
        <div className="h-[200px] w-full" dir="ltr">
          {data.purchaseOrders.length === 0 ? (
            <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[12.5px] text-[#6B7787]">
              لا توجد أوامر شراء مسجلة بعد — اضغط على «أمر الشراء» في اختصاراتك لإنشاء أول أمر شراء وفق قانون 182
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.purchaseOrders.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
                <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="totalAmount" name="القيمة (EGP)" fill="#931A23" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    ) : ws === "assets" && data ? (
      <div className="nmu-card p-5">
        <SectionHeader title="تحليلات قيمة الأصول (Asset Value Analytics)" subtitle={`إجمالي الأصول: ${data.assets.length} • صافي القيمة الدفترية: ${formatEGP(totalAssetValue)}`} icon={Building2} />
        <div className="h-[200px] w-full" dir="ltr">
          {data.assets.length === 0 ? (
            <div dir="rtl" className="h-full flex items-center justify-center rounded-[8px] bg-[#F8FAFC] border border-dashed border-[#DCE2EB] text-[12.5px] text-[#6B7787]">
              لا توجد أصول ثابتة مسجلة بعد — اضغط على «الأصول» في اختصاراتك لتسجيل الأصول الثابتة
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.assets.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8ECF2" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="currentValue" name="القيمة الدفترية" fill="#1F7A4D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    ) : null;

  // Native Tabs renderer for every core Stock / Buying / Assets DocType & Report
  function renderNativeTab(tab: ErpOpenTab) {
    if (!data) return null;

    // 1. الأصناف (Item — exact erp.nmu.edu.eg Item fields + ETA Details)
    if (tab.linkTo === "Item") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="دليل الأصناف (Items)"
            subtitle="كود الصنف، مجموعة الصنف، وحدة القياس الافتراضية، وبيانات الضرائب المصرية (ETA / GPC)"
            icon={Package}
            actions={
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="بحث..." className="nmu-input pr-8 py-1.5 text-[12px] w-44" />
                </div>
                <button type="button" onClick={() => setShowInlineCreate(showInlineCreate === "item" ? null : "item")} className="nmu-btn-primary py-1.5 text-[12px]">
                  <Plus className="w-4 h-4" /><span>{showInlineCreate === "item" ? "إغلاق النموذج" : "إضافة صنف جديد"}</span>
                </button>
              </div>
            }
          />

          {showInlineCreate === "item" && (
            <form onSubmit={handleCreateItem} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-4">
              <p className="text-[13px] font-extrabold text-[#931A23]">إضافة صنف جديد — تفاصيل الصنف + ETA Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="اسم الصنف (item_name)" required><input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="كود الصنف (item_code)"><input value={itemForm.itemCode} onChange={(e) => setItemForm({ ...itemForm, itemCode: e.target.value })} placeholder="يُولّد تلقائياً" className="nmu-input font-mono" /></FieldLabel>
                <FieldLabel label="وحدة القياس الافتراضية (stock_uom)"><input value={itemForm.uom} onChange={(e) => setItemForm({ ...itemForm, uom: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="صفة الصنف (مستهلك / مستديم)">
                  <select value={itemForm.itemAttribute} onChange={(e) => setItemForm({ ...itemForm, itemAttribute: e.target.value })} className="nmu-input">
                    <option value="DURABLE">مستديم</option>
                    <option value="CONSUMABLE">مستهلك</option>
                  </select>
                </FieldLabel>
                <FieldLabel label="السعر المعياري (EGP)"><input type="number" step="0.01" value={itemForm.standardRate} onChange={(e) => setItemForm({ ...itemForm, standardRate: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="المخزن الافتراضي">
                  <select value={itemForm.defaultWarehouseId} onChange={(e) => setItemForm({ ...itemForm, defaultWarehouseId: e.target.value })} className="nmu-input">
                    <option value="">اختر المخزن</option>
                    {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </FieldLabel>
                <FieldLabel label="ETA Code Type">
                  <select value={itemForm.etaCodeType} onChange={(e) => setItemForm({ ...itemForm, etaCodeType: e.target.value })} className="nmu-input">
                    <option value="EGS">EGS</option>
                    <option value="GS1">GS1</option>
                  </select>
                </FieldLabel>
                <FieldLabel label="ETA Item Code / GPC"><input value={itemForm.etaItemCode} onChange={(e) => setItemForm({ ...itemForm, etaItemCode: e.target.value })} className="nmu-input font-mono" /></FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowInlineCreate(null)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الصنف</button>
              </div>
            </form>
          )}

          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-3 font-bold">كود الصنف</th>
                <th className="text-right py-2.5 px-3 font-bold">اسم الصنف</th>
                <th className="text-right py-2.5 px-3 font-bold">وحدة القياس</th>
                <th className="text-right py-2.5 px-3 font-bold">صفة الصنف</th>
                <th className="text-right py-2.5 px-3 font-bold">ETA Code</th>
                <th className="text-right py-2.5 px-3 font-bold">السعر</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8ECF2]">
              {data.items.length === 0 ? (
                <tr><td colSpan={6} className="py-7 text-center text-[#6B7787]">لا توجد أصناف مسجلة بعد — اضغط &quot;إضافة صنف جديد&quot;.</td></tr>
              ) : (
                data.items
                  .filter((it: any) => !itemSearch || it.name.includes(itemSearch) || it.itemCode.includes(itemSearch))
                  .map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#931A23]">{it.itemCode}</td>
                      <td className="py-2.5 px-3 font-bold">{it.name}</td>
                      <td className="py-2.5 px-3">{it.uom}</td>
                      <td className="py-2.5 px-3"><StatusBadge tone={it.itemAttribute === "DURABLE" ? "info" : "warning"}>{ITEM_ATTRIBUTE_LABELS[it.itemAttribute]}</StatusBadge></td>
                      <td className="py-2.5 px-3 font-mono text-[#6B7787]">{it.etaItemCode || "—"}</td>
                      <td className="py-2.5 px-3 font-bold">{formatEGP(it.standardRate)}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    // 2. قيد المخزون / إذن إضافة / إذن الصرف / نقل أصناف (Exact Stock Entry w/ NMU custom fields!)
    if (tab.linkTo === "Stock Entry") {
      const isDirectAction = tab.label === "إذن إضافة" || tab.label === "إذن الصرف" || tab.label === "نقل أصناف";
      const formOpen = isDirectAction || showInlineCreate === "stock-entry";
      return (
        <div className="space-y-5">
          <div className="nmu-card p-5 space-y-4">
            <SectionHeader
              title={`${tab.label} — قيد المخزون (Stock Entry)`}
              subtitle="مطابق للنظام الأصلي: نوع الإذن، مخزن الصرف/الإضافة، الموظف/صاحب العُهدة، القسم، وصفة الصنف (مستهلك/مستديم)"
              icon={ArrowLeftRight}
              actions={
                !isDirectAction ? (
                  <button type="button" onClick={() => setShowInlineCreate(formOpen ? null : "stock-entry")} className="nmu-btn-primary py-1.5 text-[12px]">
                    <Plus className="w-4 h-4" /><span>{formOpen ? "إخفاء النموذج" : "إذن مخزني جديد"}</span>
                  </button>
                ) : undefined
              }
            />

            {formOpen && (
              <form onSubmit={handleCreateStockEntry} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <FieldLabel label="نوع الإذن (stock_entry_type)" required>
                    <select value={entryForm.entryType} onChange={(e) => setEntryForm({ ...entryForm, entryType: e.target.value })} className="nmu-input">
                      <option value="MATERIAL_RECEIPT">إذن إضافة (Material Receipt)</option>
                      <option value="MATERIAL_ISSUE">إذن صرف (Material Issue)</option>
                      <option value="MATERIAL_TRANSFER">نقل أصناف (Material Transfer)</option>
                      <option value="CUSTODY_RETURN">إذن ارتجاع عُهدة (Custody Return)</option>
                    </select>
                  </FieldLabel>
                  <FieldLabel label="تاريخ الترحيل (posting_date)" required>
                    <input type="date" value={entryForm.postingDate} onChange={(e) => setEntryForm({ ...entryForm, postingDate: e.target.value })} className="nmu-input" required />
                  </FieldLabel>
                  <FieldLabel label="صفة الصنف (custom_items_attribute)">
                    <select value={entryForm.itemsAttribute} onChange={(e) => setEntryForm({ ...entryForm, itemsAttribute: e.target.value })} className="nmu-input">
                      <option value="DURABLE">مستديم</option>
                      <option value="CONSUMABLE">مستهلك</option>
                    </select>
                  </FieldLabel>
                  <FieldLabel label="رقم الإذن / الفاتورة (Document Number)">
                    <input value={entryForm.paperPermitNo} onChange={(e) => setEntryForm({ ...entryForm, paperPermitNo: e.target.value })} className="nmu-input font-mono" />
                  </FieldLabel>

                  {entryForm.entryType !== "MATERIAL_RECEIPT" && (
                    <FieldLabel label="مخزن الصرف الافتراضي (from_warehouse)">
                      <select value={entryForm.sourceWarehouseId} onChange={(e) => setEntryForm({ ...entryForm, sourceWarehouseId: e.target.value })} className="nmu-input">
                        <option value="">اختر المخزن</option>
                        {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                      </select>
                    </FieldLabel>
                  )}

                  {entryForm.entryType !== "MATERIAL_ISSUE" && (
                    <FieldLabel label="مخزن الإضافة الافتراضي (to_warehouse)">
                      <select value={entryForm.targetWarehouseId} onChange={(e) => setEntryForm({ ...entryForm, targetWarehouseId: e.target.value })} className="nmu-input">
                        <option value="">اختر المخزن</option>
                        {leafWarehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                      </select>
                    </FieldLabel>
                  )}

                  <FieldLabel label="الموظف / صاحب العُهدة (custom_employee)">
                    <select value={entryForm.employeeId} onChange={(e) => setEntryForm({ ...entryForm, employeeId: e.target.value })} className="nmu-input">
                      <option value="">بدون ربط بموظف</option>
                      {(data.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                    </select>
                  </FieldLabel>

                  <FieldLabel label="القسم (custom_department)">
                    <select value={entryForm.departmentId} onChange={(e) => setEntryForm({ ...entryForm, departmentId: e.target.value })} className="nmu-input">
                      <option value="">اختر القسم</option>
                      {(data.departments || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </FieldLabel>

                  <FieldLabel label="الصنف" required>
                    <select value={entryForm.itemId} onChange={(e) => setEntryForm({ ...entryForm, itemId: e.target.value })} className="nmu-input" required>
                      <option value="">اختر الصنف</option>
                      {(data.items || []).map((it: any) => <option key={it.id} value={it.id}>{it.itemCode} — {it.name}</option>)}
                    </select>
                  </FieldLabel>
                  <FieldLabel label="الكمية المصرح بها (qty)" required>
                    <input type="number" min="1" value={entryForm.qty} onChange={(e) => setEntryForm({ ...entryForm, qty: e.target.value })} className="nmu-input" required />
                  </FieldLabel>
                  <FieldLabel label="سعر التقييم (EGP)">
                    <input type="number" step="0.01" value={entryForm.valuationRate} onChange={(e) => setEntryForm({ ...entryForm, valuationRate: e.target.value })} placeholder="السعر الافتراضي" className="nmu-input" />
                  </FieldLabel>
                  <FieldLabel label="ملاحظات (custom_remark)">
                    <input value={entryForm.remarks} onChange={(e) => setEntryForm({ ...entryForm, remarks: e.target.value })} className="nmu-input" />
                  </FieldLabel>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="submit" disabled={submitting} className="nmu-btn-primary">ترحيل الإذن المخزني</button>
                </div>
              </form>
            )}

            {printEntry && (
              <div className="p-4 rounded-[8px] bg-[#F8FAFC] border border-[#0F2239]/25 space-y-2">
                <PrintHeader docTitle={STOCK_ENTRY_TYPE_LABELS[printEntry.entryType] || "إذن مخزني"} docCode={printEntry.code} />
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-extrabold text-[#0F2239]">
                    معاينة الطباعة: <span className="font-mono text-[#931A23]">{printEntry.code}</span> ({printEntry.postingDate}) — {formatEGP(printEntry.totalValue)}
                  </p>
                  <div className="flex gap-2 print:hidden">
                    <button type="button" onClick={() => window.print()} className="nmu-btn-primary py-1 text-[11.5px]"><Printer className="w-3.5 h-3.5" /><span>طباعة</span></button>
                    <button type="button" onClick={() => setPrintEntry(null)} className="nmu-btn-secondary py-1 text-[11.5px]">إغلاق ✕</button>
                  </div>
                </div>
              </div>
            )}

            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                  <th className="text-right py-2.5 px-4 font-bold">رقم المستند</th>
                  <th className="text-right py-2.5 px-4 font-bold">نوع الإذن</th>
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
                        <button type="button" onClick={() => setPrintEntry(se)} className="nmu-btn-secondary py-1 px-2 text-[11px]"><Printer className="w-3.5 h-3.5 text-[#931A23]" /></button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 3. المخازن (26 Warehouses)
    if (tab.linkTo === "Warehouse") {
      return (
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
      );
    }

    // 4. بطاقة الصنف (Item Card)
    if (tab.linkTo === "Item Card") {
      return (
        <div className="space-y-4">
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
      );
    }

    // 5. عُهد الموظفين ونقل العُهدة
    if (tab.linkTo === "Employee Custody Balance" || tab.linkTo === "Custody Transfer") {
      const formOpen = tab.linkTo === "Custody Transfer" || showInlineCreate === "custody";
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="رصيد عُهد الموظفين ومحاضر نقل العُهدة"
            icon={UserCheck}
            actions={
              <button type="button" onClick={() => setShowInlineCreate(formOpen ? null : "custody")} className="nmu-btn-primary py-1.5 text-[12px]">
                <ArrowLeftRight className="w-4 h-4" /><span>{formOpen ? "إغلاق النموذج" : "محضر نقل عُهدة"}</span>
              </button>
            }
          />
          {formOpen && (
            <form onSubmit={handleCustodyTransfer} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <FieldLabel label="من الموظف" required><select value={custodyForm.fromEmployeeId} onChange={(e) => setCustodyForm({ ...custodyForm, fromEmployeeId: e.target.value })} className="nmu-input" required><option value="">اختر</option>{(data.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
                <FieldLabel label="إلى الموظف" required><select value={custodyForm.toEmployeeId} onChange={(e) => setCustodyForm({ ...custodyForm, toEmployeeId: e.target.value })} className="nmu-input" required><option value="">اختر</option>{(data.employees || []).map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}</select></FieldLabel>
                <FieldLabel label="الصنف" required><select value={custodyForm.itemId} onChange={(e) => setCustodyForm({ ...custodyForm, itemId: e.target.value })} className="nmu-input" required><option value="">اختر</option>{(data.items || []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}</select></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">اعتماد النقل</button></div>
            </form>
          )}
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
      );
    }

    // 6. أمر الشراء (Purchase Order — Law 182/2018 exact custom_purchase_order_type!)
    if (tab.linkTo === "Purchase Order") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="أوامر الشراء وفق قانون التعاقدات 182/2018 (Purchase Orders)"
            icon={ShoppingCart}
            actions={
              <button type="button" onClick={() => setShowInlineCreate(showInlineCreate === "po" ? null : "po")} className="nmu-btn-primary py-1.5 text-[12px]">
                <Plus className="w-4 h-4" /><span>{showInlineCreate === "po" ? "إغلاق النموذج" : "إضافة أمر شراء جديد"}</span>
              </button>
            }
          />
          {showInlineCreate === "po" && (
            <form onSubmit={handleCreatePO} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FieldLabel label="المورد" required><select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="nmu-input" required><option value="">اختر المورد</option>{(data.suppliers || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></FieldLabel>
                <FieldLabel label="نوع أمر الشراء (قانون 182)"><select value={poForm.procurementMethod} onChange={(e) => setPoForm({ ...poForm, procurementMethod: e.target.value })} className="nmu-input">{Object.entries(PROCUREMENT_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></FieldLabel>
                <FieldLabel label="الصنف" required><select value={poForm.itemId} onChange={(e) => setPoForm({ ...poForm, itemId: e.target.value })} className="nmu-input" required><option value="">اختر الصنف</option>{(data.items || []).map((it: any) => <option key={it.id} value={it.id}>{it.name}</option>)}</select></FieldLabel>
                <FieldLabel label="الكمية" required><input type="number" min="1" value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="السعر (EGP)"><input type="number" step="0.01" value={poForm.rate} onChange={(e) => setPoForm({ ...poForm, rate: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="تاريخ الأمر"><input type="date" value={poForm.orderDate} onChange={(e) => setPoForm({ ...poForm, orderDate: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="مركز التكلفة"><select value={poForm.costCenterId} onChange={(e) => setPoForm({ ...poForm, costCenterId: e.target.value })} className="nmu-input"><option value="">اختر</option>{(data.costCenters || []).map((cc: any) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}</select></FieldLabel>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowInlineCreate(null)} className="nmu-btn-secondary">إلغاء</button>
                <button type="submit" disabled={submitting} className="nmu-btn-primary">إصدار أمر الشراء</button>
              </div>
            </form>
          )}
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
                <th className="text-right py-2.5 px-4 font-bold">رقم الأمر</th>
                <th className="text-right py-2.5 px-4 font-bold">المورد</th>
                <th className="text-right py-2.5 px-4 font-bold">نوع أمر الشراء</th>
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
      );
    }

    // 7. الأصول (Asset & Fixed Asset Register)
    if (tab.linkTo === "Asset" || tab.linkTo === "Fixed Asset Register") {
      return (
        <div className="nmu-card p-5 space-y-4">
          <SectionHeader
            title="سجل الأصول الثابتة والإهلاك (Fixed Asset Register)"
            icon={Building2}
            actions={
              <button type="button" onClick={() => setShowInlineCreate(showInlineCreate === "asset" ? null : "asset")} className="nmu-btn-primary py-1.5 text-[12px]">
                <Plus className="w-4 h-4" /><span>{showInlineCreate === "asset" ? "إغلاق النموذج" : "تسجيل أصل ثابت جديد"}</span>
              </button>
            }
          />
          {showInlineCreate === "asset" && (
            <form onSubmit={handleCreateAsset} className="p-4 rounded-[8px] bg-[#FFFDFD] border border-[#931A23]/25 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <FieldLabel label="اسم الأصل" required><input value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} className="nmu-input" required /></FieldLabel>
                <FieldLabel label="الفئة"><input value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="الموقع"><input value={assetForm.location} onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="التكلفة (EGP)"><input type="number" step="0.01" value={assetForm.grossPurchaseAmount} onChange={(e) => setAssetForm({ ...assetForm, grossPurchaseAmount: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="تاريخ الشراء"><input type="date" value={assetForm.purchaseDate} onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })} className="nmu-input" /></FieldLabel>
                <FieldLabel label="مركز التكلفة"><select value={assetForm.costCenterId} onChange={(e) => setAssetForm({ ...assetForm, costCenterId: e.target.value })} className="nmu-input"><option value="">اختر</option>{(data.costCenters || []).map((cc: any) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}</select></FieldLabel>
              </div>
              <div className="flex justify-end"><button type="submit" disabled={submitting} className="nmu-btn-primary">حفظ الأصل الثابت</button></div>
            </form>
          )}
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
      );
    }

    return null; // Falls back cleanly to universal live Prisma / WorkspaceRecord Tab!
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
              <button
                type="button"
                onClick={() => {
                  handleOpenTab({ id: "Purchase Order::أمر الشراء", label: "أمر الشراء", linkTo: "Purchase Order", type: "DocType" });
                  setShowInlineCreate("po");
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>أمر شراء جديد</span>
              </button>
            ) : ws === "assets" ? (
              <button
                type="button"
                onClick={() => {
                  handleOpenTab({ id: "Asset::الأصول", label: "الأصول", linkTo: "Asset", type: "DocType" });
                  setShowInlineCreate("asset");
                }}
                className="nmu-btn-primary"
              >
                <Plus className="w-4 h-4" /><span>تسجيل أصل ثابت</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleOpenTab({ id: "Stock Entry::إذن إضافة", label: "إذن إضافة", linkTo: "Stock Entry", type: "DocType" })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] bg-white/15 border border-white/30 text-white text-[12px] font-bold hover:bg-white/25"
                >
                  <Plus className="w-4 h-4" /><span>إذن إضافة</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTab({ id: "Stock Entry::إذن الصرف", label: "إذن الصرف", linkTo: "Stock Entry", type: "DocType" })}
                  className="nmu-btn-primary"
                >
                  <Plus className="w-4 h-4" /><span>إذن الصرف</span>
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
        <ErpWorkspaceView
          workspaceId={ws}
          openTabs={openTabs}
          activeTabId={activeTabId}
          onOpenTab={handleOpenTab}
          onSelectTab={setActiveTabId}
          onCloseTab={handleCloseTab}
          numberCardsSlot={numberCardsSlot}
          chartSlot={chartSlot}
          renderNativeTab={renderNativeTab}
          onNotify={notify}
        />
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
