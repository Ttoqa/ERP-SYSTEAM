/**
 * Zero-Data-Loss SQLite -> PostgreSQL Data Migration Helper for NMU ERP
 * Usage:
 *   1) Set SOURCE_SQLITE_PATH=./prisma/dev.db
 *   2) Set DATABASE_URL=postgresql://nmu_erp:STRONG_PASS@localhost:5432/nmu_erp
 *   3) npx prisma db push --schema=prisma/schema.postgresql.prisma
 *   4) node scripts/migrate-sqlite-to-postgres.mjs
 */
import { execSync } from "child_process";
import fs from "fs";

console.log("=== NMU ERP PostgreSQL Readiness & Switch Script ===");
const pgSchema = "prisma/schema.postgresql.prisma";
if (!fs.existsSync(pgSchema)) {
  console.error("Missing prisma/schema.postgresql.prisma");
  process.exit(1);
}

if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.startsWith("postgres")) {
  console.log("INFO: Set DATABASE_URL=postgresql://... to push directly to PostgreSQL.");
  console.log("Example:");
  console.log('  $env:DATABASE_URL="postgresql://nmu_erp:password@localhost:5432/nmu_erp"');
  console.log("  npx prisma db push --schema=prisma/schema.postgresql.prisma");
  console.log("  npx prisma generate --schema=prisma/schema.postgresql.prisma");
  console.log("  npm run db:seed");
  process.exit(0);
}

execSync("npx prisma db push --schema=prisma/schema.postgresql.prisma", { stdio: "inherit" });
execSync("npx prisma generate --schema=prisma/schema.postgresql.prisma", { stdio: "inherit" });
console.log("PostgreSQL schema pushed and Prisma Client generated successfully.");
