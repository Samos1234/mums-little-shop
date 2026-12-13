import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import {
  refreshAccessToken,
  fetchOrders,
  fetchShippingFulfillments,
  fetchTransactions,
  type EbayOrder,
  type EbayTransaction,
} from "./client";

function amountValue(amount?: string | { value: string } | null): number | null {
  if (amount == null) return null;
  const raw = typeof amount === "string" ? amount : amount.value;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function mapOrderStatus(ebayStatus: string): "AWAITING_SHIPMENT" | "SHIPPED" {
  return ebayStatus === "FULFILLED" ? "SHIPPED" : "AWAITING_SHIPMENT";
}

function earliestShipByDate(order: EbayOrder): Date | null {
  const dates = order.lineItems
    .map((li) => li.lineItemFulfillmentInstructions?.shipByDate)
    .filter((d): d is string => Boolean(d))
    .map((d) => new Date(d));
  if (dates.length === 0) return null;
  return new Date(Math.min(...dates.map((d) => d.getTime())));
}

async function getValidAccessToken(): Promise<string> {
  const credential = await prisma.integrationCredential.findUnique({ where: { provider: "EBAY" } });
  if (!credential) throw new Error("eBay is not connected yet");

  const refreshToken = decryptSecret(credential.encryptedRefreshToken);
  const tokens = await refreshAccessToken(refreshToken);

  await prisma.integrationCredential.update({
    where: { provider: "EBAY" },
    data: {
      lastUsedAt: new Date(),
      lastError: null,
      // eBay's refresh tokens don't normally rotate, but store it if one comes back.
      ...(tokens.refresh_token ? { encryptedRefreshToken: encryptSecret(tokens.refresh_token) } : {}),
    },
  });

  return tokens.access_token;
}

async function upsertOrder(accessToken: string, ebayOrder: EbayOrder) {
  const subtotal = amountValue(ebayOrder.pricingSummary?.priceSubtotal) ?? 0;
  const shipping = amountValue(ebayOrder.pricingSummary?.deliveryCost) ?? 0;
  const total = amountValue(ebayOrder.pricingSummary?.total) ?? subtotal + shipping;

  const order = await prisma.order.upsert({
    where: { marketplace_marketplaceOrderId: { marketplace: "EBAY", marketplaceOrderId: ebayOrder.orderId } },
    create: {
      marketplace: "EBAY",
      marketplaceOrderId: ebayOrder.orderId,
      buyerUsername: ebayOrder.buyer?.username,
      orderDate: new Date(ebayOrder.creationDate),
      status: mapOrderStatus(ebayOrder.orderFulfillmentStatus),
      dispatchByDate: earliestShipByDate(ebayOrder),
      itemSubtotalAmount: subtotal,
      shippingChargedAmount: shipping,
      totalAmount: total,
      rawPayload: ebayOrder as object,
    },
    update: {
      buyerUsername: ebayOrder.buyer?.username,
      status: mapOrderStatus(ebayOrder.orderFulfillmentStatus),
      dispatchByDate: earliestShipByDate(ebayOrder),
      itemSubtotalAmount: subtotal,
      shippingChargedAmount: shipping,
      totalAmount: total,
      rawPayload: ebayOrder as object,
    },
  });

  for (const li of ebayOrder.lineItems) {
    await prisma.lineItem.upsert({
      where: { orderId_marketplaceLineItemId: { orderId: order.id, marketplaceLineItemId: li.lineItemId } },
      create: {
        orderId: order.id,
        marketplaceLineItemId: li.lineItemId,
        title: li.title,
        sku: li.sku,
        quantity: li.quantity,
        unitPriceAmount: amountValue(li.lineItemCost) ?? 0,
        // itemCostAmount intentionally omitted — that's mum's manual entry, never set here.
      },
      update: {
        title: li.title,
        sku: li.sku,
        quantity: li.quantity,
        unitPriceAmount: amountValue(li.lineItemCost) ?? 0,
        // Never overwrite itemCostAmount/category — those are mum's data, not eBay's.
      },
    });

    for (const refund of li.refunds ?? []) {
      await prisma.refund.upsert({
        where: { id: `ebay-lineitem-${refund.refundId}` },
        create: {
          id: `ebay-lineitem-${refund.refundId}`,
          orderId: order.id,
          amount: amountValue(refund.amount) ?? 0,
          refundDate: new Date(refund.refundDate),
          source: "EBAY_API",
        },
        update: { amount: amountValue(refund.amount) ?? 0 },
      });
    }
  }

  for (const refund of ebayOrder.paymentSummary?.refunds ?? []) {
    await prisma.refund.upsert({
      where: { id: `ebay-order-${refund.refundId}` },
      create: {
        id: `ebay-order-${refund.refundId}`,
        orderId: order.id,
        amount: amountValue(refund.amount) ?? 0,
        refundDate: new Date(refund.refundDate),
        source: "EBAY_API",
      },
      update: { amount: amountValue(refund.amount) ?? 0 },
    });
  }

  if (order.status === "AWAITING_SHIPMENT" || !order.trackingNumber) {
    const fulfillments = await fetchShippingFulfillments(accessToken, ebayOrder.orderId);
    const first = fulfillments[0];
    if (first) {
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "SHIPPED",
          trackingNumber: first.shipmentTrackingNumber,
          carrier: first.shippingCarrierCode,
          dispatchedDate: first.shippedDate ? new Date(first.shippedDate) : undefined,
        },
      });
    }
  }

  return order.id;
}

