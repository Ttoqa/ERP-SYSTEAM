import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Custom `stock_item_card` report (`بطاقة الصنف` / Item Card)
 * Supports filters from NMU Intlaq ERP:
 * itemId (required), warehouseId, fromDate, toDate, voucherType, includeOpeningBalance
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get("itemId") || "";
    const warehouseId = searchParams.get("warehouseId") || "";
    const fromDate = searchParams.get("fromDate") || "2026-01-01";
    const toDate = searchParams.get("toDate") || "2026-12-31";
    const voucherType = searchParams.get("voucherType") || "";
    const includeOpening = searchParams.get("includeOpening") !== "false";

    if (!itemId) {
      return NextResponse.json({ error: "يرجى اختيار الصنف أولاً" }, { status: 400 });
    }

    const item = await prisma.item.findUnique({
      where: { id: itemId },
      include: { itemGroup: true, defaultWarehouse: true },
    });
    if (!item) return NextResponse.json({ error: "الصنف غير موجود" }, { status: 404 });

    const baseWhere: Record<string, unknown> = { itemId };
    if (warehouseId) baseWhere.warehouseId = warehouseId;
    if (voucherType) baseWhere.voucherType = voucherType;

    const allRows = await prisma.stockLedgerEntry.findMany({
      where: baseWhere,
      include: { warehouse: true, employee: true },
      orderBy: [{ postingDate: "asc" }, { createdAt: "asc" }],
    });

    let openingQty = 0;
    let openingValue = 0;
    const periodRows: Array<{
      id: string;
      postingDate: string;
      voucherType: string;
      voucherNo: string;
      warehouseName: string;
      employeeName: string;
      inQty: number;
      outQty: number;
      balanceQty: number;
      valuationRate: number;
      valueDiff: number;
      balanceValue: number;
      remarks: string;
    }> = [];

    let runningQty = 0;
    let runningValue = 0;

    for (const r of allRows) {
      if (r.postingDate < fromDate) {
        openingQty += r.actualQty;
        openingValue += r.stockValueDifference;
        runningQty = openingQty;
        runningValue = openingValue;
        continue;
      }
      if (r.postingDate > toDate) continue;

      if (!includeOpening && periodRows.length === 0) {
        runningQty = 0;
        runningValue = 0;
      }

      runningQty += r.actualQty;
      runningValue += r.stockValueDifference;
      periodRows.push({
        id: r.id,
        postingDate: r.postingDate,
        voucherType: r.voucherType,
        voucherNo: r.voucherNo,
        warehouseName: r.warehouse.name,
        employeeName: r.employee?.fullName || "—",
        inQty: r.actualQty > 0 ? r.actualQty : 0,
        outQty: r.actualQty < 0 ? Math.abs(r.actualQty) : 0,
        balanceQty: runningQty,
        valuationRate: r.valuationRate,
        valueDiff: r.stockValueDifference,
        balanceValue: runningValue,
        remarks: r.remarks || "—",
      });
    }

    return NextResponse.json({
      item,
      openingQty: includeOpening ? openingQty : 0,
      openingValue: includeOpening ? openingValue : 0,
      closingQty: runningQty,
      closingValue: runningValue,
      rows: periodRows,
    });
  } catch (err) {
    console.error("Item Card API error:", err);
    return NextResponse.json({ error: "تعذر تحميل بطاقة الصنف" }, { status: 500 });
  }
}
