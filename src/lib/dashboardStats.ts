import { DateTime } from "luxon";
import { prisma } from "@/lib/prisma";
import { computeProfit, dispatchUrgency, type OrderWithDetails } from "@/lib/orderMetrics";
import { financialYearStart, nowInMelbourne } from "@/lib/time";

const ORDER_INCLUDE = {
  lineItems: true,
  fees: true,
  postage: true,
  refunds: true,
} as const;

export type PeriodKey = "month" | "financial_year" | "all_time";

export function periodRange(period: PeriodKey): { start: Date; end: Date; label: string } {
  const now = nowInMelbourne();
  if (period === "month") {
    return {
      start: now.startOf("month").toJSDate(),
      end: now.endOf("month").toJSDate(),
      label: now.toFormat("LLLL yyyy"),
    };
  }
  if (period === "financial_year") {
    const start = financialYearStart(now);
    return {
      start: start.toJSDate(),
      end: start.plus({ years: 1 }).toJSDate(),
      label: `FY${start.plus({ years: 1 }).year.toString().slice(-2)} (1 Jul ${start.year} – 30 Jun ${start.year + 1})`,
    };
  }
  // all_time: from when financial tracking begins.
  const start = DateTime.fromISO("2026-12-01T00:00:00", { zone: "Australia/Melbourne" });
  return { start: start.toJSDate(), end: now.toJSDate(), label: "Since tracking began" };
}

export type DashboardStats = {
  periodLabel: string;
  orderCount: number;
  revenue: number;
  fees: number;
  refunds: number;
  profitKnown: number;
  ordersWithPendingProfit: number;
};

export async function getDashboardStats(period: PeriodKey): Promise<DashboardStats> {
  const { start, end, label } = periodRange(period);
  return getStatsForRange(start, end, label);
}

export async function getStatsForRange(start: Date, end: Date, label: string): Promise<DashboardStats> {
  const orders = await prisma.order.findMany({
    where: { orderDate: { gte: start, lte: end }, excludedAt: null },
    include: ORDER_INCLUDE,
  });

  let revenue = 0;
  let fees = 0;
  let refunds = 0;
  let profitKnown = 0;
  let ordersWithPendingProfit = 0;

  for (const order of orders) {
    const breakdown = computeProfit(order as OrderWithDetails);
    revenue += breakdown.revenue;
    fees += breakdown.fees;
    refunds += breakdown.refunds;
    if (breakdown.profit !== null) {
      profitKnown += breakdown.profit;
    } else {
      ordersWithPendingProfit += 1;
    }
  }

  return {
    periodLabel: label,
    orderCount: orders.length,
    revenue,
    fees,
    refunds,
    profitKnown,
    ordersWithPendingProfit,
  };
}

export type NeedsAttentionOrder = {
  order: OrderWithDetails;
  urgency: ReturnType<typeof dispatchUrgency>;
};

/** Orders that need mum's attention right now: overdue/due-soon dispatch, or missing item cost on older orders. */
export async function getNeedsAttentionOrders(): Promise<NeedsAttentionOrder[]> {
  const orders = await prisma.order.findMany({
    where: { status: "AWAITING_SHIPMENT", excludedAt: null },
    include: ORDER_INCLUDE,
    orderBy: { dispatchByDate: "asc" },
    take: 25,
  });

  return (orders as OrderWithDetails[])
    .map((order) => ({ order, urgency: dispatchUrgency(order) }))
    .filter((o) => o.urgency === "overdue" || o.urgency === "due_soon");
}
