import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/ebay/sync";
import { EBAY_MARKETPLACE_ID } from "@/lib/ebay/config";

// Temporary diagnostic route — pulls a real sample of this seller's /transaction
// data to confirm field shapes (transactionType values, fee/shipping-label
// fields) before rewriting the Finances sync logic. Session-authenticated
// (default-deny proxy middleware). Remove once that logic is confirmed.

export async function GET() {
  try {
    const accessToken = await getValidAccessToken();
    const today = new Date();
    const from = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const filter = `transactionDate:[${from}..${today.toISOString()}]`;
    const url = `https://apiz.ebay.com/sell/finances/v1/transaction?limit=20&filter=${encodeURIComponent(filter)}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "X-EBAY-C-MARKETPLACE-ID": EBAY_MARKETPLACE_ID,
      },
    });
    const body = await res.text();
    let parsed: unknown = body;
    try {
      parsed = JSON.parse(body);
    } catch {
      // leave as raw text
    }
    return NextResponse.json({ status: res.status, body: parsed });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
