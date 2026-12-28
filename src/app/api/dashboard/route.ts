import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [
      employeeCount,
      pendingPermissions,
      pendingLeaves,
      warehouseCount,
      itemCount,
      purchaseOrderCount,
      assetCount,
      accountCount,
      costCenterCount,
      salarySlips,
      ledgerEntries,
      purchaseInvoices,
      salesInvoices,
      glEntries,
    ] = await Promise.all([
      prisma.employee.count({ where: { status: "ACTIVE" } }),
      prisma.employeePermission.count({
        where: { status: { in: ["DRAFT", "WAITING_SECOND_APPROVAL"] } },
      }),
      prisma.leaveApplication.count({ where: { status: "OPEN" } }),
      prisma.warehouse.count({ where: { isGroup: false } }),
      prisma.item.count(),
      prisma.purchaseOrder.count(),
      prisma.asset.count(),
      prisma.account.count(),
      prisma.costCenter.count(),
      prisma.salarySlip.findMany({ where: { month: "2026-12" } }),
      prisma.stockLedgerEntry.findMany(),
      prisma.purchaseInvoice.findMany(),
      prisma.salesInvoice.findMany(),
      prisma.gLEntry.findMany({
        where: { isCancelled: false },
        include: { account: { select: { rootType: true } } },
      }),
    ]);

    const totalMonthlyNetPay = salarySlips.reduce((s, r) => s + r.netPay, 0);
    const totalStockValue = ledgerEntries.reduce((s, r) => s + r.stockValueDifference, 0);
    const totalForm41Withheld = purchaseInvoices.reduce((s, r) => s + r.withholdingTaxAmount, 0);
    const validEtaInvoices = salesInvoices.filter((i) => i.etaStatus === "VALID").length;
    const totalRevenue = glEntries
      .filter((g) => g.account.rootType === "REVENUE")
      .reduce((s, g) => s + (g.credit - g.debit), 0);
    const totalExpenses = glEntries
      .filter((g) => g.account.rootType === "EXPENSE")
      .reduce((s, g) => s + (g.debit - g.credit), 0);

    return NextResponse.json({
      employeeCount,
      pendingPermissions,
      pendingLeaves,
      warehouseCount,
      itemCount,
      purchaseOrderCount,
      assetCount,
      accountCount,
      costCenterCount,
      totalMonthlyNetPay,
      totalStockValue,
      totalForm41Withheld,
      validEtaInvoices,
      totalSalesInvoices: salesInvoices.length,
      totalRevenue,
      totalExpenses,
    });
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات لوحة المعلومات" }, { status: 500 });
  }
}
