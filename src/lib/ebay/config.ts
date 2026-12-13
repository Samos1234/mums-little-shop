// Endpoint/scope reference, confirmed against eBay's published OpenAPI specs:
// - Finances v1.19.0: https://developer.ebay.com/api-docs/master/sell/finances/openapi/3/sell_finances_v1_oas3.yaml
// - Fulfillment v1.20.7: https://developer.ebay.com/api-docs/master/sell/fulfillment/openapi/3/sell_fulfillment_v1_oas3.yaml
//
// IMPORTANT: the Finances API spec lists ONLY production servers (apiz.ebay.com /
// api.ebay.com) — there is no sandbox variant. So fee/earnings/eBay-label-postage
// sync can only be exercised against mum's real seller account, not eBay's sandbox.
// Order/fulfillment sync (this file's ORDERS base) does support sandbox.

const isSandbox = process.env.EBAY_ENVIRONMENT !== "PRODUCTION";

export const EBAY_OAUTH = {
  authorizeUrl: isSandbox
    ? "https://auth.sandbox.ebay.com/oauth2/authorize"
    : "https://auth.ebay.com/oauth2/authorize",
  tokenUrl: isSandbox
    ? "https://api.sandbox.ebay.com/identity/v1/oauth2/token"
    : "https://api.ebay.com/identity/v1/oauth2/token",
};

// Both api.ebay.com and apiz.ebay.com are listed as valid Production servers in
// the Fulfillment API spec, but in practice apiz.ebay.com 404s on GET /order for
// this seller account (confirmed via direct probe) — only api.ebay.com works.
export const EBAY_FULFILLMENT_BASE = isSandbox
  ? "https://api.sandbox.ebay.com/sell/fulfillment/v1"
  : "https://api.ebay.com/sell/fulfillment/v1";

// No sandbox server exists for this API per the spec — always production.
// Unlike Fulfillment, apiz.ebay.com is the host that actually works here — api.ebay.com
// 404s on every Finances route (confirmed via direct probe).
export const EBAY_FINANCES_BASE = "https://apiz.ebay.com/sell/finances/v1";

// Read-only scopes only — this app never creates listings, ships, or issues refunds via eBay's API.
// sell.finances.earnings.read was dropped: eBay's live OAuth consent screen rejected the whole
// authorize request with it included. Per the Finances API spec, getOrderEarnings (the endpoint
// that scope unlocks) is restricted to US/HK/CN sellers via a manual "application growth check" —
// it was never going to work for an Australian seller anyway. GET /transaction (plain
// sell.finances scope, no region gate) covers the same fee/shipping-label data instead — see
// applyTransactions in sync.ts.
export const EBAY_SCOPES = [
  "https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly",
  "https://api.ebay.com/oauth/api_scope/sell.finances",
].join(" ");

// Required by the Finances API on every call. EBAY_AU covers an Australian seller's listings.
export const EBAY_MARKETPLACE_ID = "EBAY_AU";
