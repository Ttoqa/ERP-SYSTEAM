import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const LEGACY_DEMO_EMAILS = [
  "admin@nmu.edu.eg",
  "hr@nmu.edu.eg",
  "stock@nmu.edu.eg",
  "accounts@nmu.edu.eg",
  "readonly@nmu.edu.eg",
  "staff@nmu.edu.eg",
];

function isAdminSeedEmployee(emp: { employeeCode: string; fullName: string; email: string | null }): boolean {
  const hay = `${emp.employeeCode} ${emp.fullName} ${emp.email || ""}`.toLowerCase();
  return (
    emp.employeeCode === "HR-EMP-00001" ||
    emp.employeeCode === "HR-EMP-00002" ||
    hay.includes("اسراء") ||
    hay.includes("إسراء") ||
    hay.includes("esraa") ||
    hay.includes("تقى") ||
    hay.includes("تقي") ||
    hay.includes("toqa")
  );
}

function resolveEmployeeLoginEmail(emp: {
  employeeCode: string;
  fullName: string;
  email: string | null;
  extraFieldsJson: string | null;
}): string {
  const direct = (emp.email || "").trim().toLowerCase();
  if (direct && direct.includes("@")) return direct;
  if (emp.extraFieldsJson) {
    try {
      const parsed = JSON.parse(emp.extraFieldsJson) as Record<string, unknown>;
      for (const k of ["company_email", "personal_email", "user_id"]) {
        const v = String(parsed[k] || "").trim().toLowerCase();
        if (v && v.includes("@") && !LEGACY_DEMO_EMAILS.includes(v)) return v;
      }
    } catch {
      // ignore
    }
  }
  const name = emp.fullName.toLowerCase();
  if (name.includes("اسراء") || name.includes("إسراء") || name.includes("esraa")) {
    return "esraa@nmu.edu.eg";
  }
  if (name.includes("تقى") || name.includes("تقي") || name.includes("toqa")) {
    return "toqa@nmu.edu.eg";
  }
  return `${emp.employeeCode.toLowerCase()}@nmu.edu.eg`;
}

async function syncEmployeeAccountsAndCleanDemoUsers() {
  // 1. Remove the 5 seeded system demo accounts
  const deleted = await prisma.user.deleteMany({
    where: { email: { in: LEGACY_DEMO_EMAILS } },
  });
  if (deleted.count > 0) {
    console.log(`Removed ${deleted.count} legacy demo system account(s).`);
  }

  // 2. Ensure every registered employee has a real login account, and Esraa & Toqa have SUPER_ADMIN
  const employees = await prisma.employee.findMany({ orderBy: { employeeCode: "asc" } });
  if (employees.length === 0) return;

  const defaultHash = await bcrypt.hash("NMU@2026", 10);
  const usedEmails = new Set<string>();

  for (const emp of employees) {
    let email = resolveEmployeeLoginEmail(emp);
    if (usedEmails.has(email)) {
      email = `${emp.employeeCode.toLowerCase()}@nmu.edu.eg`;
    }
    usedEmails.add(email);

    const shouldBeAdmin = isAdminSeedEmployee(emp);

    // Sync email onto employee record if it was blank
    if (!emp.email || !emp.email.trim()) {
      await prisma.employee.update({
        where: { id: emp.id },
        data: { email },
      });
    }

    const existingByEmp = await prisma.user.findFirst({
      where: { OR: [{ employeeId: emp.id }, { email }] },
    });

    if (existingByEmp) {
      await prisma.user.update({
        where: { id: existingByEmp.id },
        data: {
          fullName: emp.fullName,
          email,
          employeeId: emp.id,
          departmentId: emp.departmentId,
          isActive: true,
          ...(shouldBeAdmin ? { role: "SUPER_ADMIN" } : {}),
        },
      });
      console.log(
        `Synced employee account: ${emp.fullName} (${emp.employeeCode}) -> ${email} [${shouldBeAdmin ? "SUPER_ADMIN" : existingByEmp.role}]`
      );
    } else {
      const role = shouldBeAdmin ? "SUPER_ADMIN" : "EMPLOYEE";
      await prisma.user.create({
        data: {
          email,
          fullName: emp.fullName,
          passwordHash: defaultHash,
          role,
          employeeId: emp.id,
          departmentId: emp.departmentId,
          isActive: true,
        },
      });
      console.log(`Created employee account: ${emp.fullName} (${emp.employeeCode}) -> ${email} [${role}]`);
    }
  }
}

/**
 * Non-destructive production bootstrapper for Railway / PostgreSQL:
 * Cleans legacy demo system users, syncs real employee accounts (granting SUPER_ADMIN to Esraa & Toqa),
 * and seeds clean NMU institutional reference masters on a fresh database.
 */
