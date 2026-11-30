import { describe, expect, it } from "vitest";
import {
  addDays,
  appealLastDate,
  buildIcs,
  caseAlert,
  daysBetween,
  displayDate,
  isIsoDate,
  localIsoDate,
  replyDueDate,
} from "@/lib/deadline";
import { todayWithOffset } from "@/lib/clock";

describe("date arithmetic", () => {
  it.each([
    ["2026-01-01", 30, "2026-01-31"],
    ["2026-01-31", 30, "2026-03-02"], // February 2026 has 28 days
    ["2028-01-31", 30, "2028-03-01"], // 2028 is a leap year
    ["2026-02-28", 1, "2026-03-01"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-12-15", 30, "2027-01-14"], // across the year end
    ["2026-04-30", 31, "2026-05-31"],
    ["2026-03-29", 0, "2026-03-29"],
  ])("%s + %i days = %s", (from, days, expected) => {
    expect(addDays(from, days)).toBe(expected);
  });

  it("counts whole days between dates, either direction", () => {
    expect(daysBetween("2026-01-01", "2026-01-31")).toBe(30);
    expect(daysBetween("2026-03-02", "2026-01-31")).toBe(-30);
    expect(daysBetween("2025-12-31", "2026-01-01")).toBe(1);
  });

  it("validates real calendar dates only", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("26-01-01")).toBe(false);
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
  });

  it("formats dates the Indian way", () => {
    expect(displayDate("2026-03-02")).toBe("02-03-2026");
  });

  it("uses the device's calendar date and the demo offset", () => {
    const now = new Date(2026, 10, 30, 23, 30); // 30 Nov 2026, 11:30 pm local time
    expect(localIsoDate(now)).toBe("2026-11-30");
    expect(todayWithOffset(0, now)).toBe("2026-11-30");
    expect(todayWithOffset(31, now)).toBe("2026-12-31");
    expect(todayWithOffset(32, now)).toBe("2027-01-01");
  });
});

describe("reply due date (receipt day excluded, 30 days)", () => {
  it("is 30 days after receipt", () => {
    expect(replyDueDate("2026-01-01", 30)).toBe("2026-01-31");
    expect(replyDueDate("2026-01-31", 30)).toBe("2026-03-02");
    expect(replyDueDate("2026-11-30", 30)).toBe("2026-12-30");
  });
  it("gives 30 more days for the first appeal", () => {
    expect(appealLastDate("2026-03-02", 30)).toBe("2026-04-01");
  });
});

describe("reminder and appeal triggers (fake clock)", () => {
  const received = "2026-01-31"; // due 2026-03-02
  const at = (today: string, replied = false) => caseAlert({ received, today, replied, periodDays: 30, appealDays: 30 });

  it("says nothing before day 25", () => {
    expect(at("2026-01-31").kind).toBe("none");
    expect(at("2026-02-24").kind).toBe("none"); // day 24
  });
  it("from day 25 says the reply is due in 5 days, then counts down", () => {
    expect(at("2026-02-25")).toEqual({ kind: "dueSoon", daysLeft: 5, dueDate: "2026-03-02" });
    expect(at("2026-02-28")).toEqual({ kind: "dueSoon", daysLeft: 2, dueDate: "2026-03-02" });
    expect(at("2026-03-01")).toEqual({ kind: "dueSoon", daysLeft: 1, dueDate: "2026-03-02" });
  });
  it("on day 30 says the reply is due today", () => {
    expect(at("2026-03-02")).toEqual({ kind: "dueToday", dueDate: "2026-03-02" });
  });
  it("after the period with no reply offers the appeal", () => {
    expect(at("2026-03-03")).toEqual({ kind: "overdue", dueDate: "2026-03-02", appealBy: "2026-04-01", daysLate: 1 });
  });
  it("is silent once a reply has come", () => {
    expect(at("2026-02-25", true).kind).toBe("none");
    expect(at("2026-03-10", true).kind).toBe("none");
  });
});

describe("calendar file", () => {
  it("is a valid all-day event with a reminder", () => {
    const ics = buildIcs({
      uid: "case-1",
      date: "2026-03-02",
      title: "RTI reply due",
      description: "Office: Madurai, Tamil Nadu; reply due",
      stamp: new Date("2026-02-01T10:00:00Z"),
    });
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260302\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20260303\r\n");
    expect(ics).toContain("DTSTAMP:20260201T100000Z\r\n");
    expect(ics).toContain("DESCRIPTION:Office: Madurai\\, Tamil Nadu\\; reply due\r\n");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics.trim().endsWith("END:VCALENDAR")).toBe(true);
  });
});
