import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();

    // Create new Item
    if (body.action === "CREATE_ITEM") {
      const count = await prisma.item.count();
      const item = await prisma.item.create({
        data: {
          itemCode: body.itemCode || `ITM-NMU-${String(count + 1).padStart(3, "0")}`,
          name: body.name,
          itemGroupId: body.itemGroupId || null,
          uom: body.uom || "وحدة",
          itemAttribute: body.itemAttribute || "DURABLE",
          itemStatus: body.itemStatus || "جديد",
          standardRate: Number(body.standardRate ?? 0),
          reorderLevel: Number(body.reorderLevel ?? 5),
          defaultWarehouseId: body.defaultWarehouseId || null,
          hasSerialNo: Boolean(body.hasSerialNo),
          etaCodeType: body.etaCodeType || "EGS",
          etaItemCode: body.etaItemCode || null,
        },
        include: { itemGroup: true, defaultWarehouse: true },
      });
      return NextResponse.json({ item }, { status: 201 });
    }

    // Create Stock Entry (Receipt / Issue / Transfer / Custody Return / Reconciliation) + Stock Ledger Entries
    const entryType = String(body.entryType || "MATERIAL_RECEIPT");
    const postingDate = String(body.postingDate || new Date().toISOString().slice(0, 10));
    const lines = Array.isArray(body.items) ? body.items : [];
    if (lines.length === 0) {
      return NextResponse.json({ error: "يرجى إضافة صنف واحد على الأقل" }, { status: 400 });
    }

    const prefix =
      entryType === "MATERIAL_RECEIPT"
        ? "MR"
        : entryType === "MATERIAL_ISSUE"
          ? "MI"
          : entryType === "MATERIAL_TRANSFER"
            ? "MT"
            : entryType === "CUSTODY_RETURN"
              ? "CR"
              : "SR";
    const code = generateDocCode(prefix);

    let totalValue = 0;
    const preparedLines = [];
    for (const l of lines) {
      const itemRec = await prisma.item.findUnique({ where: { id: l.itemId } });
      if (!itemRec) continue;
      const qty = Math.max(0.01, Number(l.qty || 1));
      const rate = Number(l.valuationRate ?? itemRec.standardRate ?? 0);
      const amount = Math.round(qty * rate * 100) / 100;
      totalValue += amount;
      preparedLines.push({
        itemId: itemRec.id,
        sourceWarehouseId: l.sourceWarehouseId || body.sourceWarehouseId || null,
        targetWarehouseId: l.targetWarehouseId || body.targetWarehouseId || null,
        qty,
        valuationRate: rate,
        amount,
        serialNo: l.serialNo || null,
      });
    }

    const stockEntry = await prisma.stockEntry.create({
      data: {
        code,
        entryType,
        postingDate,
        status: "SUBMITTED",
        sourceWarehouseId: body.sourceWarehouseId || null,
        targetWarehouseId: body.targetWarehouseId || null,
        employeeId: body.employeeId || null,
        sourceEmployeeId: body.sourceEmployeeId || null,
        departmentId: body.departmentId || null,
        itemsAttribute: body.itemsAttribute || "DURABLE",
        supplierId: body.supplierId || null,
        supplierInvoiceNo: body.supplierInvoiceNo || null,
        paperPermitNo: body.paperPermitNo || null,
        isCustodyReturn: entryType === "CUSTODY_RETURN",
        totalValue: Math.round(totalValue * 100) / 100,
        remarks: body.remarks || null,
        items: { create: preparedLines },
      },
      include: {
        sourceWarehouse: true,
        targetWarehouse: true,
        employee: true,
        sourceEmployee: true,
        items: { include: { item: true } },
      },
    });

    // Write perpetual StockLedgerEntry rows
    const postLedger = async (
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
          postingDate,
          voucherType: entryType,
          voucherNo: code,
          actualQty: deltaQty,
          qtyAfterTransaction: prevQty + deltaQty,
          valuationRate: rate,
          stockValueDifference: Math.round(deltaQty * rate * 100) / 100,
          employeeId: empId,
          remarks: body.remarks || code,
        },
      });
    };

    for (const line of preparedLines) {
      if (entryType === "MATERIAL_RECEIPT" || entryType === "CUSTODY_RETURN" || entryType === "STOCK_RECONCILIATION") {
        if (line.targetWarehouseId) {
          await postLedger(line.itemId, line.targetWarehouseId, line.qty, line.valuationRate, body.sourceEmployeeId || null);
        }
      } else if (entryType === "MATERIAL_ISSUE") {
        if (line.sourceWarehouseId) {
          await postLedger(line.itemId, line.sourceWarehouseId, -line.qty, line.valuationRate, body.employeeId || null);
        }
      } else if (entryType === "MATERIAL_TRANSFER") {
        if (line.sourceWarehouseId) {
          await postLedger(line.itemId, line.sourceWarehouseId, -line.qty, line.valuationRate, null);
        }
        if (line.targetWarehouseId) {
          await postLedger(line.itemId, line.targetWarehouseId, line.qty, line.valuationRate, null);
        }
      }
    }

    return NextResponse.json({ stockEntry }, { status: 201 });
  } catch (err) {
    console.error("Stock entry error:", err);
    return NextResponse.json({ error: "تعذر تسجيل الحركة المخزنية" }, { status: 400 });
  }
}
