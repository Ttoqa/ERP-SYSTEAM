import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الترحيل" }, { status: 403 });
    }
    const body = await req.json();

    // 1. Create Balanced Journal Entry
    if (body.kind === "JOURNAL_ENTRY") {
      const lines = Array.isArray(body.lines) ? body.lines : [];
      if (lines.length < 2) {
        return NextResponse.json({ error: "القيد المحاسبي يجب أن يحتوي على طرفين على الأقل" }, { status: 400 });
      }
      const totalDebit = Math.round(lines.reduce((s: number, l: { debit?: number }) => s + Number(l.debit || 0), 0) * 100) / 100;
      const totalCredit = Math.round(lines.reduce((s: number, l: { credit?: number }) => s + Number(l.credit || 0), 0) * 100) / 100;
      if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.01) {
        return NextResponse.json(
          { error: `القيد غير متوازن: إجمالي المدين (${totalDebit}) لا يساوي الدائن (${totalCredit})` },
          { status: 400 }
        );
      }

      const code = generateDocCode("JV");
      const postingDate = body.postingDate || new Date().toISOString().slice(0, 10);

      const je = await prisma.journalEntry.create({
        data: {
          code,
          postingDate,
          voucherType: body.voucherType || "JOURNAL",
          status: "SUBMITTED",
          referenceNo: body.referenceNo || null,
          remarks: body.remarks || null,
          totalDebit,
          totalCredit,
          lines: {
            create: lines.map((l: { accountId: string; costCenterId?: string; debit?: number; credit?: number; description?: string }) => ({
              accountId: l.accountId,
              costCenterId: l.costCenterId || null,
              debit: Number(l.debit || 0),
              credit: Number(l.credit || 0),
              description: l.description || null,
            })),
          },
        },
        include: { lines: { include: { account: true, costCenter: true } } },
      });

      await prisma.gLEntry.createMany({
        data: lines.map((l: { accountId: string; costCenterId?: string; debit?: number; credit?: number; description?: string }) => ({
          postingDate,
          accountId: l.accountId,
          costCenterId: l.costCenterId || null,
          voucherType: "JOURNAL_ENTRY",
          voucherNo: code,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          remarks: l.description || body.remarks || code,
        })),
      });

      return NextResponse.json({ journalEntry: je }, { status: 201 });
    }

    // 2. Create Purchase Invoice with Form 41 Withholding Tax + Balanced GL
    if (body.kind === "PURCHASE_INVOICE") {
      const supplier = await prisma.supplier.findUnique({ where: { id: body.supplierId } });
      if (!supplier) return NextResponse.json({ error: "يرجى اختيار المورد" }, { status: 400 });

      const subtotal = Math.round(Number(body.subtotal || 0) * 100) / 100;
      const vatRate = Number(body.vatRate ?? 14);
      const whtRate = Number(body.withholdingTaxRate ?? supplier.withholdingTaxRate ?? 1);
      const vatAmount = Math.round(subtotal * (vatRate / 100) * 100) / 100;
      const withholdingTaxAmount = Math.round(subtotal * (whtRate / 100) * 100) / 100;
      const netPayable = Math.round((subtotal + vatAmount - withholdingTaxAmount) * 100) / 100;
      const code = generateDocCode("PINV");
      const postingDate = body.postingDate || new Date().toISOString().slice(0, 10);

      const expenseAcc =
        (body.expenseAccountId
          ? await prisma.account.findUnique({ where: { id: body.expenseAccountId } })
          : await prisma.account.findFirst({ where: { accountNumber: "3210001" } })) ||
        (await prisma.account.findFirst({ where: { rootType: "EXPENSE", isGroup: false } }));

      const vatAcc = await prisma.account.findFirst({ where: { accountNumber: "1240001" } });
      const whtAcc = await prisma.account.findFirst({ where: { accountNumber: "2130001" } });
      const apAcc = await prisma.account.findFirst({ where: { accountNumber: "2110001" } });

      const inv = await prisma.purchaseInvoice.create({
        data: {
          code,
          supplierId: supplier.id,
          supplierInvoiceNo: body.supplierInvoiceNo || null,
          postingDate,
          dueDate: body.dueDate || postingDate,
          costCenterId: body.costCenterId || null,
          status: "UNPAID",
          subtotal,
          vatRate,
          vatAmount,
          withholdingTaxRate: whtRate,
          withholdingTaxAmount,
          netPayable,
          paidAmount: 0,
          taxNature: body.taxNature || (whtRate >= 3 ? "مقاولات وخدمات" : "توريدات"),
          remarks: body.description || body.remarks || null,
          items: {
            create: [
              {
                description: body.description || "توريد أصناف / خدمات جامعية",
                qty: 1,
                rate: subtotal,
                amount: subtotal,
                expenseAccountId: expenseAcc?.id || null,
              },
            ],
          },
        },
        include: { supplier: true, costCenter: true },
      });

      if (expenseAcc && apAcc) {
        const glData = [
          { postingDate, accountId: expenseAcc.id, costCenterId: body.costCenterId || null, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: subtotal, credit: 0, remarks: body.description || code },
          { postingDate, accountId: apAcc.id, costCenterId: body.costCenterId || null, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: 0, credit: netPayable, remarks: "استحقاق مورد" },
        ];
        if (vatAmount > 0 && vatAcc) {
          glData.push({ postingDate, accountId: vatAcc.id, costCenterId: body.costCenterId || null, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: vatAmount, credit: 0, remarks: `ضريبة قيمة مضافة ${vatRate}%` });
        }
        if (withholdingTaxAmount > 0 && whtAcc) {
          glData.push({ postingDate, accountId: whtAcc.id, costCenterId: body.costCenterId || null, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: 0, credit: withholdingTaxAmount, remarks: `خصم نموذج 41 (${whtRate}%)` });
        }
        await prisma.gLEntry.createMany({ data: glData });
      }

      return NextResponse.json({ purchaseInvoice: inv }, { status: 201 });
    }

    // 3. Create Sales Invoice with ETA e-Invoicing Metadata + Balanced GL
    if (body.kind === "SALES_INVOICE") {
      const subtotal = Math.round(Number(body.subtotal || 0) * 100) / 100;
      const vatRate = Number(body.vatRate ?? 0);
      const vatAmount = Math.round(subtotal * (vatRate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;
      const code = generateDocCode("SINV");
      const postingDate = body.postingDate || new Date().toISOString().slice(0, 10);
      const etaUuid = `ETA-UUID-${Date.now().toString(36).toUpperCase()}`;

      const inv = await prisma.salesInvoice.create({
        data: {
          code,
          customerName: body.customerName || "جهة متعاملة",
          customerTaxId: body.customerTaxId || "000-000-000",
          customerType: body.customerType || "B",
          postingDate,
          dueDate: body.dueDate || postingDate,
          costCenterId: body.costCenterId || null,
          status: "UNPAID",
          subtotal,
          vatRate,
          vatAmount,
          totalAmount,
          paidAmount: 0,
          etaStatus: body.submitToEta ? "SUBMITTED" : "NOT_SUBMITTED",
          etaUuid,
          etaSubmissionId: `SUB-${code}`,
          remarks: body.description || null,
          items: {
            create: [
              {
                description: body.description || "خدمات جامعية وبحثية",
                etaCode: body.etaCode || "EG-689421305-SRV01",
                qty: 1,
                rate: subtotal,
                amount: subtotal,
              },
            ],
          },
        },
        include: { costCenter: true },
      });

      const arAcc = await prisma.account.findFirst({ where: { accountNumber: "1221001" } });
      const revAcc =
        (body.revenueAccountId
          ? await prisma.account.findUnique({ where: { id: body.revenueAccountId } })
          : await prisma.account.findFirst({ where: { accountNumber: "4100002" } })) ||
        (await prisma.account.findFirst({ where: { rootType: "REVENUE", isGroup: false } }));
      const vatOutAcc = await prisma.account.findFirst({ where: { accountNumber: "2130004" } });

      if (arAcc && revAcc) {
        const glData = [
          { postingDate, accountId: arAcc.id, costCenterId: body.costCenterId || null, partyType: "CUSTOMER", partyName: inv.customerName, voucherType: "SALES_INVOICE", voucherNo: code, debit: totalAmount, credit: 0, remarks: inv.remarks || code },
          { postingDate, accountId: revAcc.id, costCenterId: body.costCenterId || null, partyType: "CUSTOMER", partyName: inv.customerName, voucherType: "SALES_INVOICE", voucherNo: code, debit: 0, credit: subtotal, remarks: inv.remarks || code },
        ];
        if (vatAmount > 0 && vatOutAcc) {
          glData.push({ postingDate, accountId: vatOutAcc.id, costCenterId: body.costCenterId || null, partyType: "CUSTOMER", partyName: inv.customerName, voucherType: "SALES_INVOICE", voucherNo: code, debit: 0, credit: vatAmount, remarks: "ضريبة قيمة مضافة مخرجات ETA" });
        }
        await prisma.gLEntry.createMany({ data: glData });
      }

      return NextResponse.json({ salesInvoice: inv }, { status: 201 });
    }

    // 4. Create Payment Entry + Balanced GL
    if (body.kind === "PAYMENT_ENTRY") {
      const amount = Math.round(Number(body.amount || 0) * 100) / 100;
      if (amount <= 0 || !body.paidFromAccountId || !body.paidToAccountId) {
        return NextResponse.json({ error: "يرجى تحديد الحسابين والمبلغ الصحيح" }, { status: 400 });
      }
      const code = generateDocCode("PAY");
      const postingDate = body.postingDate || new Date().toISOString().slice(0, 10);

      const payment = await prisma.paymentEntry.create({
        data: {
          code,
          paymentType: body.paymentType || "PAY",
          postingDate,
          partyType: body.partyType || "SUPPLIER",
          partyName: body.partyName || null,
          paidFromAccountId: body.paidFromAccountId,
          paidToAccountId: body.paidToAccountId,
          costCenterId: body.costCenterId || null,
          modeOfPayment: body.modeOfPayment || "تحويل بنكي",
          referenceNo: body.referenceNo || null,
          amount,
          status: "SUBMITTED",
          remarks: body.remarks || null,
        },
        include: { paidFromAccount: true, paidToAccount: true, costCenter: true },
      });

      await prisma.gLEntry.createMany({
        data: [
          { postingDate, accountId: body.paidToAccountId, costCenterId: body.costCenterId || null, partyType: body.partyType || null, partyName: body.partyName || null, voucherType: "PAYMENT_ENTRY", voucherNo: code, debit: amount, credit: 0, remarks: body.remarks || code },
          { postingDate, accountId: body.paidFromAccountId, costCenterId: body.costCenterId || null, partyType: body.partyType || null, partyName: body.partyName || null, voucherType: "PAYMENT_ENTRY", voucherNo: code, debit: 0, credit: amount, remarks: body.remarks || code },
        ],
      });

      return NextResponse.json({ payment }, { status: 201 });
    }

    // 5. Update ETA Status on Sales Invoice
    if (body.kind === "UPDATE_ETA_STATUS") {
      const updated = await prisma.salesInvoice.update({
        where: { id: body.id },
        data: {
          etaStatus: body.etaStatus,
          etaCancellationReason: body.etaCancellationReason || null,
        },
      });
      return NextResponse.json({ salesInvoice: updated });
    }

    // 6. Add Account to 7-Digit Chart of Accounts
    if (body.kind === "CREATE_ACCOUNT") {
      const acc = await prisma.account.create({
        data: {
          accountNumber: String(body.accountNumber).trim(),
          name: String(body.name).trim(),
          parentId: body.parentId || null,
          rootType: body.rootType || "EXPENSE",
          isGroup: Boolean(body.isGroup),
          currency: body.currency || "EGP",
        },
      });
      return NextResponse.json({ account: acc }, { status: 201 });
    }

    // 7. Create/Update Budget
    if (body.kind === "CREATE_BUDGET") {
      const budget = await prisma.budget.upsert({
        where: {
          fiscalYear_costCenterId_accountId: {
            fiscalYear: body.fiscalYear || "2026-2027",
            costCenterId: body.costCenterId,
            accountId: body.accountId,
          },
        },
        update: { budgetAmount: Number(body.budgetAmount || 0), remarks: body.remarks || null },
        create: {
          fiscalYear: body.fiscalYear || "2026-2027",
          costCenterId: body.costCenterId,
          accountId: body.accountId,
          budgetAmount: Number(body.budgetAmount || 0),
          remarks: body.remarks || null,
        },
        include: { costCenter: true, account: true },
      });
      return NextResponse.json({ budget }, { status: 201 });
    }

    return NextResponse.json({ error: "نوع المعاملة المحاسبية غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Accounting POST error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ المعاملة المحاسبية" }, { status: 400 });
  }
}
