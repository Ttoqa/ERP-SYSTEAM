import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";

/**
 * Handles Buying (Material Request, Purchase Order with Egyptian Law 182/2018 methods)
 * and Fixed Assets CRUD
 */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();

    if (body.kind === "MATERIAL_REQUEST") {
      const mr = await prisma.materialRequest.create({
        data: {
          code: generateDocCode("MRQ"),
          requestType: body.requestType || "ISSUE",
          departmentId: body.departmentId || null,
          requestedByName: body.requestedByName || session?.fullName || "مقدم الطلب",
          requiredDate: body.requiredDate || new Date().toISOString().slice(0, 10),
          status: "PENDING",
          remarks: body.remarks || null,
          items: {
            create: [
              {
                itemId: body.itemId,
                warehouseId: body.warehouseId || null,
                qty: Math.max(1, Number(body.qty || 1)),
                estimatedRate: Number(body.estimatedRate || 0),
              },
            ],
          },
        },
        include: { department: true, items: { include: { item: true } } },
      });
      return NextResponse.json({ materialRequest: mr }, { status: 201 });
    }

    if (body.kind === "PURCHASE_ORDER") {
      const qty = Math.max(1, Number(body.qty || 1));
      const rate = Number(body.rate || 0);
      const subtotal = Math.round(qty * rate * 100) / 100;
      const taxAmount = Math.round(subtotal * 0.14 * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

      const po = await prisma.purchaseOrder.create({
        data: {
          code: generateDocCode("PO"),
          supplierId: body.supplierId,
          orderDate: body.orderDate || new Date().toISOString().slice(0, 10),
          procurementMethod: body.procurementMethod || "DIRECT_ORDER",
          status: "SUBMITTED",
          costCenterId: body.costCenterId || null,
          subtotal,
          taxAmount,
          totalAmount,
          remarks: body.remarks || null,
          items: {
            create: [
              {
                itemId: body.itemId,
                warehouseId: body.warehouseId || null,
                qty,
                rate,
                amount: subtotal,
              },
            ],
          },
        },
        include: { supplier: true, costCenter: true, items: { include: { item: true } } },
      });
      return NextResponse.json({ purchaseOrder: po }, { status: 201 });
    }

    if (body.kind === "ASSET") {
      const gross = Number(body.grossPurchaseAmount || 0);
      const dep = Number(body.accumulatedDepreciation || 0);
      const asset = await prisma.asset.create({
        data: {
          code: generateDocCode("AST"),
          name: body.name,
          category: body.category || "أجهزة معامل وطبية",
          itemId: body.itemId || null,
          location: body.location || "المبنى الجامعي الرئيسي",
          departmentId: body.departmentId || null,
          costCenterId: body.costCenterId || null,
          custodianEmployeeId: body.custodianEmployeeId || null,
          purchaseDate: body.purchaseDate || new Date().toISOString().slice(0, 10),
          grossPurchaseAmount: gross,
          accumulatedDepreciation: dep,
          currentValue: Math.max(0, gross - dep),
          status: dep > 0 ? "PARTIALLY_DEPRECIATED" : "SUBMITTED",
        },
        include: { department: true, costCenter: true, custodianEmployee: true },
      });
      return NextResponse.json({ asset }, { status: 201 });
    }

    return NextResponse.json({ error: "نوع المستند غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Buying/Asset POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء المستند" }, { status: 400 });
  }
}
