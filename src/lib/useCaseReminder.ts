"use client";

import { useEffect, useMemo, useRef } from "react";
import { alertFor, alertText } from "@/lib/caseStatus";
import type { CaseRecord } from "@/lib/db";
import type { SpeechApi } from "@/lib/speechApi";
import type { IsoDate, Lang } from "@/lib/types";

/** The most urgent reminder among the saved cases (reply due soon, due today, overdue), if any. */
export function urgentReminder(cases: readonly CaseRecord[], today: IsoDate, lang: Lang): { id: string; kind: string; text: string } | null {
  for (const c of cases) {
    if (c.status === "interview" || c.status === "appealed" || c.status === "replied") continue;
    const alert = alertFor(c, today);
    const text = alertText(c, alert, lang);
    if (text) return { id: c.id, kind: alert.kind, text };
  }
  return null;
}

/**
 * On the home screen, say the most urgent reminder aloud once (and again when the demo clock
 * moves or the language changes), so a hidden case list never hides a deadline.
 */
export function useCaseReminder(cases: readonly CaseRecord[], today: IsoDate, lang: Lang, speech: SpeechApi, active: boolean): boolean {
  const reminder = useMemo(() => urgentReminder(cases, today, lang), [cases, today, lang]);
  const spoken = useRef("");
  useEffect(() => {
    if (!active || !reminder) return;
    const key = `${reminder.id}:${reminder.kind}:${today}:${lang}`;
    if (spoken.current === key) return;
    spoken.current = key;
    void speech.speak(reminder.text, lang, 1);
  }, [active, lang, reminder, speech, today]);
  return reminder !== null;
}
