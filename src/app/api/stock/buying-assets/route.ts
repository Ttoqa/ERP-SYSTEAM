import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";

/**
 * Handles Buying (Material Request, Purchase Order with Egyptian Law 182/2018 methods)
 * and Fixed Assets CRUD — supports both direct payloads and full erp.nmu.edu.eg formData!
 */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الإضافة" }, { status: 403 });
    }
    const body = await req.json();
    const raw: Record<string, unknown> =
      body.formData && typeof body.formData === "object" ? body.formData : body;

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
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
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
      await logAudit({
        docType: "Material Request",
        docId: mr.id,
        docCode: mr.code,
        action: "CREATED",
        session,
        details: `إنشاء طلب أصناف (${mr.requestType}) رقم ${mr.code} بواسطة ${mr.requestedByName}`,
      });
      return NextResponse.json({ materialRequest: mr }, { status: 201 });
    }

    if (body.kind === "PURCHASE_ORDER") {
      const supplierInput = String(body.supplierId || raw.supplier || "").trim();
      let supplier = supplierInput
        ? await prisma.supplier.findFirst({
            where: { OR: [{ id: supplierInput }, { name: supplierInput }, { code: supplierInput }] },
          })
        : null;
      if (!supplier && supplierInput) {
        // Auto-create supplier if user typed a new name cleanly
        const supCnt = await prisma.supplier.count();
        supplier = await prisma.supplier.create({
          data: { code: `SUP-NMU-${String(supCnt + 1).padStart(3, "0")}`, name: supplierInput },
        });
      }
      if (!supplier) {
        return NextResponse.json({ error: "يرجى اختيار المورد أولاً" }, { status: 400 });
      }

      const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
      const preparedItems: Array<{
        itemId: string;
        warehouseId: string | null;
        qty: number;
        rate: number;
        amount: number;
      }> = [];

      if (rawItems.length > 0) {
        for (const li of rawItems) {
          const itemKey = String(li.item_code || li.itemId || "").trim();
          if (!itemKey) continue;
          const itemRec = await prisma.item.findFirst({
            where: { OR: [{ id: itemKey }, { itemCode: itemKey }, { name: itemKey }] },
          });
          if (!itemRec) continue;
          const q = Math.max(0.01, Number(li.qty || 1));
          const r = Number(li.rate ?? itemRec.standardRate ?? 0);
          preparedItems.push({
            itemId: itemRec.id,
            warehouseId: li.warehouse ? String(li.warehouse) : null,
            qty: q,
            rate: r,
            amount: Math.round(q * r * 100) / 100,
          });
        }
      } else if (body.itemId) {
        const q = Math.max(1, Number(body.qty || 1));
        const r = Number(body.rate || 0);
        preparedItems.push({
          itemId: body.itemId,
          warehouseId: body.warehouseId || null,
          qty: q,
          rate: r,
          amount: Math.round(q * r * 100) / 100,
        });
      }

      const subtotal =
        Math.round(
          (preparedItems.length > 0
            ? preparedItems.reduce((s, x) => s + x.amount, 0)
            : Number(raw.net_total || raw.total || 0)) * 100
        ) / 100;
      const taxAmount = Math.round(subtotal * 0.14 * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

      const methodRaw = String(body.procurementMethod || raw.custom_purchase_order_type || "DIRECT_ORDER");
      const methodMap: Record<string, string> = {
        "أمر إسناد مباشر": "DIRECT_ORDER",
        "مناقصة عامة": "PUBLIC_TENDER",
        "مناقصة محلية": "LOCAL_TENDER",
        "مناقصة محدودة": "LIMITED_TENDER",
        "ممارسة محلية": "LOCAL_PRACTICE",
        "ممارسة محدودة": "LIMITED_PRACTICE",
      };
      const procurementMethod = methodMap[methodRaw] || methodRaw || "DIRECT_ORDER";

      let costCenterId: string | null = body.costCenterId || null;
      if (!costCenterId && raw.cost_center) {
        const cc = await prisma.costCenter.findFirst({
          where: { OR: [{ id: String(raw.cost_center) }, { name: String(raw.cost_center) }] },
        });
        costCenterId = cc?.id || null;
      }

      const po = await prisma.purchaseOrder.create({
        data: {
          code: generateDocCode("PO"),
          supplierId: supplier.id,
          orderDate: String(body.orderDate || raw.transaction_date || new Date().toISOString().slice(0, 10)),
          procurementMethod,
          status: "SUBMITTED",
          costCenterId,
          subtotal,
          taxAmount,
          totalAmount,
          remarks: String(body.remarks || raw.terms || "").trim() || null,
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
          ...(preparedItems.length > 0 ? { items: { create: preparedItems } } : {}),
        },
        include: { supplier: true, costCenter: true, items: { include: { item: true } } },
      });
      await logAudit({
        docType: "Purchase Order",
        docId: po.id,
        docCode: po.code,
        action: "CREATED",
        session,
        details: `إصدار أمر شراء رقم ${po.code} للمورد «${supplier.name}» (${procurementMethod}) بإجمالي ${totalAmount.toLocaleString("ar-EG")} ج.م`,
      });
      return NextResponse.json({ purchaseOrder: po }, { status: 201 });
    }

    if (body.kind === "ASSET") {
      const name = String(body.name || raw.asset_name || "").trim();
      if (!name) return NextResponse.json({ error: "اسم الأصل حقل إلزامي" }, { status: 400 });
      const gross = Number(body.grossPurchaseAmount ?? raw.gross_purchase_amount ?? 0) || 0;
      const dep = Number(body.accumulatedDepreciation ?? raw.opening_accumulated_depreciation ?? 0) || 0;

      let itemId: string | null = body.itemId || null;
      if (!itemId && raw.item_code) {
        const it = await prisma.item.findFirst({
          where: { OR: [{ id: String(raw.item_code) }, { itemCode: String(raw.item_code) }] },
        });
        itemId = it?.id || null;
      }
      let departmentId: string | null = body.departmentId || null;
      if (!departmentId && raw.department) {
        const d = await prisma.department.findFirst({
          where: { OR: [{ id: String(raw.department) }, { name: String(raw.department) }] },
        });
        departmentId = d?.id || null;
      }
      let costCenterId: string | null = body.costCenterId || null;
      if (!costCenterId && raw.cost_center) {
        const cc = await prisma.costCenter.findFirst({
          where: { OR: [{ id: String(raw.cost_center) }, { name: String(raw.cost_center) }] },
        });
        costCenterId = cc?.id || null;
      }
      let custodianEmployeeId: string | null = body.custodianEmployeeId || null;
      if (!custodianEmployeeId && raw.custodian) {
        const e = await prisma.employee.findFirst({
          where: { OR: [{ id: String(raw.custodian) }, { fullName: String(raw.custodian) }] },
        });
        custodianEmployeeId = e?.id || null;
      }

      const asset = await prisma.asset.create({
        data: {
          code: generateDocCode("AST"),
          name,
          category: String(body.category || raw.asset_category || "أجهزة معامل وطبية"),
          itemId,
          location: String(body.location || raw.location || "المبنى الجامعي الرئيسي"),
          departmentId,
          costCenterId,
          custodianEmployeeId,
          purchaseDate: String(body.purchaseDate || raw.purchase_date || new Date().toISOString().slice(0, 10)),
          grossPurchaseAmount: gross,
          accumulatedDepreciation: dep,
          currentValue: Math.max(0, gross - dep),
          status: dep > 0 ? "PARTIALLY_DEPRECIATED" : "SUBMITTED",
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
        },
        include: { department: true, costCenter: true, custodianEmployee: true },
      });
      await logAudit({
        docType: "Asset",
        docId: asset.id,
        docCode: asset.code,
        action: "CREATED",
        session,
        details: `تسجيل أصل ثابت جديد «${asset.name}» (${asset.category}) بقيمة ${gross.toLocaleString("ar-EG")} ج.م — الموقع: ${asset.location}`,
      });
      return NextResponse.json({ asset }, { status: 201 });
    }

    return NextResponse.json({ error: "نوع المستند غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Buying/Asset POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء المستند" }, { status: 400 });
  }
}
