import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/ebay/sync";
import { EBAY_MARKETPLACE_ID } from "@/lib/ebay/config";

// Temporary diagnostic route — compares both eBay-documented "Production" hosts
// for the Fulfillment and Finances APIs directly, to pin down which actually
// works for this seller account. Session-authenticated (default-deny proxy
// middleware). Remove once the eBay order-sync 404 is resolved.

async function probe(path: string, host: string) {
  const accessToken = await getValidAccessToken();
  const res = await fetch(`${host}${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-EBAY-C-MARKETPLACE-ID": EBAY_MARKETPLACE_ID,
    },
  });
  const body = await res.text();
  return { host, path, status: res.status, body: body.slice(0, 500) };
}

export async function GET() {
  try {
    const today = new Date();
    const from = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const filter = `orderCreationDate:[${from}..${today.toISOString()}]`;
    const results = await Promise.all([
      probe("/sell/fulfillment/v1/order?limit=1", "https://apiz.ebay.com"),
      probe("/sell/fulfillment/v1/order?limit=1", "https://api.ebay.com"),
      probe(`/sell/finances/v1/order_earnings?limit=1&filter=${encodeURIComponent(filter)}`, "https://apiz.ebay.com"),
      probe(`/sell/finances/v1/order_earnings?limit=1&filter=${encodeURIComponent(filter)}`, "https://api.ebay.com"),
    ]);
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
