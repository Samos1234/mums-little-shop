import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";
import { prisma } from "@/lib/prisma";

// Temporary, read-only: list existing login accounts (email + name only, never
// the password hash) so a password reset targets the right account.
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const users = await prisma.user.findMany({ select: { email: true, name: true, createdAt: true } });
  return NextResponse.json({ users });
}
