import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  itemCostAmount: z.number().nonnegative(),
  category: z.string().optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const lineItem = await prisma.lineItem.update({
    where: { id },
    data: {
      itemCostAmount: parsed.data.itemCostAmount,
      itemCostEnteredAt: new Date(),
      category: parsed.data.category,
    },
  });

  return NextResponse.json({ ok: true, lineItem });
}
