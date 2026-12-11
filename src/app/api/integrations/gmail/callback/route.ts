import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/crypto";
import { exchangeGoogleCode } from "@/lib/gmail/client";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const error = request.nextUrl.searchParams.get("error");

  const settingsUrl = new URL("/settings", request.url);

  if (error || !code) {
    settingsUrl.searchParams.set("gmail_error", error ?? "missing_code");
    return NextResponse.redirect(settingsUrl);
  }

  try {
    const tokens = await exchangeGoogleCode(code);
    if (!tokens.refresh_token) {
      throw new Error(
        "Google didn't return a refresh token. This usually means consent was already granted before — " +
          "remove the app's access at https://myaccount.google.com/permissions and try connecting again.",
      );
    }

    await prisma.integrationCredential.upsert({
      where: { provider: "GMAIL" },
      create: {
        provider: "GMAIL",
        encryptedRefreshToken: encryptSecret(tokens.refresh_token),
        connectedAt: new Date(),
      },
      update: {
        encryptedRefreshToken: encryptSecret(tokens.refresh_token),
        connectedAt: new Date(),
        lastError: null,
      },
    });

    settingsUrl.searchParams.set("gmail_connected", "1");
  } catch (err) {
    settingsUrl.searchParams.set("gmail_error", String(err));
  }

  return NextResponse.redirect(settingsUrl);
}
