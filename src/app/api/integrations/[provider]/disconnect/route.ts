import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== "ebay" && provider !== "gmail") {
    return NextResponse.json({ error: "Unknown provider" }, { status: 400 });
  }

  await prisma.integrationCredential
    .delete({ where: { provider: provider.toUpperCase() as "EBAY" | "GMAIL" } })
    .catch(() => undefined);

  return NextResponse.json({ ok: true });
}
