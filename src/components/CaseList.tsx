"use client";

import { useEffect, useMemo, useRef } from "react";
import { Button, Icon, Notice } from "@/components/ui";
import ProofForm from "@/components/ProofForm";
import AppealView from "@/components/AppealView";
import { alertFor, alertText, dueDateFor, receivedText } from "@/lib/caseStatus";
import { buildIcs, displayDate } from "@/lib/deadline";
import { saveCase, type CaseRecord } from "@/lib/db";
import { tpl } from "@/lib/templates";
import type { SpeechApi } from "@/lib/speechApi";
import type { IsoDate, Lang } from "@/lib/types";

function downloadIcs(c: CaseRecord, due: IsoDate): void {
  const t = tpl("en");
  const d = c.interview.details;
  const where = [d.district, d.state ? t.states[d.state] : ""].filter(Boolean).join(", ");
  const ics = buildIcs({
    uid: c.id,
    date: due,
    title: "RTI reply due (Haq)",
    description: `Reply to the RTI application${where ? ` sent to the office in ${where}` : ""} is due on ${displayDate(due)}.`,
    stamp: new Date(),
  });
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "haq-rti-reply-due.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CaseList({
  cases,
  today,
  speech,
  openId,
  onOpen,
  onChanged,
  uiLang,
}: {
  cases: CaseRecord[];
  today: IsoDate;
  speech: SpeechApi;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onChanged: () => void;
  /** The app's language: English until the person's language is detected. */
  uiLang: Lang;
}) {
  const lang = uiLang;
  const alerts = useMemo(
    () => cases.filter((c) => c.status !== "interview").map((c) => ({ c, alert: alertFor(c, today) })),
    [cases, today],
  );
  const spokenKey = useRef("");

  // On opening the app (and when the demo clock moves), say the most urgent reminder aloud.
  useEffect(() => {
    const first = alerts.find((a) => a.alert.kind !== "none");
    if (!first) return;
    const text = alertText(first.c, first.alert, lang);
    const key = `${first.c.id}:${first.alert.kind}:${today}:${lang}`;
    if (text && spokenKey.current !== key) {
      spokenKey.current = key;
      void speech.speak(text, lang, 1);
    }
  }, [alerts, lang, speech, today]);

  const update = async (c: CaseRecord, patch: Partial<CaseRecord>) => {
    await saveCase({ ...c, ...patch });
    onChanged();
  };

  const open = alerts.find((a) => a.c.id === openId);
  if (open && open.alert.kind === "overdue" && open.c.receivedDate) {
    const c = open.c;
    return (
      <AppealView
        details={c.interview.details}
        // The appeal is read back in the language the person used for this case.
        lang={c.lang}
        receivedDate={c.receivedDate ?? today}
        dueDate={open.alert.dueDate}
        appealBy={open.alert.appealBy}
        speech={speech}
        onPrinted={() => void update(c, { status: "appealed", appealPrintedAt: new Date().toISOString() })}
        onClose={() => onOpen(null)}
      />
    );
  }

  if (alerts.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" data-testid="case-list" lang={lang}>
      <h2 className="pt-8 font-serif text-[2rem] font-medium">{tpl(lang).ui.myCases}</h2>
      {alerts.map(({ c, alert }) => {
        const t = tpl(lang);
        const d = c.interview.details;
        const due = dueDateFor(c);
        const text = c.status === "appealed" ? null : alertText(c, alert, lang);
        const replied = c.status === "replied";
        return (
          <article key={c.id} className="flex flex-col gap-3 rounded-3xl bg-surface p-4 text-lg" data-testid="case-card">
            <p className="text-xl font-bold">
              {d.name ?? ""} · {d.scheme ? t.schemes[d.scheme] : ""}
            </p>
            <p>
              {d.district ?? ""}
              {d.state ? `, ${t.states[d.state]}` : ""}
            </p>
            {!c.receivedDate && (
              <ProofForm
                lang={lang}
                today={today}
                hasPhoto={c.proofPhoto !== undefined}
                onPhoto={(photo) => void update(c, { proofPhoto: photo, proofSavedAt: new Date().toISOString() })}
                onReceived={(date) => void update(c, { receivedDate: date, status: "printed" })}
              />
            )}
            {c.receivedDate && <p data-testid="reply-by">{receivedText(c, lang)}</p>}
            {c.receivedDate && c.proofPhoto && <p className="inline-flex items-center gap-2 text-base text-muted" data-testid="photo-saved">
                <Icon name="camera" size={18} /> {t.ui.photoSaved}
              </p>}
            {text && (
              <p
                role="alert"
                data-testid="case-alert"
                data-kind={alert.kind}
                className={`rounded-2xl px-4 py-3 text-2xl font-bold leading-snug ${alert.kind === "overdue" ? "bg-danger-tint text-danger" : "bg-accent-tint text-ink"}`}
              >
                {text}
              </p>
            )}
            {c.status === "appealed" && <Notice>{t.ui.saved}</Notice>}
            {due && alert.kind !== "overdue" && !replied && c.status !== "appealed" && (
              <Button tone="quiet" onClick={() => downloadIcs(c, due)} data-testid="add-calendar">
                <Icon name="calendar" /> {t.ui.addToCalendar}
              </Button>
            )}
            {alert.kind === "overdue" && c.status !== "appealed" && (
              <div className="grid grid-cols-2 gap-3">
                <Button tone="primary" className="min-h-16 text-xl" onClick={() => onOpen(c.id)} data-testid="appeal-yes">
                  <Icon name="check" /> {t.ui.yes}
                </Button>
                <Button tone="quiet" className="min-h-16 text-base" onClick={() => void update(c, { status: "replied", repliedAt: new Date().toISOString() })} data-testid="appeal-no">
                  {t.ui.replyReceived}
                </Button>
              </div>
            )}
            {c.receivedDate && alert.kind !== "overdue" && !replied && c.status !== "appealed" && (
              <Button tone="quiet" onClick={() => void update(c, { status: "replied", repliedAt: new Date().toISOString() })} data-testid="reply-received">
                {t.ui.replyReceived}
              </Button>
            )}
          </article>
        );
      })}
    </section>
  );
}
