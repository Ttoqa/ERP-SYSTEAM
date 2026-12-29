"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Barcode,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Layers,
  ListChecks,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Trash2,
  XCircle,
} from "lucide-react";
import { FieldLabel, PrintHeader, SectionHeader, StatusBadge } from "@/components/UiPrimitives";
import { DocumentActivityPanel } from "@/components/DocumentActivityPanel";
import { ScopedTabLogs } from "@/components/ScopedTabLogs";
import {
  formatEGP,
  ITEM_ATTRIBUTE_LABELS,
  ITEM_STATUS_OPTIONS,
  STOCK_ENTRY_TYPE_LABELS,
} from "@/lib/format";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface StockEntryWorkspaceTabProps {
  tabLabel: string;
  data: any;
  onReload: () => Promise<void> | void;
  onNotify: (msg: string, tone?: "navy" | "success" | "danger") => void;
}

type FormSubTab = "details" | "additional_costs" | "accounting" | "other_info";
type ViewMode = "list" | "form" | "print";

interface ItemRowState {
  rowKey: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: string;
  quantityRequired: string;
  quantityPermitted: string;
  basicRate: string;
  itemStatus: string;
  remark: string;
  sourceWarehouseId: string;
  targetWarehouseId: string;
  serialNo: string;
  batchNo: string;
  allowZeroValuation: boolean;
  actualQty: number;
  sourceCustodianId: string;
  targetCustodianId: string;
}

interface AdditionalCostState {
  rowKey: string;
  description: string;
  accountId: string;
  amount: string;
}

const STOCK_ENTRY_TYPE_OPTIONS = [
  { entryType: "MATERIAL_RECEIPT", arName: "إذن إضافة", purpose: "Material Receipt" },
  { entryType: "MATERIAL_ISSUE", arName: "إذن صرف", purpose: "Material Issue" },
  { entryType: "MATERIAL_TRANSFER", arName: "نقل أصناف", purpose: "Material Transfer" },
  { entryType: "CUSTODY_RETURN", arName: "إرجاع عهدة", purpose: "Material Receipt" },
];

const NAMING_SERIES_OPTIONS = [
  { value: ".YYYY.-.MM.-", label: ".YYYY.-.MM.- (الافتراضي — مثال: 2026-12-0001)" },
  { value: "MAT-STE-.YYYY.-", label: "MAT-STE-.YYYY.- (قياسي ERPNext)" },
];

function getPrintFormatName(entryType: string, isCustodyReturn?: boolean): string {
  if (isCustodyReturn || entryType === "CUSTODY_RETURN") return "إذن إرجاع عهدة";
  if (entryType === "MATERIAL_RECEIPT") return "إذن إضافة";
  if (entryType === "MATERIAL_ISSUE") return "إذن صرف _3";
  if (entryType === "MATERIAL_TRANSFER") return "Material Transfer Format";
  return "إذن مخزني";
}

function defaultEntryTypeFromTab(tabLabel: string): {
  entryType: string;
  arName: string;
  locked: boolean;
  startInForm: boolean;
} {
  if (tabLabel === "إذن إضافة") {
    return { entryType: "MATERIAL_RECEIPT", arName: "إذن إضافة", locked: true, startInForm: true };
  }
  if (tabLabel === "إذن الصرف" || tabLabel === "إذن صرف / عُهدة") {
    return { entryType: "MATERIAL_ISSUE", arName: "إذن صرف", locked: true, startInForm: true };
  }
  if (tabLabel === "نقل أصناف") {
    return { entryType: "MATERIAL_TRANSFER", arName: "نقل أصناف", locked: true, startInForm: true };
  }
  return { entryType: "MATERIAL_RECEIPT", arName: "إذن إضافة", locked: false, startInForm: false };
}

function makeEmptyRow(defaultTargetWh = "", defaultSourceWh = ""): ItemRowState {
  return {
    rowKey: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    itemId: "",
    itemCode: "",
    itemName: "",
    uom: "وحدة",
    qty: "1",
    quantityRequired: "",
    quantityPermitted: "",
    basicRate: "0",
    itemStatus: "جديد",
    remark: "",
    sourceWarehouseId: defaultSourceWh,
    targetWarehouseId: defaultTargetWh,
    serialNo: "",
    batchNo: "",
    allowZeroValuation: false,
    actualQty: 0,
    sourceCustodianId: "",
    targetCustodianId: "",
  };
}

