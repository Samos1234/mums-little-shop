import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { refreshAccessToken, fetchOrders, fetchShippingFulfillments, fetchOrderEarnings, type EbayOrder } from "./client";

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

export async function getValidAccessToken(): Promise<string> {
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

async function applyOrderEarnings(accessToken: string, from: Date, to: Date) {
  let offset = 0;
  const limit = 200;
  for (;;) {
    const { orders, total } = await fetchOrderEarnings(accessToken, {
      orderCreationDateFrom: from,
      orderCreationDateTo: to,
      limit,
      offset,
    });

    for (const earning of orders) {
      const order = await prisma.order.findUnique({
        where: { marketplace_marketplaceOrderId: { marketplace: "EBAY", marketplaceOrderId: earning.orderId } },
      });
      if (!order) continue; // order sync will pick it up next run

      const expenses = earning.orderEarningsSummary?.expenses;
      const marketplaceFees = amountValue(expenses?.marketplaceFees);
      const donations = amountValue(expenses?.donations);
      const shippingLabelCost = amountValue(expenses?.shippingLabels);

      if (marketplaceFees !== null && marketplaceFees !== 0) {
        await prisma.fee.upsert({
          where: { id: `ebay-fee-${earning.orderId}` },
          create: {
            id: `ebay-fee-${earning.orderId}`,
            orderId: order.id,
            type: "FINAL_VALUE_FEE",
            amount: marketplaceFees,
            description: "eBay marketplace fees",
            source: "EBAY_API",
          },
          update: { amount: marketplaceFees },
        });
      }

      if (donations !== null && donations !== 0) {
        await prisma.fee.upsert({
          where: { id: `ebay-donation-${earning.orderId}` },
          create: {
            id: `ebay-donation-${earning.orderId}`,
            orderId: order.id,
            type: "OTHER_FEE",
            amount: donations,
            description: "Charity donation",
            source: "EBAY_API",
          },
          update: { amount: donations },
        });
      }

      // A $0/absent shippingLabels figure means "not paid via an eBay label" — NOT "postage cost is
      // zero". Leave it UNKNOWN so the AusPost email-matching pipeline is still responsible for it.
      if (shippingLabelCost !== null && shippingLabelCost > 0) {
        await prisma.postage.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            cost: shippingLabelCost,
            source: "EBAY_LABEL",
            purchasedAt: new Date(earning.orderCreationDate),
          },
          update: { cost: shippingLabelCost, source: "EBAY_LABEL" },
        });
      }
    }

    offset += limit;
    if (offset >= total || orders.length === 0) break;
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

    // Finances API only covers the last 12 months per call — clamp accordingly.
    const twelveMonthsAgo = new Date(windowEnd.getTime() - 364 * 24 * 60 * 60 * 1000);
    const earningsFrom = windowStart > twelveMonthsAgo ? windowStart : twelveMonthsAgo;
    await applyOrderEarnings(accessToken, earningsFrom, windowEnd);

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
