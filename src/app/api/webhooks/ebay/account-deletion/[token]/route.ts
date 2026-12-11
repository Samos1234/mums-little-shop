import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

// eBay's Marketplace Account Deletion/Closure Notifications requirement:
// https://developer.ebay.com/develop/guides/sell/marketplace-user-account-deletion
// eBay disables a production keyset until the developer either subscribes to
// these notifications or is granted an exemption for apps that store no eBay
// data. This app stores buyer usernames and raw order payloads to compute
// profit, so the exemption doesn't apply — this endpoint is the subscription
// path instead: eBay calls it (a) once with a GET "challenge" to prove we
// control the URL, then (b) with a POST whenever an eBay user's account is
// deleted/closed, so we can scrub that buyer's data from our orders.
//
// EBAY_ACCOUNT_DELETION_TOKEN does double duty: it's the "verification token"
// eBay's protocol requires for the challenge hash below, AND — since it's
// also embedded in the URL path segment registered with eBay — it gates both
// the GET and POST requests. eBay's POST notifications aren't otherwise
// signed in a way this app verifies, so an unguessable URL is this endpoint's
// only access control; treat EBAY_ACCOUNT_DELETION_TOKEN like a secret.

function endpointUrl(): string {
  const base = process.env.APP_BASE_URL;
  const token = process.env.EBAY_ACCOUNT_DELETION_TOKEN;
  if (!base || !token) {
    throw new Error("APP_BASE_URL and EBAY_ACCOUNT_DELETION_TOKEN must be set");
  }
  return `${base}/api/webhooks/ebay/account-deletion/${token}`;
}

function isAuthorizedToken(token: string): boolean {
  const expected = process.env.EBAY_ACCOUNT_DELETION_TOKEN;
  return Boolean(expected) && token === expected;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isAuthorizedToken(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const challengeCode = request.nextUrl.searchParams.get("challenge_code");
  if (!challengeCode) {
    return NextResponse.json({ error: "Missing challenge_code" }, { status: 400 });
  }

  // Per eBay's spec: SHA-256 of challengeCode + verificationToken + endpointUrl, hex-encoded.
  const hash = createHash("sha256");
  hash.update(challengeCode);
  hash.update(token);
  hash.update(endpointUrl());
  const challengeResponse = hash.digest("hex");

  return NextResponse.json({ challengeResponse });
}

type EbayAccountDeletionNotification = {
  notification?: {
    data?: {
      username?: string;
      userId?: string;
    };
  };
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isAuthorizedToken(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: EbayAccountDeletionNotification;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const username = body.notification?.data?.username;

  // Acknowledge first — eBay just needs a fast 2xx, and this app only ever
  // has a handful of orders matching any one buyer, so the scrub is quick
  // enough to do inline rather than adding a queue for this rare event.
  if (username) {
    await prisma.order.updateMany({
      where: { buyerUsername: username },
      data: { buyerUsername: null, rawPayload: Prisma.DbNull },
    });
  }

  return NextResponse.json({ ok: true });
}
