import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runEbaySync } from "@/lib/ebay/sync";
import { runGmailSync } from "@/lib/gmail/sync";

// Session-authenticated (via middleware) manual refresh, for the dashboard's
// "Sync now" button — the daily cron job is the guaranteed background sync,
// this is just for when mum wants fresher data while she's actively looking.
export async function POST() {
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

  return NextResponse.json({ ok: true, results });
}
