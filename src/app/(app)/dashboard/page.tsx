import Link from "next/link";
import { Card, StatTile } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { formatAUD } from "@/lib/money";
import { formatMelbourneDate } from "@/lib/time";
import {
  getDashboardStats,
  getNeedsAttentionOrders,
  type PeriodKey,
} from "@/lib/dashboardStats";
import { prisma } from "@/lib/prisma";
import { SyncNowButton } from "./SyncNowButton";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "month", label: "This month" },
  { key: "financial_year", label: "This financial year" },
  { key: "all_time", label: "Since tracking began" },
];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const params = await searchParams;
  const period: PeriodKey =
    params.period === "financial_year" || params.period === "all_time" ? params.period : "month";

  const [stats, needsAttention, ebayConnected] = await Promise.all([
    getDashboardStats(period),
    getNeedsAttentionOrders(),
    prisma.integrationCredential.findUnique({ where: { provider: "EBAY" } }),
  ]);

  if (!ebayConnected) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-card-border bg-card px-6 py-16 text-center">
        <h1 className="text-xl font-semibold text-foreground">Let&apos;s connect your eBay account</h1>
        <p className="max-w-md text-sm text-foreground-muted">
          Once eBay is connected, your sales, fees and profit will start showing up here
          automatically.
        </p>
        <Link href="/settings">
          <Button>Go to Settings</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
        <div className="flex items-center gap-3">
          <div className="flex gap-1 rounded-lg border border-card-border bg-card p-1">
            {PERIODS.map((p) => (
              <Link
                key={p.key}
                href={`/dashboard?period=${p.key}`}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  period === p.key
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                {p.label}
              </Link>
            ))}
          </div>
          <SyncNowButton />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Revenue" value={formatAUD(stats.revenue)} sub={stats.periodLabel} />
        <StatTile
          label="Profit"
          value={formatAUD(stats.profitKnown)}
          tone={stats.profitKnown >= 0 ? "success" : "danger"}
          sub={
            stats.ordersWithPendingProfit > 0
              ? `+${stats.ordersWithPendingProfit} order(s) pending cost/postage`
              : "All orders fully costed"
          }
        />
        <StatTile label="eBay fees" value={formatAUD(stats.fees)} />
        <StatTile label="Orders" value={stats.orderCount} />
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Needs your attention</h2>
          <Badge tone={needsAttention.length > 0 ? "warning" : "success"}>
            {needsAttention.length > 0 ? `${needsAttention.length} order(s)` : "All clear"}
          </Badge>
        </div>
        {needsAttention.length === 0 ? (
          <p className="text-sm text-foreground-muted">Nothing waiting on dispatch right now.</p>
        ) : (
          <ul className="divide-y divide-card-border">
            {needsAttention.map(({ order, urgency }) => (
              <li key={order.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {order.lineItems[0]?.title ?? order.marketplaceOrderId}
                    {order.lineItems.length > 1 ? ` + ${order.lineItems.length - 1} more` : ""}
                  </p>
                  <p className="text-xs text-foreground-muted">
                    Ordered {formatMelbourneDate(order.orderDate)} · {order.buyerUsername ?? "buyer"}
                  </p>
                </div>
                <Badge tone={urgency === "overdue" ? "danger" : "warning"}>
                  {urgency === "overdue" ? "Overdue" : "Due soon"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