async function main() {
  await syncEmployeeAccountsAndCleanDemoUsers();

  const existingSettings = await prisma.companySettings.findUnique({
    where: { id: "nmu-default" },
  });
  if (existingSettings) {
    const userCount = await prisma.user.count();
    console.log(`NMU ERP already initialized (${userCount} real user account(s)). Skipping bootstrap seed.`);
    return;
  }

  console.log("Fresh database detected — seeding clean NMU institutional reference structure...");

  // 1. Company Settings
  await prisma.companySettings.upsert({
    where: { id: "nmu-default" },
    update: {},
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
    create: { name: "2026-2027", startDate: "2026-07-01", endDate: "2027-06-30", isCurrent: true },
  });

  // 3. No seeded demo role accounts — accounts are created from real Employees in HR.

  // 4. Cost Centers (13 NMU Cost Centers)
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

  // 5. Departments (10)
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
      update: {},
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

  // 6. Grades (5)
  for (const name of [
    "درجة مدير عام / أستاذ",
    "الدرجة الأولى التخصصية",
    "الدرجة الثانية التخصصية",
    "الدرجة الثالثة / معيد ومدرس مساعد",
    "الدرجة الرابعة / فني وإداري",
  ]) {
    await prisma.employeeGrade.upsert({
      where: { name },
      update: {},
      create: { name, baseSalary: 0, housingAllowance: 0, transferAllowance: 0 },
    });
  }

  // 7. Shifts (5) + Holidays (7)
  const shiftDefs = [
    { name: "حضور من 9 ل 4", startTime: "09:00", endTime: "16:00", color: "#931A23", lateGraceMinutes: 15, earlyExitGraceMinutes: 10, is24Hour: false },
    { name: "فترة من 9 الي 3", startTime: "09:00", endTime: "15:00", color: "#0F2239", lateGraceMinutes: 15, earlyExitGraceMinutes: 10, is24Hour: false },
    { name: "فترة من 9 ل 2", startTime: "09:00", endTime: "14:00", color: "#008B9B", lateGraceMinutes: 15, earlyExitGraceMinutes: 10, is24Hour: false },
    { name: "ساعه الرضاعه فتره من 9 ل 3", startTime: "09:00", endTime: "15:00", color: "#1F7A4D", lateGraceMinutes: 15, earlyExitGraceMinutes: 15, is24Hour: false },
    { name: "وردية 24 ساعة (أمن وحراسة)", startTime: "09:00", endTime: "08:50", color: "#B45309", lateGraceMinutes: 20, earlyExitGraceMinutes: 15, is24Hour: true },
  ];
  for (const s of shiftDefs) {
    await prisma.shiftType.upsert({ where: { name: s.name }, update: {}, create: s });
  }
  for (const h of [
    { date: "2026-07-23", description: "عيد ثورة 23 يوليو" },
    { date: "2026-10-06", description: "عيد القوات المسلحة (6 أكتوبر)" },
    { date: "2027-01-07", description: "عيد الميلاد المجيد" },
    { date: "2027-01-25", description: "عيد الشرطة وثورة 25 يناير" },
    { date: "2027-04-25", description: "عيد تحرير سيناء" },
    { date: "2027-05-01", description: "عيد العمال" },
    { date: "2027-06-30", description: "ذكرى ثورة 30 يونيو" },
  ]) {
    await prisma.holiday.upsert({
      where: { date: h.date },
      update: {},
      create: { date: h.date, description: h.description, fiscalYear: "2026-2027" },
    });
  }

  // 8. Leave Types & Penalty Types
  for (const lt of [
    { name: "إجازة اعتيادية", maxDaysPerYear: 21, isPaid: true, allowBackdated: false },
    { name: "إجازة عارضة", maxDaysPerYear: 7, isPaid: true, allowBackdated: true },
    { name: "إجازة مرضي", maxDaysPerYear: 30, isPaid: true, allowBackdated: true },
    { name: "مأمورية عمل رسمية", maxDaysPerYear: 30, isPaid: true, allowBackdated: true },
    { name: "إجازة بدون مرتب", maxDaysPerYear: 60, isPaid: false, allowBackdated: false },
  ]) {
    await prisma.leaveType.upsert({ where: { name: lt.name }, update: {}, create: lt });
  }

  if ((await prisma.penaltyType.count()) === 0) {
    await prisma.penaltyType.createMany({
      data: [
        { name: "جزاء خصم أيام راتب", calculationMethod: "SALARY_DAYS", defaultValue: 1, description: "خصم عدد أيام من الراتب الأساسي" },
        { name: "جزاء مبلغ ثابت", calculationMethod: "FIXED", defaultValue: 0, description: "خصم مبلغ مالي محدد" },
        { name: "جزاء نسبة من الإجمالي", calculationMethod: "PERCENT_GROSS", defaultValue: 5, description: "خصم نسبة مئوية من الأجر الإجمالي المعدل" },
      ],
    });
  }

  // 9. Exact 26 NMU Warehouses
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

  // 10. Item Groups
  for (const ig of [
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
  ]) {
    await prisma.itemGroup.upsert({
      where: { code: ig.code },
      update: {},
      create: { code: ig.code, name: ig.name, itemAttribute: ig.attr, etaCodeType: "EGS", gpcCode: ig.gpc },
    });
  }

  // 11. 7-Digit NMU Chart of Accounts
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

  console.log("NMU ERP fresh PostgreSQL bootstrap completed cleanly!");
}

main()
  .catch((err) => {
    console.error("Bootstrap seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
