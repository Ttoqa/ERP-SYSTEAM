import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logAudit, pushNotification } from "@/lib/audit";

type AdditionalCostRow = {
  description: string;
  accountId?: string;
  accountName?: string;
  amount: number;
};

type InputItemRow = {
  itemId: string;
  uom?: string;
  sourceWarehouseId?: string | null;
  targetWarehouseId?: string | null;
  qty: number;
  quantityRequired?: number | null;
  quantityPermitted?: number | null;
  basicRate?: number;
  valuationRate?: number;
  allowZeroValuation?: boolean;
  itemStatus?: string;
  remark?: string;
  serialNo?: string;
  batchNo?: string;
  sourceCustodianId?: string | null;
  targetCustodianId?: string | null;
};

const ENTRY_TYPE_AR_MAP: Record<string, string> = {
  MATERIAL_RECEIPT: "إذن إضافة",
  MATERIAL_ISSUE: "إذن صرف",
  MATERIAL_TRANSFER: "نقل أصناف",
  CUSTODY_RETURN: "إرجاع عهدة",
  STOCK_RECONCILIATION: "تسوية مخزون",
};

function round2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function generateSeriesCode(namingSeries: string, postingDate: string): Promise<string> {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(postingDate)
    ? postingDate
    : new Date().toISOString().slice(0, 10);
  const [yyyy, mm] = safeDate.split("-");

  let prefix = `${yyyy}-${mm}-`;
  let padLen = 4;
  if (namingSeries === "MAT-STE-.YYYY.-") {
    prefix = `MAT-STE-${yyyy}-`;
    padLen = 5;
  } else if (namingSeries && namingSeries !== ".YYYY.-.MM.-") {
    prefix = namingSeries
      .replace(".YYYY.", yyyy)
      .replace(".MM.", mm)
      .replace(/\.#/g, "");
    if (!prefix.endsWith("-")) prefix += "-";
  }

  const existing = await prisma.stockEntry.findMany({
    where: { code: { startsWith: prefix } },
    select: { code: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const tail = row.code.slice(prefix.length);
    const num = parseInt(tail, 10);
    if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
  }

  return `${prefix}${String(maxSeq + 1).padStart(padLen, "0")}`;
}

async function postStockLedgerEntries(params: {
  code: string;
  entryType: string;
  postingDate: string;
  remarks: string | null;
  employeeId: string | null;
  sourceEmployeeId: string | null;
  reverse?: boolean;
  lines: Array<{
    itemId: string;
    sourceWarehouseId: string | null;
    targetWarehouseId: string | null;
    qty: number;
    valuationRate: number;
  }>;
}) {
  const factor = params.reverse ? -1 : 1;

  const writeRow = async (
    itemId: string,
    warehouseId: string,
    deltaQty: number,
    rate: number,
    empId: string | null
  ) => {
    const prev = await prisma.stockLedgerEntry.aggregate({
      where: { itemId, warehouseId },
      _sum: { actualQty: true },
    });
    const prevQty = prev._sum.actualQty ?? 0;
    await prisma.stockLedgerEntry.create({
      data: {
        itemId,
        warehouseId,
        postingDate: params.postingDate,
        voucherType: params.reverse ? `${params.entryType}_CANCEL` : params.entryType,
        voucherNo: params.code,
        actualQty: deltaQty,
        qtyAfterTransaction: round2(prevQty + deltaQty),
        valuationRate: rate,
        stockValueDifference: round2(deltaQty * rate),
        employeeId: empId,
        remarks: params.reverse ? `إلغاء ${params.code}` : params.remarks || params.code,
      },
    });
  };

  for (const line of params.lines) {
    if (
      params.entryType === "MATERIAL_RECEIPT" ||
      params.entryType === "CUSTODY_RETURN" ||
      params.entryType === "STOCK_RECONCILIATION"
    ) {
      if (line.targetWarehouseId) {
        await writeRow(
          line.itemId,
          line.targetWarehouseId,
          line.qty * factor,
          line.valuationRate,
          params.sourceEmployeeId || params.employeeId || null
        );
      }
    } else if (params.entryType === "MATERIAL_ISSUE") {
      if (line.sourceWarehouseId) {
        await writeRow(
          line.itemId,
          line.sourceWarehouseId,
          -line.qty * factor,
          line.valuationRate,
          params.employeeId || null
        );
      }
    } else if (params.entryType === "MATERIAL_TRANSFER") {
      if (line.sourceWarehouseId) {
        await writeRow(line.itemId, line.sourceWarehouseId, -line.qty * factor, line.valuationRate, null);
      }
      if (line.targetWarehouseId) {
        await writeRow(line.itemId, line.targetWarehouseId, line.qty * factor, line.valuationRate, null);
      }
    }
  }

  // Automatic Perpetual Inventory GL Entry (Pillar 2)
  if (params.entryType !== "MATERIAL_TRANSFER") {
    const totalAmount = round2(
      params.lines.reduce((sum, l) => sum + Math.abs(l.qty * l.valuationRate), 0)
    );
    if (totalAmount > 0) {
      const invAcc =
        (await prisma.account.findFirst({ where: { accountNumber: { startsWith: "121" }, isGroup: false } })) ||
        (await prisma.account.findFirst({ where: { rootType: "ASSET", isGroup: false } }));
      const contraAcc =
        params.entryType === "MATERIAL_ISSUE"
          ? (await prisma.account.findFirst({ where: { accountNumber: "3210001" } })) ||
            (await prisma.account.findFirst({ where: { rootType: "EXPENSE", isGroup: false } }))
          : (await prisma.account.findFirst({ where: { accountNumber: "2110001" } })) ||
            (await prisma.account.findFirst({ where: { rootType: "LIABILITY", isGroup: false } }));

      if (invAcc && contraAcc) {
        const isInbound =
          params.entryType === "MATERIAL_RECEIPT" ||
          params.entryType === "CUSTODY_RETURN" ||
          params.entryType === "STOCK_RECONCILIATION";
        const effectiveInbound = params.reverse ? !isInbound : isInbound;
        const prefix = params.reverse ? "عكس قيد مخزون آلي — " : "قيد مخزون آلي (Perpetual GL) — ";

        await prisma.gLEntry.createMany({
          data: [
            {
              postingDate: params.postingDate,
              accountId: invAcc.id,
              voucherType: "STOCK_ENTRY",
              voucherNo: params.code,
              debit: effectiveInbound ? totalAmount : 0,
              credit: effectiveInbound ? 0 : totalAmount,
              remarks: `${prefix}${params.code}`,
            },
            {
              postingDate: params.postingDate,
              accountId: contraAcc.id,
              voucherType: "STOCK_ENTRY",
              voucherNo: params.code,
              debit: effectiveInbound ? 0 : totalAmount,
              credit: effectiveInbound ? totalAmount : 0,
              remarks: `${prefix}${params.code}`,
            },
          ],
        });
      }
    }
  }
}

async function prepareStockEntryLines(
  rawLines: InputItemRow[],
  entryType: string,
  headerSourceWh: string | null,
  headerTargetWh: string | null,
  headerSourceEmp: string | null,
  headerTargetEmp: string | null,
  additionalCosts: AdditionalCostRow[]
) {
  const totalAdditionalCosts = round2(
    additionalCosts.reduce((sum, c) => sum + Math.max(0, Number(c.amount) || 0), 0)
  );

  const resolved: Array<{
    itemId: string;
    uom: string;
    sourceWarehouseId: string | null;
    targetWarehouseId: string | null;
    qty: number;
    quantityRequired: number | null;
    quantityPermitted: number | null;
    basicRate: number;
    basicAmount: number;
    additionalCost: number;
    valuationRate: number;
    amount: number;
    allowZeroValuation: boolean;
    itemStatus: string;
    remark: string | null;
    actualQty: number;
    serialNo: string | null;
    batchNo: string | null;
    sourceCustodianId: string | null;
    targetCustodianId: string | null;
  }> = [];

  for (const l of rawLines) {
    if (!l?.itemId) continue;
    const itemRec = await prisma.item.findUnique({ where: { id: l.itemId } });
    if (!itemRec) continue;

    const qty = Math.max(0.001, Number(l.qty || 1));
    const basicRate = Number(
      l.basicRate !== undefined && l.basicRate !== null
        ? l.basicRate
        : l.valuationRate !== undefined && l.valuationRate !== null
          ? l.valuationRate
          : itemRec.standardRate ?? 0
    );
    const basicAmount = round2(qty * basicRate);

    const targetWarehouseId =
      entryType === "MATERIAL_ISSUE"
        ? null
        : l.targetWarehouseId || headerTargetWh || itemRec.defaultWarehouseId || null;
    const sourceWarehouseId =
      entryType === "MATERIAL_RECEIPT" || entryType === "CUSTODY_RETURN"
        ? null
        : l.sourceWarehouseId || headerSourceWh || itemRec.defaultWarehouseId || null;

    // Fetch current actual qty snapshot at active warehouse
    const activeWhId = sourceWarehouseId || targetWarehouseId;
    let actualQty = 0;
    if (activeWhId) {
      const agg = await prisma.stockLedgerEntry.aggregate({
        where: { itemId: itemRec.id, warehouseId: activeWhId },
        _sum: { actualQty: true },
      });
      actualQty = round2(agg._sum.actualQty ?? 0);
    }

    resolved.push({
      itemId: itemRec.id,
      uom: l.uom || itemRec.uom || "وحدة",
      sourceWarehouseId,
      targetWarehouseId,
      qty,
      quantityRequired:
        l.quantityRequired !== undefined && l.quantityRequired !== null && String(l.quantityRequired) !== ""
          ? Number(l.quantityRequired)
          : null,
      quantityPermitted:
        l.quantityPermitted !== undefined && l.quantityPermitted !== null && String(l.quantityPermitted) !== ""
          ? Number(l.quantityPermitted)
          : null,
      basicRate: round2(basicRate),
      basicAmount,
      additionalCost: 0,
      valuationRate: round2(basicRate),
      amount: basicAmount,
      allowZeroValuation: Boolean(l.allowZeroValuation),
      itemStatus: l.itemStatus || "جديد",
      remark: l.remark?.trim() || null,
      actualQty,
      serialNo: l.serialNo?.trim() || null,
      batchNo: l.batchNo?.trim() || null,
      sourceCustodianId: l.sourceCustodianId || headerSourceEmp || null,
      targetCustodianId: l.targetCustodianId || headerTargetEmp || null,
    });
  }

  // Proportionally distribute Additional Costs (identical to ERPNext Landed Cost / Stock Entry)
  if (totalAdditionalCosts > 0 && resolved.length > 0) {
    const sumBasic = resolved.reduce((s, r) => s + r.basicAmount, 0);
    const sumQty = resolved.reduce((s, r) => s + r.qty, 0);
    let distributedSoFar = 0;
    resolved.forEach((row, idx) => {
      const share =
        idx === resolved.length - 1
          ? round2(totalAdditionalCosts - distributedSoFar)
          : sumBasic > 0
            ? round2((row.basicAmount / sumBasic) * totalAdditionalCosts)
            : round2((row.qty / Math.max(1, sumQty)) * totalAdditionalCosts);
      distributedSoFar = round2(distributedSoFar + share);
      row.additionalCost = share;
      row.amount = round2(row.basicAmount + share);
      row.valuationRate = row.qty > 0 ? round2(row.amount / row.qty) : row.basicRate;
    });
  }

  let totalIncomingValue = 0;
  let totalOutgoingValue = 0;
  for (const row of resolved) {
    if (row.targetWarehouseId) totalIncomingValue += row.amount;
    if (row.sourceWarehouseId) totalOutgoingValue += row.basicAmount;
  }
  totalIncomingValue = round2(totalIncomingValue);
  totalOutgoingValue = round2(totalOutgoingValue);
  const valueDifference = round2(totalIncomingValue - totalOutgoingValue);
  const totalValue =
    entryType === "MATERIAL_ISSUE" ? totalOutgoingValue : totalIncomingValue || totalOutgoingValue;

  return {
    preparedLines: resolved,
    totalAdditionalCosts,
    totalIncomingValue,
    totalOutgoingValue,
    valueDifference,
    totalValue,
  };
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();

    // 1. Create new Item (supports both legacy payload and full erp.nmu.edu.eg Item schema)
    if (body.action === "CREATE_ITEM") {
      const raw: Record<string, unknown> =
        body.formData && typeof body.formData === "object" ? body.formData : body;
      const count = await prisma.item.count();
      const itemCode =
        String(body.itemCode || raw.item_code || "").trim() ||
        `ITM-NMU-${String(count + 1).padStart(3, "0")}`;
      const name = String(body.name || raw.item_name || itemCode).trim();

      let itemGroupId: string | null = body.itemGroupId || null;
      if (!itemGroupId && raw.item_group) {
        const g = await prisma.itemGroup.findFirst({
          where: { OR: [{ id: String(raw.item_group) }, { name: String(raw.item_group) }] },
        });
        itemGroupId = g?.id || null;
      }

      const item = await prisma.item.create({
        data: {
          itemCode,
          name,
          itemGroupId,
          uom: String(body.uom || raw.stock_uom || "وحدة"),
          itemAttribute: body.itemAttribute || "DURABLE",
          itemStatus: body.itemStatus || "جديد",
          standardRate: Number(body.standardRate ?? raw.standard_rate ?? raw.valuation_rate ?? 0) || 0,
          reorderLevel: Number(body.reorderLevel ?? 5) || 5,
          defaultWarehouseId: body.defaultWarehouseId || null,
          hasSerialNo: Boolean(body.hasSerialNo ?? raw.has_serial_no),
          hasBatchNo: Boolean(body.hasBatchNo ?? raw.has_batch_no),
          etaCodeType: String(body.etaCodeType || raw.eta_code_type || "EGS"),
          etaItemCode: String(body.etaItemCode || raw.eta_item_code || "").trim() || null,
          gpcCode: String(body.gpc || raw.gpc || "").trim() || null,
          description: String(body.description || raw.description || "").trim() || null,
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
        },
        include: { itemGroup: true, defaultWarehouse: true },
      });
      await logAudit({
        docType: "Item",
        docId: item.id,
        docCode: item.itemCode,
        action: "CREATED",
        session,
        details: `إضافة صنف جديد «${item.name}» (${item.itemCode}) — وحدة: ${item.uom} • السعر: ${item.standardRate} ج.م`,
      });
      return NextResponse.json({ item }, { status: 201 });
    }

    // 2. Inline Supplier Creation (for Supplier Link inside إذن إضافة)
    if (body.action === "CREATE_SUPPLIER") {
      const name = String(body.name || "").trim();
      if (!name) {
        return NextResponse.json({ error: "يرجى إدخال اسم المورد" }, { status: 400 });
      }
      const count = await prisma.supplier.count();
      const supplier = await prisma.supplier.create({
        data: {
          code: body.code?.trim() || `SUP-NMU-${String(count + 1).padStart(3, "0")}`,
          name,
          supplierGroup: body.supplierGroup || "موردين محليين",
          taxId: body.taxId || null,
          phone: body.phone || null,
        },
      });
      await logAudit({
        docType: "Supplier",
        docId: supplier.id,
        docCode: supplier.code,
        action: "CREATED",
        session,
        details: `إضافة مورد جديد «${supplier.name}» (${supplier.code})`,
      });
      return NextResponse.json({ supplier }, { status: 201 });
    }

    // 3. Create Stock Entry (إذن إضافة / إذن صرف / نقل أصناف / إرجاع عهدة)
    const entryType = String(body.entryType || "MATERIAL_RECEIPT");
    const namingSeries = String(body.namingSeries || ".YYYY.-.MM.-");
    const postingDate = String(body.postingDate || new Date().toISOString().slice(0, 10));
    const postingTime = String(body.postingTime || new Date().toTimeString().slice(0, 8));
    const targetStatus = body.status === "DRAFT" ? "DRAFT" : "SUBMITTED";
    const lines = Array.isArray(body.items) ? (body.items as InputItemRow[]) : [];

    if (lines.length === 0) {
      return NextResponse.json({ error: "يرجى إضافة صنف واحد على الأقل في جدول الأصناف" }, { status: 400 });
    }

    const additionalCosts: AdditionalCostRow[] = Array.isArray(body.additionalCosts)
      ? body.additionalCosts
          .filter((c: AdditionalCostRow) => c && (Number(c.amount) > 0 || c.description))
          .map((c: AdditionalCostRow) => ({
            description: String(c.description || "تكلفة إضافية"),
            accountId: c.accountId || undefined,
            accountName: c.accountName || undefined,
            amount: round2(Number(c.amount) || 0),
          }))
      : [];

    const headerSourceWh = body.sourceWarehouseId || null;
    const headerTargetWh = body.targetWarehouseId || null;
    const headerSourceEmp = body.defaultSourceEmployeeId || body.sourceEmployeeId || null;
    const headerTargetEmp = body.defaultTargetEmployeeId || body.employeeId || null;

    const {
      preparedLines,
      totalAdditionalCosts,
      totalIncomingValue,
      totalOutgoingValue,
      valueDifference,
      totalValue,
    } = await prepareStockEntryLines(
      lines,
      entryType,
      headerSourceWh,
      headerTargetWh,
      headerSourceEmp,
      headerTargetEmp,
      additionalCosts
    );

    if (preparedLines.length === 0) {
      return NextResponse.json({ error: "لم يتم العثور على أصناف صالحة للحفظ" }, { status: 400 });
    }

    // Validate required warehouses per entryType
    if (entryType === "MATERIAL_RECEIPT" || entryType === "CUSTODY_RETURN") {
      const missingTarget = preparedLines.find((l) => !l.targetWarehouseId);
      if (missingTarget) {
        return NextResponse.json(
          { error: "يرجى تحديد مخزن الإضافة الافتراضي أو مخزن الإضافة لكل صف" },
          { status: 400 }
        );
      }
    } else if (entryType === "MATERIAL_ISSUE") {
      const missingSource = preparedLines.find((l) => !l.sourceWarehouseId);
      if (missingSource) {
        return NextResponse.json(
          { error: "يرجى تحديد مخزن الصرف الافتراضي أو مخزن الصرف لكل صف" },
          { status: 400 }
        );
      }
    } else if (entryType === "MATERIAL_TRANSFER") {
      const missingBoth = preparedLines.find((l) => !l.sourceWarehouseId || !l.targetWarehouseId);
      if (missingBoth) {
        return NextResponse.json(
          { error: "يرجى تحديد مخزن الصرف ومخزن الإضافة لنقل الأصناف" },
          { status: 400 }
        );
      }
    }

    const code = await generateSeriesCode(namingSeries, postingDate);
    const stockEntryTypeName =
      String(body.stockEntryTypeName || "").trim() || ENTRY_TYPE_AR_MAP[entryType] || "إذن إضافة";
    const isCustodyReturn = Boolean(body.isCustodyReturn || entryType === "CUSTODY_RETURN");

    const stockEntry = await prisma.stockEntry.create({
      data: {
        code,
        namingSeries,
        entryType,
        stockEntryTypeName,
        company: body.company || "جامعة المنصورة الجديدة",
        postingDate,
        postingTime,
        setPostingTime: Boolean(body.setPostingTime),
        status: targetStatus,
        inspectionRequired: Boolean(body.inspectionRequired),
        applyPutawayRule: Boolean(body.applyPutawayRule),
        sourceWarehouseId: headerSourceWh,
        targetWarehouseId: headerTargetWh,
        employeeId: headerTargetEmp,
        sourceEmployeeId: isCustodyReturn ? headerTargetEmp || headerSourceEmp : headerSourceEmp,
        defaultSourceEmployeeId: headerSourceEmp,
        defaultTargetEmployeeId: headerTargetEmp,
        departmentId: body.departmentId || null,
        itemsAttribute: body.itemsAttribute || "DURABLE",
        supplierId: body.supplierId || null,
        supplierInvoiceNo: body.supplierInvoiceNo?.trim() || null,
        paperPermitNo: body.paperPermitNo?.trim() || null,
        issueReceiveStock: body.issueReceiveStock?.trim() || null,
        orderByName: body.orderByName?.trim() || null,
        returnAgainstCode: body.returnAgainstCode?.trim() || null,
        referenceSourceType: body.referenceSourceType || null,
        referenceSourceCode: body.referenceSourceCode || null,
        isCustodyReturn,
        costCenterId: body.costCenterId || null,
        project: body.project?.trim() || null,
        printHeading: body.printHeading?.trim() || null,
        letterHead: body.letterHead?.trim() || null,
        isOpening: body.isOpening === "نعم" ? "نعم" : "لا",
        additionalCostsJson: additionalCosts.length ? JSON.stringify(additionalCosts) : null,
        totalAdditionalCosts,
        totalIncomingValue,
        totalOutgoingValue,
        valueDifference,
        totalValue,
        remarks: body.remarks?.trim() || null,
        items: { create: preparedLines },
      },
      include: {
        sourceWarehouse: true,
        targetWarehouse: true,
        employee: true,
        sourceEmployee: true,
        department: true,
        supplier: true,
        costCenter: true,
        items: { include: { item: true, sourceWarehouse: true, targetWarehouse: true } },
      },
    });

    if (targetStatus === "SUBMITTED") {
      await postStockLedgerEntries({
        code,
        entryType,
        postingDate,
        remarks: stockEntry.remarks,
        employeeId: stockEntry.employeeId,
        sourceEmployeeId: stockEntry.sourceEmployeeId,
        lines: preparedLines,
      });
    }

    await Promise.all([
      logAudit({
        docType: "Stock Entry",
        docId: stockEntry.id,
        docCode: stockEntry.code,
        action: targetStatus === "SUBMITTED" ? "SUBMITTED" : "CREATED",
        session,
        details: `${stockEntry.stockEntryTypeName} (${stockEntry.items.length} صنف — ${stockEntry.totalValue} ج.م)${targetStatus === "SUBMITTED" ? " + ترحيل قيد المخزون الآلي" : " (مسودة)"}`,
      }),
      targetStatus === "SUBMITTED"
        ? pushNotification({
            recipientRole: "ACCOUNTANT",
            title: `ترحيل ${stockEntry.stockEntryTypeName} — ${stockEntry.code}`,
            message: `تم ترحيل ${stockEntry.stockEntryTypeName} بقيمة ${stockEntry.totalValue} ج.م وتحديث قيد المخزون الآلي`,
            docType: "Stock Entry",
            docCode: stockEntry.code,
            href: "/stock?ws=stock",
          })
        : Promise.resolve(),
    ]);

    return NextResponse.json({ stockEntry }, { status: 201 });
  } catch (err) {
    console.error("Stock entry error:", err);
    return NextResponse.json({ error: "تعذر تسجيل الإذن المخزني" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التعديل" }, { status: 403 });
    }
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) {
      return NextResponse.json({ error: "معرف المستند مطلوب" }, { status: 400 });
    }

    const existing = await prisma.stockEntry.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "المستند غير موجود" }, { status: 404 });
    }

    // Submit a saved Draft
    if (body.action === "SUBMIT") {
      if (existing.status !== "DRAFT") {
        return NextResponse.json({ error: "هذا المستند ليس مسودة" }, { status: 400 });
      }
      const updated = await prisma.stockEntry.update({
        where: { id },
        data: { status: "SUBMITTED" },
        include: {
          sourceWarehouse: true,
          targetWarehouse: true,
          employee: true,
          sourceEmployee: true,
          department: true,
          supplier: true,
          costCenter: true,
          items: { include: { item: true, sourceWarehouse: true, targetWarehouse: true } },
        },
      });
      await postStockLedgerEntries({
        code: existing.code,
        entryType: existing.entryType,
        postingDate: existing.postingDate,
        remarks: existing.remarks,
        employeeId: existing.employeeId,
        sourceEmployeeId: existing.sourceEmployeeId,
        lines: existing.items,
      });
      await logAudit({
        docType: "Stock Entry",
        docId: updated.id,
        docCode: updated.code,
        action: "SUBMITTED",
        session,
        details: `اعتماد وترحيل الإذن المخزني ${updated.code} (${ENTRY_TYPE_AR_MAP[updated.entryType] || updated.entryType})`,
      });
      return NextResponse.json({ stockEntry: updated });
    }

    // Cancel a Submitted Stock Entry (with automatic reversing StockLedgerEntry)
    if (body.action === "CANCEL") {
      if (existing.status !== "SUBMITTED") {
        return NextResponse.json({ error: "يمكن إلغاء المستندات المرحلة فقط" }, { status: 400 });
      }
      const updated = await prisma.stockEntry.update({
        where: { id },
        data: { status: "CANCELLED" },
        include: {
          sourceWarehouse: true,
          targetWarehouse: true,
          employee: true,
          sourceEmployee: true,
          department: true,
          supplier: true,
          costCenter: true,
          items: { include: { item: true, sourceWarehouse: true, targetWarehouse: true } },
        },
      });
      await postStockLedgerEntries({
        code: existing.code,
        entryType: existing.entryType,
        postingDate: existing.postingDate,
        remarks: existing.remarks,
        employeeId: existing.employeeId,
        sourceEmployeeId: existing.sourceEmployeeId,
        reverse: true,
        lines: existing.items,
      });
      await logAudit({
        docType: "Stock Entry",
        docId: updated.id,
        docCode: updated.code,
        action: "CANCELLED",
        session,
        details: `إلغاء الإذن المخزني ${updated.code} وعكس حركات المخزون تلقائياً`,
      });
      return NextResponse.json({ stockEntry: updated });
    }

    return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Stock entry PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث حالة المستند" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الحذف" }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "معرف المستند مطلوب" }, { status: 400 });
    }
    const existing = await prisma.stockEntry.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "المستند غير موجود" }, { status: 404 });
    }
    if (existing.status === "SUBMITTED") {
      return NextResponse.json({ error: "يرجى إلغاء المستند المرحل أولاً قبل الحذف" }, { status: 400 });
    }
    await prisma.stockEntry.delete({ where: { id } });
    await logAudit({
      docType: "Stock Entry",
      docId: existing.id,
      docCode: existing.code,
      action: "DELETED",
      session,
      details: `حذف مسودة الإذن المخزني ${existing.code}`,
    });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("Stock entry DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف المستند" }, { status: 400 });
  }
}
