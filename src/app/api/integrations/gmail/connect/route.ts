import { NextResponse } from "next/server";
import { buildGoogleAuthUrl } from "@/lib/gmail/client";

// See the eBay connect route for why this matters: without it, Next.js can treat
// a GET handler with no request-dependent APIs as static and cache the redirect.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const url = buildGoogleAuthUrl();
    return NextResponse.redirect(url);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
