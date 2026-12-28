/**
 * Egyptian Payroll, Social Insurance & Income Tax Engine
 * Mirrors NMU Intlaq ERP custom apps:
 * - custom_payroll_attendance (partial salary %, required working days, penalties)
 * - hr_tax (Egyptian Income Tax progressive slabs - Law 7/2024)
 * - payroll_allowances & payroll_bonus
 */

export interface PayrollCalcInput {
  baseSalary: number;
  housingAllowance: number;
  transferAllowance: number;
  jobAllowance: number;
  representationAllow: number;
  salaryPercent: number; // e.g., 100 or 50 for seconded
  workingDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  otherAllowances?: number;
  bonusAmount?: number;
  penaltyDeduction?: number;
  slipType?: "REGULAR" | "BONUS" | "BOTH";
}

export interface PayrollCalcResult {
  paymentDays: number;
  notionalBasic: number;
  basePay: number;
  housingAllowance: number;
  transferAllowance: number;
  otherAllowances: number;
  bonusAmount: number;
  adjustedGrossPay: number;
  insurableAmount: number;
  employeeInsurance: number;
  employerInsurance: number;
  incomeTax: number;
  absentDeduction: number;
  penaltyDeduction: number;
  totalEarnings: number;
  totalDeductions: number;
  netPay: number;
}

// Egyptian Social Insurance Law 148/2019 (2026 ceilings)
const MIN_INSURABLE_WAGE = 2300;
const MAX_INSURABLE_WAGE = 14500;
const EMPLOYEE_INSURANCE_RATE = 0.11;
const EMPLOYER_INSURANCE_RATE = 0.1875;

// Egyptian Income Tax (Law 7/2024) — Annual slabs after 20,000 EGP personal exemption
export function computeMonthlyEgyptianIncomeTax(monthlyTaxableIncome: number): number {
  const annualTaxable = Math.max(0, monthlyTaxableIncome * 12 - 20000);
  if (annualTaxable <= 40000) return 0;

  let tax = 0;
  const slabs: Array<{ limit: number; rate: number }> = [
    { limit: 40000, rate: 0 },
    { limit: 55000, rate: 0.10 },
    { limit: 70000, rate: 0.15 },
    { limit: 200000, rate: 0.20 },
    { limit: 400000, rate: 0.225 },
    { limit: 1200000, rate: 0.25 },
    { limit: Infinity, rate: 0.275 },
  ];

  let prev = 0;
  for (const slab of slabs) {
    if (annualTaxable <= prev) break;
    const taxableInSlab = Math.min(annualTaxable, slab.limit) - prev;
    if (taxableInSlab > 0) {
      tax += taxableInSlab * slab.rate;
    }
    prev = slab.limit;
  }

  return Math.round((tax / 12) * 100) / 100;
}

export function calculateEgyptianSalarySlip(input: PayrollCalcInput): PayrollCalcResult {
  const pct = Math.max(0, Math.min(100, input.salaryPercent || 100)) / 100;
  const workingDays = Math.max(1, input.workingDays || 22);
  const paymentDays = Math.max(0, Math.min(workingDays, input.presentDays + input.leaveDays));
  const slipType = input.slipType || "REGULAR";

  const notionalBasic = Math.round(input.baseSalary * 100) / 100;

  if (slipType === "BONUS") {
    const bonusAmount = Math.round((input.bonusAmount ?? 0) * 100) / 100;
    const incomeTax = Math.round(bonusAmount * 0.1 * 100) / 100;
    const netPay = Math.max(0, Math.round((bonusAmount - incomeTax) * 100) / 100);
    return {
      paymentDays,
      notionalBasic,
      basePay: 0,
      housingAllowance: 0,
      transferAllowance: 0,
      otherAllowances: 0,
      bonusAmount,
      adjustedGrossPay: bonusAmount,
      insurableAmount: 0,
      employeeInsurance: 0,
      employerInsurance: 0,
      incomeTax,
      absentDeduction: 0,
      penaltyDeduction: 0,
      totalEarnings: bonusAmount,
      totalDeductions: incomeTax,
      netPay,
    };
  }

  const basePay = Math.round(input.baseSalary * pct * 100) / 100;
  const housingAllowance = Math.round(input.housingAllowance * pct * 100) / 100;
  const transferAllowance = Math.round(input.transferAllowance * pct * 100) / 100;
  const otherAllowances =
    Math.round(((input.jobAllowance + input.representationAllow) * pct + (input.otherAllowances ?? 0)) * 100) / 100;
  const bonusAmount = slipType === "BOTH" ? Math.round((input.bonusAmount ?? 0) * 100) / 100 : 0;

  const totalEarnings =
    Math.round((basePay + housingAllowance + transferAllowance + otherAllowances + bonusAmount) * 100) / 100;

  const dailyRate = totalEarnings / workingDays;
  const absentDeduction = Math.round(Math.max(0, input.absentDays) * dailyRate * 100) / 100;
  const penaltyDeduction = Math.round(Math.max(0, input.penaltyDeduction ?? 0) * 100) / 100;

  const adjustedGrossPay = Math.max(0, Math.round((totalEarnings - absentDeduction) * 100) / 100);

  // Insurable amount (المبلغ الخاضع للتأمين)
  const rawInsurable = basePay + housingAllowance + transferAllowance;
  const insurableAmount =
    rawInsurable <= 0
      ? 0
      : Math.round(Math.min(MAX_INSURABLE_WAGE, Math.max(MIN_INSURABLE_WAGE, rawInsurable)) * 100) / 100;

  const employeeInsurance = Math.round(insurableAmount * EMPLOYEE_INSURANCE_RATE * 100) / 100;
  const employerInsurance = Math.round(insurableAmount * EMPLOYER_INSURANCE_RATE * 100) / 100;

  // Taxable income = adjustedGross - employeeInsurance
  const monthlyTaxable = Math.max(0, adjustedGrossPay - employeeInsurance);
  const incomeTax = computeMonthlyEgyptianIncomeTax(monthlyTaxable);

  const totalDeductions =
    Math.round((employeeInsurance + incomeTax + absentDeduction + penaltyDeduction) * 100) / 100;
  const netPay = Math.max(0, Math.round((totalEarnings - totalDeductions) * 100) / 100);

  return {
    paymentDays,
    notionalBasic,
    basePay,
    housingAllowance,
    transferAllowance,
    otherAllowances,
    bonusAmount,
    adjustedGrossPay,
    insurableAmount,
    employeeInsurance,
    employerInsurance,
    incomeTax,
    absentDeduction,
    penaltyDeduction,
    totalEarnings,
    totalDeductions,
    netPay,
  };
}
