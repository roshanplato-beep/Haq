"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, Notice } from "@/components/ui";
import { DocPage } from "@/components/PrintView";
import { speakable } from "@/components/Readback";
import { buildAppeal, buildAppealInstructions, type BuiltDoc } from "@/lib/documents";
import { officeLanguage } from "@/lib/legal";
import { tpl } from "@/lib/templates";
import type { SpeechApi } from "@/lib/speechApi";
import type { CaseDetails, IsoDate, Lang } from "@/lib/types";

/** The first appeal: read back in the person's language, then printed like the application. */
export default function AppealView({
  details,
  lang,
  receivedDate,
  dueDate,
  appealBy,
  speech,
  onPrinted,
  onClose,
}: {
  details: CaseDetails;
  lang: Lang;
  receivedDate: IsoDate;
  dueDate: IsoDate;
  appealBy: IsoDate;
  speech: SpeechApi;
  onPrinted: () => void;
  onClose: () => void;
}) {
  const t = tpl(lang);
  const spoken = useMemo(() => buildAppeal(details, lang, receivedDate, dueDate), [details, lang, receivedDate, dueDate]);
  const [current, setCurrent] = useState(-1);
  const [noVoice, setNoVoice] = useState(false);
  const [printed, setPrinted] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    const id = ++run.current;
    void (async () => {
      const say = async (text: string) => {
        const r = await speech.speak(speakable(text), lang, 1);
        if (!r.spoken && r.reason === "no-voice") setNoVoice(true);
      };
      await say(t.ui.appealIntro);
      for (let i = 0; i < spoken.blocks.length; i++) {
        if (run.current !== id) return;
        setCurrent(i);
        const b = spoken.blocks[i];
        if (b) await say(b.text);
      }
      if (run.current === id) setCurrent(-1);
    })();
    return () => {
      run.current++;
      speech.cancel();
    };
  }, [lang, speech, spoken, t.ui.appealIntro]);

  const printDocs = useMemo(() => {
    const officeLang = details.state ? officeLanguage(details.state) : "en";
    const list: { doc: BuiltDoc; testId: string; title: string }[] = [];
    if (officeLang !== "en") {
      list.push({ doc: buildAppeal(details, officeLang, receivedDate, dueDate), testId: "appeal-office", title: "First appeal (office language)" });
    }
    list.push({ doc: buildAppeal(details, "en", receivedDate, dueDate), testId: "appeal-english", title: "First appeal (English copy)" });
    list.push({ doc: buildAppealInstructions(lang, dueDate, appealBy), testId: "appeal-instructions", title: "Instructions" });
    return list;
  }, [details, lang, receivedDate, dueDate, appealBy]);

  return (
    <section className="flex flex-col gap-4" data-testid="appeal-view">
      <div className="no-print flex flex-col gap-3">
        <h1 className="pt-2 font-serif text-[2.1rem] font-medium leading-[1.12] tracking-[-0.01em]" lang={lang} data-testid="prompt" data-step="appeal">
          {t.ui.appealIntro}
        </h1>
        {noVoice && <Notice tone="warn">{t.ui.noVoice}</Notice>}
        <article lang={lang} data-testid="appeal-readback" data-lang={lang} className="flex flex-col gap-3 rounded-3xl bg-surface p-4 text-xl">
          {spoken.blocks.map((b, i) => (
            <p key={b.key} className={`doc-text rounded-lg px-2 py-1 ${i === current ? "bg-accent-tint" : ""}`}>
              {b.text}
            </p>
          ))}
        </article>
        <Button
          tone="primary"
          className="min-h-20 text-2xl"
          data-testid="print-appeal"
          onClick={() => {
            window.print();
            setPrinted(true);
            onPrinted();
          }}
        >
          <Icon name="print" /> {t.ui.print}
        </Button>
        {printed && <Notice>{t.ui.saved}</Notice>}
        <Button tone="quiet" onClick={onClose} data-testid="close-appeal">
          <Icon name="home" /> {t.ui.myCases}
        </Button>
      </div>
      <div className="hidden print:block">
        {printDocs.map((d) => (
          <DocPage key={d.testId} {...d} />
        ))}
      </div>
      <details className="no-print">
        <summary className="min-h-12 cursor-pointer py-3 text-lg font-bold text-muted">Show the pages that will print</summary>
        <div className="flex flex-col gap-3">
          {printDocs.map((d) => (
            <DocPage key={`${d.testId}-preview`} {...d} testId={`${d.testId}-preview`} />
          ))}
        </div>
      </details>
    </section>
  );
}
