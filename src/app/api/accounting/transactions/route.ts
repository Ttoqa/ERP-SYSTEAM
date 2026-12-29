import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية الترحيل" }, { status: 403 });
    }
    const body = await req.json();
    const raw: Record<string, unknown> =
      body.formData && typeof body.formData === "object" ? body.formData : body;

    // 1. Create Balanced Journal Entry (supports both legacy lines[] and Frappe accounts[] table)
    if (body.kind === "JOURNAL_ENTRY") {
      const rawAccounts = Array.isArray(raw.accounts)
        ? (raw.accounts as Array<Record<string, unknown>>).map((a) => ({
            accountId: String(a.account || ""),
            costCenterId: a.cost_center ? String(a.cost_center) : undefined,
            debit: Number(a.debit_in_account_currency ?? a.debit ?? 0),
            credit: Number(a.credit_in_account_currency ?? a.credit ?? 0),
            description: a.user_remark ? String(a.user_remark) : undefined,
          }))
        : [];
      const lines = (Array.isArray(body.lines) ? body.lines : rawAccounts).filter(
        (l: { accountId?: string }) => l.accountId
      );
      if (lines.length < 2) {
        return NextResponse.json({ error: "القيد المحاسبي يجب أن يحتوي على طرفين على الأقل في جدول القيود المحاسبية" }, { status: 400 });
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
      const postingDate = String(body.postingDate || raw.posting_date || new Date().toISOString().slice(0, 10));

      const je = await prisma.journalEntry.create({
        data: {
          code,
          postingDate,
          voucherType: String(body.voucherType || raw.voucher_type || "JOURNAL"),
          status: "SUBMITTED",
          referenceNo: String(body.referenceNo || raw.cheque_no || "").trim() || null,
          remarks: String(body.remarks || raw.user_remark || raw.title || "").trim() || null,
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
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
          remarks: l.description || String(body.remarks || raw.user_remark || code),
        })),
      });

      await logAudit({
        docType: "Journal Entry",
        docId: je.id,
        docCode: je.code,
        action: "SUBMITTED",
        session,
        details: `ترحيل قيد يومية ${je.code} بإجمالي ${totalDebit.toLocaleString("ar-EG")} ج.م (${lines.length} أطراف)${je.remarks ? ` — ${je.remarks}` : ""}`,
      });

      return NextResponse.json({ journalEntry: je }, { status: 201 });
    }

    // 2. Create Purchase Invoice with Form 41 Withholding Tax + Balanced GL
    if (body.kind === "PURCHASE_INVOICE") {
      const supKey = String(body.supplierId || raw.supplier || "").trim();
      let supplier = supKey
        ? await prisma.supplier.findFirst({ where: { OR: [{ id: supKey }, { name: supKey }, { code: supKey }] } })
        : null;
      if (!supplier && supKey) {
        const sc = await prisma.supplier.count();
        supplier = await prisma.supplier.create({
          data: { code: `SUP-NMU-${String(sc + 1).padStart(3, "0")}`, name: supKey },
        });
      }
      if (!supplier) return NextResponse.json({ error: "يرجى اختيار المورد" }, { status: 400 });

      const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
      const itemsSubtotal = rawItems.reduce((s, li) => {
        const q = Number(li.qty || 1);
        const r = Number(li.rate || 0);
        return s + Number(li.amount || q * r || 0);
      }, 0);
      const subtotal = Math.round(Number(body.subtotal ?? (itemsSubtotal || raw.net_total || raw.total || 0)) * 100) / 100;
      const vatRate = Number(body.vatRate ?? 14);
      const whtRate = Number(body.withholdingTaxRate ?? supplier.withholdingTaxRate ?? 1);
      const vatAmount = Math.round(subtotal * (vatRate / 100) * 100) / 100;
      const withholdingTaxAmount = Math.round(subtotal * (whtRate / 100) * 100) / 100;
      const netPayable = Math.round((subtotal + vatAmount - withholdingTaxAmount) * 100) / 100;
      const code = generateDocCode("PINV");
      const postingDate = String(body.postingDate || raw.posting_date || new Date().toISOString().slice(0, 10));
      const costCenterId = body.costCenterId || (raw.cost_center ? String(raw.cost_center) : null);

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
          supplierInvoiceNo: String(body.supplierInvoiceNo || raw.bill_no || "").trim() || null,
          postingDate,
          dueDate: String(body.dueDate || raw.due_date || postingDate),
          costCenterId,
          status: "UNPAID",
          subtotal,
          vatRate,
          vatAmount,
          withholdingTaxRate: whtRate,
          withholdingTaxAmount,
          netPayable,
          paidAmount: 0,
          taxNature: body.taxNature || (whtRate >= 3 ? "مقاولات وخدمات" : "توريدات"),
          remarks: String(body.description || body.remarks || raw.remarks || "").trim() || null,
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
          items: {
            create:
              rawItems.length > 0
                ? rawItems.map((li) => {
                    const q = Math.max(0.01, Number(li.qty || 1));
                    const r = Number(li.rate || 0);
                    return {
                      description: String(li.item_name || li.description || li.item_code || "بند مشتريات"),
                      qty: q,
                      rate: r,
                      amount: Math.round(Number(li.amount || q * r) * 100) / 100,
                      expenseAccountId: expenseAcc?.id || null,
                    };
                  })
                : [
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

      if (expenseAcc && apAcc && subtotal > 0) {
        const glData = [
          { postingDate, accountId: expenseAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: subtotal, credit: 0, remarks: inv.remarks || code },
          { postingDate, accountId: apAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: 0, credit: netPayable, remarks: "استحقاق مورد" },
        ];
        if (vatAmount > 0 && vatAcc) {
          glData.push({ postingDate, accountId: vatAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: vatAmount, credit: 0, remarks: `ضريبة قيمة مضافة ${vatRate}%` });
        }
        if (withholdingTaxAmount > 0 && whtAcc) {
          glData.push({ postingDate, accountId: whtAcc.id, costCenterId, partyType: "SUPPLIER", partyName: supplier.name, voucherType: "PURCHASE_INVOICE", voucherNo: code, debit: 0, credit: withholdingTaxAmount, remarks: `خصم نموذج 41 (${whtRate}%)` });
        }
        await prisma.gLEntry.createMany({ data: glData });
      }

      await logAudit({
        docType: "Purchase Invoice",
        docId: inv.id,
        docCode: inv.code,
        action: "CREATED",
        session,
        details: `إصدار فاتورة مشتريات ${inv.code} للمورد «${supplier.name}» — صافي مستحق ${netPayable.toLocaleString("ar-EG")} ج.م (نموذج 41: ${withholdingTaxAmount.toLocaleString("ar-EG")} ج.م)`,
      });

      return NextResponse.json({ purchaseInvoice: inv }, { status: 201 });
    }

    // 3. Create Sales Invoice with ETA e-Invoicing Metadata + Balanced GL
    if (body.kind === "SALES_INVOICE") {
      const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
      const itemsSubtotal = rawItems.reduce((s, li) => {
        const q = Number(li.qty || 1);
        const r = Number(li.rate || 0);
        return s + Number(li.amount || q * r || 0);
      }, 0);
      const subtotal = Math.round(Number(body.subtotal ?? (itemsSubtotal || raw.net_total || raw.grand_total || 0)) * 100) / 100;
      const vatRate = Number(body.vatRate ?? 0);
      const vatAmount = Math.round(subtotal * (vatRate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;
      const code = generateDocCode("SINV");
      const postingDate = String(body.postingDate || raw.posting_date || new Date().toISOString().slice(0, 10));
      const etaUuid = String(raw.eta_uuid || "").trim() || `ETA-UUID-${Date.now().toString(36).toUpperCase()}`;
      const costCenterId = body.costCenterId || (raw.cost_center ? String(raw.cost_center) : null);

      const inv = await prisma.salesInvoice.create({
        data: {
          code,
          customerName: String(body.customerName || raw.customer || raw.customer_name || "جهة متعاملة"),
          customerTaxId: String(body.customerTaxId || raw.tax_id || "000-000-000"),
          customerType: body.customerType || "B",
          postingDate,
          dueDate: String(body.dueDate || raw.due_date || postingDate),
          costCenterId,
          status: "UNPAID",
          subtotal,
          vatRate,
          vatAmount,
          totalAmount,
          paidAmount: 0,
          etaStatus: String(raw.eta_status || (body.submitToEta === false ? "NOT_SUBMITTED" : "SUBMITTED")),
          etaUuid,
          etaSubmissionId: String(raw.eta_submission_id || `SUB-${code}`),
          remarks: String(body.description || raw.remarks || "").trim() || null,
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
          items: {
            create:
              rawItems.length > 0
                ? rawItems.map((li) => {
                    const q = Math.max(0.01, Number(li.qty || 1));
                    const r = Number(li.rate || 0);
                    return {
                      description: String(li.item_name || li.description || li.item_code || "خدمة / صنف"),
                      etaCode: body.etaCode || "EG-689421305-SRV01",
                      qty: q,
                      rate: r,
                      amount: Math.round(Number(li.amount || q * r) * 100) / 100,
                    };
                  })
                : [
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

      if (arAcc && revAcc && subtotal > 0) {
        const glData = [
          { postingDate, accountId: arAcc.id, costCenterId, partyType: "CUSTOMER", partyName: inv.customerName, voucherType: "SALES_INVOICE", voucherNo: code, debit: totalAmount, credit: 0, remarks: inv.remarks || code },
          { postingDate, accountId: revAcc.id, costCenterId, partyType: "CUSTOMER", partyName: inv.customerName, voucherType: "SALES_INVOICE", voucherNo: code, debit: 0, credit: subtotal, remarks: inv.remarks || code },
        ];
        if (vatAmount > 0 && vatOutAcc) {
          glData.push({ postingDate, accountId: vatOutAcc.id, costCenterId, partyType: "CUSTOMER", partyName: inv.customerName, voucherType: "SALES_INVOICE", voucherNo: code, debit: 0, credit: vatAmount, remarks: "ضريبة قيمة مضافة مخرجات ETA" });
        }
        await prisma.gLEntry.createMany({ data: glData });
      }

      await logAudit({
        docType: "Sales Invoice",
        docId: inv.id,
        docCode: inv.code,
        action: "CREATED",
        session,
        details: `إصدار فاتورة مبيعات / ETA رقم ${inv.code} للعميل «${inv.customerName}» بإجمالي ${totalAmount.toLocaleString("ar-EG")} ج.م (حالة ETA: ${inv.etaStatus})`,
      });

      return NextResponse.json({ salesInvoice: inv }, { status: 201 });
    }

    // 4. Create Payment Entry + Balanced GL
    if (body.kind === "PAYMENT_ENTRY") {
      const amount = Math.round(Number(body.amount ?? raw.paid_amount ?? raw.received_amount ?? 0) * 100) / 100;
      const paidFromAccountId = String(body.paidFromAccountId || raw.paid_from || "").trim();
      const paidToAccountId = String(body.paidToAccountId || raw.paid_to || "").trim();
      if (amount <= 0 || !paidFromAccountId || !paidToAccountId) {
        return NextResponse.json({ error: "يرجى تحديد حساب الدفع من/إلى والمبلغ الصحيح" }, { status: 400 });
      }
      const code = generateDocCode("PAY");
      const postingDate = String(body.postingDate || raw.posting_date || new Date().toISOString().slice(0, 10));
      const pTypeRaw = String(body.paymentType || raw.payment_type || "PAY");
      const paymentType =
        pTypeRaw === "Receive" || pTypeRaw === "RECEIVE"
          ? "RECEIVE"
          : pTypeRaw === "Internal Transfer" || pTypeRaw === "INTERNAL_TRANSFER"
            ? "INTERNAL_TRANSFER"
            : "PAY";
      const costCenterId = body.costCenterId || (raw.cost_center ? String(raw.cost_center) : null);

      const payment = await prisma.paymentEntry.create({
        data: {
          code,
          paymentType,
          postingDate,
          partyType: String(body.partyType || raw.party_type || "SUPPLIER"),
          partyName: String(body.partyName || raw.party_name || raw.party || "").trim() || null,
          paidFromAccountId,
          paidToAccountId,
          costCenterId,
          modeOfPayment: String(body.modeOfPayment || raw.mode_of_payment || "تحويل بنكي"),
          referenceNo: String(body.referenceNo || raw.reference_no || "").trim() || null,
          amount,
          status: "SUBMITTED",
          remarks: String(body.remarks || raw.remarks || "").trim() || null,
          extraFieldsJson: body.formData ? JSON.stringify(body.formData) : null,
        },
        include: { paidFromAccount: true, paidToAccount: true, costCenter: true },
      });

      await prisma.gLEntry.createMany({
        data: [
          { postingDate, accountId: paidToAccountId, costCenterId, partyType: payment.partyType, partyName: payment.partyName, voucherType: "PAYMENT_ENTRY", voucherNo: code, debit: amount, credit: 0, remarks: payment.remarks || code },
          { postingDate, accountId: paidFromAccountId, costCenterId, partyType: payment.partyType, partyName: payment.partyName, voucherType: "PAYMENT_ENTRY", voucherNo: code, debit: 0, credit: amount, remarks: payment.remarks || code },
        ],
      });

      await logAudit({
        docType: "Payment Entry",
        docId: payment.id,
        docCode: payment.code,
        action: "SUBMITTED",
        session,
        details: `ترحيل ${paymentType === "PAY" ? "سند صرف" : paymentType === "RECEIVE" ? "سند قبض" : "تحويل داخلي"} رقم ${payment.code} بمبلغ ${amount.toLocaleString("ar-EG")} ج.م${payment.partyName ? ` — الطرف: ${payment.partyName}` : ""}`,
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
      await logAudit({
        docType: "Sales Invoice",
        docId: updated.id,
        docCode: updated.code,
        action: "UPDATED",
        session,
        details: `تحديث حالة الفاتورة الإلكترونية ETA إلى ${updated.etaStatus}${updated.etaCancellationReason ? ` — السبب: ${updated.etaCancellationReason}` : ""}`,
      });
      return NextResponse.json({ salesInvoice: updated });
    }

    // 6. Add Account to 7-Digit Chart of Accounts
    if (body.kind === "CREATE_ACCOUNT") {
      const accNum = String(body.accountNumber || raw.account_number || Date.now().toString().slice(-7)).trim();
      const accName = String(body.name || raw.account_name || "").trim();
      if (!accName) return NextResponse.json({ error: "اسم الحساب حقل إلزامي" }, { status: 400 });
      const rootMap: Record<string, string> = {
        Asset: "ASSET",
        Liability: "LIABILITY",
        Expense: "EXPENSE",
        Income: "REVENUE",
        Equity: "EQUITY",
      };
      const rawRoot = String(body.rootType || raw.root_type || "EXPENSE");
      const acc = await prisma.account.create({
        data: {
          accountNumber: accNum,
          name: accName,
          parentId: body.parentId || (raw.parent_account ? String(raw.parent_account) : null),
          rootType: rootMap[rawRoot] || rawRoot,
          isGroup: Boolean(body.isGroup ?? raw.is_group),
          currency: String(body.currency || raw.account_currency || "EGP"),
        },
      });
      await logAudit({
        docType: "Account",
        docId: acc.id,
        docCode: acc.accountNumber,
        action: "CREATED",
        session,
        details: `إضافة حساب جديد للشجرة المحاسبية: ${acc.accountNumber} — ${acc.name} (${acc.rootType})`,
      });
      return NextResponse.json({ account: acc }, { status: 201 });
    }

    // 7. Create/Update Budget
    if (body.kind === "CREATE_BUDGET") {
      const fiscalYear = String(body.fiscalYear || raw.fiscal_year || "2026-2027");
      const costCenterId = String(body.costCenterId || raw.cost_center || "").trim();
      const rawBudgetRows = Array.isArray(raw.accounts)
        ? (raw.accounts as Array<Record<string, unknown>>)
        : [];

      if (rawBudgetRows.length > 0 && costCenterId) {
        let lastBudget = null;
        for (const r of rawBudgetRows) {
          const accId = String(r.account || "").trim();
          const amt = Number(r.budget_amount || 0);
          if (!accId) continue;
          lastBudget = await prisma.budget.upsert({
            where: { fiscalYear_costCenterId_accountId: { fiscalYear, costCenterId, accountId: accId } },
            update: { budgetAmount: amt },
            create: { fiscalYear, costCenterId, accountId: accId, budgetAmount: amt },
            include: { costCenter: true, account: true },
          });
        }
        if (lastBudget) {
          await logAudit({
            docType: "Budget",
            docId: lastBudget.id,
            docCode: `${fiscalYear}`,
            action: "UPDATED",
            session,
            details: `تحديث بنود الموازنة التقديرية للسنة المالية ${fiscalYear} (${rawBudgetRows.length} بنود)`,
          });
        }
        return NextResponse.json({ budget: lastBudget }, { status: 201 });
      }

      const budget = await prisma.budget.upsert({
        where: {
          fiscalYear_costCenterId_accountId: {
            fiscalYear,
            costCenterId,
            accountId: body.accountId,
          },
        },
        update: { budgetAmount: Number(body.budgetAmount || 0), remarks: body.remarks || null },
        create: {
          fiscalYear,
          costCenterId,
          accountId: body.accountId,
          budgetAmount: Number(body.budgetAmount || 0),
          remarks: body.remarks || null,
        },
        include: { costCenter: true, account: true },
      });
      await logAudit({
        docType: "Budget",
        docId: budget.id,
        docCode: `${fiscalYear}`,
        action: "UPDATED",
        session,
        details: `اعتماد/تحديث موازنة الحساب «${budget.account.name}» لمركز التكلفة «${budget.costCenter.name}» بمبلغ ${Number(body.budgetAmount || 0).toLocaleString("ar-EG")} ج.م`,
      });
      return NextResponse.json({ budget }, { status: 201 });
    }

    return NextResponse.json({ error: "نوع المعاملة المحاسبية غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Accounting POST error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ المعاملة المحاسبية" }, { status: 400 });
  }
}
