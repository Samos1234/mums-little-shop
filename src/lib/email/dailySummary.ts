import { Resend } from "resend";
import { prisma } from "@/lib/prisma";
import { getStatsForRange, getNeedsAttentionOrders, periodRange } from "@/lib/dashboardStats";
import { formatAUD } from "@/lib/money";
import { nowInMelbourne, melbourneCalendarDayKey } from "@/lib/time";

function renderEmailHtml(opts: {
  dateLabel: string;
  yesterdayOrders: number;
  yesterdayRevenue: string;
  yesterdayProfit: string;
  yesterdayPendingCount: number;
  monthProfit: string;
  needsAttentionCount: number;
  needsAttentionItems: string[];
}): string {
  const attentionSection =
    opts.needsAttentionCount > 0
      ? `<p style="color:#b4601f;font-weight:600;margin:0 0 8px;">${opts.needsAttentionCount} order(s) need dispatching</p>
         <ul style="margin:0 0 16px;padding-left:20px;color:#1f2a24;">
           ${opts.needsAttentionItems.map((item) => `<li>${item}</li>`).join("")}
         </ul>`
      : `<p style="color:#276b43;font-weight:600;margin:0 0 16px;">Nothing waiting on dispatch. 🎉</p>`;

  return `
  <div style="font-family:-apple-system,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;">
    <div style="background:#1d4d32;padding:20px 24px;border-radius:12px 12px 0 0;">
      <h1 style="color:#ffffff;font-size:18px;margin:0;">Mum's Little Shop</h1>
      <p style="color:#e3eee5;font-size:13px;margin:4px 0 0;">Daily summary — ${opts.dateLabel}</p>
    </div>
    <div style="background:#ffffff;padding:24px;border:1px solid #e3e9de;border-top:none;border-radius:0 0 12px 12px;">
      <h2 style="font-size:14px;color:#5b6b61;text-transform:uppercase;margin:0 0 12px;">Yesterday</h2>
      <table style="width:100%;margin-bottom:20px;">
        <tr>
          <td style="padding:4px 0;color:#1f2a24;">Orders</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;">${opts.yesterdayOrders}</td>
        </tr>
        <tr>
          <td style="padding:4px 0;color:#1f2a24;">Revenue</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;">${opts.yesterdayRevenue}</td>
        </tr>
        <tr>
          <td style="padding:4px 0;color:#1f2a24;">Profit (known)</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;">${opts.yesterdayProfit}</td>
        </tr>
      </table>
      ${
        opts.yesterdayPendingCount > 0
          ? `<p style="font-size:13px;color:#b4601f;margin:0 0 20px;">${opts.yesterdayPendingCount} order(s) still need an item cost or postage cost entered before profit is final.</p>`
          : ""
      }
      <h2 style="font-size:14px;color:#5b6b61;text-transform:uppercase;margin:0 0 12px;">This month so far</h2>
      <p style="margin:0 0 20px;font-size:20px;font-weight:700;color:#1d4d32;">${opts.monthProfit} profit</p>
      <h2 style="font-size:14px;color:#5b6b61;text-transform:uppercase;margin:0 0 12px;">Needs attention</h2>
      ${attentionSection}
      <p style="font-size:12px;color:#5b6b61;margin-top:24px;">— Mum's Little Shop</p>
    </div>
  </div>`;
}

export async function sendDailySummaryIfDue(): Promise<{ sent: boolean; reason?: string }> {
  const now = nowInMelbourne();
  const todayKey = melbourneCalendarDayKey(now);

  const alreadySent = await prisma.dailySummary.findUnique({ where: { summaryDate: todayKey } });
  if (alreadySent) return { sent: false, reason: "already sent today" };

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!settings?.notificationEmail) return { sent: false, reason: "no notification email configured" };

  const yesterdayStart = now.minus({ days: 1 }).startOf("day");
  const yesterdayEnd = now.minus({ days: 1 }).endOf("day");
  const yesterdayStats = await getStatsForRange(yesterdayStart.toJSDate(), yesterdayEnd.toJSDate(), "Yesterday");

  const { start: monthStart, end: monthEnd } = periodRange("month");
  const monthStats = await getStatsForRange(monthStart, monthEnd, "This month");

  const needsAttention = await getNeedsAttentionOrders();
  const needsAttentionItems = needsAttention.slice(0, 10).map(({ order }) => {
    const item = order.lineItems[0]?.title ?? order.marketplaceOrderId;
    return `${item}${order.lineItems.length > 1 ? ` + ${order.lineItems.length - 1} more` : ""}`;
  });

  const html = renderEmailHtml({
    dateLabel: now.toFormat("d LLLL yyyy"),
    yesterdayOrders: yesterdayStats.orderCount,
    yesterdayRevenue: formatAUD(yesterdayStats.revenue),
    yesterdayProfit: formatAUD(yesterdayStats.profitKnown),
    yesterdayPendingCount: yesterdayStats.ordersWithPendingProfit,
    monthProfit: formatAUD(monthStats.profitKnown),
    needsAttentionCount: needsAttention.length,
    needsAttentionItems,
  });

  const resendApiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!resendApiKey || !from) return { sent: false, reason: "email sending not configured" };

  const resend = new Resend(resendApiKey);
  await resend.emails.send({
    from,
    to: settings.notificationEmail,
    subject: `Mum's Little Shop — ${now.toFormat("d LLL")} summary`,
    html,
  });

  await prisma.dailySummary.create({
    data: {
      summaryDate: todayKey,
      recipientEmail: settings.notificationEmail,
      statsSnapshot: { yesterdayStats, monthStats, needsAttentionCount: needsAttention.length },
    },
  });

  return { sent: true };
}
