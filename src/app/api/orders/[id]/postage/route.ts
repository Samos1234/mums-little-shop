import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({ cost: z.number().nonnegative() });

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: orderId } = await params;
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const postage = await prisma.postage.upsert({
    where: { orderId },
    create: { orderId, cost: parsed.data.cost, source: "MANUAL" },
    update: { cost: parsed.data.cost, source: "MANUAL" },
  });

  return NextResponse.json({ ok: true, postage });
}
