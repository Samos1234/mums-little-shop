import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { prisma } from "@/lib/prisma";

// Temporary, one-off password reset for the single login account. Deleted
// once run. Takes the new password from the request body (never committed
// to source) rather than hardcoding it.
const bodySchema = z.object({ email: z.string().email(), password: z.string().min(8) });

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  await prisma.user.update({ where: { email: parsed.data.email }, data: { passwordHash } });

  return NextResponse.json({ ok: true });
}
