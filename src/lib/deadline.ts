import type { IsoDate } from "@/lib/types";

/**
 * Date-only arithmetic on YYYY-MM-DD strings, done in UTC so the device's time zone and
 * daylight-saving rules can never shift a day.
 *
 * Counting method: the day the office receives the application is excluded and the period
 * starts the next day, following General Clauses Act, 1897, Section 9 (data/legal.json
 * "days_counting_rule"). Section 9 strictly covers periods worded "from"; Section 7(1) of the
 * RTI Act says "within thirty days of the receipt", so the app presents the result as its own
 * count ("By our count"). A 30-day period from receipt on 1 January ends on 31 January.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isIsoDate(value: string): value is IsoDate {
  const m = ISO.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function toUtcMs(date: IsoDate): number {
  if (!isIsoDate(date)) throw new RangeError(`Not a valid date: ${date}`);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** The local calendar date of a JS Date, as YYYY-MM-DD. */
export function localIsoDate(d: Date): IsoDate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** DD-MM-YYYY, the usual way dates are written on Indian forms. */
export function displayDate(date: IsoDate): string {
  const [y, m, d] = date.split("-");
  return `${d}-${m}-${y}`;
}

/** Last day for the reply: receipt date + period (receipt day excluded). */
export function replyDueDate(received: IsoDate, periodDays: number): IsoDate {
  return addDays(received, periodDays);
}

/** Last day to file the first appeal: due date + appeal period. */
export function appealLastDate(due: IsoDate, appealDays: number): IsoDate {
  return addDays(due, appealDays);
}

export const REMINDER_DAYS_BEFORE = 5;

export type CaseAlert =
  | { kind: "none" }
  | { kind: "dueSoon"; daysLeft: number; dueDate: IsoDate }
  | { kind: "dueToday"; dueDate: IsoDate }
  | { kind: "overdue"; dueDate: IsoDate; appealBy: IsoDate; daysLate: number };

/**
 * What to tell the person about a case today.
 * - From day (period - 5) to the day before the due date: "due in N days".
 * - On the due date: "due today".
 * - After the due date with no reply: offer the first appeal.
 */
export function caseAlert(args: {
  received: IsoDate;
  today: IsoDate;
  replied: boolean;
  periodDays: number;
  appealDays: number;
}): CaseAlert {
  const { received, today, replied, periodDays, appealDays } = args;
  if (replied) return { kind: "none" };
  const dueDate = replyDueDate(received, periodDays);
  const daysLeft = daysBetween(today, dueDate);
  if (daysLeft < 0) {
    return { kind: "overdue", dueDate, appealBy: appealLastDate(dueDate, appealDays), daysLate: -daysLeft };
  }
  if (daysLeft === 0) return { kind: "dueToday", dueDate };
  if (daysLeft <= REMINDER_DAYS_BEFORE) return { kind: "dueSoon", daysLeft, dueDate };
  return { kind: "none" };
}

function icsEscape(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** An all-day calendar event (RFC 5545) on `date`, with a reminder the day before. */
export function buildIcs(args: { uid: string; date: IsoDate; title: string; description: string; stamp: Date }): string {
  const day = args.date.replace(/-/g, "");
  const next = addDays(args.date, 1).replace(/-/g, "");
  const stamp = args.stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Haq//RTI reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${args.uid}@haq.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`,
    `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:${icsEscape(args.title)}`,
    `DESCRIPTION:${icsEscape(args.description)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(args.title)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
