import { DateTime } from "luxon";

export const BUSINESS_TIMEZONE = "Australia/Melbourne";

/** Current date/time in the business's timezone (handles AEST/AEDT automatically). */
export function nowInMelbourne(): DateTime {
  return DateTime.now().setZone(BUSINESS_TIMEZONE);
}

export function toMelbourne(date: Date): DateTime {
  return DateTime.fromJSDate(date).setZone(BUSINESS_TIMEZONE);
}

/** Midnight in Melbourne for the given date, returned as a UTC JS Date (for storing as a calendar-day key). */
export function melbourneCalendarDayKey(date: DateTime): Date {
  return date.startOf("day").toUTC().toJSDate();
}

/** The Australian financial year a date falls in, as its starting calendar year (FY2026 = 1 Jul 2026 - 30 Jun 2027). */
export function financialYearStart(date: DateTime): DateTime {
  const fyStartYear = date.month >= 7 ? date.year : date.year - 1;
  return DateTime.fromObject(
    { year: fyStartYear, month: 7, day: 1 },
    { zone: BUSINESS_TIMEZONE },
  ).startOf("day");
}

export function formatMelbourneDate(date: Date): string {
  return toMelbourne(date).toFormat("d LLL yyyy");
}

export function formatMelbourneDateTime(date: Date): string {
  return toMelbourne(date).toFormat("d LLL yyyy, h:mm a");
}
