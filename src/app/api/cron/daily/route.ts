import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { runEbaySync } from "@/lib/ebay/sync";
import { runGmailSync } from "@/lib/gmail/sync";
import { sendDailySummaryIfDue } from "@/lib/email/dailySummary";
import { prisma } from "@/lib/prisma";

export const maxDuration = 60;

// A single daily cron job, in order: sync eBay orders/fees, sync AusPost receipt
// emails, then send the summary — so the email reflects the freshest data.
// Combined into one job because Vercel's Hobby (free) plan only allows cron jobs
// to run once per day; this app doesn't need more than that given it (and
// mum, from the dashboard's "Sync now" button) can also sync on demand.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const results: Record<string, unknown> = {};

  if (await prisma.integrationCredential.findUnique({ where: { provider: "EBAY" } })) {
    try {
      results.ebay = await runEbaySync();
    } catch (err) {
      results.ebay = { error: String(err) };
    }
  }

  if (await prisma.integrationCredential.findUnique({ where: { provider: "GMAIL" } })) {
    try {
      results.gmail = await runGmailSync();
    } catch (err) {
      results.gmail = { error: String(err) };
    }
  }

  try {
    results.dailySummary = await sendDailySummaryIfDue();
  } catch (err) {
    results.dailySummary = { error: String(err) };
  }

  return NextResponse.json({ ok: true, results });
}
