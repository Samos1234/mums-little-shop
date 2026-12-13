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
export const EBAY_FINANCES_BASE = "https://apiz.ebay.com/sell/finances/v1";

// Read-only scopes only — this app never creates listings, ships, or issues refunds via eBay's API.
// sell.finances.earnings.read was dropped: eBay's live OAuth consent screen rejected the whole
// authorize request with a generic invalid_request error when it was included, confirming it's not
// actually a grantable top-level scope despite appearing in the Finances API spec's security block.
// getOrderEarnings works fine under sell.finances alone.
export const EBAY_SCOPES = [
  "https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly",
  "https://api.ebay.com/oauth/api_scope/sell.finances",
].join(" ");

// Required by the Finances API on every call. EBAY_AU covers an Australian seller's listings.
export const EBAY_MARKETPLACE_ID = "EBAY_AU";
