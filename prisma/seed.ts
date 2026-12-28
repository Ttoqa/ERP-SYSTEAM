import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

/**
 * Seeds ONLY institutional NMU configuration & real structural reference data
 * (Company Settings, Fiscal Year, Institutional Roles/Accounts, 13 NMU Cost Centers,
 *  Departments, Grades, 5 NMU Shifts, Leave & Penalty Types, 26 NMU Warehouses,
 *  Item Groups, and 7-Digit Chart of Accounts with ZERO dummy/fictional records or balances).
 */
async function main() {
  console.log("Cleaning all dummy transactional & fictional records...");

  // Delete all transactional & dummy business records in safe FK order
  await prisma.workspaceRecord.deleteMany();
  await prisma.migrationLog.deleteMany();
  await prisma.budget.deleteMany();
  await prisma.paymentEntry.deleteMany();
  await prisma.salesInvoiceItem.deleteMany();
  await prisma.salesInvoice.deleteMany();
  await prisma.purchaseInvoiceItem.deleteMany();
  await prisma.purchaseInvoice.deleteMany();
  await prisma.gLEntry.deleteMany();
  await prisma.journalEntryLine.deleteMany();
  await prisma.journalEntry.deleteMany();

  await prisma.asset.deleteMany();
  await prisma.custodyTransferItem.deleteMany();
  await prisma.custodyTransfer.deleteMany();
  await prisma.stockLedgerEntry.deleteMany();
  await prisma.stockEntryItem.deleteMany();
  await prisma.stockEntry.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.materialRequestItem.deleteMany();
  await prisma.materialRequest.deleteMany();
  await prisma.item.deleteMany();
  await prisma.supplier.deleteMany();

  await prisma.salarySlip.deleteMany();
  await prisma.salaryPolicy.deleteMany();
  await prisma.employeePenalty.deleteMany();
  await prisma.employeePermission.deleteMany();
  await prisma.leaveApplication.deleteMany();
  await prisma.leaveAllocation.deleteMany();
  await prisma.timesheet.deleteMany();
  await prisma.attendanceRequest.deleteMany();
  await prisma.shiftRequest.deleteMany();
  await prisma.shiftScheduleAssignment.deleteMany();
  await prisma.shiftAssignment.deleteMany();
  await prisma.shiftSchedule.deleteMany();
  await prisma.manualAttendanceEntry.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.employeeCheckin.deleteMany();
  await prisma.employee.deleteMany();

  console.log("Ensuring clean NMU institutional structure & reference configuration...");

  // 1. Company Settings (Official NMU Info)
  await prisma.companySettings.upsert({
    where: { id: "nmu-default" },
    update: {
      permissionSecondApprover: "أمين عام الجامعة",
    },
    create: {
      id: "nmu-default",
      companyName: "جامعة المنصورة الجديدة",
      companyNameEn: "New Mansoura University",
      companyCode: "NMU",
      country: "Egypt",
      currency: "EGP",
      phone: "01070004148 - 01070004149",
      email: "info@nmu.edu.eg",
      workingHours: "السبت - الخميس: 9:00 ص - 4:00 م",
      location: "مدينة المنصورة الجديدة",
      etaIssuerType: "B",
      etaTaxId: "",
      etaIssuerName: "جامعة المنصورة الجديدة",
      etaDefaultBranch: "0",
      etaActivityCode: "8530",
      permissionBasedOn: "COUNT",
      maxPermissionsPerMonth: 2,
      maxPermissionMinutes: 240,
      allowFuturePermission: true,
      maxFuturePermissionDays: 7,
      permissionSecondApprover: "أمين عام الجامعة",
      maxPenaltyDaysPerMonth: 5,
      maxPenaltyAmountPerMonth: 5000,
      showPenaltiesInStatement: true,
    },
  });

  // 2. Fiscal Year
  await prisma.fiscalYear.upsert({
    where: { name: "2026-2027" },
    update: {},
    create: {
      name: "2026-2027",
      startDate: "2026-07-01",
      endDate: "2027-06-30",
      isCurrent: true,
    },
  });

  // 3. System Role Accounts (No fictional personal names)
  const defaultHash = await bcrypt.hash("NMU@2026", 10);
  const systemUsers = [
    { email: "admin@nmu.edu.eg", fullName: "مدير النظام — NMU", role: "SUPER_ADMIN" },
    { email: "hr@nmu.edu.eg", fullName: "إدارة الموارد البشرية (HR)", role: "HR_MANAGER" },
    { email: "stock@nmu.edu.eg", fullName: "إدارة المخازن والمشتريات", role: "STOCK_MANAGER" },
    { email: "accounts@nmu.edu.eg", fullName: "الإدارة المالية والحسابات", role: "ACCOUNTANT" },
    { email: "readonly@nmu.edu.eg", fullName: "حساب استعراض ومراجعة (Read-Only)", role: "READ_ONLY" },
  ];

  // Remove old staff demo user if present
  await prisma.user.deleteMany({ where: { email: "staff@nmu.edu.eg" } });

  for (const u of systemUsers) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, role: u.role },
      create: {
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        passwordHash: defaultHash,
        isActive: true,
      },
    });
  }

  // 4. Cost Centers — Exact 13 NMU Cost Centers
  const rootCC = await prisma.costCenter.upsert({
    where: { code: "CC-000" },
    update: {},
    create: { code: "CC-000", name: "جامعة المنصورة الجديدة - NMU", isGroup: true, category: "ADMIN" },
  });

  const costCenterDefs = [
    { code: "CC-001", name: "رئيسي - NMU", category: "ADMIN" },
    { code: "CC-002", name: "عام - NMU", category: "ADMIN" },
    { code: "CC-003", name: "المبنى الجامعي - NMU", category: "FACILITY" },
    { code: "CC-004", name: "المباني السكنية - NMU", category: "FACILITY" },
    { code: "CC-005", name: "العهد - الباص - NMU", category: "FACILITY" },
    { code: "CC-101", name: "كلية الطب - NMU", category: "FACULTY" },
    { code: "CC-102", name: "كلية الأسنان - NMU", category: "FACULTY" },
    { code: "CC-103", name: "كلية الصيدلة - NMU", category: "FACULTY" },
    { code: "CC-104", name: "كلية الهندسة - NMU", category: "FACULTY" },
    { code: "CC-105", name: "كلية علوم وهندسة الحاسب - NMU", category: "FACULTY" },
    { code: "CC-106", name: "كلية العلوم - NMU", category: "FACULTY" },
    { code: "CC-107", name: "كلية التمريض - NMU", category: "FACULTY" },
  ];

  const ccMap: Record<string, string> = { "CC-000": rootCC.id };
  for (const cc of costCenterDefs) {
    const rec = await prisma.costCenter.upsert({
      where: { code: cc.code },
      update: {},
      create: { code: cc.code, name: cc.name, parentId: rootCC.id, isGroup: false, category: cc.category },
    });
    ccMap[cc.code] = rec.id;
  }

  // 5. Institutional Departments (No fictional approver names)
  const deptDefs = [
    { code: "DEPT-HR", name: "شؤون العاملين والموارد البشرية", cc: "CC-001" },
    { code: "DEPT-FIN", name: "الإدارة المالية والحسابات", cc: "CC-001" },
    { code: "DEPT-STK", name: "إدارة المخازن والمشتريات", cc: "CC-002" },
    { code: "DEPT-IT", name: "تكنولوجيا المعلومات والتحول الرقمي", cc: "CC-003" },
    { code: "DEPT-MED", name: "كلية الطب والعيادة الطبية", cc: "CC-101" },
    { code: "DEPT-ENG", name: "كلية الهندسة والمعامل", cc: "CC-104" },
    { code: "DEPT-CS", name: "كلية علوم وهندسة الحاسب", cc: "CC-105" },
    { code: "DEPT-PHR", name: "كلية الصيدلة والمعامل الكيميائية", cc: "CC-103" },
    { code: "DEPT-FAC", name: "الشؤون الهندسية والصيانة والأمن", cc: "CC-003" },
    { code: "DEPT-YOU", name: "رعاية الشباب والمدن السكنية", cc: "CC-004" },
  ];

  for (const d of deptDefs) {
    await prisma.department.upsert({
      where: { code: d.code },
      update: { leaveApprover: "مدير الإدارة", shiftApprover: "مدير الإدارة", expenseApprover: "مدير الإدارة" },
      create: {
        code: d.code,
        name: d.name,
        payrollCostCenterId: ccMap[d.cc],
        leaveApprover: "مدير الإدارة",
        shiftApprover: "مدير الإدارة",
        expenseApprover: "مدير الإدارة",
      },
    });
  }

  // 6. Standard Grades
  const gradeDefs = [
    { name: "درجة مدير عام / أستاذ", baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
    { name: "الدرجة الأولى التخصصية", baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
    { name: "الدرجة الثانية التخصصية", baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
    { name: "الدرجة الثالثة / معيد ومدرس مساعد", baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
    { name: "الدرجة الرابعة / فني وإداري", baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
  ];
  for (const g of gradeDefs) {
    await prisma.employeeGrade.upsert({
      where: { name: g.name },
      update: { baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
      create: g,
    });
  }

  // 7. Exact 5 NMU Shift Types with Roster Colors
  const shiftDefs = [
    { name: "حضور من 9 ل 4", startTime: "09:00", endTime: "16:00", color: "#931A23", lateGraceMinutes: 15, earlyExitGraceMinutes: 10, is24Hour: false },
    { name: "فترة من 9 الي 3", startTime: "09:00", endTime: "15:00", color: "#0F2239", lateGraceMinutes: 15, earlyExitGraceMinutes: 10, is24Hour: false },
    { name: "فترة من 9 ل 2", startTime: "09:00", endTime: "14:00", color: "#008B9B", lateGraceMinutes: 15, earlyExitGraceMinutes: 10, is24Hour: false },
    { name: "ساعه الرضاعه فتره من 9 ل 3", startTime: "09:00", endTime: "15:00", color: "#1F7A4D", lateGraceMinutes: 15, earlyExitGraceMinutes: 15, is24Hour: false },
    { name: "وردية 24 ساعة (أمن وحراسة)", startTime: "09:00", endTime: "08:50", color: "#B45309", lateGraceMinutes: 20, earlyExitGraceMinutes: 15, is24Hour: true },
  ];
  for (const s of shiftDefs) {
    await prisma.shiftType.upsert({
      where: { name: s.name },
      update: { color: s.color },
      create: s,
    });
  }

  // Official Egyptian National Holidays (Reference Calendar — zero dummy employee data)
  const holidayDefs = [
    { date: "2026-07-23", description: "عيد ثورة 23 يوليو" },
    { date: "2026-10-06", description: "عيد القوات المسلحة (6 أكتوبر)" },
    { date: "2027-01-07", description: "عيد الميلاد المجيد" },
    { date: "2027-01-25", description: "عيد الشرطة وثورة 25 يناير" },
    { date: "2027-04-25", description: "عيد تحرير سيناء" },
    { date: "2027-05-01", description: "عيد العمال" },
    { date: "2027-06-30", description: "ذكرى ثورة 30 يونيو" },
  ];
  for (const h of holidayDefs) {
    await prisma.holiday.upsert({
      where: { date: h.date },
      update: { description: h.description },
      create: { date: h.date, description: h.description, fiscalYear: "2026-2027" },
    });
  }

  // 8. Leave Types & Penalty Types (Master Rules only)
  const leaveTypeDefs = [
    { name: "إجازة اعتيادية", maxDaysPerYear: 21, isPaid: true, allowBackdated: false },
    { name: "إجازة عارضة", maxDaysPerYear: 7, isPaid: true, allowBackdated: true },
    { name: "إجازة مرضي", maxDaysPerYear: 30, isPaid: true, allowBackdated: true },
    { name: "مأمورية عمل رسمية", maxDaysPerYear: 30, isPaid: true, allowBackdated: true },
    { name: "إجازة بدون مرتب", maxDaysPerYear: 60, isPaid: false, allowBackdated: false },
  ];
  for (const lt of leaveTypeDefs) {
    await prisma.leaveType.upsert({ where: { name: lt.name }, update: {}, create: lt });
  }

  const penTypes = [
    { name: "جزاء خصم أيام راتب", calculationMethod: "SALARY_DAYS", defaultValue: 1, description: "خصم عدد أيام من الراتب الأساسي" },
    { name: "جزاء مبلغ ثابت", calculationMethod: "FIXED", defaultValue: 0, description: "خصم مبلغ مالي محدد" },
    { name: "جزاء نسبة من الإجمالي", calculationMethod: "PERCENT_GROSS", defaultValue: 5, description: "خصم نسبة مئوية من الأجر الإجمالي المعدل" },
  ];
  await prisma.penaltyType.deleteMany();
  for (const pt of penTypes) {
    await prisma.penaltyType.create({ data: pt });
  }

  // 9. Exact 26 NMU Warehouses (Empty of dummy stock)
  const rootWH = await prisma.warehouse.upsert({
    where: { code: "WH-ROOT" },
    update: {},
    create: { code: "WH-ROOT", name: "جميع المخازن - NMU", isGroup: true, category: "IT_OFFICE" },
  });

  const whDefs = [
    { code: "WH-IT-01", name: "أجهزة كمبيوتر وملحقاتها - NMU", cat: "IT_OFFICE", parent: true },
    { code: "WH-IT-02", name: "طابعات وملحقاتها - NMU", cat: "IT_OFFICE", parent: true },
    { code: "WH-IT-03", name: "البنية التحتية للمعلومات - NMU", cat: "IT_OFFICE", parent: true },
    { code: "WH-OF-01", name: "أدوات مكتبية - NMU", cat: "IT_OFFICE", parent: true },
    { code: "WH-OF-02", name: "الكتب - NMU", cat: "IT_OFFICE", parent: true },
    { code: "WH-LB-01", name: "أجهزة معامل وملحقاتها - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-LB-02", name: "أدوات للمعامل - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-LB-03", name: "أدوات للمعامل - مستهلكات - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-LB-04", name: "زجاجيات للمعامل - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-LB-05", name: "كيماويات للمعامل - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-LB-06", name: "معامل كاملة - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-LB-07", name: "حيوانات للتجارب - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-MD-01", name: "أجهزة طبية وملحقاتها - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-MD-02", name: "العيادة الطبية - NMU", cat: "LABS_MEDICAL", parent: true },
    { code: "WH-FN-01", name: "أثاث وفرش تعليمي - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-FN-02", name: "أثاث وفرش سكني - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-EL-01", name: "أجهزة كهربائية وملحقاتها - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-MN-01", name: "أدوات للصيانة - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-MN-02", name: "قطع غيار - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-YO-01", name: "رعاية الشباب - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-GN-01", name: "عام - NMU", cat: "FURNITURE_FACILITIES", parent: true },
    { code: "WH-CT-01", name: "الأصناف المرفوضة - NMU", cat: "CONTROL_SCRAP", parent: true },
    { code: "WH-SC-01", name: "مخزن الكهنة - NMU", cat: "CONTROL_SCRAP", parent: true, scrap: true },
    { code: "WH-RT-01", name: "مخزن المرتجعات - NMU", cat: "CONTROL_SCRAP", parent: false, returns: true },
    { code: "WH-QI-01", name: "مخزن فحص الجودة - NMU", cat: "CONTROL_SCRAP", parent: false },
  ];

  for (const w of whDefs) {
    await prisma.warehouse.upsert({
      where: { code: w.code },
      update: {},
      create: {
        code: w.code,
        name: w.name,
        parentId: w.parent ? rootWH.id : null,
        isGroup: false,
        category: w.cat,
        isReturnsWarehouse: Boolean(w.returns),
        isScrapWarehouse: Boolean(w.scrap),
      },
    });
  }

  // 10. NMU Item Groups (Consumable vs Durable taxonomy)
  const igDefs = [
    { code: "IG-IT-D", name: "أجهزة كمبيوتر وملحقاتها - مستديمة", attr: "DURABLE", gpc: "10005801" },
    { code: "IG-PR-D", name: "طابعات وملحقاتها - مستديمة", attr: "DURABLE", gpc: "10005802" },
    { code: "IG-PR-C", name: "طابعات وأحبار - مستهلكة", attr: "CONSUMABLE", gpc: "10005803" },
    { code: "IG-OF-C", name: "أدوات مكتبية وورق - مستهلكات", attr: "CONSUMABLE", gpc: "10001240" },
    { code: "IG-LB-D", name: "أجهزة معامل وملحقاتها - مستديمة", attr: "DURABLE", gpc: "10006101" },
    { code: "IG-CH-C", name: "كيماويات للمعامل - مستهلكات", attr: "CONSUMABLE", gpc: "10006105" },
    { code: "IG-GL-C", name: "زجاجيات للمعامل - مستهلكات", attr: "CONSUMABLE", gpc: "10006108" },
    { code: "IG-MD-D", name: "أجهزة طبية - مستديمة", attr: "DURABLE", gpc: "10006201" },
    { code: "IG-FN-D", name: "أثاث وفرش تعليمي وسكني - مستديم", attr: "DURABLE", gpc: "10005501" },
    { code: "IG-SP-C", name: "قطع غيار وصيانة - مستهلكات", attr: "CONSUMABLE", gpc: "10005910" },
  ];
  for (const ig of igDefs) {
    await prisma.itemGroup.upsert({
      where: { code: ig.code },
      update: {},
      create: { code: ig.code, name: ig.name, itemAttribute: ig.attr, etaCodeType: "EGS", gpcCode: ig.gpc },
    });
  }

  // 11. 7-Digit NMU Chart of Accounts Skeleton (Zero Balances — Ready for Real Entries/Import)
  const accDefs: Array<{ num: string; name: string; root: string; isGroup: boolean; parent?: string }> = [
    { num: "1000000", name: "الأصول (Assets) - NMU", root: "ASSET", isGroup: true },
    { num: "1100000", name: "الأصول الثابتة والمباني الجامعية", root: "ASSET", isGroup: true, parent: "1000000" },
    { num: "1110001", name: "المباني والإنشاءات الجامعية", root: "ASSET", isGroup: false, parent: "1100000" },
    { num: "1110002", name: "أجهزة المعامل والتجهيزات العلمية", root: "ASSET", isGroup: false, parent: "1100000" },
    { num: "1110003", name: "أجهزة الحاسب وتكنولوجيا المعلومات", root: "ASSET", isGroup: false, parent: "1100000" },
    { num: "1110004", name: "وسائل النقل والأتوبيسات الجامعية", root: "ASSET", isGroup: false, parent: "1100000" },
    { num: "1200000", name: "الأصول المتداولة", root: "ASSET", isGroup: true, parent: "1000000" },
    { num: "1210000", name: "النقدية وما في حكمها", root: "ASSET", isGroup: true, parent: "1200000" },
    { num: "1211001", name: "البنك الأهلي المصري — حساب جاري مصري", root: "ASSET", isGroup: false, parent: "1210000" },
    { num: "1211002", name: "البنك الأهلي المصري — حساب المدفوعات الحكومية", root: "ASSET", isGroup: false, parent: "1210000" },
    { num: "1211003", name: "البنك الأهلي المصري — حساب الدولار والمعامل", root: "ASSET", isGroup: false, parent: "1210000" },
    { num: "1212001", name: "الخزينة الرئيسية بالجامعة", root: "ASSET", isGroup: false, parent: "1210000" },
    { num: "1220000", name: "الذمم المدينة والعملاء", root: "ASSET", isGroup: true, parent: "1200000" },
    { num: "1221001", name: "العملاء والجهات المدينة", root: "ASSET", isGroup: false, parent: "1220000" },
    { num: "1221002", name: "عُهد وسلف العاملين المؤقتة", root: "ASSET", isGroup: false, parent: "1220000" },
    { num: "1230000", name: "المخزون والمستلزمات", root: "ASSET", isGroup: true, parent: "1200000" },
    { num: "1231001", name: "مخزون الأصناف والمهمات الجامعية", root: "ASSET", isGroup: false, parent: "1230000" },
    { num: "1240001", name: "ضريبة القيمة المضافة — مدخلات (14%)", root: "ASSET", isGroup: false, parent: "1200000" },

    { num: "2000000", name: "الالتزامات (Liabilities) - NMU", root: "LIABILITY", isGroup: true },
    { num: "2100000", name: "الالتزامات المتداولة", root: "LIABILITY", isGroup: true, parent: "2000000" },
    { num: "2110001", name: "الموردون والدائنون التجاريون", root: "LIABILITY", isGroup: false, parent: "2100000" },
    { num: "2120001", name: "الرواتب والأجور المستحقة للدفع", root: "LIABILITY", isGroup: false, parent: "2100000" },
    { num: "2130000", name: "الضرائب والتأمينات المستحقة", root: "LIABILITY", isGroup: true, parent: "2100000" },
    { num: "2130001", name: "ضريبة الخصم والتحصيل — نموذج 41", root: "LIABILITY", isGroup: false, parent: "2130000" },
    { num: "2130002", name: "ضريبة كسب العمل المستحقة", root: "LIABILITY", isGroup: false, parent: "2130000" },
    { num: "2130003", name: "الهيئة القومية للتأمين الاجتماعي", root: "LIABILITY", isGroup: false, parent: "2130000" },
    { num: "2130004", name: "ضريبة القيمة المضافة — مخرجات (ETA)", root: "LIABILITY", isGroup: false, parent: "2130000" },

    { num: "3000000", name: "المصروفات (Expenses) - NMU", root: "EXPENSE", isGroup: true },
    { num: "3100000", name: "الأجور والمرتبات والبدلات", root: "EXPENSE", isGroup: true, parent: "3000000" },
    { num: "3110001", name: "رواتب وأجور أعضاء هيئة التدريس والعاملين", root: "EXPENSE", isGroup: false, parent: "3100000" },
    { num: "3110002", name: "حصة الجامعة في التأمينات الاجتماعية", root: "EXPENSE", isGroup: false, parent: "3100000" },
    { num: "3200000", name: "المصروفات التشغيلية والمعملية", root: "EXPENSE", isGroup: true, parent: "3000000" },
    { num: "3210001", name: "مستلزمات ومستهلكات المعامل والعيادات", root: "EXPENSE", isGroup: false, parent: "3200000" },
    { num: "3210002", name: "صيانة المباني والمرافق وتكنولوجيا المعلومات", root: "EXPENSE", isGroup: false, parent: "3200000" },
    { num: "3210003", name: "أدوات مكتبية ومطبوعات", root: "EXPENSE", isGroup: false, parent: "3200000" },
    { num: "3210004", name: "مرافق وكهرباء ومياه واتصالات", root: "EXPENSE", isGroup: false, parent: "3200000" },

    { num: "4000000", name: "الإيرادات (Revenue) - NMU", root: "REVENUE", isGroup: true },
    { num: "4100001", name: "إيرادات المصروفات الدراسية للكليات", root: "REVENUE", isGroup: false, parent: "4000000" },
    { num: "4100002", name: "إيرادات الخدمات البحثية والتحاليل المعملية", root: "REVENUE", isGroup: false, parent: "4000000" },
    { num: "4100003", name: "إيرادات المدن السكنية والانتقالات", root: "REVENUE", isGroup: false, parent: "4000000" },
    { num: "4100004", name: "إيرادات المؤتمرات والتدريب المستمر", root: "REVENUE", isGroup: false, parent: "4000000" },

    { num: "5000000", name: "حقوق الملكية (Equity) - NMU", root: "EQUITY", isGroup: true },
    { num: "5100001", name: "رأس المال والمنح التأسيسية للجامعة", root: "EQUITY", isGroup: false, parent: "5000000" },
    { num: "5100002", name: "الفائض المرحّل من سنوات سابقة", root: "EQUITY", isGroup: false, parent: "5000000" },
  ];

  const accMap: Record<string, string> = {};
  for (const a of accDefs) {
    const rec = await prisma.account.upsert({
      where: { accountNumber: a.num },
      update: {},
      create: {
        accountNumber: a.num,
        name: a.name,
        rootType: a.root,
        isGroup: a.isGroup,
        parentId: a.parent ? accMap[a.parent] : null,
      },
    });
    accMap[a.num] = rec.id;
  }

  console.log("Database cleaned! All dummy data removed; clean NMU structure ready for real data.");
}

main()
  .catch((err) => {
    console.error("Cleanup/seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
