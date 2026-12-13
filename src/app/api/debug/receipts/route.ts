import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Temporary diagnostic route — the AusPost receipt parser (src/lib/gmail/parseReceipt.ts)
// was written without any real sample receipts to test against. This surfaces how real
// emails actually parsed, so the regex patterns can be corrected against real data.
// Session-authenticated (default-deny proxy middleware). Remove once parser is confirmed.

export async function GET() {
  const receipts = await prisma.emailReceipt.findMany({
    orderBy: { receivedAt: "desc" },
    take: 100,
  });
  const summary = {
    total: receipts.length,
    matched: receipts.filter((r) => r.parseStatus === "MATCHED").length,
    unmatched: receipts.filter((r) => r.parseStatus === "UNMATCHED").length,
    failed: receipts.filter((r) => r.parseStatus === "FAILED").length,
  };
  return NextResponse.json({
    summary,
    samples: receipts.map((r) => ({
      subject: r.subject,
      parseStatus: r.parseStatus,
      extractedCostAmount: r.extractedCostAmount,
      extractedTrackingNumber: r.extractedTrackingNumber,
      parseError: r.parseError,
      rawSnippet: r.rawSnippet,
    })),
  });
}
