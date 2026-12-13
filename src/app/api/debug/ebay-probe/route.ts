import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/ebay/sync";
import { EBAY_MARKETPLACE_ID } from "@/lib/ebay/config";

// Temporary diagnostic route — compares both eBay-documented "Production" hosts
// for GET /order directly, to pin down the 404 "Resource not found" seen via
// apiz.ebay.com. Session-authenticated (default-deny proxy middleware).
// Remove once the eBay order-sync 404 is resolved.

async function probe(host: string) {
  const accessToken = await getValidAccessToken();
  const url = `${host}/sell/fulfillment/v1/order?limit=1`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-EBAY-C-MARKETPLACE-ID": EBAY_MARKETPLACE_ID,
    },
  });
  const body = await res.text();
  return { host, status: res.status, body: body.slice(0, 2000) };
}

async function probeNoMarketplaceHeader(host: string) {
  const accessToken = await getValidAccessToken();
  const url = `${host}/sell/fulfillment/v1/order?limit=1`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = await res.text();
  return { host, status: res.status, body: body.slice(0, 2000), note: "no marketplace header" };
}

export async function GET() {
  try {
    const results = await Promise.all([
      probe("https://apiz.ebay.com"),
      probe("https://api.ebay.com"),
      probeNoMarketplaceHeader("https://apiz.ebay.com"),
    ]);
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
