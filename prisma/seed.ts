// Local development/demo data only — never run against a real deployment.
// Gives the dashboard, sales list and order detail pages realistic data to render
// while building, without needing eBay/Gmail connected yet.
import { prisma } from "../src/lib/prisma";

const BUYERS = ["kylie_m82", "shopaholic_sue", "tradey_tim", "vintage_fan", "thrift_queen"];

function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

async function main() {
  await prisma.settings.upsert({
    where: { id: 1 },
    create: { id: 1, notificationEmail: "demo@example.com" },
    update: {},
  });

  // Dummy credential so the dashboard renders its normal (not "connect eBay") state locally.
  await prisma.integrationCredential.upsert({
    where: { provider: "EBAY" },
    create: { provider: "EBAY", encryptedRefreshToken: "demo-not-a-real-token" },
    update: {},
  });

  const orders = [
    {
      marketplaceOrderId: "DEMO-1001",
      daysAgoOrdered: 1,
      status: "AWAITING_SHIPMENT" as const,
      dispatchByDaysFromNow: -1, // overdue
      items: [{ title: "Vintage floral blouse, size 12", unitPrice: 28, cost: 6 }],
      shipping: 9.5,
      postage: null,
    },
    {
      marketplaceOrderId: "DEMO-1002",
      daysAgoOrdered: 2,
      status: "AWAITING_SHIPMENT" as const,
      dispatchByDaysFromNow: 0.3, // due soon
      items: [{ title: "1000pc jigsaw puzzle — Country Cottage", unitPrice: 15, cost: 3 }],
      shipping: 11,
      postage: { cost: 9.8, source: "EBAY_LABEL" as const },
    },
    {
      marketplaceOrderId: "DEMO-1003",
      daysAgoOrdered: 5,
      status: "SHIPPED" as const,
      dispatchByDaysFromNow: null,
      items: [{ title: "Leather handbag, tan", unitPrice: 45, cost: null }],
      shipping: 12,
      postage: { cost: 11.5, source: "AUSPOST_EMAIL" as const },
      trackingNumber: "AP123456789AU",
    },
    {
      marketplaceOrderId: "DEMO-1004",
      daysAgoOrdered: 10,
      status: "DELIVERED" as const,
      dispatchByDaysFromNow: null,
      items: [
        { title: "Kids puzzle bundle (3 puzzles)", unitPrice: 20, cost: 5 },
      ],
      shipping: 10,
      postage: { cost: 8.2, source: "EBAY_LABEL" as const },
      refund: { amount: 5, reason: "Partial refund — missing piece" },
    },
    {
      marketplaceOrderId: "DEMO-1005",
      daysAgoOrdered: 15,
      status: "DELIVERED" as const,
      dispatchByDaysFromNow: null,
      items: [{ title: "Men's wool jumper, size L", unitPrice: 35, cost: 8 }],
      shipping: 10.5,
      postage: { cost: 9.1, source: "MANUAL" as const },
    },
  ];

  for (let i = 0; i < orders.length; i++) {
    const o = orders[i];
    const itemSubtotal = o.items.reduce((sum, it) => sum + it.unitPrice, 0);

    const order = await prisma.order.upsert({
      where: { marketplace_marketplaceOrderId: { marketplace: "EBAY", marketplaceOrderId: o.marketplaceOrderId } },
      create: {
        marketplace: "EBAY",
        marketplaceOrderId: o.marketplaceOrderId,
        buyerUsername: BUYERS[i % BUYERS.length],
        orderDate: daysAgo(o.daysAgoOrdered),
        status: o.status,
        dispatchByDate: o.dispatchByDaysFromNow !== null ? daysAgo(-o.dispatchByDaysFromNow) : null,
        dispatchedDate: o.status !== "AWAITING_SHIPMENT" ? daysAgo(o.daysAgoOrdered - 1) : null,
        trackingNumber: "trackingNumber" in o ? o.trackingNumber : undefined,
        itemSubtotalAmount: itemSubtotal,
        shippingChargedAmount: o.shipping,
        totalAmount: itemSubtotal + o.shipping,
      },
      update: {},
    });

    for (const [idx, item] of o.items.entries()) {
      await prisma.lineItem.upsert({
        where: { orderId_marketplaceLineItemId: { orderId: order.id, marketplaceLineItemId: `${o.marketplaceOrderId}-${idx}` } },
        create: {
          orderId: order.id,
          marketplaceLineItemId: `${o.marketplaceOrderId}-${idx}`,
          title: item.title,
          quantity: 1,
          unitPriceAmount: item.unitPrice,
          itemCostAmount: item.cost ?? undefined,
          itemCostEnteredAt: item.cost !== null ? new Date() : undefined,
        },
        update: {},
      });
    }

    await prisma.fee.upsert({
      where: { id: `demo-fee-${o.marketplaceOrderId}` },
      create: {
        id: `demo-fee-${o.marketplaceOrderId}`,
        orderId: order.id,
        type: "FINAL_VALUE_FEE",
        amount: Math.round(itemSubtotal * 0.1279 * 100) / 100,
        description: "eBay marketplace fees",
      },
      update: {},
    });

    if (o.postage) {
      await prisma.postage.upsert({
        where: { orderId: order.id },
        create: { orderId: order.id, cost: o.postage.cost, source: o.postage.source },
        update: {},
      });
    }

    if ("refund" in o && o.refund) {
      await prisma.refund.upsert({
        where: { id: `demo-refund-${o.marketplaceOrderId}` },
        create: {
          id: `demo-refund-${o.marketplaceOrderId}`,
          orderId: order.id,
          amount: o.refund.amount,
          reason: o.refund.reason,
          refundDate: daysAgo(o.daysAgoOrdered - 2),
        },
        update: {},
      });
    }
  }

  console.log(`Seeded ${orders.length} demo orders.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
