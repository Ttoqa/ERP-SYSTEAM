import fs from "fs";

const pgSrc = fs.readFileSync("prisma/schema.postgresql.prisma", "utf8");

// 1. Secondary Prisma client for reading existing PostgreSQL data during one-time migration
const pgMigratorSchema = pgSrc.replace(
  'provider = "prisma-client-js"',
  'provider = "prisma-client-js"\n  output   = "../node_modules/.prisma/pg-client"'
);
fs.writeFileSync("prisma/schema.pg-migrator.prisma", pgMigratorSchema, "utf8");

// 2. Primary MySQL schema (with proper @db.LongText / @db.Text column types for MySQL 8/9)
let mysqlSchema = pgSrc.replace('provider = "postgresql"', 'provider = "mysql"');

for (const col of ["extraFieldsJson", "additionalCostsJson", "dataJson", "details"]) {
  mysqlSchema = mysqlSchema.replace(
    new RegExp(`(\\b${col}\\s+String\\?)(?!\\s*@db\\.)`, "g"),
    "$1 @db.LongText"
  );
}

for (const col of [
  "allowedDepartmentIds",
  "allowedWarehouseIds",
  "remarks",
  "remark",
  "notes",
  "explanation",
  "address",
  "etaCancellationReason",
  "summary",
  "decisionNotes",
  "description",
  "reason",
]) {
  mysqlSchema = mysqlSchema.replace(
    new RegExp(`(\\b${col}\\s+String\\?)(?!\\s*@db\\.)`, "g"),
    "$1 @db.Text"
  );
}

// Non-null long text fields (no @default, no @unique, no @@index)
mysqlSchema = mysqlSchema.replace(
  /(\bmessage\s+String)(?!\?)(?!\s*@db\.)/g,
  "$1 @db.Text"
);
mysqlSchema = mysqlSchema.replace(
  "defaultStatementSignatures String  @default(",
  "defaultStatementSignatures String  @db.VarChar(500) @default("
);

fs.writeFileSync("prisma/schema.mysql.prisma", mysqlSchema, "utf8");
fs.writeFileSync("prisma/schema.prisma", mysqlSchema, "utf8");
console.log("Prepared prisma/schema.pg-migrator.prisma and MySQL prisma/schema.prisma cleanly.");
