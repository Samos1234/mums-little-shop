import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({ notificationEmail: z.string().email() });

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }

  const settings = await prisma.settings.upsert({
    where: { id: 1 },
    create: { id: 1, notificationEmail: parsed.data.notificationEmail },
    update: { notificationEmail: parsed.data.notificationEmail },
  });

  return NextResponse.json({ ok: true, settings });
}
