import { NextResponse } from "next/server";
import { EBAY_OAUTH, EBAY_SCOPES } from "@/lib/ebay/config";

// Without this, Next.js can treat a GET handler with no request-dependent APIs as
// fully static and cache the redirect across deployments — confirmed in testing,
// where a code/env change didn't change the redirect actually served.
export const dynamic = "force-dynamic";

export async function GET() {
  const clientId = process.env.EBAY_CLIENT_ID;
  // NOTE: despite the name, eBay's `redirect_uri` parameter is the "RuName" you
  // register in the eBay Developer Portal — not a literal URL. The portal is where
  // you configure which real HTTPS URL (this app's /api/integrations/ebay/callback)
  // that RuName actually redirects back to.
  const redirectUri = process.env.EBAY_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return NextResponse.json({ error: "eBay integration is not configured yet" }, { status: 500 });
  }

  const url = new URL(EBAY_OAUTH.authorizeUrl);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", EBAY_SCOPES);

  return NextResponse.redirect(url);
}
