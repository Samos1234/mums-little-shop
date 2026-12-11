import { Prisma } from "@/generated/prisma/client";

type Decimal = Prisma.Decimal;

/** A money value that may be unknown. Never coerce `null` to 0 — treat it as "pending"/"unknown" in the UI. */
export type UnknownMoney = Decimal | number | null | undefined;

export function formatAUD(amount: Decimal | number | string): string {
  const value = typeof amount === "object" ? Number(amount) : Number(amount);
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
  }).format(value);
}

/** For display when a cost is not yet known. Call sites must branch on null, not format it as money. */
export function isKnown(amount: UnknownMoney): amount is Decimal | number {
  return amount !== null && amount !== undefined;
}

export function toNumber(amount: Decimal | number): number {
  return typeof amount === "number" ? amount : Number(amount);
}

export function addMoney(...amounts: Array<Decimal | number>): number {
  return amounts.reduce((sum: number, a) => sum + toNumber(a), 0);
}
