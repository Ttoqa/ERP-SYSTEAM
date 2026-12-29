import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { calculateEgyptianSalarySlip } from "@/lib/payroll";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية التعديل" }, { status: 403 });
    }
    const body = await req.json();

    // 1. Add Employee Penalty (custom_payroll_attendance)
    if (body.action === "CREATE_PENALTY") {
      const emp = await prisma.employee.findUnique({ where: { id: body.employeeId } });
      const pType = await prisma.penaltyType.findUnique({ where: { id: body.penaltyTypeId } });
      if (!emp || !pType) {
        return NextResponse.json({ error: "بيانات الموظف أو نوع الجزاء غير صحيحة" }, { status: 400 });
      }
      const val = Number(body.value ?? pType.defaultValue);
      const grossEst = (emp.baseSalary + emp.housingAllowance + emp.transferAllowance) * (emp.salaryPercent / 100);
      let calculatedAmount = val;
      if (pType.calculationMethod === "SALARY_DAYS") {
        calculatedAmount = Math.round((grossEst / Math.max(1, emp.requiredWorkingDays)) * val * 100) / 100;
      } else if (pType.calculationMethod === "PERCENT_GROSS") {
        calculatedAmount = Math.round(grossEst * (val / 100) * 100) / 100;
      }

      const penalty = await prisma.employeePenalty.create({
        data: {
          code: generateDocCode("PEN"),
          employeeId: emp.id,
          date: body.date || new Date().toISOString().slice(0, 10),
          applicableMonth: body.applicableMonth || "2026-12",
          penaltyTypeId: pType.id,
          calculationMethod: pType.calculationMethod,
          value: val,
          calculatedAmount,
          description: body.description || pType.description,
          isApplied: false,
        },
        include: { employee: { include: { department: true } }, penaltyType: true },
      });
      await logAudit({
        docType: "Employee Penalty",
        docId: penalty.id,
        docCode: penalty.code,
        action: "CREATED",
        session,
        details: `تسجيل جزاء «${pType.name}» على الموظف «${emp.fullName}» لشهر ${penalty.applicableMonth} بقيمة ${calculatedAmount.toLocaleString("ar-EG")} ج.م`,
      });
      return NextResponse.json({ penalty }, { status: 201 });
    }

    // 2. Add Salary Policy (payroll_allowances / payroll_bonus)
    if (body.action === "CREATE_POLICY") {
      const policy = await prisma.salaryPolicy.create({
        data: {
          policyKind: body.policyKind || "ALLOWANCE",
          name: body.name,
          componentName: body.componentName || body.name,
          isTaxApplicable: body.isTaxApplicable !== false,
          joinsToBasic: Boolean(body.joinsToBasic),
          calculationBase: body.calculationBase || "GRADE_BASIC",
          ratePercent: Number(body.ratePercent ?? 0),
          fixedAmount: Number(body.fixedAmount ?? 0),
          effectiveFrom: body.effectiveFrom || new Date().toISOString().slice(0, 10),
          isActive: true,
        },
      });
      await logAudit({
        docType: "Salary Policy",
        docId: policy.id,
        docCode: policy.policyKind,
        action: "CREATED",
        session,
        details: `إضافة سياسة ${policy.policyKind === "BONUS" ? "مكافأة" : "بدل"} جديدة: «${policy.name}» (${policy.calculationBase === "FIXED" ? `${policy.fixedAmount} ج.م` : `${policy.ratePercent}%`})`,
      });
      return NextResponse.json({ policy }, { status: 201 });
    }

    // 3. Generate Payroll Run for a month & slipType (REGULAR | BONUS | BOTH)
    if (body.action === "GENERATE_PAYROLL") {
      const month = String(body.month || "2026-12");
      const slipType = (body.slipType || "REGULAR") as "REGULAR" | "BONUS" | "BOTH";
      const postToGL = Boolean(body.postToGL);

      const [employees, penalties, manualEntries, policies] = await Promise.all([
        prisma.employee.findMany({ where: { status: "ACTIVE" } }),
        prisma.employeePenalty.findMany({ where: { applicableMonth: month } }),
        prisma.manualAttendanceEntry.findMany({ where: { month } }),
        prisma.salaryPolicy.findMany({ where: { isActive: true } }),
      ]);

      const allowancePolicies = policies.filter((p) => p.policyKind === "ALLOWANCE");
      const bonusPolicies = policies.filter((p) => p.policyKind === "BONUS");

      const createdSlips = [];
      for (let i = 0; i < employees.length; i++) {
        const emp = employees[i];
        const manual = manualEntries.find((m) => m.employeeId === emp.id);
        const workingDays = manual?.requiredWorkingDays ?? emp.requiredWorkingDays;
        const presentDays = manual?.actualAttendedDays ?? workingDays;
        const absentDays = Math.max(0, workingDays - presentDays);

        const empPenalties = penalties.filter((p) => p.employeeId === emp.id);
        const penaltyDeduction = empPenalties.reduce((s, p) => s + p.calculatedAmount, 0);

        const otherAllowances = allowancePolicies.reduce((s, pol) => {
          if (pol.calculationBase === "FIXED") return s + pol.fixedAmount;
          return s + Math.round(emp.baseSalary * (pol.ratePercent / 100) * (emp.salaryPercent / 100));
        }, 0);

        const bonusAmount =
          slipType === "REGULAR"
            ? 0
            : bonusPolicies.reduce((s, pol) => {
                if (pol.calculationBase === "FIXED") return s + pol.fixedAmount;
                return s + Math.round(emp.baseSalary * (pol.ratePercent / 100) * (emp.salaryPercent / 100));
              }, 0);

        const calc = calculateEgyptianSalarySlip({
          baseSalary: emp.baseSalary,
          housingAllowance: emp.housingAllowance,
          transferAllowance: emp.transferAllowance,
          jobAllowance: emp.jobAllowance,
          representationAllow: emp.representationAllow,
          salaryPercent: emp.salaryPercent,
          workingDays,
          presentDays,
          absentDays,
          leaveDays: 0,
          otherAllowances,
          bonusAmount,
          penaltyDeduction,
          slipType,
        });

        const slip = await prisma.salarySlip.upsert({
          where: { employeeId_month_slipType: { employeeId: emp.id, month, slipType } },
          update: {
            workingDays,
            presentDays,
            absentDays,
            ...calc,
            status: "SUBMITTED",
          },
          create: {
            code: `SAL-${month.replace("-", "")}-${slipType.slice(0, 1)}${String(i + 1).padStart(3, "0")}`,
            employeeId: emp.id,
            month,
            slipType,
            status: "SUBMITTED",
            workingDays,
            presentDays,
            absentDays,
            leaveDays: 0,
            ...calc,
          },
          include: { employee: { include: { department: true, grade: true } } },
        });
        createdSlips.push(slip);

        // Mark penalties as applied
        if (empPenalties.length > 0 && slipType !== "BONUS") {
          await prisma.employeePenalty.updateMany({
            where: { id: { in: empPenalties.map((p) => p.id) } },
            data: { isApplied: true, appliedSalarySlipId: slip.id },
          });
        }
      }

      // Optionally post balanced Payroll Journal Entry to Accounting
      let journalCode: string | null = null;
      if (postToGL && createdSlips.length > 0) {
        const accounts = await prisma.account.findMany({
          where: { accountNumber: { in: ["3110001", "3110002", "2120001", "2130003", "2130002"] } },
        });
        const accByNum = Object.fromEntries(accounts.map((a) => [a.accountNumber, a.id]));
        const ccMain = await prisma.costCenter.findFirst({ where: { code: "CC-001" } });

        if (accByNum["3110001"] && accByNum["2120001"]) {
          const totNet = Math.round(createdSlips.reduce((s, r) => s + r.netPay, 0) * 100) / 100;
          const totTax = Math.round(createdSlips.reduce((s, r) => s + r.incomeTax, 0) * 100) / 100;
          const totEmpIns = Math.round(createdSlips.reduce((s, r) => s + r.employeeInsurance, 0) * 100) / 100;
          const totEmprIns = Math.round(createdSlips.reduce((s, r) => s + r.employerInsurance, 0) * 100) / 100;
          const salaryExpense = Math.round((totNet + totTax + totEmpIns) * 100) / 100;
          const totalBalanced = Math.round((salaryExpense + totEmprIns) * 100) / 100;

          journalCode = generateDocCode("JV-PAY");
          const postingDate = `${month}-27`;
          await prisma.journalEntry.create({
            data: {
              code: journalCode,
              postingDate,
              voucherType: "PAYROLL",
              status: "SUBMITTED",
              referenceNo: `PAYROLL-${month}-${slipType}`,
              remarks: `قيد استحقاق مرتبات شهر ${month} (${slipType})`,
              totalDebit: totalBalanced,
              totalCredit: totalBalanced,
              lines: {
                create: [
                  { accountId: accByNum["3110001"], costCenterId: ccMain?.id, debit: salaryExpense, credit: 0, description: "رواتب وأجور شهرية" },
                  ...(totEmprIns > 0 && accByNum["3110002"]
                    ? [{ accountId: accByNum["3110002"], costCenterId: ccMain?.id, debit: totEmprIns, credit: 0, description: "حصة الجامعة بالتأمينات" }]
                    : []),
                  { accountId: accByNum["2120001"], costCenterId: ccMain?.id, debit: 0, credit: totNet, description: "صافي المرتبات المستحقة" },
                  ...(totTax > 0 && accByNum["2130002"]
                    ? [{ accountId: accByNum["2130002"], costCenterId: ccMain?.id, debit: 0, credit: totTax, description: "ضريبة كسب العمل" }]
                    : []),
                  ...(totEmpIns + totEmprIns > 0 && accByNum["2130003"]
                    ? [{ accountId: accByNum["2130003"], costCenterId: ccMain?.id, debit: 0, credit: Math.round((totEmpIns + totEmprIns) * 100) / 100, description: "تأمينات اجتماعية مستحقة" }]
                    : []),
                ],
              },
            },
          });

          await prisma.gLEntry.createMany({
            data: [
              { postingDate, accountId: accByNum["3110001"], costCenterId: ccMain?.id, voucherType: "SALARY_SLIP", voucherNo: journalCode, debit: salaryExpense, credit: 0, remarks: `رواتب ${month}` },
              ...(totEmprIns > 0 && accByNum["3110002"]
                ? [{ postingDate, accountId: accByNum["3110002"], costCenterId: ccMain?.id, voucherType: "SALARY_SLIP", voucherNo: journalCode, debit: totEmprIns, credit: 0, remarks: "تأمينات الجامعة" }]
                : []),
              { postingDate, accountId: accByNum["2120001"], costCenterId: ccMain?.id, voucherType: "SALARY_SLIP", voucherNo: journalCode, debit: 0, credit: totNet, remarks: "صافي المرتبات" },
              ...(totTax > 0 && accByNum["2130002"]
                ? [{ postingDate, accountId: accByNum["2130002"], costCenterId: ccMain?.id, voucherType: "SALARY_SLIP", voucherNo: journalCode, debit: 0, credit: totTax, remarks: "ضريبة كسب العمل" }]
                : []),
              ...(totEmpIns + totEmprIns > 0 && accByNum["2130003"]
                ? [{ postingDate, accountId: accByNum["2130003"], costCenterId: ccMain?.id, voucherType: "SALARY_SLIP", voucherNo: journalCode, debit: 0, credit: Math.round((totEmpIns + totEmprIns) * 100) / 100, remarks: "تأمينات مستحقة" }]
                : []),
            ],
          });
        }
      }

      const totalNet = Math.round(createdSlips.reduce((s, r) => s + r.netPay, 0) * 100) / 100;
      await logAudit({
        docType: "Payroll Entry",
        docId: `${month}-${slipType}`,
        docCode: journalCode || `PAYROLL-${month}`,
        action: journalCode ? "AUTO_GL_POSTED" : "SUBMITTED",
        session,
        details: `إصدار مسيّر رواتب شهر ${month} (${slipType}) لعدد ${createdSlips.length} موظف بصافي ${totalNet.toLocaleString("ar-EG")} ج.م${journalCode ? ` — قيد محاسبي آلي: ${journalCode}` : ""}`,
      });

      return NextResponse.json({ slips: createdSlips, journalCode }, { status: 201 });
    }

    return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
  } catch (err) {
    console.error("Payroll POST error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ عملية الرواتب" }, { status: 400 });
  }
}
