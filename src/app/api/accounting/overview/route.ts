import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const fromDate = searchParams.get("fromDate") || "2026-01-01";
    const toDate = searchParams.get("toDate") || "2027-12-31";
    const costCenterId = searchParams.get("costCenterId") || "";

    const glWhere: Record<string, unknown> = {
      isCancelled: false,
      postingDate: { gte: fromDate, lte: toDate },
    };
    if (costCenterId) glWhere.costCenterId = costCenterId;

    const [
      accounts,
      costCenters,
      suppliers,
      journalEntries,
      purchaseInvoices,
      salesInvoices,
      paymentEntries,
      budgets,
      glEntries,
    ] = await Promise.all([
      prisma.account.findMany({ orderBy: { accountNumber: "asc" } }),
      prisma.costCenter.findMany({ orderBy: { code: "asc" } }),
      prisma.supplier.findMany({ orderBy: { code: "asc" } }),
      prisma.journalEntry.findMany({
        include: { lines: { include: { account: true, costCenter: true } } },
        orderBy: [{ postingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.purchaseInvoice.findMany({
        include: { supplier: true, costCenter: true, items: { include: { expenseAccount: true } } },
        orderBy: [{ postingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.salesInvoice.findMany({
        include: { costCenter: true, items: true },
        orderBy: [{ postingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.paymentEntry.findMany({
        include: { paidFromAccount: true, paidToAccount: true, costCenter: true },
        orderBy: [{ postingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.budget.findMany({
        include: { costCenter: true, account: true },
        orderBy: { fiscalYear: "desc" },
      }),
      prisma.gLEntry.findMany({
        where: glWhere,
        include: { account: true, costCenter: true },
        orderBy: [{ postingDate: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    // Aggregate per account (Trial Balance)
    const accTotals: Record<string, { debit: number; credit: number }> = {};
    const ccTotals: Record<string, { revenue: number; expense: number; debit: number; credit: number }> = {};
    const budgetActuals: Record<string, number> = {};

    for (const g of glEntries) {
      if (!accTotals[g.accountId]) accTotals[g.accountId] = { debit: 0, credit: 0 };
      accTotals[g.accountId].debit += g.debit;
      accTotals[g.accountId].credit += g.credit;

      if (g.costCenterId) {
        if (!ccTotals[g.costCenterId]) ccTotals[g.costCenterId] = { revenue: 0, expense: 0, debit: 0, credit: 0 };
        ccTotals[g.costCenterId].debit += g.debit;
        ccTotals[g.costCenterId].credit += g.credit;
        if (g.account.rootType === "REVENUE") ccTotals[g.costCenterId].revenue += g.credit - g.debit;
        if (g.account.rootType === "EXPENSE") ccTotals[g.costCenterId].expense += g.debit - g.credit;

        const bk = `${g.costCenterId}::${g.accountId}`;
        budgetActuals[bk] = (budgetActuals[bk] ?? 0) + (g.debit - g.credit);
      }
    }

    const enrichedAccounts = accounts.map((a) => {
      const t = accTotals[a.id] ?? { debit: 0, credit: 0 };
      const net =
        a.rootType === "ASSET" || a.rootType === "EXPENSE" ? t.debit - t.credit : t.credit - t.debit;
      return {
        ...a,
        totalDebit: Math.round(t.debit * 100) / 100,
        totalCredit: Math.round(t.credit * 100) / 100,
        balance: Math.round(net * 100) / 100,
      };
    });

    const trialBalance = enrichedAccounts.filter(
      (a) => !a.isGroup && (a.totalDebit > 0 || a.totalCredit > 0)
    );
    const tbTotalDebit = Math.round(trialBalance.reduce((s, r) => s + r.totalDebit, 0) * 100) / 100;
    const tbTotalCredit = Math.round(trialBalance.reduce((s, r) => s + r.totalCredit, 0) * 100) / 100;

    // Profit & Loss
    const revenueRows = trialBalance.filter((a) => a.rootType === "REVENUE");
    const expenseRows = trialBalance.filter((a) => a.rootType === "EXPENSE");
    const totalRevenue = Math.round(revenueRows.reduce((s, r) => s + r.balance, 0) * 100) / 100;
    const totalExpense = Math.round(expenseRows.reduce((s, r) => s + r.balance, 0) * 100) / 100;
    const netSurplus = Math.round((totalRevenue - totalExpense) * 100) / 100;

    // Balance Sheet
    const assetRows = trialBalance.filter((a) => a.rootType === "ASSET");
    const liabilityRows = trialBalance.filter((a) => a.rootType === "LIABILITY");
    const equityRows = trialBalance.filter((a) => a.rootType === "EQUITY");
    const totalAssets = Math.round(assetRows.reduce((s, r) => s + r.balance, 0) * 100) / 100;
    const totalLiabilities = Math.round(liabilityRows.reduce((s, r) => s + r.balance, 0) * 100) / 100;
    const totalEquity = Math.round(equityRows.reduce((s, r) => s + r.balance, 0) * 100) / 100;

    // Enriched Cost Centers
    const enrichedCostCenters = costCenters.map((cc) => ({
      ...cc,
      revenue: Math.round((ccTotals[cc.id]?.revenue ?? 0) * 100) / 100,
      expense: Math.round((ccTotals[cc.id]?.expense ?? 0) * 100) / 100,
    }));

    // Budgets with actual vs variance
    const budgetReport = budgets.map((b) => {
      const actual = Math.round((budgetActuals[`${b.costCenterId}::${b.accountId}`] ?? 0) * 100) / 100;
      const variance = Math.round((b.budgetAmount - actual) * 100) / 100;
      const utilizationPct = b.budgetAmount > 0 ? Math.round((actual / b.budgetAmount) * 1000) / 10 : 0;
      return { ...b, actual, variance, utilizationPct };
    });

    // Form 41 Withholding Tax Summary (`form_41` app)
    const form41Rows = purchaseInvoices
      .filter((pi) => pi.withholdingTaxAmount > 0 && pi.status !== "CANCELLED")
      .map((pi) => ({
        id: pi.id,
        code: pi.code,
        postingDate: pi.postingDate,
        supplierName: pi.supplier.name,
        supplierTaxId: pi.supplier.taxId || "—",
        supplierInvoiceNo: pi.supplierInvoiceNo || "—",
        taxNature: pi.taxNature,
        subtotal: pi.subtotal,
        withholdingTaxRate: pi.withholdingTaxRate,
        withholdingTaxAmount: pi.withholdingTaxAmount,
        costCenterName: pi.costCenter?.name || "—",
      }));

    // ETA e-Invoicing Insights (`erpnext_egypt_compliance`)
    const etaStats = {
      total: salesInvoices.length,
      submitted: salesInvoices.filter((i) => i.etaStatus === "SUBMITTED").length,
      valid: salesInvoices.filter((i) => i.etaStatus === "VALID").length,
      rejected: salesInvoices.filter((i) => i.etaStatus === "REJECTED").length,
      invalid: salesInvoices.filter((i) => i.etaStatus === "INVALID").length,
      cancelled: salesInvoices.filter((i) => i.etaStatus === "CANCELLED").length,
      notSubmitted: salesInvoices.filter((i) => i.etaStatus === "NOT_SUBMITTED").length,
    };

    return NextResponse.json({
      accounts: enrichedAccounts,
      costCenters: enrichedCostCenters,
      suppliers,
      journalEntries,
      purchaseInvoices,
      salesInvoices,
      paymentEntries,
      budgets: budgetReport,
      glEntries: glEntries.slice(0, 150),
      trialBalance: { rows: trialBalance, totalDebit: tbTotalDebit, totalCredit: tbTotalCredit },
      profitAndLoss: { revenueRows, expenseRows, totalRevenue, totalExpense, netSurplus },
      balanceSheet: {
        assetRows,
        liabilityRows,
        equityRows,
        totalAssets,
        totalLiabilities,
        totalEquity,
        totalLiabilitiesAndEquity: Math.round((totalLiabilities + totalEquity + netSurplus) * 100) / 100,
      },
      form41Rows,
      etaStats,
    });
  } catch (err) {
    console.error("Accounting overview error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات المحاسبة" }, { status: 500 });
  }
}
