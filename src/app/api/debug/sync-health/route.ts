import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { prisma } from "@/lib/prisma";

// Temporary, read-only: diagnose why no new orders have appeared recently.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const [recentOrders, recentSyncLogs, ebayCredential] = await Promise.all([
    prisma.order.findMany({
      orderBy: { orderDate: "desc" },
      take: 10,
      select: { marketplaceOrderId: true, orderDate: true, createdAt: true, status: true },
    }),
    prisma.syncLog.findMany({
      orderBy: { startedAt: "desc" },
      take: 10,
    }),
    prisma.integrationCredential.findUnique({ where: { provider: "EBAY" } }),
  ]);

  return NextResponse.json({
    recentOrders,
    recentSyncLogs,
    ebayCredential: ebayCredential
      ? {
          connectedAt: ebayCredential.connectedAt,
          lastUsedAt: ebayCredential.lastUsedAt,
          lastError: ebayCredential.lastError,
        }
      : null,
  });
}
