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

export const EBAY_FULFILLMENT_BASE = isSandbox
  ? "https://api.sandbox.ebay.com/sell/fulfillment/v1"
  : "https://apiz.ebay.com/sell/fulfillment/v1";

// No sandbox server exists for this API per the spec — always production.
export const EBAY_FINANCES_BASE = "https://apiz.ebay.com/sell/finances/v1";

// Read-only scopes only — this app never creates listings, ships, or issues refunds via eBay's API.
// sell.finances.earnings.read is referenced by getOrderEarnings in the spec's security block but,
// confusingly, isn't declared in its top-level scopes list. Requesting it alongside sell.finances
// is the best reading of the spec available right now, but it's unconfirmed — if the OAuth consent
// step errors on it, drop it and rely on sell.finances alone, then re-test getOrderEarnings.
export const EBAY_SCOPES = [
  "https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly",
  "https://api.ebay.com/oauth/api_scope/sell.finances",
  "https://api.ebay.com/oauth/api_scope/sell.finances.earnings.read",
].join(" ");

// Required by the Finances API on every call. EBAY_AU covers an Australian seller's listings.
export const EBAY_MARKETPLACE_ID = "EBAY_AU";
