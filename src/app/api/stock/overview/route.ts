import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [
      warehouses,
      itemGroups,
      items,
      suppliers,
      employees,
      departments,
      costCenters,
      materialRequests,
      purchaseOrders,
      purchaseInvoices,
      accounts,
      stockEntries,
      ledgerEntries,
      custodyTransfers,
      assets,
    ] = await Promise.all([
      prisma.warehouse.findMany({ orderBy: { code: "asc" } }),
      prisma.itemGroup.findMany({ orderBy: { code: "asc" } }),
      prisma.item.findMany({
        include: { itemGroup: true, defaultWarehouse: true },
        orderBy: { itemCode: "asc" },
      }),
      prisma.supplier.findMany({ orderBy: { code: "asc" } }),
      prisma.employee.findMany({
        where: { status: "ACTIVE" },
        include: { department: true },
        orderBy: { employeeCode: "asc" },
      }),
      prisma.department.findMany({ orderBy: { code: "asc" } }),
      prisma.costCenter.findMany({ orderBy: { code: "asc" } }),
      prisma.materialRequest.findMany({
        include: { department: true, items: { include: { item: true, warehouse: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.purchaseOrder.findMany({
        include: { supplier: true, costCenter: true, items: { include: { item: true, warehouse: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.purchaseInvoice.findMany({
        include: { supplier: true, costCenter: true, items: { include: { item: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.account.findMany({
        where: { isGroup: false, isActive: true },
        orderBy: { accountNumber: "asc" },
      }),
      prisma.stockEntry.findMany({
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
        orderBy: [{ postingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.stockLedgerEntry.findMany({
        include: { item: true, warehouse: true, employee: true },
        orderBy: [{ postingDate: "asc" }, { createdAt: "asc" }],
      }),
      prisma.custodyTransfer.findMany({
        include: {
          fromEmployee: { include: { department: true } },
          toEmployee: { include: { department: true } },
          items: { include: { item: true, warehouse: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.asset.findMany({
        include: { department: true, costCenter: true, custodianEmployee: true, item: true },
        orderBy: { code: "asc" },
      }),
    ]);

    // Compute Stock Balance per (item, warehouse) and Warehouse-wise Stock Value
    const balanceMap: Record<
      string,
      {
        itemId: string;
        itemCode: string;
        itemName: string;
        itemAttribute: string;
        uom: string;
        warehouseId: string;
        warehouseName: string;
        qty: number;
        valuationRate: number;
        stockValue: number;
        reorderLevel: number;
      }
    > = {};
    const warehouseValueMap: Record<string, { warehouseName: string; value: number; qty: number }> = {};

    for (const sle of ledgerEntries) {
      const key = `${sle.itemId}::${sle.warehouseId}`;
      if (!balanceMap[key]) {
        balanceMap[key] = {
          itemId: sle.itemId,
          itemCode: sle.item.itemCode,
          itemName: sle.item.name,
          itemAttribute: sle.item.itemAttribute,
          uom: sle.item.uom,
          warehouseId: sle.warehouseId,
          warehouseName: sle.warehouse.name,
          qty: 0,
          valuationRate: sle.valuationRate,
          stockValue: 0,
          reorderLevel: sle.item.reorderLevel,
        };
      }
      balanceMap[key].qty += sle.actualQty;
      balanceMap[key].stockValue += sle.stockValueDifference;
      balanceMap[key].valuationRate = sle.valuationRate;

      if (!warehouseValueMap[sle.warehouseId]) {
        warehouseValueMap[sle.warehouseId] = { warehouseName: sle.warehouse.name, value: 0, qty: 0 };
      }
      warehouseValueMap[sle.warehouseId].value += sle.stockValueDifference;
      warehouseValueMap[sle.warehouseId].qty += sle.actualQty;
    }

    // Compute Employee Custody Balance (from MATERIAL_ISSUE/CUSTODY_RETURN + CUSTODY_TRANSFER)
    const custodyMap: Record<
      string,
      {
        employeeId: string;
        employeeCode: string;
        employeeName: string;
        departmentName: string;
        itemId: string;
        itemCode: string;
        itemName: string;
        itemAttribute: string;
        qty: number;
        unitValue: number;
        totalValue: number;
      }
    > = {};

    const addCustodyDelta = (
      emp: { id: string; employeeCode: string; fullName: string; department?: { name: string } | null },
      item: { id: string; itemCode: string; name: string; itemAttribute: string; standardRate: number },
      deltaQty: number
    ) => {
      const k = `${emp.id}::${item.id}`;
      if (!custodyMap[k]) {
        custodyMap[k] = {
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          employeeName: emp.fullName,
          departmentName: emp.department?.name || "—",
          itemId: item.id,
          itemCode: item.itemCode,
          itemName: item.name,
          itemAttribute: item.itemAttribute,
          qty: 0,
          unitValue: item.standardRate,
          totalValue: 0,
        };
      }
      custodyMap[k].qty += deltaQty;
      custodyMap[k].totalValue = custodyMap[k].qty * custodyMap[k].unitValue;
    };

    const empById = Object.fromEntries(employees.map((e) => [e.id, e]));

    for (const se of stockEntries) {
      if (se.status !== "SUBMITTED") continue;
      if (se.entryType === "MATERIAL_ISSUE" && se.employeeId && empById[se.employeeId]) {
        for (const it of se.items) {
          if (it.item.itemAttribute === "DURABLE" || se.itemsAttribute === "DURABLE") {
            addCustodyDelta(empById[se.employeeId], it.item, it.qty);
          }
        }
      } else if (se.entryType === "CUSTODY_RETURN" && se.sourceEmployeeId && empById[se.sourceEmployeeId]) {
        for (const it of se.items) {
          addCustodyDelta(empById[se.sourceEmployeeId], it.item, -it.qty);
        }
      }
    }

    for (const ct of custodyTransfers) {
      if (ct.status !== "SUBMITTED") continue;
      for (const it of ct.items) {
        if (empById[ct.fromEmployeeId]) addCustodyDelta(empById[ct.fromEmployeeId], it.item, -it.qty);
        if (empById[ct.toEmployeeId]) addCustodyDelta(empById[ct.toEmployeeId], it.item, it.qty);
      }
    }

    const stockBalances = Object.values(balanceMap).sort((a, b) => b.stockValue - a.stockValue);
    const warehouseValues = Object.values(warehouseValueMap)
      .filter((w) => w.value > 0)
      .sort((a, b) => b.value - a.value);
    const custodyBalances = Object.values(custodyMap)
      .filter((c) => c.qty > 0)
      .sort((a, b) => b.totalValue - a.totalValue);

    return NextResponse.json({
      warehouses,
      itemGroups,
      items,
      suppliers,
      employees,
      departments,
      costCenters,
      materialRequests,
      purchaseOrders,
      purchaseInvoices,
      accounts,
      stockEntries,
      custodyTransfers,
      assets,
      stockBalances,
      warehouseValues,
      custodyBalances,
    });
  } catch (err) {
    console.error("Stock overview error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات المخازن" }, { status: 500 });
  }
}
