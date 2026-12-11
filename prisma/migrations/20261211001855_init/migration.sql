-- CreateEnum
CREATE TYPE "Marketplace" AS ENUM ('EBAY', 'DEPOP');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('AWAITING_SHIPMENT', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "FeeType" AS ENUM ('FINAL_VALUE_FEE', 'AD_FEE', 'OTHER_FEE');

-- CreateEnum
CREATE TYPE "FeeSource" AS ENUM ('EBAY_API', 'MANUAL');

-- CreateEnum
CREATE TYPE "PostageSource" AS ENUM ('EBAY_LABEL', 'AUSPOST_EMAIL', 'MANUAL', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ReceiptParseStatus" AS ENUM ('PENDING', 'MATCHED', 'UNMATCHED', 'FAILED');

-- CreateEnum
CREATE TYPE "IntegrationProvider" AS ENUM ('EBAY', 'GMAIL');

-- CreateEnum
CREATE TYPE "SyncIntegration" AS ENUM ('EBAY', 'GMAIL');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "marketplace" "Marketplace" NOT NULL DEFAULT 'EBAY',
    "marketplaceOrderId" TEXT NOT NULL,
    "buyerUsername" TEXT,
    "orderDate" TIMESTAMP(3) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'AWAITING_SHIPMENT',
    "handlingTimeDays" INTEGER,
    "dispatchByDate" TIMESTAMP(3),
    "dispatchedDate" TIMESTAMP(3),
    "deliveredDate" TIMESTAMP(3),
    "trackingNumber" TEXT,
    "carrier" TEXT,
    "itemSubtotalAmount" DECIMAL(12,2) NOT NULL,
    "shippingChargedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AUD',
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "marketplaceLineItemId" TEXT,
    "title" TEXT NOT NULL,
    "sku" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPriceAmount" DECIMAL(12,2) NOT NULL,
    "itemCostAmount" DECIMAL(12,2),
    "itemCostEnteredAt" TIMESTAMP(3),
    "category" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fee" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" "FeeType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "source" "FeeSource" NOT NULL DEFAULT 'EBAY_API',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Fee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Postage" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "cost" DECIMAL(12,2),
    "source" "PostageSource" NOT NULL DEFAULT 'UNKNOWN',
    "carrier" TEXT,
    "trackingNumber" TEXT,
    "purchasedAt" TIMESTAMP(3),
    "matchedReceiptId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Postage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT,
    "refundDate" TIMESTAMP(3) NOT NULL,
    "source" "FeeSource" NOT NULL DEFAULT 'EBAY_API',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailReceipt" (
    "id" TEXT NOT NULL,
    "gmailMessageId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "subject" TEXT,
    "extractedCostAmount" DECIMAL(12,2),
    "extractedTrackingNumber" TEXT,
    "parseStatus" "ReceiptParseStatus" NOT NULL DEFAULT 'PENDING',
    "parseError" TEXT,
    "rawSnippet" TEXT,
    "matchedOrderId" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationCredential" (
    "id" TEXT NOT NULL,
    "provider" "IntegrationProvider" NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "accountLabel" TEXT,
    "scopes" TEXT,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "IntegrationCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncLog" (
    "id" TEXT NOT NULL,
    "integration" "SyncIntegration" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" "SyncStatus" NOT NULL DEFAULT 'RUNNING',
    "recordsProcessed" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,

    CONSTRAINT "SyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailySummary" (
    "id" TEXT NOT NULL,
    "summaryDate" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recipientEmail" TEXT NOT NULL,
    "statsSnapshot" JSONB NOT NULL,

    CONSTRAINT "DailySummary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "notificationEmail" TEXT NOT NULL,
    "financialTrackingStartDate" TIMESTAMP(3) NOT NULL DEFAULT '2026-12-01 00:00:00 +00:00',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Order_status_idx" ON "Order"("status");

-- CreateIndex
CREATE INDEX "Order_orderDate_idx" ON "Order"("orderDate");

-- CreateIndex
CREATE UNIQUE INDEX "Order_marketplace_marketplaceOrderId_key" ON "Order"("marketplace", "marketplaceOrderId");

-- CreateIndex
CREATE INDEX "LineItem_orderId_idx" ON "LineItem"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "LineItem_orderId_marketplaceLineItemId_key" ON "LineItem"("orderId", "marketplaceLineItemId");

-- CreateIndex
CREATE INDEX "Fee_orderId_idx" ON "Fee"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Postage_orderId_key" ON "Postage"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Postage_matchedReceiptId_key" ON "Postage"("matchedReceiptId");

-- CreateIndex
CREATE INDEX "Refund_orderId_idx" ON "Refund"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailReceipt_gmailMessageId_key" ON "EmailReceipt"("gmailMessageId");

-- CreateIndex
CREATE INDEX "EmailReceipt_parseStatus_idx" ON "EmailReceipt"("parseStatus");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationCredential_provider_key" ON "IntegrationCredential"("provider");

-- CreateIndex
CREATE INDEX "SyncLog_integration_startedAt_idx" ON "SyncLog"("integration", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DailySummary_summaryDate_key" ON "DailySummary"("summaryDate");

-- AddForeignKey
ALTER TABLE "LineItem" ADD CONSTRAINT "LineItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fee" ADD CONSTRAINT "Fee_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postage" ADD CONSTRAINT "Postage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postage" ADD CONSTRAINT "Postage_matchedReceiptId_fkey" FOREIGN KEY ("matchedReceiptId") REFERENCES "EmailReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailReceipt" ADD CONSTRAINT "EmailReceipt_matchedOrderId_fkey" FOREIGN KEY ("matchedOrderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
