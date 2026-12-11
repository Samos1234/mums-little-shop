import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/crypto";
import { exchangeCodeForTokens } from "@/lib/ebay/client";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const error = request.nextUrl.searchParams.get("error");

  const settingsUrl = new URL("/settings", request.url);

  if (error || !code) {
    settingsUrl.searchParams.set("ebay_error", error ?? "missing_code");
    return NextResponse.redirect(settingsUrl);
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens.refresh_token) {
      throw new Error("eBay didn't return a refresh token");
    }

    await prisma.integrationCredential.upsert({
      where: { provider: "EBAY" },
      create: {
        provider: "EBAY",
        encryptedRefreshToken: encryptSecret(tokens.refresh_token),
        connectedAt: new Date(),
      },
      update: {
        encryptedRefreshToken: encryptSecret(tokens.refresh_token),
        connectedAt: new Date(),
        lastError: null,
      },
    });

    settingsUrl.searchParams.set("ebay_connected", "1");
  } catch (err) {
    settingsUrl.searchParams.set("ebay_error", String(err));
  }

  return NextResponse.redirect(settingsUrl);
}
