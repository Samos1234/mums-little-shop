import { NextRequest } from "next/server";

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically once CRON_SECRET is set. */
export function isAuthorizedCronRequest(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}
