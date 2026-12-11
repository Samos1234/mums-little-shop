import type { OrderGetPayload } from "@/generated/prisma/models";
import { toNumber } from "@/lib/money";
import { nowInMelbourne, toMelbourne } from "@/lib/time";

/** Everything a profit/dispatch calculation needs, loaded with its relations. */
export type OrderWithDetails = OrderGetPayload<{
  include: { lineItems: true; fees: true; postage: true; refunds: true };
}>;

export type ProfitBreakdown = {
  revenue: number;
  fees: number;
  refunds: number;
  itemCost: number | null;
  postageCost: number | null;
  /** null when itemCost or postageCost is unknown — never a fabricated number. */
  profit: number | null;
  pendingReasons: string[];
};

export function computeProfit(order: OrderWithDetails): ProfitBreakdown {
  const revenue = toNumber(order.itemSubtotalAmount) + toNumber(order.shippingChargedAmount);
  const fees = order.fees.reduce((sum, fee) => sum + toNumber(fee.amount), 0);
  const refunds = order.refunds.reduce((sum, refund) => sum + toNumber(refund.amount), 0);

  const pendingReasons: string[] = [];

  const allItemCostsKnown =
    order.lineItems.length > 0 && order.lineItems.every((item) => item.itemCostAmount !== null);
  const itemCost = allItemCostsKnown
    ? order.lineItems.reduce((sum, item) => sum + toNumber(item.itemCostAmount!), 0)
    : null;
  if (!allItemCostsKnown) pendingReasons.push("Item cost not entered yet");

  const postageCost = order.postage?.cost != null ? toNumber(order.postage.cost) : null;
  if (postageCost === null) pendingReasons.push("Postage cost not yet known");

  const profit =
    itemCost !== null && postageCost !== null
      ? revenue - fees - refunds - itemCost - postageCost
      : null;

  return { revenue, fees, refunds, itemCost, postageCost, profit, pendingReasons };
}

export type DispatchUrgency = "on_track" | "due_soon" | "overdue" | "not_applicable";

export function dispatchUrgency(order: OrderWithDetails): DispatchUrgency {
  if (order.status !== "AWAITING_SHIPMENT" || !order.dispatchByDate) {
    return "not_applicable";
  }
  const now = nowInMelbourne();
  const dispatchBy = toMelbourne(order.dispatchByDate);
  const hoursRemaining = dispatchBy.diff(now, "hours").hours;

  if (hoursRemaining < 0) return "overdue";
  if (hoursRemaining <= 24) return "due_soon";
  return "on_track";
}
