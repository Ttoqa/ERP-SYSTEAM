import { PrismaClient } from "@prisma/client";
import { createRequire } from "module";
import path from "path";

const mysql = new PrismaClient();

/* eslint-disable @typescript-eslint/no-explicit-any */
async function copySimple(
  name: string,
  pgModel: any,
  mysqlModel: any
): Promise<number> {
  const rows = await pgModel.findMany();
  if (!rows.length) return 0;
  await mysqlModel.createMany({ data: rows, skipDuplicates: true });
  console.log(`  ✓ ${name}: ${rows.length} row(s)`);
  return rows.length;
}

async function copySelfTree(
  name: string,
  pgModel: any,
  mysqlModel: any
): Promise<number> {
  const rows: any[] = await pgModel.findMany();
  if (!rows.length) return 0;

  // Pass 1: insert every row with parentId = null so FK ordering can never fail
  const pass1 = rows.map((r) => ({ ...r, parentId: null }));
  await mysqlModel.createMany({ data: pass1, skipDuplicates: true });

  // Pass 2: restore parentId references
  const withParents = rows.filter((r) => r.parentId);
  for (const r of withParents) {
    await mysqlModel.update({
      where: { id: r.id },
      data: { parentId: r.parentId },
    });
  }
  console.log(`  ✓ ${name}: ${rows.length} row(s) (${withParents.length} linked to parent)`);
  return rows.length;
}