function nowTimeString(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StockEntryWorkspaceTab({
  tabLabel,
  data,
  onReload,
  onNotify,
}: StockEntryWorkspaceTabProps) {
  const tabPreset = useMemo(() => defaultEntryTypeFromTab(tabLabel), [tabLabel]);
  const leafWarehouses = useMemo(
    () => (data?.warehouses || []).filter((w: any) => !w.isGroup),
    [data]
  );

  const [viewMode, setViewMode] = useState<ViewMode>(tabPreset.startInForm ? "form" : "list");
  const [formSubTab, setFormSubTab] = useState<FormSubTab>("details");
  const [submitting, setSubmitting] = useState(false);
  const [logRefreshKey, setLogRefreshKey] = useState(0);

  // List filters
  const [filterType, setFilterType] = useState<string>(
    tabPreset.locked ? tabPreset.entryType : ""
  );
  const [filterTargetWh, setFilterTargetWh] = useState("");
  const [filterSourceWh, setFilterSourceWh] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Inline helper drawers (ZERO Popups!)
  const [showGetItemsPanel, setShowGetItemsPanel] = useState(false);
  const [getItemsSourceType, setGetItemsSourceType] = useState<
    "PURCHASE_INVOICE" | "PURCHASE_ORDER" | "MATERIAL_REQUEST"
  >("PURCHASE_INVOICE");
  const [selectedSourceDocId, setSelectedSourceDocId] = useState("");

  const [showCustodyReturnPanel, setShowCustodyReturnPanel] = useState(false);
  const [custodyReturnEmpId, setCustodyReturnEmpId] = useState("");

  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [quickSupplierName, setQuickSupplierName] = useState("");
  const [quickSupplierTaxId, setQuickSupplierTaxId] = useState("");

  const [showQuickItem, setShowQuickItem] = useState(false);
  const [quickItemForm, setQuickItemForm] = useState({
    itemCode: "",
    name: "",
    uom: "وحدة",
    itemAttribute: "DURABLE",
    standardRate: "0",
    defaultWarehouseId: "",
  });

  const [showInvDimensions, setShowInvDimensions] = useState(false);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);
  const [barcodeInput, setBarcodeInput] = useState("");

  // Active print preview document
  const [activeDoc, setActiveDoc] = useState<any>(null);

  // Header state (100% matched to erp.nmu.edu.eg Stock Entry)
  const [typeLocked, setTypeLocked] = useState(tabPreset.locked);
  const [header, setHeader] = useState({
    namingSeries: ".YYYY.-.MM.-",
    entryType: tabPreset.entryType,
    stockEntryTypeName: tabPreset.arName,
    company: "جامعة المنصورة الجديدة",
    postingDate: todayDateString(),
    postingTime: nowTimeString(),
    setPostingTime: false,
    inspectionRequired: false,
    applyPutawayRule: false,
    itemsAttribute: "DURABLE", // مستديم | مستهلك
    supplierId: "",
    supplierInvoiceNo: "",
    issueReceiveStock: "",
    paperPermitNo: "",
    employeeId: "",
    orderByName: "",
    departmentId: "",
    sourceWarehouseId: "",
    targetWarehouseId: "",
    defaultSourceEmployeeId: "",
    defaultTargetEmployeeId: "",
    returnAgainstCode: "",
    isCustodyReturn: false,
    referenceSourceType: "",
    referenceSourceCode: "",
    costCenterId: "",
    project: "",
    printHeading: "",
    letterHead: "ترويسة جامعة المنصورة الجديدة الرسمية",
    isOpening: "لا",
    remarks: "",
  });

  const [rows, setRows] = useState<ItemRowState[]>(() => [makeEmptyRow()]);
  const [additionalCosts, setAdditionalCosts] = useState<AdditionalCostState[]>([]);

  // Re-sync when switching tabs (e.g., from إذن إضافة to إذن الصرف)
  useEffect(() => {
    const preset = defaultEntryTypeFromTab(tabLabel);
    setTypeLocked(preset.locked);
    setFilterType(preset.locked ? preset.entryType : "");
    setViewMode(preset.startInForm ? "form" : "list");
    setFormSubTab("details");
    setHeader((h) => ({
      ...h,
      entryType: preset.entryType,
      stockEntryTypeName: preset.arName,
      isCustodyReturn: preset.entryType === "CUSTODY_RETURN",
      returnAgainstCode: "",
      postingDate: todayDateString(),
      postingTime: nowTimeString(),
    }));
  }, [tabLabel]);

  // Stock balance lookup helper
  const balanceLookup = useMemo(() => {
    const map: Record<string, { qty: number; rate: number }> = {};
    for (const b of data?.stockBalances || []) {
      map[`${b.itemId}::${b.warehouseId}`] = { qty: b.qty, rate: b.valuationRate };
    }
    return map;
  }, [data]);

  const itemById = useMemo(() => {
    const map: Record<string, any> = {};
    for (const it of data?.items || []) map[it.id] = it;
    return map;
  }, [data]);

  const isReceipt = header.entryType === "MATERIAL_RECEIPT";
  const isIssue = header.entryType === "MATERIAL_ISSUE";
  const isTransfer = header.entryType === "MATERIAL_TRANSFER";
  const isCustodyRet = header.isCustodyReturn || header.entryType === "CUSTODY_RETURN";

  // Per nmu_app toggle_item_code_visibility: show Qty Required & Qty Permitted ONLY on Material Issue or Custody Return!
  const showIssueQtyColumns = isIssue || isCustodyRet;

  // Live totals calculation (with proportional Additional Costs distribution identical to ERPNext!)
  const computedSummary = useMemo(() => {
    const totalAdditionalCosts =
      Math.round(
        additionalCosts.reduce((s, c) => s + Math.max(0, Number(c.amount) || 0), 0) * 100
      ) / 100;

    const rawRows = rows.map((r) => {
      const qty = Math.max(0, Number(r.qty) || 0);
      const basicRate = Math.max(0, Number(r.basicRate) || 0);
      const basicAmount = Math.round(qty * basicRate * 100) / 100;
      return { rowKey: r.rowKey, qty, basicRate, basicAmount, r };
    });

    const sumBasic = rawRows.reduce((s, x) => s + x.basicAmount, 0);
    const sumQty = rawRows.reduce((s, x) => s + x.qty, 0);

    let distributed = 0;
    const perRow: Record<
      string,
      { basicAmount: number; additionalCost: number; amount: number; valuationRate: number }
    > = {};

    let totalIncomingValue = 0;
    let totalOutgoingValue = 0;

    rawRows.forEach((x, idx) => {
      let addCost = 0;
      if (totalAdditionalCosts > 0 && rawRows.length > 0) {
        addCost =
          idx === rawRows.length - 1
            ? Math.round((totalAdditionalCosts - distributed) * 100) / 100
            : sumBasic > 0
              ? Math.round((x.basicAmount / sumBasic) * totalAdditionalCosts * 100) / 100
              : Math.round((x.qty / Math.max(1, sumQty)) * totalAdditionalCosts * 100) / 100;
        distributed = Math.round((distributed + addCost) * 100) / 100;
      }
      const amount = Math.round((x.basicAmount + addCost) * 100) / 100;
      const valuationRate = x.qty > 0 ? Math.round((amount / x.qty) * 100) / 100 : x.basicRate;
      perRow[x.rowKey] = { basicAmount: x.basicAmount, additionalCost: addCost, amount, valuationRate };

      const hasTarget = !isIssue && Boolean(x.r.targetWarehouseId || header.targetWarehouseId);
      const hasSource = (!isReceipt && !isCustodyRet) && Boolean(x.r.sourceWarehouseId || header.sourceWarehouseId);
      if (hasTarget) totalIncomingValue += amount;
      if (hasSource) totalOutgoingValue += x.basicAmount;
    });

    totalIncomingValue = Math.round(totalIncomingValue * 100) / 100;
    totalOutgoingValue = Math.round(totalOutgoingValue * 100) / 100;
    const valueDifference = Math.round((totalIncomingValue - totalOutgoingValue) * 100) / 100;

    return {
      totalAdditionalCosts,
      totalIncomingValue,
      totalOutgoingValue,
      valueDifference,
      perRow,
    };
  }, [rows, additionalCosts, header.targetWarehouseId, header.sourceWarehouseId, isIssue, isReceipt, isCustodyRet]);

  function resetFormForType(
    entryType: string,
    opts?: { locked?: boolean; returnAgainstCode?: string; employeeId?: string; presetRows?: ItemRowState[] }
  ) {
    const opt = STOCK_ENTRY_TYPE_OPTIONS.find((o) => o.entryType === entryType) || STOCK_ENTRY_TYPE_OPTIONS[0];
    setTypeLocked(Boolean(opts?.locked));
    setFormSubTab("details");
    setExpandedRowKey(null);
    setShowGetItemsPanel(false);
    setHeader({
      namingSeries: ".YYYY.-.MM.-",
      entryType: opt.entryType,
      stockEntryTypeName: opt.arName,
      company: "جامعة المنصورة الجديدة",
      postingDate: todayDateString(),
      postingTime: nowTimeString(),
      setPostingTime: false,
      inspectionRequired: false,
      applyPutawayRule: false,
      itemsAttribute: "DURABLE",
      supplierId: "",
      supplierInvoiceNo: "",
      issueReceiveStock: "",
      paperPermitNo: "",
      employeeId: opts?.employeeId || "",
      orderByName: "",
      departmentId: "",
      sourceWarehouseId: "",
      targetWarehouseId: "",
      defaultSourceEmployeeId: "",
      defaultTargetEmployeeId: opts?.employeeId || "",
      returnAgainstCode: opts?.returnAgainstCode || "",
      isCustodyReturn: opt.entryType === "CUSTODY_RETURN",
      referenceSourceType: "",
      referenceSourceCode: "",
      costCenterId: "",
      project: "",
      printHeading: "",
      letterHead: "ترويسة جامعة المنصورة الجديدة الرسمية",
      isOpening: "لا",
      remarks: "",
    });
    setRows(opts?.presetRows && opts.presetRows.length > 0 ? opts.presetRows : [makeEmptyRow()]);
    setAdditionalCosts([]);
    setViewMode("form");
  }

  // Per nmu_app stock_entry_custom.js: selecting item_code auto-fills item_name, uom, basic_rate, AND default warehouse!
  function handleRowItemChange(rowKey: string, itemId: string) {
    const it = itemById[itemId];
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (!it) {
          return { ...row, itemId: "", itemCode: "", itemName: "", actualQty: 0 };
        }
        const autoTargetWh =
          isReceipt || isTransfer
            ? row.targetWarehouseId || header.targetWarehouseId || it.defaultWarehouseId || ""
            : row.targetWarehouseId;
        const autoSourceWh =
          isIssue || isTransfer
            ? row.sourceWarehouseId || header.sourceWarehouseId || it.defaultWarehouseId || ""
            : row.sourceWarehouseId;
        const lookupWh = isIssue || isTransfer ? autoSourceWh : autoTargetWh;
        const bal = lookupWh ? balanceLookup[`${it.id}::${lookupWh}`] : undefined;

        return {
          ...row,
          itemId: it.id,
          itemCode: it.itemCode,
          itemName: it.name,
          uom: it.uom || "وحدة",
          basicRate: String(bal?.rate || it.standardRate || 0),
          itemStatus: row.itemStatus || it.itemStatus || "جديد",
          targetWarehouseId: autoTargetWh,
          sourceWarehouseId: autoSourceWh,
          actualQty: bal?.qty ?? 0,
        };
      })
    );
  }

  // Sync default warehouses down to rows (matching ERPNext to_warehouse / from_warehouse behavior)
  function handleDefaultTargetWarehouseChange(whId: string) {
    setHeader((h) => ({ ...h, targetWarehouseId: whId }));
    setRows((prev) =>
      prev.map((r) => {
        const nextWh = whId || r.targetWarehouseId;
        const bal = r.itemId && nextWh ? balanceLookup[`${r.itemId}::${nextWh}`] : undefined;
        return {
          ...r,
          targetWarehouseId: whId || r.targetWarehouseId,
          actualQty: isReceipt ? (bal?.qty ?? r.actualQty) : r.actualQty,
        };
      })
    );
  }

  function handleDefaultSourceWarehouseChange(whId: string) {
    setHeader((h) => ({ ...h, sourceWarehouseId: whId }));
    setRows((prev) =>
      prev.map((r) => {
        const nextWh = whId || r.sourceWarehouseId;
        const bal = r.itemId && nextWh ? balanceLookup[`${r.itemId}::${nextWh}`] : undefined;
        return {
          ...r,
          sourceWarehouseId: whId || r.sourceWarehouseId,
          actualQty: !isReceipt ? (bal?.qty ?? r.actualQty) : r.actualQty,
        };
      })
    );
  }

  // Barcode quick scan (scan_barcode field from erp.nmu.edu.eg)
  function handleBarcodeScan(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const query = barcodeInput.trim().toLowerCase();
    if (!query) return;
    const matched = (data?.items || []).find(
      (it: any) =>
        it.itemCode.toLowerCase() === query ||
        (it.etaItemCode && it.etaItemCode.toLowerCase() === query) ||
        it.name.toLowerCase().includes(query)
    );
    if (!matched) {
      onNotify(`لم يتم العثور على صنف مطابق للكود أو الباركود "${barcodeInput}"`, "danger");
      return;
    }

    setRows((prev) => {
      const existingIdx = prev.findIndex((r) => r.itemId === matched.id);
      if (existingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === existingIdx ? { ...r, qty: String((Number(r.qty) || 0) + 1) } : r
        );
      }
      const targetWh = header.targetWarehouseId || matched.defaultWarehouseId || "";
      const sourceWh = header.sourceWarehouseId || matched.defaultWarehouseId || "";
      const lookupWh = isIssue ? sourceWh : targetWh;
      const bal = lookupWh ? balanceLookup[`${matched.id}::${lookupWh}`] : undefined;
      const newRow: ItemRowState = {
        ...makeEmptyRow(targetWh, sourceWh),
        itemId: matched.id,
        itemCode: matched.itemCode,
        itemName: matched.name,
        uom: matched.uom || "وحدة",
        qty: "1",
        basicRate: String(bal?.rate || matched.standardRate || 0),
        itemStatus: matched.itemStatus || "جديد",
        actualQty: bal?.qty ?? 0,
        sourceCustodianId: header.defaultSourceEmployeeId,
        targetCustodianId: header.defaultTargetEmployeeId || header.employeeId,
      };
      // Replace first empty placeholder row if untouched
      if (prev.length === 1 && !prev[0].itemId) return [newRow];
      return [...prev, newRow];
    });
    setBarcodeInput("");
    onNotify(`تمت إضافة الصنف "${matched.name}" عبر مسح الباركود`);
  }

  // "معدل التحديث والتوفر" (Update Rate and Availability button)
  function handleUpdateRateAndAvailability() {
    setRows((prev) =>
      prev.map((r) => {
        if (!r.itemId) return r;
        const it = itemById[r.itemId];
        const whId = isIssue
          ? r.sourceWarehouseId || header.sourceWarehouseId
          : r.targetWarehouseId || header.targetWarehouseId;
        const bal = whId ? balanceLookup[`${r.itemId}::${whId}`] : undefined;
        return {
          ...r,
          basicRate: String(bal?.rate || it?.standardRate || r.basicRate || 0),
          actualQty: bal?.qty ?? 0,
        };
      })
    );
    onNotify("تم تحديث الأسعار والكميات المتاحة بالمخازن بنجاح", "navy");
  }

  // "احصل على العناصر من" (Get Items From Purchase Invoice / Purchase Order / Material Request)
  function handlePullItemsFromSource() {
    if (!selectedSourceDocId) {
      onNotify("اختر المستند المصدر أولاً", "danger");
      return;
    }

    let sourceDoc: any = null;
    let sourceLabel = "";
    if (getItemsSourceType === "PURCHASE_INVOICE") {
      sourceDoc = (data?.purchaseInvoices || []).find((p: any) => p.id === selectedSourceDocId);
      sourceLabel = "Purchase Invoice";
    } else if (getItemsSourceType === "PURCHASE_ORDER") {
      sourceDoc = (data?.purchaseOrders || []).find((p: any) => p.id === selectedSourceDocId);
      sourceLabel = "Purchase Order";
    } else {
      sourceDoc = (data?.materialRequests || []).find((m: any) => m.id === selectedSourceDocId);
      sourceLabel = "Material Request";
    }

    if (!sourceDoc || !Array.isArray(sourceDoc.items) || sourceDoc.items.length === 0) {
      onNotify("هذا المستند لا يحتوي على أصناف قابلة للاستيراد", "danger");
      return;
    }

    const mappedRows: ItemRowState[] = sourceDoc.items
      .filter((li: any) => li.itemId && itemById[li.itemId])
      .map((li: any) => {
        const it = itemById[li.itemId];
        const wh = li.warehouseId || header.targetWarehouseId || it.defaultWarehouseId || "";
        const bal = wh ? balanceLookup[`${it.id}::${wh}`] : undefined;
        return {
          ...makeEmptyRow(wh, header.sourceWarehouseId),
          itemId: it.id,
          itemCode: it.itemCode,
          itemName: it.name,
          uom: it.uom || "وحدة",
          qty: String(li.qty || 1),
          quantityRequired: String(li.qty || 1),
          basicRate: String(li.rate ?? li.estimatedRate ?? it.standardRate ?? 0),
          itemStatus: "جديد",
          actualQty: bal?.qty ?? 0,
        };
      });

    if (mappedRows.length === 0) {
      onNotify("الأصناف في هذا المستند غير مربوطة بدليل الأصناف", "danger");
      return;
    }

    setHeader((h) => ({
      ...h,
      supplierId: sourceDoc.supplierId || h.supplierId,
      supplierInvoiceNo: sourceDoc.supplierInvoiceNo || h.supplierInvoiceNo,
      costCenterId: sourceDoc.costCenterId || h.costCenterId,
      departmentId: sourceDoc.departmentId || h.departmentId,
      referenceSourceType: sourceLabel,
      referenceSourceCode: sourceDoc.code,
    }));
    setRows(mappedRows);
    setShowGetItemsPanel(false);
    setSelectedSourceDocId("");
    onNotify(`تم جلب ${mappedRows.length} صنف من المستند ${sourceDoc.code}`);
  }

  // Free Custody Return (from stock_item_card stock_entry_list.js)
  function handleStartFreeCustodyReturn() {
    if (!custodyReturnEmpId) {
      onNotify("يرجى اختيار الموظف المُرجِع أولاً", "danger");
      return;
    }
    const held = (data?.custodyBalances || []).filter((c: any) => c.employeeId === custodyReturnEmpId);
    if (held.length === 0) {
      onNotify("لا توجد عُهد نشطة مسجلة على هذا الموظف حالياً", "danger");
      return;
    }
    const presetRows: ItemRowState[] = held.map((c: any) => {
      const it = itemById[c.itemId];
      return {
        ...makeEmptyRow(it?.defaultWarehouseId || leafWarehouses[0]?.id || "", ""),
        itemId: c.itemId,
        itemCode: c.itemCode,
        itemName: c.itemName,
        uom: it?.uom || "وحدة",
        qty: String(c.qty),
        quantityRequired: String(c.qty),
        quantityPermitted: String(c.qty),
        basicRate: String(c.unitValue || it?.standardRate || 0),
        itemStatus: "مستعمل",
        targetCustodianId: custodyReturnEmpId,
      };
    });
    setShowCustodyReturnPanel(false);
    resetFormForType("CUSTODY_RETURN", {
      locked: true,
      employeeId: custodyReturnEmpId,
      presetRows,
    });
    onNotify(`تم فتح إذن إرجاع عهدة بـ ${presetRows.length} صنف — يمكنك تعديل الكميات قبل الاعتماد`, "navy");
  }

  // Linked Custody Return from a Submitted Material Issue (stock_item_card custody_add_issue_button)
  function handleReturnFromIssue(issueEntry: any) {
    const presetRows: ItemRowState[] = (issueEntry.items || []).map((li: any) => ({
      ...makeEmptyRow(li.sourceWarehouseId || issueEntry.sourceWarehouseId || leafWarehouses[0]?.id || "", ""),
      itemId: li.itemId,
      itemCode: li.item?.itemCode || "",
      itemName: li.item?.name || "",
      uom: li.uom || li.item?.uom || "وحدة",
      qty: String(li.qty),
      quantityRequired: String(li.qty),
      quantityPermitted: String(li.qty),
      basicRate: String(li.valuationRate ?? li.basicRate ?? 0),
      itemStatus: "مستعمل",
      remark: `إرجاع مقابل ${issueEntry.code}`,
      targetCustodianId: issueEntry.employeeId || "",
    }));
    resetFormForType("CUSTODY_RETURN", {
      locked: true,
      returnAgainstCode: issueEntry.code,
      employeeId: issueEntry.employeeId || "",
      presetRows,
    });
    onNotify(`تم إنشاء مسودة إرجاع عهدة مرتبطة بالإذن ${issueEntry.code}`, "navy");
  }

  // Inline Quick Supplier creation (zero dummy data, zero popups)
  async function handleQuickCreateSupplier() {
    if (!quickSupplierName.trim()) return onNotify("أدخل اسم المورد", "danger");
    setSubmitting(true);
    const res = await fetch("/api/stock/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_SUPPLIER",
        name: quickSupplierName.trim(),
        taxId: quickSupplierTaxId.trim() || undefined,
      }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return onNotify(out.error || "تعذر إضافة المورد", "danger");
    setHeader((h) => ({ ...h, supplierId: out.supplier.id }));
    setQuickSupplierName("");
    setQuickSupplierTaxId("");
    setShowQuickSupplier(false);
    onNotify(`تم إضافة المورد "${out.supplier.name}" وربطه بالإذن`);
    await onReload();
  }

  // Inline Quick Item creation (zero dummy data, zero popups)
  async function handleQuickCreateItem() {
    if (!quickItemForm.name.trim()) return onNotify("أدخل اسم الصنف", "danger");
    setSubmitting(true);
    const res = await fetch("/api/stock/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_ITEM", ...quickItemForm }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) return onNotify(out.error || "تعذر إضافة الصنف", "danger");
    const created = out.item;
    setShowQuickItem(false);
    setQuickItemForm({
      itemCode: "",
      name: "",
      uom: "وحدة",
      itemAttribute: "DURABLE",
      standardRate: "0",
      defaultWarehouseId: "",
    });
    await onReload();
    // Auto-append created item into the grid
    setRows((prev) => {
      const targetWh = header.targetWarehouseId || created.defaultWarehouseId || "";
      const newRow: ItemRowState = {
        ...makeEmptyRow(targetWh, header.sourceWarehouseId),
        itemId: created.id,
        itemCode: created.itemCode,
        itemName: created.name,
        uom: created.uom || "وحدة",
        qty: "1",
        basicRate: String(created.standardRate || 0),
        itemStatus: "جديد",
      };
      if (prev.length === 1 && !prev[0].itemId) return [newRow];
      return [...prev, newRow];
    });
    onNotify(`تم إضافة الصنف "${created.name}" وإدراجه في جدول الأصناف`);
  }

  // Save Draft or Save & Submit
  async function handleSaveEntry(targetStatus: "DRAFT" | "SUBMITTED") {
    const validRows = rows.filter((r) => r.itemId && Number(r.qty) > 0);
    if (validRows.length === 0) {
      onNotify("يرجى اختيار صنف واحد على الأقل بكمية أكبر من صفر في جدول الأصناف", "danger");
      setFormSubTab("details");
      return;
    }

    if (isReceipt || isCustodyRet) {
      const missingWh = validRows.find((r) => !r.targetWarehouseId && !header.targetWarehouseId);
      if (missingWh) {
        onNotify("يرجى تحديد «مخزن الإضافة الافتراضي» أو مخزن الإضافة في تفاصيل الصف", "danger");
        setFormSubTab("details");
        return;
      }
    }
    if (isIssue) {
      const missingWh = validRows.find((r) => !r.sourceWarehouseId && !header.sourceWarehouseId);
      if (missingWh) {
        onNotify("يرجى تحديد «مخزن الصرف الافتراضي» أو مخزن الصرف في تفاصيل الصف", "danger");
        setFormSubTab("details");
        return;
      }
    }
    if (isTransfer) {
      const missingWh = validRows.find(
        (r) =>
          (!r.sourceWarehouseId && !header.sourceWarehouseId) ||
          (!r.targetWarehouseId && !header.targetWarehouseId)
      );
      if (missingWh) {
        onNotify("يرجى تحديد مخزن الصرف ومخزن الإضافة لنقل الأصناف", "danger");
        setFormSubTab("details");
        return;
      }
    }

    setSubmitting(true);
    const accountsById = Object.fromEntries((data?.accounts || []).map((a: any) => [a.id, a]));
    const payload = {
      ...header,
      status: targetStatus,
      items: validRows.map((r) => ({
        itemId: r.itemId,
        uom: r.uom,
        sourceWarehouseId: r.sourceWarehouseId || header.sourceWarehouseId || null,
        targetWarehouseId: r.targetWarehouseId || header.targetWarehouseId || null,
        qty: Number(r.qty),
        quantityRequired: r.quantityRequired ? Number(r.quantityRequired) : null,
        quantityPermitted: r.quantityPermitted ? Number(r.quantityPermitted) : null,
        basicRate: Number(r.basicRate || 0),
        allowZeroValuation: r.allowZeroValuation,
        itemStatus: r.itemStatus || "جديد",
        remark: r.remark || null,
        serialNo: r.serialNo || null,
        batchNo: r.batchNo || null,
        sourceCustodianId: r.sourceCustodianId || header.defaultSourceEmployeeId || null,
        targetCustodianId: r.targetCustodianId || header.defaultTargetEmployeeId || header.employeeId || null,
      })),
      additionalCosts: additionalCosts
        .filter((c) => Number(c.amount) > 0 || c.description.trim())
        .map((c) => ({
          description: c.description.trim() || "تكلفة إضافية",
          accountId: c.accountId || undefined,
          accountName: c.accountId ? accountsById[c.accountId]?.name : undefined,
          amount: Number(c.amount) || 0,
        })),
    };

    const res = await fetch("/api/stock/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      onNotify(out.error || "تعذر حفظ الإذن المخزني", "danger");
      return;
    }

    onNotify(
      targetStatus === "DRAFT"
        ? `تم حفظ المسودة ${out.stockEntry.code} بنجاح`
        : `تم ترحيل واعتماد ${out.stockEntry.stockEntryTypeName} رقم ${out.stockEntry.code} بنجاح`
    );
    await onReload();
    setLogRefreshKey((k) => k + 1);
    setActiveDoc(out.stockEntry);
    setViewMode("print");
  }

  async function handleDocAction(entry: any, action: "SUBMIT" | "CANCEL" | "DELETE") {
    setSubmitting(true);
    let res: Response;
    if (action === "DELETE") {
      res = await fetch(`/api/stock/entries?id=${encodeURIComponent(entry.id)}`, {
        method: "DELETE",
      });
    } else {
      res = await fetch("/api/stock/entries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, action }),
      });
    }
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      onNotify(out.error || "تعذر تنفيذ الإجراء", "danger");
      return;
    }
    if (action === "SUBMIT") {
      onNotify(`تم اعتماد وترحيل المستند ${entry.code} وتحديث أرصدة المخازن`);
      if (activeDoc?.id === entry.id) setActiveDoc(out.stockEntry);
    } else if (action === "CANCEL") {
      onNotify(`تم إلغاء المستند ${entry.code} وعكس حركته المخزنية`, "navy");
      if (activeDoc?.id === entry.id) setActiveDoc(out.stockEntry);
    } else {
      onNotify(`تم حذف المسودة ${entry.code}`, "navy");
      if (activeDoc?.id === entry.id) {
        setActiveDoc(null);
        setViewMode("list");
      }
    }
    await onReload();
    setLogRefreshKey((k) => k + 1);
  }

  async function handleAutoConvert(action: "RECEIPT_TO_INVOICE" | "RECEIPT_TO_ASSETS", entry: any) {
    setSubmitting(true);
    try {
      const res = await fetch("/api/automation/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, stockEntryId: entry.id }),
      });
      const out = await res.json();
      if (!res.ok) {
        onNotify(out.error || "تعذر تنفيذ التحويل الآلي", "danger");
        return;
      }
      onNotify(out.message || "تم التحويل الآلي بنجاح", "success");
      await onReload();
      setLogRefreshKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  }

  const filteredEntries = useMemo(() => {
    return (data?.stockEntries || []).filter((se: any) => {
      if (filterType && se.entryType !== filterType) return false;
      if (filterTargetWh && se.targetWarehouseId !== filterTargetWh) return false;
      if (filterSourceWh && se.sourceWarehouseId !== filterSourceWh) return false;
      if (filterStatus && se.status !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          se.code,
          se.stockEntryTypeName,
          se.supplier?.name,
          se.supplierInvoiceNo,
          se.paperPermitNo,
          se.issueReceiveStock,
          se.employee?.fullName,
          se.targetWarehouse?.name,
          se.sourceWarehouse?.name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filterType, filterTargetWh, filterSourceWh, filterStatus, searchQuery]);

  // =========================================================================
  // VIEW 3: OFFICIAL PRINT PREVIEW (nmu_app exact format: إذن إضافة / إذن صرف _3)
  // =========================================================================
  if (viewMode === "print" && activeDoc) {
    const printFormatLabel = getPrintFormatName(activeDoc.entryType, activeDoc.isCustodyReturn);
    const parsedAdditionalCosts: Array<{ description: string; accountName?: string; amount: number }> =
      (() => {
        try {
          return activeDoc.additionalCostsJson ? JSON.parse(activeDoc.additionalCostsJson) : [];
        } catch {
          return [];
        }
      })();
    const docIsIssueOrReturn = activeDoc.entryType === "MATERIAL_ISSUE" || activeDoc.isCustodyReturn;

    return (
      <div className="space-y-4">
        {/* Non-print action toolbar */}
        <div className="nmu-card p-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#0F2239] text-white text-[12px] font-bold">
              <Printer className="w-3.5 h-3.5" />
              <span>قالب الطباعة: {printFormatLabel}</span>
            </span>
            <span className="font-mono text-[13px] font-extrabold text-[#931A23]">{activeDoc.code}</span>
            <StatusBadge
              tone={
                activeDoc.status === "SUBMITTED"
                  ? "success"
                  : activeDoc.status === "DRAFT"
                    ? "warning"
                    : "danger"
              }
            >
              {activeDoc.status === "SUBMITTED"
                ? "معتمد ومرحل (Submitted)"
                : activeDoc.status === "DRAFT"
                  ? "مسودة (Draft)"
                  : "ملغي (Cancelled)"}
            </StatusBadge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeDoc.status === "DRAFT" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDocAction(activeDoc, "SUBMIT")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#1F7A4D] text-white text-[12px] font-bold hover:bg-[#17613d]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>اعتماد وترحيل الإذن</span>
              </button>
            )}
            {activeDoc.status === "SUBMITTED" && activeDoc.entryType === "MATERIAL_RECEIPT" && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAutoConvert("RECEIPT_TO_INVOICE", activeDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#008B9B] text-white text-[12px] font-bold hover:bg-[#007381]"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>تحويل لفاتورة مشتريات (نموذج 41)</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAutoConvert("RECEIPT_TO_ASSETS", activeDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#0F2239] text-white text-[12px] font-bold hover:bg-[#1e3554]"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>تسجيل كأصول ثابتة</span>
                </button>
              </>
            )}
            {activeDoc.status === "SUBMITTED" && activeDoc.entryType === "MATERIAL_ISSUE" && (
              <button
                type="button"
                onClick={() => handleReturnFromIssue(activeDoc)}
                className="nmu-btn-secondary py-1.5 text-[12px]"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#931A23]" />
                <span>إرجاع عهدة</span>
              </button>
            )}
            {activeDoc.status === "SUBMITTED" && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDocAction(activeDoc, "CANCEL")}
                className="nmu-btn-secondary py-1.5 text-[12px] text-[#931A23]"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>إلغاء الإذن</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="nmu-btn-primary py-1.5 text-[12px]"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة ({printFormatLabel})</span>
            </button>
            <button
              type="button"
              onClick={() => resetFormForType(tabPreset.entryType, { locked: tabPreset.locked })}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إذن جديد</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <span>القائمة</span>
            </button>
          </div>
        </div>

        {/* Official NMU Printable Document */}
        <div className="nmu-card p-6 sm:p-8 bg-white space-y-6 border border-[#DCE2EB]">
          <PrintHeader
            docTitle={activeDoc.printHeading || printFormatLabel}
            docCode={activeDoc.code}
          />

          {/* Institutional Letterhead Banner (visible on screen + print) */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0F2239] pb-4">
            <div>
              <p className="text-[11px] font-bold text-[#931A23]">
                {activeDoc.letterHead || "جامعة المنصورة الجديدة — إدارة المخازن والمشتريات"}
              </p>
              <h2 className="text-[20px] font-extrabold text-[#0F2239] mt-0.5">
                {activeDoc.printHeading || printFormatLabel}
              </h2>
              <p className="text-[12px] text-[#6B7787] mt-0.5">
                الشركة: {activeDoc.company || "جامعة المنصورة الجديدة"} • سلسلة التسمية:{" "}
                <span className="font-mono">{activeDoc.namingSeries}</span>
              </p>
            </div>
            <div className="text-left sm:text-right bg-[#F7F8FA] border border-[#E8ECF2] rounded-[8px] px-4 py-2.5 text-[12px] space-y-1">
              <p>
                <span className="text-[#6B7787]">رقم الإذن: </span>
                <span className="font-mono font-extrabold text-[#931A23]">{activeDoc.code}</span>
              </p>
              <p>
                <span className="text-[#6B7787]">تاريخ ووقت الترحيل: </span>
                <span className="font-mono font-bold text-[#0F2239]">
                  {activeDoc.postingDate} — {activeDoc.postingTime || "09:00:00"}
                </span>
              </p>
              <p>
                <span className="text-[#6B7787]">صفة الصنف: </span>
                <span className="font-bold text-[#0F2239]">
                  {ITEM_ATTRIBUTE_LABELS[activeDoc.itemsAttribute] || activeDoc.itemsAttribute}
                </span>
              </p>
            </div>
          </div>

          {/* Document Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[12.5px] bg-[#FAFBFD] border border-[#E8ECF2] rounded-[8px] p-4">
            <div>
              <span className="text-[#6B7787] block text-[11px]">نوع الإذن (Stock Entry Type)</span>
              <span className="font-bold text-[#0F2239]">
                {activeDoc.stockEntryTypeName || STOCK_ENTRY_TYPE_LABELS[activeDoc.entryType]}
              </span>
            </div>
            {activeDoc.targetWarehouse && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">مخزن الإضافة الافتراضي</span>
                <span className="font-bold text-[#0F2239]">{activeDoc.targetWarehouse.name}</span>
              </div>
            )}
            {activeDoc.sourceWarehouse && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">مخزن الصرف الافتراضي</span>
                <span className="font-bold text-[#0F2239]">{activeDoc.sourceWarehouse.name}</span>
              </div>
            )}
            {activeDoc.supplier && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">اسم المورد</span>
                <span className="font-bold text-[#0F2239]">{activeDoc.supplier.name}</span>
              </div>
            )}
            {activeDoc.supplierInvoiceNo && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">رقم الفاتورة</span>
                <span className="font-mono font-bold text-[#0F2239]">
                  {activeDoc.supplierInvoiceNo}
                </span>
              </div>
            )}
            {activeDoc.issueReceiveStock && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">Issue / Receive Stock</span>
                <span className="font-mono font-bold text-[#0F2239]">
                  {activeDoc.issueReceiveStock}
                </span>
              </div>
            )}
            {activeDoc.paperPermitNo && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">Document Number</span>
                <span className="font-mono font-bold text-[#0F2239]">{activeDoc.paperPermitNo}</span>
              </div>
            )}
            {activeDoc.employee && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">
                  {activeDoc.isCustodyReturn ? "الموظف المُرجِع" : "الموظف / صاحب العُهدة"}
                </span>
                <span className="font-bold text-[#0F2239]">{activeDoc.employee.fullName}</span>
              </div>
            )}
            {activeDoc.department && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">القسم</span>
                <span className="font-bold text-[#0F2239]">{activeDoc.department.name}</span>
              </div>
            )}
            {activeDoc.costCenter && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">مركز التكلفة</span>
                <span className="font-bold text-[#0F2239]">{activeDoc.costCenter.name}</span>
              </div>
            )}
            {activeDoc.returnAgainstCode && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">العودة مقابل</span>
                <span className="font-mono font-bold text-[#931A23]">
                  {activeDoc.returnAgainstCode}
                </span>
              </div>
            )}
            {activeDoc.referenceSourceCode && (
              <div>
                <span className="text-[#6B7787] block text-[11px]">مستورد من</span>
                <span className="font-mono font-bold text-[#008B9B]">
                  {activeDoc.referenceSourceType} — {activeDoc.referenceSourceCode}
                </span>
              </div>
            )}
          </div>

          {/* Exact 8-column Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border border-[#DCE2EB]">
              <thead>
                <tr className="bg-[#0F2239] text-white">
                  <th className="py-2.5 px-2.5 text-right font-bold">#</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">كود الصنف</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">اسم الصنف</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">وحدة القياس</th>
                  {docIsIssueOrReturn && (
                    <>
                      <th className="py-2.5 px-2.5 text-right font-bold">الكمية المطلوبة</th>
                      <th className="py-2.5 px-2.5 text-right font-bold">الكمية المصرح بها</th>
                    </>
                  )}
                  <th className="py-2.5 px-2.5 text-right font-bold">الكمية</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">سعر الوحدة</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">المبلغ الأساسي</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">حالة الصنف</th>
                  <th className="py-2.5 px-2.5 text-right font-bold">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8ECF2]">
                {(activeDoc.items || []).map((li: any, idx: number) => (
                  <tr key={li.id || idx} className="hover:bg-[#FAFBFD]">
                    <td className="py-2 px-2.5 font-mono text-[#6B7787]">{idx + 1}</td>
                    <td className="py-2 px-2.5 font-mono font-bold text-[#931A23]">
                      {li.item?.itemCode}
                    </td>
                    <td className="py-2 px-2.5 font-bold text-[#0F2239]">
                      {li.item?.name}
                      {li.targetWarehouse && (
                        <span className="block text-[10.5px] font-normal text-[#6B7787]">
                          مخزن الإضافة: {li.targetWarehouse.name}
                        </span>
                      )}
                      {li.serialNo && (
                        <span className="block text-[10.5px] font-mono text-[#008B9B]">
                          SN: {li.serialNo}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2.5">{li.uom || li.item?.uom}</td>
                    {docIsIssueOrReturn && (
                      <>
                        <td className="py-2 px-2.5 font-mono">{li.quantityRequired ?? "—"}</td>
                        <td className="py-2 px-2.5 font-mono">{li.quantityPermitted ?? "—"}</td>
                      </>
                    )}
                    <td className="py-2 px-2.5 font-mono font-extrabold text-[#0F2239]">{li.qty}</td>
                    <td className="py-2 px-2.5 font-mono">{formatEGP(li.basicRate || li.valuationRate)}</td>
                    <td className="py-2 px-2.5 font-mono font-bold">
                      {formatEGP(li.basicAmount || li.amount)}
                    </td>
                    <td className="py-2 px-2.5">{li.itemStatus || "جديد"}</td>
                    <td className="py-2 px-2.5 text-[#556171]">{li.remark || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {parsedAdditionalCosts.length > 0 && (
            <div className="rounded-[8px] border border-[#E8ECF2] p-3.5 bg-[#FAFBFD]">
              <p className="text-[12px] font-extrabold text-[#0F2239] mb-2">
                تكاليف إضافية موزّعة على تقييم الأصناف
              </p>
              <div className="space-y-1 text-[12px]">
                {parsedAdditionalCosts.map((c, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {c.description}
                      {c.accountName ? ` (${c.accountName})` : ""}
                    </span>
                    <span className="font-mono font-bold">{formatEGP(c.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Totals Box */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F7F8FA] border border-[#E8ECF2] rounded-[8px] p-4 text-[12.5px]">
            <div>
              <span className="text-[#6B7787] block text-[11px]">
                إجمالي قيمة الإضافة (Total Incoming Value)
              </span>
              <span className="font-mono text-[15px] font-extrabold text-[#1F7A4D]">
                {formatEGP(activeDoc.totalIncomingValue || activeDoc.totalValue)}
              </span>
            </div>
            <div>
              <span className="text-[#6B7787] block text-[11px]">
                إجمالي قيمة المنصرف (Total Outgoing Value)
              </span>
              <span className="font-mono text-[15px] font-extrabold text-[#931A23]">
                {formatEGP(activeDoc.totalOutgoingValue || 0)}
              </span>
            </div>
            <div>
              <span className="text-[#6B7787] block text-[11px]">
                فرق القيمة (Value Difference)
              </span>
              <span className="font-mono text-[15px] font-extrabold text-[#0F2239]">
                {formatEGP(activeDoc.valueDifference ?? activeDoc.totalValue)}
              </span>
            </div>
          </div>

          {activeDoc.remarks && (
            <div className="text-[12px] text-[#374151] border-t border-[#E8ECF2] pt-3">
              <strong className="text-[#0F2239]">ملاحظات عامة: </strong>
              {activeDoc.remarks}
            </div>
          )}

          {/* Official NMU Approval Signatures */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-dashed border-[#CBD5E1] text-center text-[12px]">
            <div>
              <p className="font-bold text-[#0F2239]">أمين المخزن المختص</p>
              <p className="mt-8 border-t border-[#94A0B0] pt-1 text-[#6B7787]">التوقيع والتاريخ</p>
            </div>
            <div>
              <p className="font-bold text-[#0F2239]">لجنة الفحص والاستلام</p>
              <p className="mt-8 border-t border-[#94A0B0] pt-1 text-[#6B7787]">التوقيع والتاريخ</p>
            </div>
            <div>
              <p className="font-bold text-[#0F2239]">مدير إدارة المخازن</p>
              <p className="mt-8 border-t border-[#94A0B0] pt-1 text-[#6B7787]">التوقيع والتاريخ</p>
            </div>
            <div>
              <p className="font-bold text-[#0F2239]">اعتماد أمين عام الجامعة</p>
              <p className="mt-8 border-t border-[#94A0B0] pt-1 text-[#6B7787]">الختم والاعتماد</p>
            </div>
          </div>
        </div>

        {/* Inline Approval Workflow, Real File Attachments & Audit Trail (ZERO Popups!) */}
        <DocumentActivityPanel
          docType="Stock Entry"
          docId={activeDoc.id}
          docCode={activeDoc.code}
          docTitle={`${activeDoc.stockEntryTypeName || "إذن مخزني"} — ${activeDoc.code}`}
          amount={activeDoc.totalIncomingValue || activeDoc.totalValue || 0}
          href="/stock?ws=stock"
          refreshKey={logRefreshKey}
          onNotify={onNotify}
          onStatusChanged={() => {
            setLogRefreshKey((k) => k + 1);
            onReload();
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: EXACT TABBED FORM (4 Tabs: تفاصيل | تكاليف إضافية | أبعاد المحاسبة | معلومات أخرى)
  // =========================================================================
  if (viewMode === "form") {
    const sourceDocs =
      getItemsSourceType === "PURCHASE_INVOICE"
        ? data?.purchaseInvoices || []
        : getItemsSourceType === "PURCHASE_ORDER"
          ? data?.purchaseOrders || []
          : data?.materialRequests || [];

    return (
      <div className="space-y-4">
        {/* Top Action Bar (ZERO Popups — matches erp.nmu.edu.eg Form Toolbar) */}
        <div className="nmu-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-9 h-9 rounded-[8px] bg-[#931A23]/10 text-[#931A23] flex items-center justify-center">
              <ArrowLeftRight className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[15px] font-extrabold text-[#0F2239]">
                  {header.stockEntryTypeName} جديد
                </h2>
                <StatusBadge tone="warning">غير محفوظ</StatusBadge>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                  {header.namingSeries}
                </span>
              </div>
              <p className="text-[11.5px] text-[#6B7787]">
                قالب الطباعة المعتمد: <strong>{getPrintFormatName(header.entryType, header.isCustodyReturn)}</strong>
                {header.referenceSourceCode ? ` • مستورد من ${header.referenceSourceCode}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowGetItemsPanel((v) => !v);
                setShowQuickItem(false);
                setShowQuickSupplier(false);
              }}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <Download className="w-3.5 h-3.5 text-[#008B9B]" />
              <span>احصل على العناصر من</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowQuickItem((v) => !v);
                setShowGetItemsPanel(false);
              }}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F2239]" />
              <span>صنف جديد</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSaveEntry("DRAFT")}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <Save className="w-3.5 h-3.5 text-[#0F2239]" />
              <span>حفظ كمسودة</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSaveEntry("SUBMITTED")}
              className="nmu-btn-primary py-1.5 text-[12px]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? "جاري الترحيل..." : "حفظ وترحيل"}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>السجل ({filteredEntries.length})</span>
            </button>
          </div>
        </div>

        {/* Custody Return orange guidance banner (verbatim from stock_item_card stock_entry.js) */}
        {isCustodyRet && !header.returnAgainstCode && (
          <div className="rounded-[8px] border border-[#D97706]/40 bg-[#FFFBEB] px-4 py-3 text-[12.5px] text-[#92400E]">
            <strong>إرجاع حر:</strong> سعر الإرجاع متوسط مرجَّح لقيم صرف هذا الصنف للموظف، وقد يختلف عمّا صُرف فعلًا. الإرجاع من إذن الصرف (زرار «إرجاع عهدة» على الإذن) هو الطريق الدقيق.
          </div>
        )}

        {/* Inline "احصل على العناصر من" (Get Items From) Panel — ZERO Popups! */}
        {showGetItemsPanel && (
          <div className="nmu-card p-4 border-[#008B9B]/35 bg-[#F4FBFD] space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-extrabold text-[#0F2239]">
                احصل على العناصر من (Get Items From)
              </p>
              <button
                type="button"
                onClick={() => setShowGetItemsPanel(false)}
                className="text-[12px] text-[#6B7787] hover:text-[#931A23]"
              >
                إغلاق ✕
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <FieldLabel label="نوع المستند المصدر">
                <select
                  value={getItemsSourceType}
                  onChange={(e) => {
                    setGetItemsSourceType(e.target.value as any);
                    setSelectedSourceDocId("");
                  }}
                  className="nmu-input bg-white"
                >
                  <option value="PURCHASE_INVOICE">
                    فاتورة مشتريات ({(data?.purchaseInvoices || []).length})
                  </option>
                  <option value="PURCHASE_ORDER">
                    أمر شراء ({(data?.purchaseOrders || []).length})
                  </option>
                  <option value="MATERIAL_REQUEST">
                    طلب أصناف ({(data?.materialRequests || []).length})
                  </option>
                </select>
              </FieldLabel>
              <FieldLabel label="اختر المستند">
                <select
                  value={selectedSourceDocId}
                  onChange={(e) => setSelectedSourceDocId(e.target.value)}
                  className="nmu-input bg-white"
                >
                  <option value="">
                    {sourceDocs.length === 0 ? "لا توجد مستندات مسجلة من هذا النوع بعد" : "اختر المستند..."}
                  </option>
                  {sourceDocs.map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.code} {d.supplier?.name ? `— ${d.supplier.name}` : ""} ({d.items?.length || 0} صنف)
                    </option>
                  ))}
                </select>
              </FieldLabel>
              <button
                type="button"
                onClick={handlePullItemsFromSource}
                disabled={!selectedSourceDocId}
                className="nmu-btn-primary py-2 text-[12.5px] justify-center"
              >
                <Download className="w-4 h-4" />
                <span>جلب الأصناف إلى الجدول</span>
              </button>
            </div>
          </div>
        )}

        {/* Inline Quick Item Panel (when user needs to register a new Item while creating إذن إضافة) */}
        {showQuickItem && (
          <div className="nmu-card p-4 border-[#931A23]/30 bg-[#FFFDFD] space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-extrabold text-[#931A23]">
                إضافة صنف جديد وإدراجه مباشرة في إذن الإضافة
              </p>
              <button
                type="button"
                onClick={() => setShowQuickItem(false)}
                className="text-[12px] text-[#6B7787] hover:text-[#931A23]"
              >
                إغلاق ✕
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
              <FieldLabel label="اسم الصنف" required>
                <input
                  value={quickItemForm.name}
                  onChange={(e) => setQuickItemForm({ ...quickItemForm, name: e.target.value })}
                  className="nmu-input"
                  placeholder="مثال: جهاز حاسب آلي"
                />
              </FieldLabel>
              <FieldLabel label="كود الصنف">
                <input
                  value={quickItemForm.itemCode}
                  onChange={(e) => setQuickItemForm({ ...quickItemForm, itemCode: e.target.value })}
                  className="nmu-input font-mono"
                  placeholder="تلقائي"
                />
              </FieldLabel>
              <FieldLabel label="وحدة القياس">
                <input
                  value={quickItemForm.uom}
                  onChange={(e) => setQuickItemForm({ ...quickItemForm, uom: e.target.value })}
                  className="nmu-input"
                />
              </FieldLabel>
              <FieldLabel label="السعر الافتراضي">
                <input
                  type="number"
                  step="0.01"
                  value={quickItemForm.standardRate}
                  onChange={(e) =>
                    setQuickItemForm({ ...quickItemForm, standardRate: e.target.value })
                  }
                  className="nmu-input font-mono"
                />
              </FieldLabel>
              <FieldLabel label="المخزن الافتراضي">
                <select
                  value={quickItemForm.defaultWarehouseId}
                  onChange={(e) =>
                    setQuickItemForm({ ...quickItemForm, defaultWarehouseId: e.target.value })
                  }
                  className="nmu-input"
                >
                  <option value="">اختر المخزن</option>
                  {leafWarehouses.map((w: any) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </FieldLabel>
              <button
                type="button"
                disabled={submitting}
                onClick={handleQuickCreateItem}
                className="nmu-btn-primary py-2 text-[12px] justify-center"
              >
                <Plus className="w-4 h-4" />
                <span>حفظ وإدراج</span>
              </button>
            </div>
          </div>
        )}

        {/* Exact 4 ERPNext Form Sub-Tabs */}
        <div className="nmu-card overflow-hidden">
          <div className="flex flex-wrap items-center gap-1 px-4 pt-3 border-b border-[#E8ECF2] bg-[#FAFBFD]">
            {[
              { id: "details" as FormSubTab, label: "تفاصيل" },
              {
                id: "additional_costs" as FormSubTab,
                label: `تكاليف إضافية${additionalCosts.length ? ` (${additionalCosts.length})` : ""}`,
              },
              { id: "accounting" as FormSubTab, label: "أبعاد المحاسبة" },
              { id: "other_info" as FormSubTab, label: "معلومات أخرى" },
            ].map((t) => {
              const active = formSubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFormSubTab(t.id)}
                  className={`px-4 py-2.5 text-[12.5px] font-bold border-b-2 transition-colors -mb-[1px] ${
                    active
                      ? "border-[#931A23] text-[#931A23] bg-white rounded-t-[6px]"
                      : "border-transparent text-[#556171] hover:text-[#0F2239]"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-6">
            {/* ============================================================= */}
            {/* SUB-TAB 1: تفاصيل (Details)                                   */}
            {/* ============================================================= */}
            {formSubTab === "details" && (
              <>
                {/* 3-Column Header matching erp.nmu.edu.eg exactly */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Column 1 */}
                  <div className="space-y-3">
                    <FieldLabel label="سلسلة التسمية (naming_series)" required>
                      <select
                        value={header.namingSeries}
                        onChange={(e) => setHeader({ ...header, namingSeries: e.target.value })}
                        className="nmu-input font-mono text-[12px]"
                      >
                        {NAMING_SERIES_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </FieldLabel>

                    <FieldLabel label="نوع الإذن (stock_entry_type)" required>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={header.entryType}
                          disabled={typeLocked}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const opt = STOCK_ENTRY_TYPE_OPTIONS.find(
                              (o) => o.entryType === nextType
                            );
                            setHeader({
                              ...header,
                              entryType: nextType,
                              stockEntryTypeName: opt?.arName || nextType,
                              isCustodyReturn: nextType === "CUSTODY_RETURN",
                            });
                          }}
                          className={`nmu-input flex-1 ${typeLocked ? "bg-[#F3F5F8] text-[#475569] cursor-not-allowed" : ""}`}
                        >
                          {STOCK_ENTRY_TYPE_OPTIONS.map((o) => (
                            <option key={o.entryType} value={o.entryType}>
                              {o.arName} ({o.purpose})
                            </option>
                          ))}
                        </select>
                        {typeLocked && (
                          <button
                            type="button"
                            title="تغيير نوع الإذن"
                            onClick={() => setTypeLocked(false)}
                            className="px-2 py-2 rounded-[6px] border border-[#DCE2EB] text-[11px] text-[#6B7787] hover:text-[#0F2239]"
                          >
                            فك القفل
                          </button>
                        )}
                      </div>
                    </FieldLabel>

                    {/* NMU custom fields visible ONLY on Material Receipt */}
                    {isReceipt && (
                      <>
                        <FieldLabel label="اسم المورد (custom_suppliername)">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={header.supplierId}
                              onChange={(e) => setHeader({ ...header, supplierId: e.target.value })}
                              className="nmu-input flex-1"
                            >
                              <option value="">
                                {(data?.suppliers || []).length === 0
                                  ? "لا يوجد موردون — اضغط + لإضافة مورد"
                                  : "اختر المورد..."}
                              </option>
                              {(data?.suppliers || []).map((s: any) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} ({s.code})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              title="إضافة مورد جديد"
                              onClick={() => setShowQuickSupplier((v) => !v)}
                              className="px-2.5 py-2 rounded-[6px] border border-[#DCE2EB] bg-[#F7F8FA] text-[#0F2239] hover:border-[#931A23] text-[12px] font-bold"
                            >
                              +
                            </button>
                          </div>
                        </FieldLabel>

                        {showQuickSupplier && (
                          <div className="p-2.5 rounded-[6px] bg-[#FAFBFD] border border-[#931A23]/25 space-y-2">
                            <input
                              value={quickSupplierName}
                              onChange={(e) => setQuickSupplierName(e.target.value)}
                              placeholder="اسم المورد الجديد"
                              className="nmu-input text-[12px]"
                            />
                            <div className="flex gap-1.5">
                              <input
                                value={quickSupplierTaxId}
                                onChange={(e) => setQuickSupplierTaxId(e.target.value)}
                                placeholder="الرقم الضريبي (اختياري)"
                                className="nmu-input text-[12px] flex-1 font-mono"
                              />
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={handleQuickCreateSupplier}
                                className="nmu-btn-primary py-1 px-3 text-[11.5px]"
                              >
                                حفظ
                              </button>
                            </div>
                          </div>
                        )}

                        <FieldLabel label="رقم الفاتورة (custom_supplier_invoice_number)">
                          <input
                            value={header.supplierInvoiceNo}
                            onChange={(e) =>
                              setHeader({ ...header, supplierInvoiceNo: e.target.value })
                            }
                            placeholder="رقم فاتورة المورد"
                            className="nmu-input font-mono"
                          />
                        </FieldLabel>
                      </>
                    )}

                    {/* NMU custom fields visible ONLY on Material Issue (depends_on: purpose === "Material Issue") */}
                    {isIssue && (
                      <>
                        <FieldLabel label="Document Number (custom_document_number)">
                          <input
                            value={header.paperPermitNo}
                            onChange={(e) => setHeader({ ...header, paperPermitNo: e.target.value })}
                            placeholder="رقم المستند الورقي"
                            className="nmu-input font-mono"
                          />
                        </FieldLabel>
                        <FieldLabel label="الموظف (custom_employee)">
                          <select
                            value={header.employeeId}
                            onChange={(e) => {
                              const empId = e.target.value;
                              setHeader({
                                ...header,
                                employeeId: empId,
                                defaultTargetEmployeeId: empId,
                              });
                              setRows((prev) =>
                                prev.map((r) => ({ ...r, targetCustodianId: empId }))
                              );
                            }}
                            className="nmu-input"
                          >
                            <option value="">اختر الموظف...</option>
                            {(data?.employees || []).map((e: any) => (
                              <option key={e.id} value={e.id}>
                                {e.employeeCode} — {e.fullName}
                              </option>
                            ))}
                          </select>
                        </FieldLabel>
                        <FieldLabel label="ترتيب حسب (custom_order_by)">
                          <input
                            value={header.orderByName}
                            onChange={(e) => setHeader({ ...header, orderByName: e.target.value })}
                            className="nmu-input"
                          />
                        </FieldLabel>
                        <FieldLabel label="قسم (custom_department)">
                          <select
                            value={header.departmentId}
                            onChange={(e) => setHeader({ ...header, departmentId: e.target.value })}
                            className="nmu-input"
                          >
                            <option value="">اختر القسم...</option>
                            {(data?.departments || []).map((d: any) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </FieldLabel>
                      </>
                    )}
                  </div>

                  {/* Column 2 */}
                  <div className="space-y-3">
                    <FieldLabel label="شركة (company)" required>
                      <input
                        value={header.company}
                        onChange={(e) => setHeader({ ...header, company: e.target.value })}
                        className="nmu-input bg-[#FAFBFD]"
                        required
                      />
                    </FieldLabel>

                    <FieldLabel label="تاريخ الترحيل (posting_date)">
                      <input
                        type="date"
                        value={header.postingDate}
                        readOnly={!header.setPostingTime}
                        onChange={(e) => setHeader({ ...header, postingDate: e.target.value })}
                        className={`nmu-input font-mono ${!header.setPostingTime ? "bg-[#F3F5F8] text-[#475569]" : ""}`}
                      />
                    </FieldLabel>

                    <FieldLabel label="نشر التوقيت (posting_time)">
                      <input
                        type="time"
                        step="1"
                        value={header.postingTime}
                        readOnly={!header.setPostingTime}
                        onChange={(e) => setHeader({ ...header, postingTime: e.target.value })}
                        className={`nmu-input font-mono ${!header.setPostingTime ? "bg-[#F3F5F8] text-[#475569]" : ""}`}
                      />
                    </FieldLabel>

                    <FieldLabel label="صفة الصنف (custom_items_attribute)">
                      <select
                        value={header.itemsAttribute}
                        onChange={(e) => setHeader({ ...header, itemsAttribute: e.target.value })}
                        className="nmu-input"
                      >
                        <option value="CONSUMABLE">مستهلك</option>
                        <option value="DURABLE">مستديم</option>
                      </select>
                    </FieldLabel>

                    <FieldLabel label="Issue / Receive Stock (رقم سند الاستلام/الصرف)">
                      <input
                        value={header.issueReceiveStock}
                        onChange={(e) =>
                          setHeader({ ...header, issueReceiveStock: e.target.value })
                        }
                        placeholder="رقم سند الاستلام / الصرف"
                        className="nmu-input font-mono"
                      />
                    </FieldLabel>
                  </div>

                  {/* Column 3: Exact Checkboxes */}
                  <div className="space-y-3 bg-[#FAFBFD] border border-[#E8ECF2] rounded-[8px] p-4 h-fit">
                    <p className="text-[12px] font-extrabold text-[#0F2239] border-b border-[#E8ECF2] pb-2">
                      خيارات الترحيل والفحص
                    </p>
                    <label className="flex items-start gap-2.5 cursor-pointer text-[12.5px] text-[#0F2239]">
                      <input
                        type="checkbox"
                        checked={header.setPostingTime}
                        onChange={(e) => setHeader({ ...header, setPostingTime: e.target.checked })}
                        className="mt-0.5 accent-[#931A23] w-4 h-4"
                      />
                      <span>
                        <strong className="block">تحرير تاريخ النشر والوقت</strong>
                        <span className="text-[11px] text-[#6B7787]">Edit Posting Date and Time</span>
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer text-[12.5px] text-[#0F2239]">
                      <input
                        type="checkbox"
                        checked={header.inspectionRequired}
                        onChange={(e) =>
                          setHeader({ ...header, inspectionRequired: e.target.checked })
                        }
                        className="mt-0.5 accent-[#931A23] w-4 h-4"
                      />
                      <span>
                        <strong className="block">التفتيش مطلوب</strong>
                        <span className="text-[11px] text-[#6B7787]">Inspection Required (لجنة الفحص)</span>
                      </span>
                    </label>

                    {(isReceipt || isTransfer || isCustodyRet) && (
                      <label className="flex items-start gap-2.5 cursor-pointer text-[12.5px] text-[#0F2239]">
                        <input
                          type="checkbox"
                          checked={header.applyPutawayRule}
                          onChange={(e) =>
                            setHeader({ ...header, applyPutawayRule: e.target.checked })
                          }
                          className="mt-0.5 accent-[#931A23] w-4 h-4"
                        />
                        <span>
                          <strong className="block">تطبيق قاعدة الإبعاد</strong>
                          <span className="text-[11px] text-[#6B7787]">Apply Putaway Rule</span>
                        </span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Section: المخزن الافتراضي (Default Warehouse) */}
                <div className="border-t border-[#E8ECF2] pt-4 space-y-3">
                  <p className="text-[13px] font-extrabold text-[#0F2239]">المخزن الافتراضي (Default Warehouse)</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {!isReceipt && !isCustodyRet && (
                      <FieldLabel label="مخزن الصرف الافتراضي (from_warehouse)" required={isIssue || isTransfer}>
                        <select
                          value={header.sourceWarehouseId}
                          onChange={(e) => handleDefaultSourceWarehouseChange(e.target.value)}
                          className="nmu-input"
                        >
                          <option value="">اختر مخزن الصرف...</option>
                          {leafWarehouses.map((w: any) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.code})
                            </option>
                          ))}
                        </select>
                      </FieldLabel>
                    )}
                    {!isIssue && (
                      <FieldLabel label="مخزن الاضافة الافتراضي (to_warehouse)" required={isReceipt || isTransfer || isCustodyRet}>
                        <select
                          value={header.targetWarehouseId}
                          onChange={(e) => handleDefaultTargetWarehouseChange(e.target.value)}
                          className="nmu-input"
                        >
                          <option value="">اختر مخزن الإضافة...</option>
                          {leafWarehouses.map((w: any) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.code})
                            </option>
                          ))}
                        </select>
                      </FieldLabel>
                    )}
                  </div>
                </div>

                {/* Section: مسح الباركود + افتراضيات أبعاد المخزون */}
                <div className="border-t border-[#E8ECF2] pt-4 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                  <FieldLabel label="مسح الباركود (scan_barcode) — اضغط Enter للإضافة السريعة">
                    <div className="relative">
                      <Barcode className="w-4 h-4 text-[#6B7787] absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={barcodeInput}
                        onChange={(e) => setBarcodeInput(e.target.value)}
                        onKeyDown={handleBarcodeScan}
                        placeholder="امسح الباركود أو اكتب كود الصنف ثم اضغط Enter..."
                        className="nmu-input pr-9 font-mono text-[12.5px]"
                      />
                    </div>
                  </FieldLabel>

                  <div className="rounded-[8px] border border-[#E8ECF2] bg-[#FAFBFD]">
                    <button
                      type="button"
                      onClick={() => setShowInvDimensions((v) => !v)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between text-[12.5px] font-bold text-[#0F2239]"
                    >
                      <span>افتراضيات أبعاد المخزون (Inventory Dimension Defaults)</span>
                      {showInvDimensions ? (
                        <ChevronUp className="w-4 h-4 text-[#6B7787]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#6B7787]" />
                      )}
                    </button>
                    {(showInvDimensions || isCustodyRet) && (
                      <div className="px-3.5 pb-3.5 pt-1 border-t border-[#E8ECF2] grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {!isCustodyRet && (
                          <FieldLabel label="موظف المصدر الافتراضي">
                            <select
                              value={header.defaultSourceEmployeeId}
                              onChange={(e) => {
                                const v = e.target.value;
                                setHeader({ ...header, defaultSourceEmployeeId: v });
                                setRows((prev) =>
                                  prev.map((r) => ({ ...r, sourceCustodianId: v }))
                                );
                              }}
                              className="nmu-input text-[12px]"
                            >
                              <option value="">—</option>
                              {(data?.employees || []).map((e: any) => (
                                <option key={e.id} value={e.id}>
                                  {e.fullName}
                                </option>
                              ))}
                            </select>
                          </FieldLabel>
                        )}
                        <FieldLabel
                          label={isCustodyRet ? "الموظف المُرجِع" : "موظف الهدف الافتراضي"}
                          required={isCustodyRet}
                        >
                          <select
                            value={header.defaultTargetEmployeeId}
                            disabled={Boolean(header.returnAgainstCode)}
                            onChange={(e) => {
                              const v = e.target.value;
                              setHeader({
                                ...header,
                                defaultTargetEmployeeId: v,
                                employeeId: isCustodyRet ? v : header.employeeId,
                              });
                              setRows((prev) =>
                                prev.map((r) => ({ ...r, targetCustodianId: v }))
                              );
                            }}
                            className="nmu-input text-[12px]"
                          >
                            <option value="">—</option>
                            {(data?.employees || []).map((e: any) => (
                              <option key={e.id} value={e.id}>
                                {e.fullName}
                              </option>
                            ))}
                          </select>
                        </FieldLabel>
                        <FieldLabel label="العودة مقابل (return_against)">
                          <input
                            value={header.returnAgainstCode}
                            readOnly
                            placeholder="—"
                            className="nmu-input bg-[#F3F5F8] font-mono text-[12px]"
                          />
                        </FieldLabel>
                        <div className="flex items-end pb-1.5">
                          <label className="flex items-center gap-2 text-[12px] text-[#475569]">
                            <input
                              type="checkbox"
                              checked={header.isCustodyReturn}
                              readOnly
                              disabled
                              className="w-4 h-4 accent-[#931A23]"
                            />
                            <span>Is Custody Return (إرجاع عهدة)</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* ========================================================= */}
                {/* Section: الأصناف (Items — Exact 8-column Multi-Row Grid!) */}
                {/* ========================================================= */}
                <div className="border-t border-[#E8ECF2] pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13.5px] font-extrabold text-[#0F2239]">
                      الأصناف (Items) <span className="text-[#931A23]">*</span>
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleUpdateRateAndAvailability}
                        className="nmu-btn-secondary py-1.5 text-[11.5px]"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#008B9B]" />
                        <span>معدل التحديث والتوفر</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) => [
                            ...prev,
                            makeEmptyRow(header.targetWarehouseId, header.sourceWarehouseId),
                          ])
                        }
                        className="nmu-btn-primary py-1.5 text-[11.5px]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة صف</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-[#DCE2EB] rounded-[8px]">
                    <table className="w-full text-[12px] min-w-[920px]">
                      <thead>
                        <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#DCE2EB]">
                          <th className="py-2.5 px-2 text-center font-bold w-9">#</th>
                          <th className="py-2.5 px-2 text-right font-bold min-w-[180px]">
                            كود الصنف <span className="text-[#931A23]">*</span>
                          </th>
                          <th className="py-2.5 px-2 text-right font-bold min-w-[140px]">اسم الصنف</th>
                          <th className="py-2.5 px-2 text-right font-bold w-24">
                            وحدة القياس <span className="text-[#931A23]">*</span>
                          </th>
                          {showIssueQtyColumns && (
                            <>
                              <th className="py-2.5 px-2 text-right font-bold w-24">الكمية المطلوبة</th>
                              <th className="py-2.5 px-2 text-right font-bold w-24">الكمية المصرح بها</th>
                            </>
                          )}
                          <th className="py-2.5 px-2 text-right font-bold w-24">
                            الكمية <span className="text-[#931A23]">*</span>
                          </th>
                          <th className="py-2.5 px-2 text-right font-bold w-28">سعر الوحدة</th>
                          <th className="py-2.5 px-2 text-right font-bold w-28">المبلغ الأساسي</th>
                          <th className="py-2.5 px-2 text-right font-bold w-28">حالة الصنف</th>
                          <th className="py-2.5 px-2 text-right font-bold min-w-[130px]">ملاحظات</th>
                          <th className="py-2.5 px-2 text-center font-bold w-20">تفاصيل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8ECF2] bg-white">
                        {rows.map((row, idx) => {
                          const calc = computedSummary.perRow[row.rowKey] || {
                            basicAmount: 0,
                            additionalCost: 0,
                            amount: 0,
                            valuationRate: 0,
                          };
                          const isExpanded = expandedRowKey === row.rowKey;
                          const colCount = showIssueQtyColumns ? 12 : 10;

                          return (
                            <React.Fragment key={row.rowKey}>
                              <tr className="hover:bg-[#FAFBFD] align-middle">
                                <td className="py-2 px-2 text-center font-mono text-[#6B7787]">
                                  {idx + 1}
                                </td>
                                <td className="py-2 px-2">
                                  <select
                                    value={row.itemId}
                                    onChange={(e) => handleRowItemChange(row.rowKey, e.target.value)}
                                    className="nmu-input py-1.5 text-[12px]"
                                  >
                                    <option value="">
                                      {(data?.items || []).length === 0
                                        ? "لا توجد أصناف — أضف صنف جديد"
                                        : "اختر كود الصنف..."}
                                    </option>
                                    {(data?.items || []).map((it: any) => (
                                      <option key={it.id} value={it.id}>
                                        {it.itemCode} — {it.name}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    value={row.itemName}
                                    readOnly
                                    placeholder="يُجلب تلقائياً"
                                    className="nmu-input py-1.5 text-[12px] bg-[#F7F8FA] text-[#475569]"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    value={row.uom}
                                    onChange={(e) =>
                                      setRows((prev) =>
                                        prev.map((r) =>
                                          r.rowKey === row.rowKey ? { ...r, uom: e.target.value } : r
                                        )
                                      )
                                    }
                                    className="nmu-input py-1.5 text-[12px]"
                                  />
                                </td>
                                {showIssueQtyColumns && (
                                  <>
                                    <td className="py-2 px-2">
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={row.quantityRequired}
                                        onChange={(e) =>
                                          setRows((prev) =>
                                            prev.map((r) =>
                                              r.rowKey === row.rowKey
                                                ? { ...r, quantityRequired: e.target.value }
                                                : r
                                            )
                                          )
                                        }
                                        className="nmu-input py-1.5 text-[12px] font-mono"
                                      />
                                    </td>
                                    <td className="py-2 px-2">
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={row.quantityPermitted}
                                        onChange={(e) =>
                                          setRows((prev) =>
                                            prev.map((r) =>
                                              r.rowKey === row.rowKey
                                                ? { ...r, quantityPermitted: e.target.value }
                                                : r
                                            )
                                          )
                                        }
                                        className="nmu-input py-1.5 text-[12px] font-mono"
                                      />
                                    </td>
                                  </>
                                )}
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.001"
                                    value={row.qty}
                                    onChange={(e) =>
                                      setRows((prev) =>
                                        prev.map((r) =>
                                          r.rowKey === row.rowKey ? { ...r, qty: e.target.value } : r
                                        )
                                      )
                                    }
                                    className="nmu-input py-1.5 text-[12px] font-mono font-bold"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={row.basicRate}
                                    onChange={(e) =>
                                      setRows((prev) =>
                                        prev.map((r) =>
                                          r.rowKey === row.rowKey
                                            ? { ...r, basicRate: e.target.value }
                                            : r
                                        )
                                      )
                                    }
                                    className="nmu-input py-1.5 text-[12px] font-mono"
                                  />
                                </td>
                                <td className="py-2 px-2 font-mono font-bold text-[#0F2239] bg-[#FAFBFD]">
                                  {formatEGP(calc.basicAmount)}
                                </td>
                                <td className="py-2 px-2">
                                  <select
                                    value={row.itemStatus}
                                    onChange={(e) =>
                                      setRows((prev) =>
                                        prev.map((r) =>
                                          r.rowKey === row.rowKey
                                            ? { ...r, itemStatus: e.target.value }
                                            : r
                                        )
                                      )
                                    }
                                    className="nmu-input py-1.5 text-[12px]"
                                  >
                                    {ITEM_STATUS_OPTIONS.map((st) => (
                                      <option key={st} value={st}>
                                        {st}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    value={row.remark}
                                    onChange={(e) =>
                                      setRows((prev) =>
                                        prev.map((r) =>
                                          r.rowKey === row.rowKey
                                            ? { ...r, remark: e.target.value }
                                            : r
                                        )
                                      )
                                    }
                                    placeholder="ملاحظة..."
                                    className="nmu-input py-1.5 text-[12px]"
                                  />
                                </td>
                                <td className="py-2 px-2 text-center">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      title="تفاصيل الصف (المخزن، السيريال، التقييم، العهدة)"
                                      onClick={() =>
                                        setExpandedRowKey(isExpanded ? null : row.rowKey)
                                      }
                                      className={`p-1.5 rounded border ${
                                        isExpanded
                                          ? "border-[#931A23] bg-[#931A23]/10 text-[#931A23]"
                                          : "border-[#DCE2EB] text-[#475569] hover:text-[#0F2239]"
                                      }`}
                                    >
                                      <Settings2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="حذف الصف"
                                      disabled={rows.length === 1}
                                      onClick={() =>
                                        setRows((prev) => prev.filter((r) => r.rowKey !== row.rowKey))
                                      }
                                      className="p-1.5 rounded border border-[#DCE2EB] text-[#931A23] hover:bg-[#FEF2F2] disabled:opacity-35"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>

                              {/* Inline Expandable Row Details (ZERO Popup!) */}
                              {isExpanded && (
                                <tr className="bg-[#F8FAFC]">
                                  <td colSpan={colCount} className="p-4 border-t border-[#DCE2EB]">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                      {!isIssue && (
                                        <FieldLabel label="مخزن الإضافة (t_warehouse)">
                                          <select
                                            value={row.targetWarehouseId}
                                            onChange={(e) =>
                                              setRows((prev) =>
                                                prev.map((r) =>
                                                  r.rowKey === row.rowKey
                                                    ? { ...r, targetWarehouseId: e.target.value }
                                                    : r
                                                )
                                              )
                                            }
                                            className="nmu-input text-[12px] bg-white"
                                          >
                                            <option value="">استخدام المخزن الافتراضي</option>
                                            {leafWarehouses.map((w: any) => (
                                              <option key={w.id} value={w.id}>
                                                {w.name}
                                              </option>
                                            ))}
                                          </select>
                                        </FieldLabel>
                                      )}
                                      {!isReceipt && !isCustodyRet && (
                                        <FieldLabel label="مخزن الصرف (s_warehouse)">
                                          <select
                                            value={row.sourceWarehouseId}
                                            onChange={(e) =>
                                              setRows((prev) =>
                                                prev.map((r) =>
                                                  r.rowKey === row.rowKey
                                                    ? { ...r, sourceWarehouseId: e.target.value }
                                                    : r
                                                )
                                              )
                                            }
                                            className="nmu-input text-[12px] bg-white"
                                          >
                                            <option value="">استخدام المخزن الافتراضي</option>
                                            {leafWarehouses.map((w: any) => (
                                              <option key={w.id} value={w.id}>
                                                {w.name}
                                              </option>
                                            ))}
                                          </select>
                                        </FieldLabel>
                                      )}
                                      <FieldLabel label="الرقم التسلسلي (serial_no)">
                                        <input
                                          value={row.serialNo}
                                          onChange={(e) =>
                                            setRows((prev) =>
                                              prev.map((r) =>
                                                r.rowKey === row.rowKey
                                                  ? { ...r, serialNo: e.target.value }
                                                  : r
                                              )
                                            )
                                          }
                                          placeholder="SN-..."
                                          className="nmu-input text-[12px] font-mono bg-white"
                                        />
                                      </FieldLabel>
                                      <FieldLabel label="رقم الدفعة (batch_no)">
                                        <input
                                          value={row.batchNo}
                                          onChange={(e) =>
                                            setRows((prev) =>
                                              prev.map((r) =>
                                                r.rowKey === row.rowKey
                                                  ? { ...r, batchNo: e.target.value }
                                                  : r
                                              )
                                            )
                                          }
                                          placeholder="BATCH-..."
                                          className="nmu-input text-[12px] font-mono bg-white"
                                        />
                                      </FieldLabel>
                                      <FieldLabel label="Target صاحب العهدة">
                                        <select
                                          value={row.targetCustodianId}
                                          onChange={(e) =>
                                            setRows((prev) =>
                                              prev.map((r) =>
                                                r.rowKey === row.rowKey
                                                  ? { ...r, targetCustodianId: e.target.value }
                                                  : r
                                              )
                                            )
                                          }
                                          className="nmu-input text-[12px] bg-white"
                                        >
                                          <option value="">—</option>
                                          {(data?.employees || []).map((e: any) => (
                                            <option key={e.id} value={e.id}>
                                              {e.fullName}
                                            </option>
                                          ))}
                                        </select>
                                      </FieldLabel>
                                      <div className="flex items-end pb-1.5">
                                        <label className="flex items-center gap-2 text-[12px] text-[#0F2239] cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={row.allowZeroValuation}
                                            onChange={(e) =>
                                              setRows((prev) =>
                                                prev.map((r) =>
                                                  r.rowKey === row.rowKey
                                                    ? { ...r, allowZeroValuation: e.target.checked }
                                                    : r
                                                )
                                              )
                                            }
                                            className="w-4 h-4 accent-[#931A23]"
                                          />
                                          <span>السماح بقيمة صفر</span>
                                        </label>
                                      </div>
                                      <div className="sm:col-span-2 grid grid-cols-3 gap-2 bg-white border border-[#E8ECF2] rounded-[6px] p-2.5 text-[11.5px]">
                                        <div>
                                          <span className="text-[#6B7787] block">تكلفة إضافية</span>
                                          <strong className="font-mono">{formatEGP(calc.additionalCost)}</strong>
                                        </div>
                                        <div>
                                          <span className="text-[#6B7787] block">سعر التقييم</span>
                                          <strong className="font-mono text-[#0F2239]">
                                            {formatEGP(calc.valuationRate)}
                                          </strong>
                                        </div>
                                        <div>
                                          <span className="text-[#6B7787] block">المتاح حالياً</span>
                                          <strong className="font-mono text-[#008B9B]">
                                            {row.actualQty} {row.uom}
                                          </strong>
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Read-Only Totals Bar (exact 3 currency fields from erp.nmu.edu.eg) */}
                <div className="border-t border-[#E8ECF2] pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-[8px] bg-[#F4FBF7] border border-[#1F7A4D]/25">
                    <span className="text-[11px] text-[#556171] block">
                      Total Incoming Value (Receipt) — إجمالي قيمة الإضافة
                    </span>
                    <span className="font-mono text-[16px] font-extrabold text-[#1F7A4D]">
                      {formatEGP(computedSummary.totalIncomingValue)}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[8px] bg-[#FFF8F8] border border-[#931A23]/20">
                    <span className="text-[11px] text-[#556171] block">
                      Total Outgoing Value (Consumption) — إجمالي قيمة المنصرف
                    </span>
                    <span className="font-mono text-[16px] font-extrabold text-[#931A23]">
                      {formatEGP(computedSummary.totalOutgoingValue)}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-[8px] bg-[#F7F8FA] border border-[#DCE2EB]">
                    <span className="text-[11px] text-[#556171] block">
                      Total Value Difference (Incoming - Outgoing)
                    </span>
                    <span className="font-mono text-[16px] font-extrabold text-[#0F2239]">
                      {formatEGP(computedSummary.valueDifference)}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* ============================================================= */}
            {/* SUB-TAB 2: تكاليف إضافية (Additional Costs)                   */}
            {/* ============================================================= */}
            {formSubTab === "additional_costs" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13.5px] font-extrabold text-[#0F2239]">
                      تكاليف إضافية (Additional Costs — Landed Cost Taxes &amp; Charges)
                    </p>
                    <p className="text-[11.5px] text-[#6B7787]">
                      تُوزّع التكاليف الإضافية (الشحن، النقل، التأمين، التركيب) تلقائياً بنسب متناسبة على سعر تقييم كل صنف.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAdditionalCosts((prev) => [
                        ...prev,
                        {
                          rowKey: `cost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          description: "",
                          accountId: "",
                          amount: "0",
                        },
                      ])
                    }
                    className="nmu-btn-primary py-1.5 text-[12px]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة تكلفة إضافية</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-[#DCE2EB] rounded-[8px]">
                  <table className="w-full text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#DCE2EB]">
                        <th className="py-2.5 px-3 text-right font-bold">#</th>
                        <th className="py-2.5 px-3 text-right font-bold">بيان التكلفة</th>
                        <th className="py-2.5 px-3 text-right font-bold">حساب المصروف (Expense Account)</th>
                        <th className="py-2.5 px-3 text-right font-bold w-40">المبلغ (EGP)</th>
                        <th className="py-2.5 px-3 text-center font-bold w-16">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8ECF2]">
                      {additionalCosts.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-[#6B7787]">
                            لا توجد تكاليف إضافية — اضغط &quot;إضافة تكلفة إضافية&quot; لإضافة شحن أو نقل أو مصاريف استلام.
                          </td>
                        </tr>
                      ) : (
                        additionalCosts.map((c, idx) => (
                          <tr key={c.rowKey}>
                            <td className="py-2 px-3 font-mono text-[#6B7787]">{idx + 1}</td>
                            <td className="py-2 px-3">
                              <input
                                value={c.description}
                                onChange={(e) =>
                                  setAdditionalCosts((prev) =>
                                    prev.map((x) =>
                                      x.rowKey === c.rowKey
                                        ? { ...x, description: e.target.value }
                                        : x
                                    )
                                  )
                                }
                                placeholder="مثال: مصاريف شحن وتفريغ"
                                className="nmu-input py-1.5 text-[12px]"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <select
                                value={c.accountId}
                                onChange={(e) =>
                                  setAdditionalCosts((prev) =>
                                    prev.map((x) =>
                                      x.rowKey === c.rowKey
                                        ? { ...x, accountId: e.target.value }
                                        : x
                                    )
                                  )
                                }
                                className="nmu-input py-1.5 text-[12px]"
                              >
                                <option value="">اختر الحساب...</option>
                                {(data?.accounts || []).map((a: any) => (
                                  <option key={a.id} value={a.id}>
                                    {a.accountNumber} — {a.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={c.amount}
                                onChange={(e) =>
                                  setAdditionalCosts((prev) =>
                                    prev.map((x) =>
                                      x.rowKey === c.rowKey ? { ...x, amount: e.target.value } : x
                                    )
                                  )
                                }
                                className="nmu-input py-1.5 text-[12px] font-mono"
                              />
                            </td>
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setAdditionalCosts((prev) =>
                                    prev.filter((x) => x.rowKey !== c.rowKey)
                                  )
                                }
                                className="p-1.5 rounded border border-[#DCE2EB] text-[#931A23] hover:bg-[#FEF2F2]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <div className="p-3.5 rounded-[8px] bg-[#F7F8FA] border border-[#DCE2EB] min-w-[260px]">
                    <span className="text-[11px] text-[#6B7787] block">
                      مجموع التكاليف الإضافية (total_additional_costs)
                    </span>
                    <span className="font-mono text-[16px] font-extrabold text-[#0F2239]">
                      {formatEGP(computedSummary.totalAdditionalCosts)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================= */}
            {/* SUB-TAB 3: أبعاد المحاسبة (Accounting Dimensions)             */}
            {/* ============================================================= */}
            {formSubTab === "accounting" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
                <FieldLabel label="مركز التكلفة (Cost Center)">
                  <select
                    value={header.costCenterId}
                    onChange={(e) => setHeader({ ...header, costCenterId: e.target.value })}
                    className="nmu-input"
                  >
                    <option value="">اختر مركز التكلفة (13 مركز تكلفة بالجامعة)...</option>
                    {(data?.costCenters || []).map((cc: any) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code} — {cc.name}
                      </option>
                    ))}
                  </select>
                </FieldLabel>
                <FieldLabel label="مشروع (project)">
                  <input
                    value={header.project}
                    onChange={(e) => setHeader({ ...header, project: e.target.value })}
                    placeholder="اسم أو كود المشروع (اختياري)"
                    className="nmu-input"
                  />
                </FieldLabel>
              </div>
            )}

            {/* ============================================================= */}
            {/* SUB-TAB 4: معلومات أخرى (Other Info)                          */}
            {/* ============================================================= */}
            {formSubTab === "other_info" && (
              <div className="space-y-5 max-w-4xl">
                <div className="space-y-3">
                  <p className="text-[13px] font-extrabold text-[#0F2239]">
                    إعدادات الطباعة (Printing Settings)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FieldLabel label="طباعة الرأسية (select_print_heading)">
                      <input
                        value={header.printHeading}
                        onChange={(e) => setHeader({ ...header, printHeading: e.target.value })}
                        placeholder={getPrintFormatName(header.entryType, header.isCustodyReturn)}
                        className="nmu-input"
                      />
                    </FieldLabel>
                    <FieldLabel label="عنوان الرسالة (letter_head)">
                      <input
                        value={header.letterHead}
                        onChange={(e) => setHeader({ ...header, letterHead: e.target.value })}
                        className="nmu-input"
                      />
                    </FieldLabel>
                  </div>
                </div>

                <div className="border-t border-[#E8ECF2] pt-4 space-y-3">
                  <p className="text-[13px] font-extrabold text-[#0F2239]">
                    المزيد من المعلومات (More Information)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <FieldLabel label="هل قيد افتتاحي (is_opening)">
                      <select
                        value={header.isOpening}
                        onChange={(e) => setHeader({ ...header, isOpening: e.target.value })}
                        className="nmu-input"
                      >
                        <option value="لا">لا</option>
                        <option value="نعم">نعم</option>
                      </select>
                    </FieldLabel>
                    <div className="md:col-span-2">
                      <FieldLabel label="ملاحظات (remarks)">
                        <textarea
                          rows={3}
                          value={header.remarks}
                          onChange={(e) => setHeader({ ...header, remarks: e.target.value })}
                          placeholder="أي ملاحظات أو بيانات لجنة الفحص أو أرقام المحاضر..."
                          className="nmu-input"
                        />
                      </FieldLabel>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: STOCK ENTRY LIST VIEW (with standard filters + إرجاع عهدة button)
  // =========================================================================
  return (
    <div className="nmu-card p-5 space-y-4">
      <SectionHeader
        title={`${tabLabel} — سجل الأذون المخزنية (Stock Entry)`}
        subtitle="فلترة فورية حسب نوع الإذن والمخزن والحالة، مع معاينة الطباعة الرسمية (إذن إضافة / إذن صرف _3) وإرجاع العهدة"
        icon={Layers}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustodyReturnPanel((v) => !v)}
              className="nmu-btn-secondary py-1.5 text-[12px]"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#931A23]" />
              <span>إرجاع عهدة</span>
            </button>
            <button
              type="button"
              onClick={() =>
                resetFormForType(filterType || tabPreset.entryType, { locked: tabPreset.locked })
              }
              className="nmu-btn-primary py-1.5 text-[12px]"
            >
              <Plus className="w-4 h-4" />
              <span>
                إضافة{" "}
                {STOCK_ENTRY_TYPE_LABELS[filterType || tabPreset.entryType] || "إذن إضافة"}
              </span>
            </button>
          </div>
        }
      />

      {/* Inline Free Custody Return Picker (ZERO Popups — replaces Frappe dialog from stock_item_card) */}
      {showCustodyReturnPanel && (
        <div className="p-4 rounded-[8px] border border-[#931A23]/30 bg-[#FFFDFD] space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-extrabold text-[#931A23]">
              إرجاع عهدة حر — اختر الموظف المُرجِع
            </p>
            <button
              type="button"
              onClick={() => setShowCustodyReturnPanel(false)}
              className="text-[12px] text-[#6B7787]"
            >
              إغلاق ✕
            </button>
          </div>
          <p className="text-[11.5px] text-[#6B7787]">
            يُفتح إذن إرجاع بكل ما في عهدة الموظف، ويمكن تقليل الكميات أو حذف بنود قبل الحفظ. للإرجاع من إذن صرف بعينه افتح الإذن واضغط «إرجاع عهدة».
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[260px] flex-1">
              <FieldLabel label="الموظف المُرجِع" required>
                <select
                  value={custodyReturnEmpId}
                  onChange={(e) => setCustodyReturnEmpId(e.target.value)}
                  className="nmu-input"
                >
                  <option value="">اختر الموظف...</option>
                  {(data?.employees || []).map((e: any) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
                </select>
              </FieldLabel>
            </div>
            <button
              type="button"
              onClick={handleStartFreeCustodyReturn}
              className="nmu-btn-primary py-2 text-[12.5px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إنشاء إذن الإرجاع</span>
            </button>
          </div>
        </div>
      )}

      {/* Standard Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-[#FAFBFD] border border-[#E8ECF2] rounded-[8px] p-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#94A0B0] absolute right-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم الإذن، المورد، الفاتورة..."
            className="nmu-input pr-8 py-1.5 text-[12px] bg-white"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">كل أنواع الأذون</option>
          {STOCK_ENTRY_TYPE_OPTIONS.map((o) => (
            <option key={o.entryType} value={o.entryType}>
              {o.arName}
            </option>
          ))}
        </select>
        <select
          value={filterTargetWh}
          onChange={(e) => setFilterTargetWh(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">مخزن الإضافة (الكل)</option>
          {leafWarehouses.map((w: any) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          value={filterSourceWh}
          onChange={(e) => setFilterSourceWh(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">مخزن الصرف (الكل)</option>
          {leafWarehouses.map((w: any) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="nmu-input py-1.5 text-[12px] bg-white"
        >
          <option value="">كل الحالات</option>
          <option value="DRAFT">مسودة (Draft)</option>
          <option value="SUBMITTED">معتمد ومرحل (Submitted)</option>
          <option value="CANCELLED">ملغي (Cancelled)</option>
        </select>
      </div>

      {/* Entries Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-[12.5px] min-w-[820px]">
          <thead>
            <tr className="bg-[#F7F8FA] text-[#0F2239] border-b border-[#E8ECF2]">
              <th className="text-right py-2.5 px-3 font-bold">رقم الإذن</th>
              <th className="text-right py-2.5 px-3 font-bold">نوع الإذن</th>
              <th className="text-right py-2.5 px-3 font-bold">التاريخ والوقت</th>
              <th className="text-right py-2.5 px-3 font-bold">المخزن</th>
              <th className="text-right py-2.5 px-3 font-bold">المورد / الفاتورة أو الموظف</th>
              <th className="text-right py-2.5 px-3 font-bold">صفة الصنف</th>
              <th className="text-right py-2.5 px-3 font-bold">القيمة</th>
              <th className="text-right py-2.5 px-3 font-bold">الحالة</th>
              <th className="text-right py-2.5 px-3 font-bold">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8ECF2]">
            {filteredEntries.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-[#6B7787]">
                  لا توجد أذون مطابقة حالياً — اضغط زر «إضافة إذن» بالأعلى لإنشاء أول إذن مخزني.
                </td>
              </tr>
            ) : (
              filteredEntries.map((se: any) => (
                <tr key={se.id} className="hover:bg-[#FAFBFD]">
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDoc(se);
                        setViewMode("print");
                      }}
                      className="font-mono font-bold text-[#931A23] hover:underline"
                    >
                      {se.code}
                    </button>
                    <span className="block text-[10.5px] text-[#6B7787]">
                      {se.items?.length || 0} صنف
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-bold text-[#0F2239]">
                    {se.stockEntryTypeName || STOCK_ENTRY_TYPE_LABELS[se.entryType] || se.entryType}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[12px]">
                    {se.postingDate}
                    <span className="block text-[10.5px] text-[#6B7787]">
                      {se.postingTime || "—"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[12px]">
                    {se.targetWarehouse?.name && (
                      <span className="block text-[#1F7A4D]">← {se.targetWarehouse.name}</span>
                    )}
                    {se.sourceWarehouse?.name && (
                      <span className="block text-[#931A23]">→ {se.sourceWarehouse.name}</span>
                    )}
                    {!se.targetWarehouse && !se.sourceWarehouse && "—"}
                  </td>
                  <td className="py-2.5 px-3 text-[12px]">
                    {se.supplier?.name ? (
                      <>
                        <span className="font-bold text-[#0F2239]">{se.supplier.name}</span>
                        {se.supplierInvoiceNo && (
                          <span className="block font-mono text-[11px] text-[#6B7787]">
                            فاتورة: {se.supplierInvoiceNo}
                          </span>
                        )}
                      </>
                    ) : se.employee?.fullName ? (
                      <>
                        <span className="font-bold text-[#0F2239]">{se.employee.fullName}</span>
                        {se.department?.name && (
                          <span className="block text-[11px] text-[#6B7787]">
                            {se.department.name}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-[#6B7787]">{se.supplierInvoiceNo || "—"}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusBadge tone={se.itemsAttribute === "DURABLE" ? "info" : "warning"}>
                      {ITEM_ATTRIBUTE_LABELS[se.itemsAttribute] || se.itemsAttribute}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#0F2239]">
                    {formatEGP(se.totalIncomingValue || se.totalValue)}
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusBadge
                      tone={
                        se.status === "SUBMITTED"
                          ? "success"
                          : se.status === "DRAFT"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {se.status === "SUBMITTED"
                        ? "معتمد"
                        : se.status === "DRAFT"
                          ? "مسودة"
                          : "ملغي"}
                    </StatusBadge>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        title="معاينة وطباعة"
                        onClick={() => {
                          setActiveDoc(se);
                          setViewMode("print");
                        }}
                        className="nmu-btn-secondary py-1 px-2 text-[11px]"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#931A23]" />
                      </button>
                      {se.status === "DRAFT" && (
                        <>
                          <button
                            type="button"
                            title="اعتماد وترحيل"
                            disabled={submitting}
                            onClick={() => handleDocAction(se, "SUBMIT")}
                            className="px-2 py-1 rounded border border-[#1F7A4D]/35 bg-[#F4FBF7] text-[#1F7A4D] text-[11px] font-bold"
                          >
                            اعتماد
                          </button>
                          <button
                            type="button"
                            title="حذف المسودة"
                            disabled={submitting}
                            onClick={() => handleDocAction(se, "DELETE")}
                            className="p-1 rounded border border-[#DCE2EB] text-[#931A23]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {se.status === "SUBMITTED" && se.entryType === "MATERIAL_ISSUE" && (
                        <button
                          type="button"
                          title="إرجاع عهدة من هذا الإذن"
                          onClick={() => handleReturnFromIssue(se)}
                          className="px-2 py-1 rounded border border-[#931A23]/30 text-[#931A23] text-[11px] font-bold hover:bg-[#FEF2F2]"
                        >
                          إرجاع
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ScopedTabLogs
        docTypes="Stock Entry"
        title="سجل حركات وتعديلات أذون المخازن (Logs)"
        refreshKey={logRefreshKey}
      />
    </div>
  );
}
