import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit, pushNotification } from "@/lib/audit";

function round2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * End-to-End Cross-Module Automation Engine (Pillar 2):
 * - PO_TO_RECEIPT: Purchase Order -> Submitted إذن إضافة + StockLedgerEntry + Perpetual Auto-GL
 * - PO_TO_INVOICE: Purchase Order -> فاتورة مشتريات (Form 41 + VAT + GL)
 * - RECEIPT_TO_INVOICE: إذن إضافة -> فاتورة مشتريات (Form 41 + VAT + GL)
 * - RECEIPT_TO_ASSETS: إذن إضافة (Durable items) -> Fixed Assets (الأصول الثابتة)
 * - INVOICE_TO_PAYMENT: فاتورة مشتريات -> سند صرف بنكي (Payment Entry + GL + Mark Paid)
 * - RUN_MONTHLY_DEPRECIATION: Straight-line monthly depreciation across active assets + Balanced Journal/GL
 */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التنفيذ الآلي" }, { status: 403 });
    }
    const body = await req.json();
    const action = String(body.action || "");
    const today = new Date().toISOString().slice(0, 10);

    // =========================================================================
    // 1. Purchase Order -> Submitted إذن إضافة + Stock Ledger + Perpetual GL
    // =========================================================================
    if (action === "PO_TO_RECEIPT") {
      const po = await prisma.purchaseOrder.findUnique({
        where: { id: String(body.purchaseOrderId) },
        include: { supplier: true, items: { include: { item: true } } },
      });
      if (!po) return NextResponse.json({ error: "أمر الشراء غير موجود" }, { status: 404 });
      if (po.items.length === 0) {
        return NextResponse.json({ error: "أمر الشراء لا يحتوي على أصناف لاستلامها" }, { status: 400 });
      }

      const defaultWh =
        (await prisma.warehouse.findFirst({ where: { isGroup: false }, orderBy: { code: "asc" } })) || null;
      const targetWhId = body.targetWarehouseId || po.items[0]?.warehouseId || defaultWh?.id || null;
      if (!targetWhId) {
        return NextResponse.json({ error: "لا يوجد مخزن متاح للاستلام" }, { status: 400 });
      }

      const code = generateDocCode("MR");
      const prepared = po.items.map((li) => ({
        itemId: li.itemId,
        uom: li.item.uom || "وحدة",
        targetWarehouseId: li.warehouseId || targetWhId,
        qty: li.qty,
        basicRate: li.rate,
        basicAmount: li.amount,
        valuationRate: li.rate,
        amount: li.amount,
        itemStatus: "جديد",
        remark: `استلام من أمر الشراء ${po.code}`,
      }));
      const totalValue = round2(prepared.reduce((s, r) => s + r.amount, 0));

      const se = await prisma.stockEntry.create({
        data: {
          code,
          namingSeries: ".YYYY.-.MM.-",
          entryType: "MATERIAL_RECEIPT",
          stockEntryTypeName: "إذن إضافة",
          postingDate: today,
          postingTime: new Date().toTimeString().slice(0, 8),
          status: "SUBMITTED",
          targetWarehouseId: targetWhId,
          supplierId: po.supplierId,
          costCenterId: po.costCenterId,
          itemsAttribute: po.items[0]?.item.itemAttribute || "DURABLE",
          referenceSourceType: "Purchase Order",
          referenceSourceCode: po.code,
          totalIncomingValue: totalValue,
          valueDifference: totalValue,
          totalValue,
          remarks: `تم إنشاؤه آلياً من أمر الشراء ${po.code}`,
          items: { create: prepared },
        },
        include: { items: { include: { item: true } }, supplier: true, targetWarehouse: true },
      });

      // Write StockLedgerEntry rows
      for (const line of prepared) {
        const prev = await prisma.stockLedgerEntry.aggregate({
          where: { itemId: line.itemId, warehouseId: line.targetWarehouseId! },
          _sum: { actualQty: true },
        });
        const prevQty = prev._sum.actualQty ?? 0;
        await prisma.stockLedgerEntry.create({
          data: {
            itemId: line.itemId,
            warehouseId: line.targetWarehouseId!,
            postingDate: today,
            voucherType: "MATERIAL_RECEIPT",
            voucherNo: code,
            actualQty: line.qty,
            qtyAfterTransaction: round2(prevQty + line.qty),
            valuationRate: line.valuationRate,
            stockValueDifference: line.amount,
            remarks: `استلام من ${po.code}`,
          },
        });
      }

      // Automatic Perpetual Inventory GL Posting (Dr Inventory / Cr Accrued Payable)
      const invAcc =
        (await prisma.account.findFirst({ where: { accountNumber: { startsWith: "121" }, isGroup: false } })) ||
        (await prisma.account.findFirst({ where: { rootType: "ASSET", isGroup: false } }));
      const apAcc =
        (await prisma.account.findFirst({ where: { accountNumber: "2110001" } })) ||
        (await prisma.account.findFirst({ where: { rootType: "LIABILITY", isGroup: false } }));

      if (invAcc && apAcc && totalValue > 0) {
        await prisma.gLEntry.createMany({
          data: [
            {
              postingDate: today,
              accountId: invAcc.id,
              costCenterId: po.costCenterId,
              partyType: "SUPPLIER",
              partyName: po.supplier.name,
              voucherType: "STOCK_ENTRY",
              voucherNo: code,
              debit: totalValue,
              credit: 0,
              remarks: `قيد مخزون آلي — إذن إضافة ${code} (من ${po.code})`,
            },
            {
              postingDate: today,
              accountId: apAcc.id,
              costCenterId: po.costCenterId,
              partyType: "SUPPLIER",
              partyName: po.supplier.name,
              voucherType: "STOCK_ENTRY",
              voucherNo: code,
              debit: 0,
              credit: totalValue,
              remarks: `استحقاق استلامات تحت الفوترة — ${code}`,
            },
          ],
        });
      }

      await prisma.purchaseOrder.update({ where: { id: po.id }, data: { status: "RECEIVED" } });

      await Promise.all([
        logAudit({
          docType: "Stock Entry",
          docId: se.id,
          docCode: se.code,
          action: "CONVERTED",
          session,
          details: `تم تحويل أمر الشراء ${po.code} إلى إذن إضافة ${se.code} بقيمة ${totalValue} ج.م + قيد GL آلي`,
        }),
        pushNotification({
          recipientRole: "ACCOUNTANT",
          title: `إذن إضافة آلي جاهز للفوترة — ${se.code}`,
          message: `تم استلام أصناف أمر الشراء ${po.code} (${po.supplier.name}) وترحيل قيد المخزون الآلي`,
          docType: "Stock Entry",
          docCode: se.code,
          href: "/stock?ws=stock",
        }),
      ]);

      return NextResponse.json({ stockEntry: se, message: `تم إنشاء وترحيل إذن الإضافة ${se.code} وقيد المخزون الآلي` }, { status: 201 });
    }

    // =========================================================================
    // 2. Purchase Order OR إذن إضافة -> فاتورة مشتريات (Form 41 + VAT + GL)
    // =========================================================================
    if (action === "PO_TO_INVOICE" || action === "RECEIPT_TO_INVOICE") {
      let supplierId: string | null = null;
      let costCenterId: string | null = null;
      let sourceCode = "";
      let supplierInvoiceNo: string | null = null;
      let lineItems: Array<{ itemId?: string | null; description: string; qty: number; rate: number; amount: number }> = [];

      if (action === "PO_TO_INVOICE") {
        const po = await prisma.purchaseOrder.findUnique({
          where: { id: String(body.purchaseOrderId) },
          include: { supplier: true, items: { include: { item: true } } },
        });
        if (!po) return NextResponse.json({ error: "أمر الشراء غير موجود" }, { status: 404 });
        supplierId = po.supplierId;
        costCenterId = po.costCenterId;
        sourceCode = po.code;
        lineItems = po.items.map((li) => ({
          itemId: li.itemId,
          description: li.item.name,
          qty: li.qty,
          rate: li.rate,
          amount: li.amount,
        }));
        await prisma.purchaseOrder.update({ where: { id: po.id }, data: { status: "BILLED" } });
      } else {
        const se = await prisma.stockEntry.findUnique({
          where: { id: String(body.stockEntryId) },
          include: { supplier: true, items: { include: { item: true } } },
        });
        if (!se) return NextResponse.json({ error: "إذن الإضافة غير موجود" }, { status: 404 });
        supplierId = se.supplierId;
        costCenterId = se.costCenterId;
        sourceCode = se.code;
        supplierInvoiceNo = se.supplierInvoiceNo;
        lineItems = se.items.map((li) => ({
          itemId: li.itemId,
          description: li.item.name,
          qty: li.qty,
          rate: li.valuationRate,
          amount: li.amount,
        }));
      }

      let supplier = supplierId ? await prisma.supplier.findUnique({ where: { id: supplierId } }) : null;
      if (!supplier) {
        supplier = await prisma.supplier.findFirst();
      }
      if (!supplier) {
        return NextResponse.json(
          { error: "يرجى ربط المورد بإذن الإضافة أو تسجيل مورد واحد على الأقل قبل إصدار الفاتورة" },
          { status: 400 }
        );
      }

      const subtotal = round2(lineItems.reduce((s, l) => s + l.amount, 0));
      const vatRate = 14;
      const whtRate = supplier.withholdingTaxRate ?? 1;
      const vatAmount = round2(subtotal * (vatRate / 100));
      const withholdingTaxAmount = round2(subtotal * (whtRate / 100));
      const netPayable = round2(subtotal + vatAmount - withholdingTaxAmount);
      const code = generateDocCode("PINV");

      const expenseAcc =
        (await prisma.account.findFirst({ where: { accountNumber: "3210001" } })) ||
        (await prisma.account.findFirst({ where: { rootType: "EXPENSE", isGroup: false } }));
      const vatAcc = await prisma.account.findFirst({ where: { accountNumber: "1240001" } });
      const whtAcc = await prisma.account.findFirst({ where: { accountNumber: "2130001" } });
      const apAcc = await prisma.account.findFirst({ where: { accountNumber: "2110001" } });

      const inv = await prisma.purchaseInvoice.create({
        data: {
          code,
          supplierId: supplier.id,
          supplierInvoiceNo: supplierInvoiceNo || sourceCode,
          postingDate: today,
          dueDate: today,
          costCenterId,
          status: "UNPAID",
          subtotal,
          vatRate,
          vatAmount,
          withholdingTaxRate: whtRate,
          withholdingTaxAmount,
          netPayable,
          paidAmount: 0,
          taxNature: whtRate >= 3 ? "مقاولات وخدمات" : "توريدات",
          remarks: `فاتورة مشتريات محوّلة آلياً من ${sourceCode}`,
          items: {
            create:
              lineItems.length > 0
                ? lineItems.map((l) => ({
                    itemId: l.itemId || null,
                    description: l.description,
                    qty: l.qty,
                    rate: l.rate,
                    amount: l.amount,
                    expenseAccountId: expenseAcc?.id || null,
                  }))
                : [{ description: `توريد من ${sourceCode}`, qty: 1, rate: subtotal, amount: subtotal, expenseAccountId: expenseAcc?.id || null }],
          },
        },
        include: { supplier: true },
      });

      if (expenseAcc && apAcc && subtotal > 0) {
        const glData = [
          { postingDate: today, accountId: expenseAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: subtotal, credit: 0, remarks: `فاتورة ${code} (من ${sourceCode})` },
          { postingDate: today, accountId: apAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: 0, credit: netPayable, remarks: "استحقاق مورد" },
        ];
        if (vatAmount > 0 && vatAcc) {
          glData.push({ postingDate: today, accountId: vatAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: vatAmount, credit: 0, remarks: "ضريبة قيمة مضافة 14%" });
        }
        if (withholdingTaxAmount > 0 && whtAcc) {
          glData.push({ postingDate: today, accountId: whtAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: 0, credit: withholdingTaxAmount, remarks: `خصم نموذج 41 (${whtRate}%)` });
        }
        await prisma.gLEntry.createMany({ data: glData });
      }

      await Promise.all([
        logAudit({
          docType: "Purchase Invoice",
          docId: inv.id,
          docCode: inv.code,
          action: "CONVERTED",
          session,
          details: `تم إنشاء فاتورة المشتريات ${inv.code} آلياً من ${sourceCode} بصافي مستحق ${netPayable} ج.م (نموذج 41: ${withholdingTaxAmount} ج.م)`,
        }),
        pushNotification({
          recipientRole: "ACCOUNTANT",
          title: `فاتورة مشتريات جديدة — ${inv.code}`,
          message: `صدرت فاتورة للمورد ${supplier.name} من ${sourceCode} بصافي ${netPayable} ج.م (بانتظار السداد)`,
          docType: "Purchase Invoice",
          docCode: inv.code,
          href: "/accounting?ws=payables",
        }),
      ]);

      return NextResponse.json({ purchaseInvoice: inv, message: `تم إصدار فاتورة المشتريات ${inv.code} + نموذج 41 + قيد GL الآلي` }, { status: 201 });
    }

    // =========================================================================
    // 3. Purchase Invoice -> سند صرف بنكي (Payment Entry + Balanced GL + Paid)
    // =========================================================================
    if (action === "INVOICE_TO_PAYMENT") {
      const inv = await prisma.purchaseInvoice.findUnique({
        where: { id: String(body.purchaseInvoiceId) },
        include: { supplier: true },
      });
      if (!inv) return NextResponse.json({ error: "فاتورة المشتريات غير موجودة" }, { status: 404 });
      if (inv.status === "PAID") {
        return NextResponse.json({ error: "تم سداد هذه الفاتورة بالفعل" }, { status: 400 });
      }

      const remaining = round2(inv.netPayable - inv.paidAmount);
      if (remaining <= 0) {
        return NextResponse.json({ error: "لا يوجد رصيد متبقي للسداد على هذه الفاتورة" }, { status: 400 });
      }

      const bankAcc =
        (await prisma.account.findFirst({ where: { accountNumber: { startsWith: "112" }, isGroup: false } })) ||
        (await prisma.account.findFirst({ where: { rootType: "ASSET", isGroup: false } }));
      const apAcc =
        (await prisma.account.findFirst({ where: { accountNumber: "2110001" } })) ||
        (await prisma.account.findFirst({ where: { rootType: "LIABILITY", isGroup: false } }));

      if (!bankAcc || !apAcc) {
        return NextResponse.json({ error: "تعذر العثور على حساب البنك أو الموردين في الدليل المحاسبي" }, { status: 400 });
      }

      const code = generateDocCode("PAY");
      const payment = await prisma.paymentEntry.create({
        data: {
          code,
          paymentType: "PAY",
          postingDate: today,
          partyType: "SUPPLIER",
          partyName: inv.supplier.name,
          paidFromAccountId: bankAcc.id,
          paidToAccountId: apAcc.id,
          costCenterId: inv.costCenterId,
          modeOfPayment: "تحويل بنكي",
          referenceNo: inv.code,
          amount: remaining,
          status: "SUBMITTED",
          remarks: `سداد آلي لفاتورة المشتريات ${inv.code}`,
        },
      });

      await prisma.gLEntry.createMany({
        data: [
          { postingDate: today, accountId: apAcc.id, costCenterId: inv.costCenterId, partyType: "SUPPLIER", partyName: inv.supplier.name, voucherType: "PAYMENT_ENTRY", voucherNo: code, debit: remaining, credit: 0, remarks: `سداد فاتورة ${inv.code}` },
          { postingDate: today, accountId: bankAcc.id, costCenterId: inv.costCenterId, partyType: "SUPPLIER", partyName: inv.supplier.name, voucherType: "PAYMENT_ENTRY", voucherNo: code, debit: 0, credit: remaining, remarks: `تحويل بنكي للمورد ${inv.supplier.name}` },
        ],
      });

      await prisma.purchaseInvoice.update({
        where: { id: inv.id },
        data: { paidAmount: inv.netPayable, status: "PAID" },
      });

      await Promise.all([
        logAudit({
          docType: "Payment Entry",
          docId: payment.id,
          docCode: payment.code,
          action: "CONVERTED",
          session,
          details: `تم إصدار سند الصرف ${payment.code} وسداد الفاتورة ${inv.code} بمبلغ ${remaining} ج.م`,
        }),
        pushNotification({
          recipientRole: "ALL",
          title: `تم سداد الفاتورة ${inv.code}`,
          message: `صدر سند الصرف البنكي ${payment.code} للمورد ${inv.supplier.name} بمبلغ ${remaining} ج.م`,
          docType: "Payment Entry",
          docCode: payment.code,
          href: "/accounting?ws=accounting",
        }),
      ]);

      return NextResponse.json({ payment, message: `تم إصدار سند الصرف ${payment.code} وترحيل قيد السداد وإغلاق الفاتورة` }, { status: 201 });
    }

    // =========================================================================
    // 4. إذن إضافة (Durable Items) -> Fixed Assets (الأصول الثابتة)
    // =========================================================================
    if (action === "RECEIPT_TO_ASSETS") {
      const se = await prisma.stockEntry.findUnique({
        where: { id: String(body.stockEntryId) },
        include: { targetWarehouse: true, items: { include: { item: true } } },
      });
      if (!se) return NextResponse.json({ error: "إذن الإضافة غير موجود" }, { status: 404 });

      const eligible = se.items.filter(
        (li) => li.item.itemAttribute === "DURABLE" || se.itemsAttribute === "DURABLE"
      );
      if (eligible.length === 0) {
        return NextResponse.json({ error: "لا توجد أصناف مستديمة قابلة للتحويل إلى أصول ثابتة في هذا الإذن" }, { status: 400 });
      }

      const createdAssets = [];
      for (const li of eligible) {
        const assetCode = generateDocCode("AST");
        const gross = round2(li.amount || li.qty * li.valuationRate);
        const asset = await prisma.asset.create({
          data: {
            code: assetCode,
            name: `${li.item.name}${li.qty > 1 ? ` (×${li.qty})` : ""}`,
            category: "أجهزة ومعدات جامعية مستديمة",
            itemId: li.itemId,
            location: se.targetWarehouse?.name || "المبنى الجامعي الرئيسي",
            departmentId: se.departmentId,
            costCenterId: se.costCenterId,
            custodianEmployeeId: se.employeeId,
            purchaseDate: se.postingDate,
            grossPurchaseAmount: gross,
            accumulatedDepreciation: 0,
            currentValue: gross,
            depreciationMethod: "القسط الثابت",
            usefulLifeMonths: 60,
            status: "SUBMITTED",
          },
        });
        createdAssets.push(asset);
      }

      await Promise.all([
        logAudit({
          docType: "Stock Entry",
          docId: se.id,
          docCode: se.code,
          action: "CONVERTED",
          session,
          details: `تم تحويل ${createdAssets.length} صنف مستديم من إذن الإضافة ${se.code} إلى سجل الأصول الثابتة`,
        }),
        pushNotification({
          recipientRole: "STOCK_MANAGER",
          title: `تسجيل ${createdAssets.length} أصل ثابت جديد`,
          message: `تم تحويل الأصناف المستديمة من إذن الإضافة ${se.code} إلى سجل الأصول الثابتة`,
          docType: "Asset",
          docCode: createdAssets[0]?.code || se.code,
          href: "/stock?ws=assets",
        }),
      ]);

      return NextResponse.json(
        { assets: createdAssets, message: `تم تسجيل ${createdAssets.length} أصل ثابت جديد في سجل الأصول` },
        { status: 201 }
      );
    }

    // =========================================================================
    // 5. Automated Monthly Straight-Line Asset Depreciation + Balanced GL
    // =========================================================================
    if (action === "RUN_MONTHLY_DEPRECIATION") {
      const assets = await prisma.asset.findMany({
        where: {
          status: { in: ["SUBMITTED", "PARTIALLY_DEPRECIATED"] },
          currentValue: { gt: 0 },
        },
      });
      if (assets.length === 0) {
        return NextResponse.json({ error: "لا توجد أصول نشطة قابلة للإهلاك حالياً" }, { status: 400 });
      }

      let totalDep = 0;
      let updatedCount = 0;
      for (const a of assets) {
        const monthly = round2(a.grossPurchaseAmount / Math.max(1, a.usefulLifeMonths));
        const depThisMonth = Math.min(monthly, a.currentValue);
        if (depThisMonth <= 0) continue;
        const nextAcc = round2(a.accumulatedDepreciation + depThisMonth);
        const nextVal = round2(Math.max(0, a.grossPurchaseAmount - nextAcc));
        await prisma.asset.update({
          where: { id: a.id },
          data: {
            accumulatedDepreciation: nextAcc,
            currentValue: nextVal,
            status: nextVal <= 0.01 ? "FULLY_DEPRECIATED" : "PARTIALLY_DEPRECIATED",
          },
        });
        totalDep = round2(totalDep + depThisMonth);
        updatedCount += 1;
      }

      if (totalDep <= 0) {
        return NextResponse.json({ error: "جميع الأصول مُهلكة بالكامل بالفعل" }, { status: 400 });
      }

      const depExpAcc =
        (await prisma.account.findFirst({ where: { rootType: "EXPENSE", isGroup: false } })) || null;
      const accDepAcc =
        (await prisma.account.findFirst({ where: { rootType: "ASSET", isGroup: false } })) || null;

      let jvCode: string | null = null;
      if (depExpAcc && accDepAcc) {
        jvCode = generateDocCode("DEP");
        await prisma.journalEntry.create({
          data: {
            code: jvCode,
            postingDate: today,
            voucherType: "JOURNAL",
            status: "SUBMITTED",
            remarks: `قيد الإهلاك الشهري الآلي لعدد ${updatedCount} أصل ثابت`,
            totalDebit: totalDep,
            totalCredit: totalDep,
            lines: {
              create: [
                { accountId: depExpAcc.id, debit: totalDep, credit: 0, description: "مصروف إهلاك الأصول الثابتة الشهري" },
                { accountId: accDepAcc.id, debit: 0, credit: totalDep, description: "مجمع إهلاك الأصول الثابتة" },
              ],
            },
          },
        });
        await prisma.gLEntry.createMany({
          data: [
            { postingDate: today, accountId: depExpAcc.id, voucherType: "JOURNAL_ENTRY", voucherNo: jvCode, debit: totalDep, credit: 0, remarks: "إهلاك شهري آلي للأصول" },
            { postingDate: today, accountId: accDepAcc.id, voucherType: "JOURNAL_ENTRY", voucherNo: jvCode, debit: 0, credit: totalDep, remarks: "مجمع إهلاك الأصول الثابتة" },
          ],
        });
      }

      await Promise.all([
        logAudit({
          docType: "Asset",
          docId: jvCode || today,
          docCode: jvCode,
          action: "DEPRECIATION_POSTED",
          session,
          details: `تشغيل الإهلاك الشهري لـ ${updatedCount} أصل ثابت بقيمة ${totalDep} ج.م${jvCode ? ` (قيد ${jvCode})` : ""}`,
        }),
        pushNotification({
          recipientRole: "ACCOUNTANT",
          title: `ترحيل قيد الإهلاك الشهري — ${jvCode || today}`,
          message: `تم احتساب إهلاك ${updatedCount} أصل ثابت بقيمة ${totalDep} ج.م وترحيله آلياً لدفتر الأستاذ`,
          docType: "Journal Entry",
          docCode: jvCode,
          href: "/accounting?ws=accounting",
        }),
      ]);

      return NextResponse.json({
        updatedCount,
        totalDepreciation: totalDep,
        journalCode: jvCode,
        message: `تم تشغيل الإهلاك الشهري لـ ${updatedCount} أصل بقيمة ${totalDep} ج.م${jvCode ? ` وترحيل القيد ${jvCode}` : ""}`,
      });
    }

    return NextResponse.json({ error: "عملية التحويل غير مدعومة" }, { status: 400 });
  } catch (err) {
    console.error("Automation convert error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ التحويل الآلي" }, { status: 400 });
  }
}
