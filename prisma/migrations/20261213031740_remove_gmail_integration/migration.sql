-- AlterEnum
BEGIN;
CREATE TYPE "IntegrationProvider_new" AS ENUM ('EBAY');
ALTER TABLE "IntegrationCredential" ALTER COLUMN "provider" TYPE "IntegrationProvider_new" USING ("provider"::text::"IntegrationProvider_new");
ALTER TYPE "IntegrationProvider" RENAME TO "IntegrationProvider_old";
ALTER TYPE "IntegrationProvider_new" RENAME TO "IntegrationProvider";
DROP TYPE "public"."IntegrationProvider_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "PostageSource_new" AS ENUM ('EBAY_LABEL', 'MANUAL', 'UNKNOWN');
ALTER TABLE "public"."Postage" ALTER COLUMN "source" DROP DEFAULT;
ALTER TABLE "Postage" ALTER COLUMN "source" TYPE "PostageSource_new" USING ("source"::text::"PostageSource_new");
ALTER TYPE "PostageSource" RENAME TO "PostageSource_old";
ALTER TYPE "PostageSource_new" RENAME TO "PostageSource";
DROP TYPE "public"."PostageSource_old";
ALTER TABLE "Postage" ALTER COLUMN "source" SET DEFAULT 'UNKNOWN';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "SyncIntegration_new" AS ENUM ('EBAY');
ALTER TABLE "SyncLog" ALTER COLUMN "integration" TYPE "SyncIntegration_new" USING ("integration"::text::"SyncIntegration_new");
ALTER TYPE "SyncIntegration" RENAME TO "SyncIntegration_old";
ALTER TYPE "SyncIntegration_new" RENAME TO "SyncIntegration";
DROP TYPE "public"."SyncIntegration_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "EmailReceipt" DROP CONSTRAINT "EmailReceipt_matchedOrderId_fkey";

-- DropForeignKey
ALTER TABLE "Postage" DROP CONSTRAINT "Postage_matchedReceiptId_fkey";

-- DropIndex
DROP INDEX "Postage_matchedReceiptId_key";

-- AlterTable
ALTER TABLE "Postage" DROP COLUMN "matchedReceiptId";

-- DropTable
DROP TABLE "EmailReceipt";

-- DropEnum
DROP TYPE "ReceiptParseStatus";