async function main() {
  const pgUrl = process.env.LEGACY_POSTGRES_URL?.trim();
  if (!pgUrl) {
    console.log("LEGACY_POSTGRES_URL not set — skipping PostgreSQL -> MySQL migration.");
    return;
  }

  // Idempotency guard: if MySQL already has users or employees, skip migration cleanly
  const [mysqlUsers, mysqlEmployees, mysqlAccounts] = await Promise.all([
    mysql.user.count(),
    mysql.employee.count(),
    mysql.account.count(),
  ]);
  if (mysqlUsers > 0 || mysqlEmployees > 0 || mysqlAccounts > 0) {
    console.log(
      `MySQL already populated (users=${mysqlUsers}, employees=${mysqlEmployees}, accounts=${mysqlAccounts}). Skipping PG->MySQL migration.`
    );
    return;
  }

  let PgPrismaClient: any;
  try {
    const localRequire = createRequire(path.join(process.cwd(), "package.json"));
    const pgClientPath = path.join(process.cwd(), "node_modules", ".prisma", "pg-client");
    const mod = localRequire(pgClientPath);
    PgPrismaClient = mod.PrismaClient;
  } catch (err) {
    console.error("PG migrator Prisma client not available, skipping migration:", err);
    return;
  }

  const pg = new PgPrismaClient({
    datasources: { db: { url: pgUrl } },
  });

  try {
    console.log("Starting zero-data-loss PostgreSQL -> MySQL migration...");
    let totalCopied = 0;

    // 1. Core & Reference Masters
    totalCopied += await copySimple("CompanySettings", pg.companySettings, mysql.companySettings);
    totalCopied += await copySimple("FiscalYear", pg.fiscalYear, mysql.fiscalYear);
    totalCopied += await copySimple("User", pg.user, mysql.user);
    totalCopied += await copySelfTree("Department", pg.department, mysql.department);
    totalCopied += await copySelfTree("CostCenter", pg.costCenter, mysql.costCenter);
    totalCopied += await copySimple("EmployeeGrade", pg.employeeGrade, mysql.employeeGrade);
    totalCopied += await copySimple("ShiftType", pg.shiftType, mysql.shiftType);
    totalCopied += await copySimple("Holiday", pg.holiday, mysql.holiday);
    totalCopied += await copySimple("LeaveType", pg.leaveType, mysql.leaveType);
    totalCopied += await copySimple("PenaltyType", pg.penaltyType, mysql.penaltyType);
    totalCopied += await copySimple("SalaryPolicy", pg.salaryPolicy, mysql.salaryPolicy);
    totalCopied += await copySelfTree("Warehouse", pg.warehouse, mysql.warehouse);
    totalCopied += await copySimple("ItemGroup", pg.itemGroup, mysql.itemGroup);
    totalCopied += await copySimple("Supplier", pg.supplier, mysql.supplier);
    totalCopied += await copySelfTree("Account", pg.account, mysql.account);

    // 2. HR & Payroll Records
    totalCopied += await copySimple("Employee", pg.employee, mysql.employee);
    totalCopied += await copySimple("ShiftAssignment", pg.shiftAssignment, mysql.shiftAssignment);
    totalCopied += await copySimple("ShiftSchedule", pg.shiftSchedule, mysql.shiftSchedule);
    totalCopied += await copySimple("ShiftScheduleAssignment", pg.shiftScheduleAssignment, mysql.shiftScheduleAssignment);
    totalCopied += await copySimple("ShiftRequest", pg.shiftRequest, mysql.shiftRequest);
    totalCopied += await copySimple("AttendanceRequest", pg.attendanceRequest, mysql.attendanceRequest);
    totalCopied += await copySimple("Timesheet", pg.timesheet, mysql.timesheet);
    totalCopied += await copySimple("EmployeeCheckin", pg.employeeCheckin, mysql.employeeCheckin);
    totalCopied += await copySimple("Attendance", pg.attendance, mysql.attendance);
    totalCopied += await copySimple("ManualAttendanceEntry", pg.manualAttendanceEntry, mysql.manualAttendanceEntry);
    totalCopied += await copySimple("LeaveAllocation", pg.leaveAllocation, mysql.leaveAllocation);
    totalCopied += await copySimple("LeaveApplication", pg.leaveApplication, mysql.leaveApplication);
    totalCopied += await copySimple("EmployeePermission", pg.employeePermission, mysql.employeePermission);
    totalCopied += await copySimple("EmployeePenalty", pg.employeePenalty, mysql.employeePenalty);
    totalCopied += await copySimple("SalarySlip", pg.salarySlip, mysql.salarySlip);

    // 3. Stock, Buying & Assets
    totalCopied += await copySimple("Item", pg.item, mysql.item);
    totalCopied += await copySimple("MaterialRequest", pg.materialRequest, mysql.materialRequest);
    totalCopied += await copySimple("MaterialRequestItem", pg.materialRequestItem, mysql.materialRequestItem);
    totalCopied += await copySimple("PurchaseOrder", pg.purchaseOrder, mysql.purchaseOrder);
    totalCopied += await copySimple("PurchaseOrderItem", pg.purchaseOrderItem, mysql.purchaseOrderItem);
    totalCopied += await copySimple("StockEntry", pg.stockEntry, mysql.stockEntry);
    totalCopied += await copySimple("StockEntryItem", pg.stockEntryItem, mysql.stockEntryItem);
    totalCopied += await copySimple("StockLedgerEntry", pg.stockLedgerEntry, mysql.stockLedgerEntry);
    totalCopied += await copySimple("CustodyTransfer", pg.custodyTransfer, mysql.custodyTransfer);
    totalCopied += await copySimple("CustodyTransferItem", pg.custodyTransferItem, mysql.custodyTransferItem);
    totalCopied += await copySimple("Asset", pg.asset, mysql.asset);

    // 4. Accounting & Compliance
    totalCopied += await copySimple("JournalEntry", pg.journalEntry, mysql.journalEntry);
    totalCopied += await copySimple("JournalEntryLine", pg.journalEntryLine, mysql.journalEntryLine);
    totalCopied += await copySimple("GLEntry", pg.gLEntry, mysql.gLEntry);
    totalCopied += await copySimple("PurchaseInvoice", pg.purchaseInvoice, mysql.purchaseInvoice);
    totalCopied += await copySimple("PurchaseInvoiceItem", pg.purchaseInvoiceItem, mysql.purchaseInvoiceItem);
    totalCopied += await copySimple("SalesInvoice", pg.salesInvoice, mysql.salesInvoice);
    totalCopied += await copySimple("SalesInvoiceItem", pg.salesInvoiceItem, mysql.salesInvoiceItem);
    totalCopied += await copySimple("PaymentEntry", pg.paymentEntry, mysql.paymentEntry);
    totalCopied += await copySimple("Budget", pg.budget, mysql.budget);
    totalCopied += await copySimple("MigrationLog", pg.migrationLog, mysql.migrationLog);

    // 5. Universal Workspace Records & Enterprise Audit/Workflow
    totalCopied += await copySimple("WorkspaceRecord", pg.workspaceRecord, mysql.workspaceRecord);
    totalCopied += await copySimple("AuditLog", pg.auditLog, mysql.auditLog);
    totalCopied += await copySimple("Notification", pg.notification, mysql.notification);
    totalCopied += await copySimple("DocumentAttachment", pg.documentAttachment, mysql.documentAttachment);
    totalCopied += await copySimple("ApprovalRequest", pg.approvalRequest, mysql.approvalRequest);

    console.log(`PostgreSQL -> MySQL migration completed cleanly! Total rows copied: ${totalCopied}`);
  } finally {
    await pg.$disconnect();
  }
}

main()
  .catch((err) => {
    console.error("PG->MySQL migration error (continuing startup):", err);
  })
  .finally(async () => {
    await mysql.$disconnect();
  });
