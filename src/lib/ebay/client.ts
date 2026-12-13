import { EBAY_FINANCES_BASE, EBAY_FULFILLMENT_BASE, EBAY_MARKETPLACE_ID, EBAY_OAUTH } from "./config";

function basicAuthHeader(): string {
  const id = process.env.EBAY_CLIENT_ID;
  const secret = process.env.EBAY_CLIENT_SECRET;
  if (!id || !secret) throw new Error("EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not set");
  return "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
}

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
};

/** Exchanges an OAuth authorization code (from the consent redirect) for tokens. */
export async function exchangeCodeForTokens(code: string): Promise<TokenResponse> {
  const res = await fetch(EBAY_OAUTH.tokenUrl, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.EBAY_REDIRECT_URI ?? "",
    }),
  });
  if (!res.ok) {
    throw new Error(`eBay token exchange failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

/** Mints a fresh access token from the stored long-lived refresh token. */
export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const res = await fetch(EBAY_OAUTH.tokenUrl, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });
  if (!res.ok) {
    throw new Error(`eBay token refresh failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function authedGet(baseUrl: string, path: string, accessToken: string, params?: Record<string, string>) {
  const url = new URL(baseUrl + path);
  if (params) {
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  }
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-EBAY-C-MARKETPLACE-ID": EBAY_MARKETPLACE_ID,
    },
  });
  if (!res.ok) {
    throw new Error(`eBay API error ${res.status} for ${path}: ${await res.text()}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// --- Sell Fulfillment API --------------------------------------------------

export type EbayOrder = {
  orderId: string;
  creationDate: string;
  lastModifiedDate: string;
  orderFulfillmentStatus: string;
  buyer?: { username?: string };
  pricingSummary?: { priceSubtotal?: { value: string; currency: string }; deliveryCost?: { value: string } ; total?: { value: string } };
  lineItems: Array<{
    lineItemId: string;
    sku?: string;
    title: string;
    quantity: number;
    lineItemCost?: { value: string };
    lineItemFulfillmentInstructions?: { shipByDate?: string };
    refunds?: Array<{ amount: { value: string }; refundDate: string; refundId: string }>;
  }>;
  paymentSummary?: { refunds?: Array<{ amount: { value: string }; refundDate: string; refundId: string }> };
  fulfillmentHrefs?: string[];
};

export async function fetchOrders(
  accessToken: string,
  opts: { creationDateFrom?: Date; limit?: number; offset?: number },
): Promise<{ orders: EbayOrder[]; total: number }> {
  const params: Record<string, string> = {
    limit: String(opts.limit ?? 200),
    offset: String(opts.offset ?? 0),
  };
  if (opts.creationDateFrom) {
    params.filter = `creationdate:[${opts.creationDateFrom.toISOString()}..]`;
  }
  const data = await authedGet(EBAY_FULFILLMENT_BASE, "/order", accessToken, params);
  return { orders: data.orders ?? [], total: data.total ?? 0 };
}

export type EbayShippingFulfillment = {
  fulfillmentId: string;
  shipmentTrackingNumber?: string;
  shippingCarrierCode?: string;
  shippedDate?: string;
};

export async function fetchShippingFulfillments(
  accessToken: string,
  orderId: string,
): Promise<EbayShippingFulfillment[]> {
  const data = await authedGet(EBAY_FULFILLMENT_BASE, `/order/${orderId}/shipping_fulfillment`, accessToken);
  return data?.fulfillments ?? [];
}

// --- Sell Finances API -------------------------------------------------------
// No sandbox server exists for this API — see config.ts.
// Uses GET /transaction (plain "sell.finances" scope, no region gate) rather than
// GET /order_earnings (restricted to US/HK/CN sellers) — see config.ts.

export type EbayTransaction = {
  transactionId: string;
  transactionType: string;
  orderId?: string;
  amount?: { value: string; currency: string };
  totalFeeAmount?: { value: string };
  feeType?: string;
  transactionMemo?: string;
  // NON_SALE_CHARGE transactions (e.g. Promoted Listings ad fees) have no top-level orderId —
  // the order they relate to is only given via a reference entry instead.
  references?: Array<{ referenceId: string; referenceType: string }>;
  orderLineItems?: Array<{
    marketplaceFees?: Array<{ feeType: string; amount: { value: string } }>;
    donations?: Array<{ amount: { value: string } }>;
  }>;
};

export async function fetchTransactions(
  accessToken: string,
  opts: { transactionDateFrom?: Date; transactionDateTo?: Date; limit?: number; offset?: number },
): Promise<{ transactions: EbayTransaction[]; total: number }> {
  const params: Record<string, string> = {
    limit: String(opts.limit ?? 200),
    offset: String(opts.offset ?? 0),
  };
  if (opts.transactionDateFrom) {
    const to = opts.transactionDateTo?.toISOString() ?? new Date().toISOString();
    params.filter = `transactionDate:[${opts.transactionDateFrom.toISOString()}..${to}]`;
  }
  const data = await authedGet(EBAY_FINANCES_BASE, "/transaction", accessToken, params);
  return { transactions: data?.transactions ?? [], total: data?.total ?? 0 };
}
