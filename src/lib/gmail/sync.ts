import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { listReceiptMessageIds, fetchReceiptMessage } from "./client";
import { parseAusPostReceipt } from "./parseReceipt";

export async function runGmailSync(): Promise<{ processed: number; matched: number }> {
  const log = await prisma.syncLog.create({ data: { integration: "GMAIL", status: "RUNNING" } });

  try {
    const credential = await prisma.integrationCredential.findUnique({ where: { provider: "GMAIL" } });
    if (!credential) throw new Error("Gmail is not connected yet");
    const refreshToken = decryptSecret(credential.encryptedRefreshToken);

    const labelName = process.env.GMAIL_RECEIPT_LABEL ?? "AusPost Receipts";
    const messageIds = await listReceiptMessageIds(refreshToken, labelName);

    const already = await prisma.emailReceipt.findMany({
      where: { gmailMessageId: { in: messageIds } },
      select: { gmailMessageId: true },
    });
    const alreadySeen = new Set(already.map((r) => r.gmailMessageId));
    const newIds = messageIds.filter((id) => !alreadySeen.has(id));

    let processed = 0;
    let matched = 0;

    for (const messageId of newIds) {
      const message = await fetchReceiptMessage(refreshToken, messageId);
      const parsed = parseAusPostReceipt(message.bodyText);

      let matchedOrderId: string | null = null;
      if (parsed.trackingNumber) {
        const order = await prisma.order.findFirst({
          where: { trackingNumber: parsed.trackingNumber },
        });
        if (order) matchedOrderId = order.id;
      }

      const parseStatus =
        parsed.cost !== null && matchedOrderId ? "MATCHED" : parsed.cost !== null || parsed.trackingNumber ? "UNMATCHED" : "FAILED";

      const receipt = await prisma.emailReceipt.create({
        data: {
          gmailMessageId: messageId,
          receivedAt: new Date(Number(message.internalDate)),
          subject: message.subject.slice(0, 300),
          extractedCostAmount: parsed.cost,
          extractedTrackingNumber: parsed.trackingNumber,
          parseStatus,
          parseError: parsed.failureReason,
          rawSnippet: message.bodyText.slice(0, 300),
          matchedOrderId,
          processedAt: new Date(),
        },
      });

      if (parseStatus === "MATCHED" && matchedOrderId && parsed.cost !== null) {
        await prisma.postage.upsert({
          where: { orderId: matchedOrderId },
          create: {
            orderId: matchedOrderId,
            cost: parsed.cost,
            source: "AUSPOST_EMAIL",
            trackingNumber: parsed.trackingNumber,
            purchasedAt: receipt.receivedAt,
            matchedReceiptId: receipt.id,
          },
          // Only overwrite a Postage row that doesn't already have a known cost from
          // elsewhere (e.g. an eBay label) — AusPost email and eBay label are mutually exclusive
          // per order in practice, but this guards against ever silently clobbering a good value.
          update: {},
        });
        matched += 1;
      }

      processed += 1;
    }

    // Retry-match previously-unmatched receipts: an AusPost email can arrive (and get parsed)
    // before its order exists yet, or before eBay sync was fixed — those stay UNMATCHED forever
    // unless we periodically re-check them against whatever orders exist now. Batched (one query
    // for all candidate orders) rather than one lookup per receipt, to stay within the cron
    // function's time budget as the backlog grows.
    const stillUnmatched = await prisma.emailReceipt.findMany({
      where: { parseStatus: "UNMATCHED", matchedOrderId: null, extractedTrackingNumber: { not: null } },
    });
    if (stillUnmatched.length > 0) {
      const trackingNumbers = stillUnmatched
        .map((r) => r.extractedTrackingNumber)
        .filter((t): t is string => t !== null);
      const candidateOrders = await prisma.order.findMany({
        where: { trackingNumber: { in: trackingNumbers } },
      });
      const orderByTracking = new Map(candidateOrders.map((o) => [o.trackingNumber, o]));

      for (const receipt of stillUnmatched) {
        const order = receipt.extractedTrackingNumber ? orderByTracking.get(receipt.extractedTrackingNumber) : undefined;
        if (!order || receipt.extractedCostAmount === null) continue;

        await prisma.emailReceipt.update({
          where: { id: receipt.id },
          data: { matchedOrderId: order.id, parseStatus: "MATCHED" },
        });
        await prisma.postage.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            cost: receipt.extractedCostAmount,
            source: "AUSPOST_EMAIL",
            trackingNumber: receipt.extractedTrackingNumber,
            purchasedAt: receipt.receivedAt,
            matchedReceiptId: receipt.id,
          },
          update: {},
        });
        matched += 1;
      }
    }

    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "SUCCESS", finishedAt: new Date(), recordsProcessed: processed },
    });
    await prisma.integrationCredential.update({
      where: { provider: "GMAIL" },
      data: { lastUsedAt: new Date(), lastError: null },
    });

    return { processed, matched };
  } catch (err) {
    await prisma.syncLog.update({
      where: { id: log.id },
      data: { status: "FAILED", finishedAt: new Date(), errorMessage: String(err) },
    });
    await prisma.integrationCredential
      .update({ where: { provider: "GMAIL" }, data: { lastError: String(err) } })
      .catch(() => undefined);
    throw err;
  }
}