function transactionOrderId(txn: EbayTransaction): string | null {
  if (txn.orderId) return txn.orderId;
  // NON_SALE_CHARGE (e.g. Promoted Listings ad fees) has no top-level orderId —
  // the order it relates to is only given via a reference entry instead.
  const ref = (txn.references ?? []).find((r) => r.referenceType === "ORDER_ID");
  return ref?.referenceId ?? null;
}

async function applyTransactions(accessToken: string, from: Date, to: Date) {
  const all: EbayTransaction[] = [];
  let offset = 0;
  const limit = 200;
  for (;;) {
    const { transactions, total } = await fetchTransactions(accessToken, {
      transactionDateFrom: from,
      transactionDateTo: to,
      limit,
      offset,
    });
    all.push(...transactions);
    offset += limit;
    if (offset >= total || transactions.length === 0) break;
  }

  // Batch-resolve every order these transactions could reference in one query, rather than
  // one lookup per transaction — this is what pushed the cron job over its time budget as
  // transaction volume grew.
  const orderIds = [...new Set(all.map(transactionOrderId).filter((id): id is string => id !== null))];
  const matchedOrders = orderIds.length
    ? await prisma.order.findMany({ where: { marketplace: "EBAY", marketplaceOrderId: { in: orderIds } } })
    : [];
  const orderByMarketplaceId = new Map(matchedOrders.map((o) => [o.marketplaceOrderId, o]));

  // Shipping-label and ad-fee charges can recur per order (a relabel, several days of a
  // promoted-listings run), so aggregate across the whole window before writing anything —
  // a per-transaction upsert would let a later row silently clobber an earlier one.
  const shippingLabelTotalByOrder = new Map<string, number>();
  const adFeeTotalByOrder = new Map<string, number>();

  for (const txn of all) {
    const orderId = transactionOrderId(txn);
    if (!orderId) continue; // not attributable to any order (e.g. a payout TRANSFER)

    const order = orderByMarketplaceId.get(orderId);
    if (!order) continue; // order sync will pick it up next run

    if (txn.transactionType === "SALE") {
      const marketplaceFees = amountValue(txn.totalFeeAmount);
      if (marketplaceFees !== null && marketplaceFees !== 0) {
        await prisma.fee.upsert({
          where: { id: `ebay-fee-${orderId}` },
          create: {
            id: `ebay-fee-${orderId}`,
            orderId: order.id,
            type: "FINAL_VALUE_FEE",
            amount: marketplaceFees,
            description: "eBay marketplace fees",
            source: "EBAY_API",
          },
          update: { amount: marketplaceFees },
        });
      }

      const donations = (txn.orderLineItems ?? []).flatMap((li) => li.donations ?? []);
      const donationTotal = donations.reduce((sum, d) => sum + (amountValue(d.amount) ?? 0), 0);
      if (donationTotal > 0) {
        await prisma.fee.upsert({
          where: { id: `ebay-donation-${orderId}` },
          create: {
            id: `ebay-donation-${orderId}`,
            orderId: order.id,
            type: "OTHER_FEE",
            amount: donationTotal,
            description: "Charity donation",
            source: "EBAY_API",
          },
          update: { amount: donationTotal },
        });
      }
    } else if (txn.transactionType === "SHIPPING_LABEL") {
      const cost = amountValue(txn.amount) ?? 0;
      shippingLabelTotalByOrder.set(orderId, (shippingLabelTotalByOrder.get(orderId) ?? 0) + cost);
    } else if (txn.transactionType === "NON_SALE_CHARGE") {
      // Promoted Listings and other non-sale charges attributed to a specific order.
      const cost = amountValue(txn.amount) ?? 0;
      adFeeTotalByOrder.set(orderId, (adFeeTotalByOrder.get(orderId) ?? 0) + cost);
    }
    // REFUND is already covered by the Fulfillment order's own refund data (see upsertOrder).
    // DISPUTE / CREDIT / TRANSFER are account-level, not order-level — intentionally skipped.
  }

  for (const [orderId, total] of shippingLabelTotalByOrder) {
    if (total <= 0) continue;
    const order = orderByMarketplaceId.get(orderId);
    if (!order) continue;
    // Absence of any SHIPPING_LABEL transaction means "not paid via an eBay label" — NOT
    // "postage cost is zero". Leave it UNKNOWN so the AusPost email-matching pipeline is
    // still responsible for those orders.
    await prisma.postage.upsert({
      where: { orderId: order.id },
      create: { orderId: order.id, cost: total, source: "EBAY_LABEL", purchasedAt: order.orderDate },
      update: { cost: total, source: "EBAY_LABEL" },
    });
  }

  for (const [orderId, total] of adFeeTotalByOrder) {
    if (total <= 0) continue;
    const order = orderByMarketplaceId.get(orderId);
    if (!order) continue;
    await prisma.fee.upsert({
      where: { id: `ebay-adfee-${orderId}` },
      create: {
        id: `ebay-adfee-${orderId}`,
        orderId: order.id,
        type: "AD_FEE",
        amount: total,
        description: "Promoted Listings fee",
        source: "EBAY_API",
      },
      update: { amount: total },
    });
  }
}

