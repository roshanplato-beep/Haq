import { describe, expect, it } from "vitest";
import { alertFor, alertText, dueDateFor, periods, receivedText } from "@/lib/caseStatus";
import { startInterview } from "@/lib/interview/engine";
import type { CaseRecord } from "@/lib/db";

const base: CaseRecord = {
  id: "c1",
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
  lang: "en",
  status: "printed",
  interview: startInterview("en"),
  receivedDate: "2026-11-30",
};

describe("case reminders with a fake clock", () => {
  it("uses the confirmed 30-day periods", () => {
    expect(periods()).toEqual({ reply: 30, appeal: 30 });
    expect(dueDateFor(base)).toBe("2026-12-30");
    expect(receivedText(base)).toBe("Saved. By our count, the office must reply by 30-12-2026.");
  });
  it("is quiet until day 25", () => {
    expect(alertFor(base, "2026-12-24").kind).toBe("none");
    expect(alertFor({ ...base, receivedDate: undefined }, "2027-03-01").kind).toBe("none");
  });
  it("day 25: 'The reply is due in 5 days.'", () => {
    const a = alertFor(base, "2026-12-25");
    expect(alertText(base, a)).toBe("The reply is due in 5 days.");
  });
  it("day 30: due today", () => {
    expect(alertText(base, alertFor(base, "2026-12-30"))).toBe("The reply is due today.");
  });
  it("day 31 with no reply: offers the appeal", () => {
    const a = alertFor(base, "2026-12-31");
    expect(a).toMatchObject({ kind: "overdue", appealBy: "2027-01-29" });
    expect(alertText(base, a)).toBe("The office has not replied in time. You can now appeal. Shall I write it?");
  });
  it("a reply stops reminders", () => {
    expect(alertFor({ ...base, status: "replied" }, "2026-12-31").kind).toBe("none");
  });
  it("speaks in the person's language", () => {
    const ta = { ...base, lang: "ta" as const };
    expect(alertText(ta, alertFor(ta, "2026-12-25"))).toContain("5");
  });
});
