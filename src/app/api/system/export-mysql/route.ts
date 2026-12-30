import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

function escapeMysqlString(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\0/g, "\\0")
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\x1a/g, "\\Z");
}

function formatUtcMysqlDate(d: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`;
}

function toSqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "boolean") return val ? "1" : "0";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "bigint") return val.toString();
  if (val instanceof Date) return `'${formatUtcMysqlDate(val)}'`;
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
    return `0x${Buffer.from(val).toString("hex")}`;
  }
  if (typeof val === "object") {
    return `'${escapeMysqlString(JSON.stringify(val))}'`;
  }
  return `'${escapeMysqlString(String(val))}'`;
}

function safeIdent(name: string): string {
  return `\`${name.replace(/`/g, "``")}\``;
}

/**
 * GET /api/system/export-mysql?mode=full|schema
 * Generates a complete, standalone, server-independent MySQL .sql dump (Schema + All Live Data)
 * ready to import directly into any MySQL 8/9 server, XAMPP/phpMyAdmin, or MySQL Workbench.
 */
export async function GET(req: Request) {
  try {
    const session = await getSession();
    if (session && !["SUPER_ADMIN", "HR_MANAGER"].includes(session.role)) {
      return NextResponse.json(
        { error: "تصدير نسخة قاعدة البيانات متاح لمدير النظام فقط (Admin)" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") === "schema" ? "schema" : "full";
    const today = new Date().toISOString().slice(0, 10);

    // 1. Discover all tables in the active MySQL database
    const rawTables = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>("SHOW TABLES");
    const tableNames = rawTables
      .map((row) => String(Object.values(row)[0] || "").trim())
      .filter((t) => Boolean(t) && !t.startsWith("_prisma_"))
      .sort();

    const chunks: string[] = [];
    chunks.push(`-- ============================================================================`);
    chunks.push(`-- NMU ERP — Standalone MySQL Database Dump (${mode === "schema" ? "SCHEMA ONLY" : "FULL SCHEMA + DATA"})`);
    chunks.push(`-- New Mansoura University (جامعة المنصورة الجديدة)`);
    chunks.push(`-- Generated At: ${new Date().toISOString()}`);
    chunks.push(`-- Tables Exported: ${tableNames.length}`);
    chunks.push(`-- Compatible with: MySQL 8.0 / 8.4 / 9.x, MariaDB, XAMPP/phpMyAdmin, MySQL Workbench`);
    chunks.push(`-- ============================================================================`);
    chunks.push("");
    chunks.push("CREATE DATABASE IF NOT EXISTS `nmu_erp` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;");
    chunks.push("USE `nmu_erp`;");
    chunks.push("SET NAMES utf8mb4;");
    chunks.push("SET TIME_ZONE = '+00:00';");
    chunks.push("SET FOREIGN_KEY_CHECKS = 0;");
    chunks.push("SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';");
    chunks.push("");

    let totalRowsExported = 0;

    for (const table of tableNames) {
      const quotedTable = safeIdent(table);

      // Fetch exact MySQL CREATE TABLE DDL
      const ddlRows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SHOW CREATE TABLE ${quotedTable}`
      );
      const createSql = String(
        ddlRows[0]?.["Create Table"] || Object.values(ddlRows[0] || {})[1] || ""
      ).trim();

      chunks.push(`-- ----------------------------------------------------------------------------`);
      chunks.push(`-- Table structure for ${quotedTable}`);
      chunks.push(`-- ----------------------------------------------------------------------------`);
      chunks.push(`DROP TABLE IF EXISTS ${quotedTable};`);
      if (createSql) {
        chunks.push(`${createSql};`);
      }
      chunks.push("");

      if (mode === "full") {
        const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT * FROM ${quotedTable}`
        );
        if (rows.length > 0) {
          const cols = Object.keys(rows[0]);
          const colList = cols.map(safeIdent).join(", ");
          chunks.push(`-- Dumping data for table ${quotedTable} (${rows.length} row(s))`);

          // Emit clean batched INSERTs (25 rows per statement)
          const batchSize = 25;
          for (let i = 0; i < rows.length; i += batchSize) {
            const batch = rows.slice(i, i + batchSize);
            const valueTuples = batch.map(
              (r) => `(${cols.map((c) => toSqlLiteral(r[c])).join(", ")})`
            );
            chunks.push(`INSERT INTO ${quotedTable} (${colList}) VALUES\n${valueTuples.join(",\n")};`);
          }
          totalRowsExported += rows.length;
          chunks.push("");
        }
      }
    }

    chunks.push("SET FOREIGN_KEY_CHECKS = 1;");
    chunks.push(`-- End of NMU ERP MySQL dump (${tableNames.length} tables, ${totalRowsExported} rows).`);
    chunks.push("");

    await logAudit({
      docType: "CompanySettings",
      docId: "nmu-default",
      docCode: "MYSQL-DUMP",
      action: "CREATED",
      session,
      details:
        mode === "schema"
          ? `تصدير هيكل جداول MySQL فقط (${tableNames.length} جدول)`
          : `تصدير نسخة احتياطية كاملة لقاعدة بيانات MySQL (${tableNames.length} جدول — ${totalRowsExported} صف)`,
    });

    const sqlText = chunks.join("\n");
    const filename =
      mode === "schema"
        ? `nmu_erp_mysql_schema_${today}.sql`
        : `nmu_erp_mysql_backup_${today}.sql`;

    return new NextResponse(sqlText, {
      status: 200,
      headers: {
        "Content-Type": "application/sql; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("MySQL export error:", err);
    return NextResponse.json(
      { error: "تعذر تصدير نسخة قاعدة بيانات MySQL — تأكد من اتصال خادم MySQL" },
      { status: 500 }
    );
  }
}
