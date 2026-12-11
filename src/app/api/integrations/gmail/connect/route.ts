import { NextResponse } from "next/server";
import { buildGoogleAuthUrl } from "@/lib/gmail/client";

export async function GET() {
  try {
    const url = buildGoogleAuthUrl();
    return NextResponse.redirect(url);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
