import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { prisma } from "@/lib/prisma";

// One-off, temporary route to apply the "remove Gmail integration" migration to
// production (this app has no CI/CD migration step, so schema changes are applied
// this way). Deleted once run successfully.

async function readCounts() {
  const [gmailCredential, gmailSyncLogs, emailReceipts, auspostEmailPostage] = await Promise.all([
    prisma.$queryRawUnsafe<{ count: bigint }[]>(`SELECT count(*) FROM "IntegrationCredential" WHERE provider = 'GMAIL'`),
    prisma.$queryRawUnsafe<{ count: bigint }[]>(`SELECT count(*) FROM "SyncLog" WHERE integration = 'GMAIL'`),
    prisma.$queryRawUnsafe<{ count: bigint }[]>(`SELECT count(*) FROM "EmailReceipt"`),
    prisma.$queryRawUnsafe<{ count: bigint }[]>(`SELECT count(*) FROM "Postage" WHERE source = 'AUSPOST_EMAIL'`),
  ]);
  return {
    gmailCredential: Number(gmailCredential[0].count),
    gmailSyncLogs: Number(gmailSyncLogs[0].count),
    emailReceipts: Number(emailReceipts[0].count),
    auspostEmailPostage: Number(auspostEmailPostage[0].count),
  };
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ state: await readCounts() });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const before = await readCounts();

  const statements = [
    `DELETE FROM "IntegrationCredential" WHERE provider = 'GMAIL'`,
    `DELETE FROM "SyncLog" WHERE integration = 'GMAIL'`,
    `UPDATE "Postage" SET source = 'UNKNOWN' WHERE source = 'AUSPOST_EMAIL'`,

    `CREATE TYPE "IntegrationProvider_new" AS ENUM ('EBAY')`,
    `ALTER TABLE "IntegrationCredential" ALTER COLUMN "provider" TYPE "IntegrationProvider_new" USING ("provider"::text::"IntegrationProvider_new")`,
    `ALTER TYPE "IntegrationProvider" RENAME TO "IntegrationProvider_old"`,
    `ALTER TYPE "IntegrationProvider_new" RENAME TO "IntegrationProvider"`,
    `DROP TYPE "public"."IntegrationProvider_old"`,

    `CREATE TYPE "PostageSource_new" AS ENUM ('EBAY_LABEL', 'MANUAL', 'UNKNOWN')`,
    `ALTER TABLE "public"."Postage" ALTER COLUMN "source" DROP DEFAULT`,
    `ALTER TABLE "Postage" ALTER COLUMN "source" TYPE "PostageSource_new" USING ("source"::text::"PostageSource_new")`,
    `ALTER TYPE "PostageSource" RENAME TO "PostageSource_old"`,
    `ALTER TYPE "PostageSource_new" RENAME TO "PostageSource"`,
    `DROP TYPE "public"."PostageSource_old"`,
    `ALTER TABLE "Postage" ALTER COLUMN "source" SET DEFAULT 'UNKNOWN'`,

    `CREATE TYPE "SyncIntegration_new" AS ENUM ('EBAY')`,
    `ALTER TABLE "SyncLog" ALTER COLUMN "integration" TYPE "SyncIntegration_new" USING ("integration"::text::"SyncIntegration_new")`,
    `ALTER TYPE "SyncIntegration" RENAME TO "SyncIntegration_old"`,
    `ALTER TYPE "SyncIntegration_new" RENAME TO "SyncIntegration"`,
    `DROP TYPE "public"."SyncIntegration_old"`,

    `ALTER TABLE "EmailReceipt" DROP CONSTRAINT "EmailReceipt_matchedOrderId_fkey"`,
    `ALTER TABLE "Postage" DROP CONSTRAINT "Postage_matchedReceiptId_fkey"`,
    `DROP INDEX "Postage_matchedReceiptId_key"`,
    `ALTER TABLE "Postage" DROP COLUMN "matchedReceiptId"`,
    `DROP TABLE "EmailReceipt"`,
    `DROP TYPE "ReceiptParseStatus"`,
  ];

  try {
    await prisma.$transaction(
      statements.map((sql) => prisma.$executeRawUnsafe(sql)),
      { timeout: 30000, maxWait: 10000 },
    );
    return NextResponse.json({ ok: true, before });
  } catch (err) {
    return NextResponse.json({ ok: false, before, error: String(err) }, { status: 500 });
  }
}
