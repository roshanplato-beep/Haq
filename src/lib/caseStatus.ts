import { caseAlert, replyDueDate, displayDate, type CaseAlert } from "@/lib/deadline";
import { fill } from "@/lib/fill";
import { factNumber } from "@/lib/legal";
import { tpl } from "@/lib/templates";
import type { CaseRecord } from "@/lib/db";
import type { IsoDate, Lang } from "@/lib/types";

/** Reply and appeal periods, only when confirmed in data/legal.json. */
export function periods(): { reply: number; appeal: number } | null {
  const reply = factNumber("reply_period_days");
  const appeal = factNumber("first_appeal_period");
  return reply !== undefined && appeal !== undefined ? { reply, appeal } : null;
}

export function alertFor(c: CaseRecord, today: IsoDate): CaseAlert {
  const p = periods();
  // Reply deadlines and the appeal belong to RTI applications, not letters.
  if (!p || !c.receivedDate || c.interview.details.purpose === "letter") return { kind: "none" };
  return caseAlert({
    received: c.receivedDate,
    today,
    replied: c.status === "replied" || c.repliedAt !== undefined,
    periodDays: p.reply,
    appealDays: p.appeal,
  });
}

export function dueDateFor(c: CaseRecord): IsoDate | null {
  const p = periods();
  return p && c.receivedDate ? replyDueDate(c.receivedDate, p.reply) : null;
}

/** The sentence shown and spoken for an alert, in the case's language. */
/** The reminder for a case, in `lang` (the app's language; the case's own language by default). */
export function alertText(c: CaseRecord, alert: CaseAlert, lang: Lang = c.lang): string | null {
  const t = tpl(lang);
  switch (alert.kind) {
    case "none":
      return null;
    case "dueSoon":
      return fill(t.ui.dueIn, { days: String(alert.daysLeft) });
    case "dueToday":
      return t.ui.dueToday;
    case "overdue":
      return t.ui.overdue;
  }
}

export function receivedText(c: CaseRecord, lang: Lang = c.lang): string | null {
  const due = dueDateFor(c);
  return due ? fill(tpl(lang).ui.receivedSaved, { dueDate: displayDate(due) }) : null;
}