export async function runEbaySync(): Promise<{ ordersProcessed: number }> {
  const log = await prisma.syncLog.create({ data: { integration: "EBAY", status: "RUNNING" } });

  try {
    const accessToken = await getValidAccessToken();

    const lastSync = await prisma.syncLog.findFirst({
      where: { integration: "EBAY", status: "SUCCESS" },
      orderBy: { startedAt: "desc" },
    });
    const settings = await prisma.settings.findUnique({ where: { id: 1 } });
    const windowStart = lastSync
      ? new Date(lastSync.startedAt.getTime() - 24 * 60 * 60 * 1000) // 1 day overlap for late edits
      : settings?.financialTrackingStartDate ?? new Date("2026-12-01T00:00:00.000Z");
    const windowEnd = new Date();

    let processed = 0;
    let offset = 0;
    const limit = 200;
    for (;;) {
      const { orders, total } = await fetchOrders(accessToken, { creationDateFrom: windowStart, limit, offset });
      for (const ebayOrder of orders) {
        await upsertOrder(accessToken, ebayOrder);
        processed += 1;
      }
      offset += limit;
      if (offset >= total || orders.length === 0) break;
    }

    // Defensive clamp in case windowStart is ever far in the past (it never should be in practice,
    // since financial tracking starts 1 Dec 2026) — avoids an unbounded Finances API date range.
    const twelveMonthsAgo = new Date(windowEnd.getTime() - 364 * 24 * 60 * 60 * 1000);
    const transactionsFrom = windowStart > twelveMonthsAgo ? windowStart : twelveMonthsAgo;
    await applyTransactions(accessToken, transactionsFrom, windowEnd);

    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "SUCCESS", finishedAt: new Date(), recordsProcessed: processed },
    });

    return { ordersProcessed: processed };
  } catch (err) {
    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "FAILED", finishedAt: new Date(), errorMessage: String(err) },
    });
    await prisma.integrationCredential.update({
      where: { provider: "EBAY" },
      data: { lastError: String(err) },
    }).catch(() => undefined);
    throw err;
  }
}
