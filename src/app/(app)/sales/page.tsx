import Link from "next/link";
import { Card } from "@/components/Card";
import { Badge, type BadgeTone } from "@/components/Badge";
import { formatAUD } from "@/lib/money";
import { formatMelbourneDate } from "@/lib/time";
import { computeProfit, type OrderWithDetails } from "@/lib/orderMetrics";
import { prisma } from "@/lib/prisma";
import { DeleteOrderButton } from "./DeleteOrderButton";

const PAGE_SIZE = 25;

const STATUS_TONE: Record<string, BadgeTone> = {
  AWAITING_SHIPMENT: "warning",
  SHIPPED: "default",
  DELIVERED: "success",
  CANCELLED: "danger",
  PARTIALLY_REFUNDED: "danger",
  REFUNDED: "danger",
};

const STATUS_LABEL: Record<string, string> = {
  AWAITING_SHIPMENT: "Awaiting shipment",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  PARTIALLY_REFUNDED: "Partially refunded",
  REFUNDED: "Refunded",
};

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1") || 1);

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { excludedAt: null },
      include: { lineItems: true, fees: true, postage: true, refunds: true },
      orderBy: { orderDate: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.order.count({ where: { excludedAt: null } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-foreground">Sales</h1>

      <Card className="overflow-hidden">
        {orders.length === 0 ? (
          <p className="p-6 text-sm text-foreground-muted">No sales yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-forest-50 text-left text-xs font-medium uppercase tracking-wide text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                  <th className="px-4 py-3 text-right">Profit</th>
                  <th className="w-8 px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {(orders as OrderWithDetails[]).map((order) => {
                  const breakdown = computeProfit(order);
                  const itemLabel =
                    (order.lineItems[0]?.title ?? order.marketplaceOrderId) +
                    (order.lineItems.length > 1 ? ` + ${order.lineItems.length - 1} more` : "");
                  return (
                    <tr key={order.id} className="hover:bg-forest-50">
                      <td className="px-4 py-3">
                        <Link href={`/sales/${order.id}`} className="font-medium text-foreground hover:text-primary">
                          {itemLabel}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-foreground-muted">
                        {formatMelbourneDate(order.orderDate)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[order.status] ?? "default"}>
                          {STATUS_LABEL[order.status] ?? order.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatAUD(breakdown.revenue)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {breakdown.profit !== null ? (
                          formatAUD(breakdown.profit)
                        ) : (
                          <span className="text-accent-amber">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DeleteOrderButton orderId={order.id} itemLabel={itemLabel} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-4 text-sm text-foreground-muted">
          {page > 1 ? (
            <Link href={`/sales?page=${page - 1}`} className="hover:text-primary">
              ← Previous
            </Link>
          ) : null}
          <span>
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={`/sales?page=${page + 1}`} className="hover:text-primary">
              Next →
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
