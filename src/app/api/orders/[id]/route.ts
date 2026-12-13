import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Soft-delete: hides the order from the sales list and all totals, but keeps
// the row so a later eBay re-sync (which still has the real order forever)
// doesn't silently bring it back. For orders that aren't really mum's own
// stock — e.g. she sold something on behalf of family.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  await prisma.order.update({
    where: { id },
    data: { excludedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
