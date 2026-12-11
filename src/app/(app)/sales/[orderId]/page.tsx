import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { formatAUD } from "@/lib/money";
import { formatMelbourneDate, formatMelbourneDateTime } from "@/lib/time";
import { computeProfit, type OrderWithDetails } from "@/lib/orderMetrics";
import { prisma } from "@/lib/prisma";
import { ItemCostField } from "./ItemCostField";
import { PostageCostField } from "./PostageCostField";

const POSTAGE_SOURCE_LABEL: Record<string, string> = {
  EBAY_LABEL: "eBay label (automatic)",
  AUSPOST_EMAIL: "Australia Post receipt (automatic)",
  MANUAL: "Entered manually",
  UNKNOWN: "Not yet known",
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { lineItems: true, fees: true, postage: true, refunds: true },
  });

  if (!order) notFound();

  const breakdown = computeProfit(order as OrderWithDetails);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          Order {order.marketplaceOrderId}
        </h1>
        <p className="text-sm text-foreground-muted">
          {formatMelbourneDate(order.orderDate)} · {order.buyerUsername ?? "Unknown buyer"}
        </p>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold text-foreground">Items</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs font-medium uppercase tracking-wide text-foreground-muted">
            <tr>
              <th className="py-2">Item</th>
              <th className="w-28 py-2 pl-6 text-right">Sold for</th>
              <th className="w-40 py-2 pl-6 text-right">Cost to acquire</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-card-border">
            {order.lineItems.map((item) => (
              <tr key={item.id}>
                <td className="py-2">
                  {item.title}
                  {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                </td>
                <td className="py-2 pl-6 text-right tabular-nums">{formatAUD(item.unitPriceAmount)}</td>
                <td className="py-2 pl-6 text-right">
                  <ItemCostField
                    lineItemId={item.id}
                    initialCost={item.itemCostAmount !== null ? Number(item.itemCostAmount) : null}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-foreground">Dispatch</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Status" value={order.status.replace(/_/g, " ")} />
            <Row label="Dispatch by" value={order.dispatchByDate ? formatMelbourneDate(order.dispatchByDate) : "—"} />
            <Row label="Dispatched" value={order.dispatchedDate ? formatMelbourneDate(order.dispatchedDate) : "Not yet"} />
            <Row label="Tracking" value={order.trackingNumber ?? "—"} />
            <Row label="Carrier" value={order.carrier ?? "—"} />
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-foreground">Postage cost</h2>
          {order.postage?.cost != null ? (
            <>
              <p className="text-2xl font-semibold tabular-nums text-foreground">
                {formatAUD(order.postage.cost)}
              </p>
              <Badge tone="success">{POSTAGE_SOURCE_LABEL[order.postage.source]}</Badge>
            </>
          ) : (
            <>
              <p className="text-2xl font-semibold text-accent-amber">Pending</p>
              <Badge tone="warning">{POSTAGE_SOURCE_LABEL[order.postage?.source ?? "UNKNOWN"]}</Badge>
              <div className="mt-2">
                <PostageCostField orderId={order.id} />
              </div>
            </>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold text-foreground">Profit breakdown</h2>
        <dl className="space-y-2 text-sm">
          <Row label="Revenue (sale + postage charged)" value={formatAUD(breakdown.revenue)} />
          <Row label="eBay fees" value={`− ${formatAUD(breakdown.fees)}`} />
          <Row
            label="Item cost"
            value={breakdown.itemCost !== null ? `− ${formatAUD(breakdown.itemCost)}` : "Pending"}
          />
          <Row
            label="Postage cost"
            value={breakdown.postageCost !== null ? `− ${formatAUD(breakdown.postageCost)}` : "Pending"}
          />
          {breakdown.refunds > 0 ? (
            <Row label="Refunds" value={`− ${formatAUD(breakdown.refunds)}`} />
          ) : null}
          <div className="border-t border-card-border pt-2">
            <Row
              label="Profit"
              value={breakdown.profit !== null ? formatAUD(breakdown.profit) : "Pending"}
              bold
            />
          </div>
        </dl>
        {breakdown.pendingReasons.length > 0 ? (
          <p className="mt-3 text-xs text-accent-amber">
            Waiting on: {breakdown.pendingReasons.join(", ")}
          </p>
        ) : null}
      </Card>

      {order.fees.length > 0 ? (
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-foreground">Fees</h2>
          <dl className="space-y-2 text-sm">
            {order.fees.map((fee) => (
              <Row
                key={fee.id}
                label={fee.description ?? fee.type.replace(/_/g, " ")}
                value={formatAUD(fee.amount)}
              />
            ))}
          </dl>
        </Card>
      ) : null}

      {order.refunds.length > 0 ? (
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-foreground">Refunds</h2>
          <dl className="space-y-2 text-sm">
            {order.refunds.map((refund) => (
              <Row
                key={refund.id}
                label={`${formatMelbourneDateTime(refund.refundDate)}${refund.reason ? ` — ${refund.reason}` : ""}`}
                value={formatAUD(refund.amount)}
              />
            ))}
          </dl>
        </Card>
      ) : null}
    </div>
  );
}

function Row({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-foreground-muted">{label}</dt>
      <dd className={`tabular-nums ${bold ? "text-base font-semibold text-foreground" : "text-foreground"}`}>
        {value}
      </dd>
    </div>
  );
}
