"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Icon, Notice } from "@/components/ui";
import ProofForm from "@/components/ProofForm";
import { buildInstructions, buildLetter, buildLetterInstructions, buildRti, type BuiltDoc } from "@/lib/documents";
import { officeLanguage } from "@/lib/legal";
import { tpl } from "@/lib/templates";
import type { SpeechApi } from "@/lib/speechApi";
import { useListenForYes } from "@/lib/useListenForYes";
import type { CaseDetails, IsoDate, Lang } from "@/lib/types";

export interface ProofHandlers {
  today: IsoDate;
  hasPhoto: boolean;
  onPhoto: (photo: Blob) => void;
  onReceived: (date: IsoDate) => void;
}

const DISCLAIMER_EN = tpl("en").disclaimer;

export function DocPage({ doc, testId, title }: { doc: BuiltDoc; testId: string; title: string }) {
  const local = tpl(doc.lang).disclaimer;
  return (
    <article
      lang={doc.lang}
      data-testid={testId}
      data-lang={doc.lang}
      className="print-page flex flex-col gap-3 rounded-3xl bg-surface p-6 text-lg"
    >
      <p className="no-print text-base font-bold text-muted">{title}</p>
      {doc.blocks.map((b) => (
        <p key={b.key} data-key={b.key} className={`doc-text ${b.key.endsWith("heading") ? "text-xl font-bold" : ""}`}>
          {b.text}
        </p>
      ))}
      <footer className="mt-4 pt-2 text-base italic text-muted" data-testid="disclaimer">
        {doc.lang !== "en" && <span className="block">{local}</span>}
        <span className="block" lang="en">{DISCLAIMER_EN}</span>
      </footer>
    </article>
  );
}

export default function PrintView({
  details,
  personLang,
  onPrinted,
  onHome,
  proof,
  speech,
  handsFree,
}: {
  details: CaseDetails;
  personLang: Lang;
  onPrinted: () => void;
  onHome: () => void;
  proof: ProofHandlers;
  speech: SpeechApi;
  handsFree: boolean;
}) {
  const t = tpl(personLang);
  const [printed, setPrinted] = useState(false);
  const [announced, setAnnounced] = useState(false);
  const doPrint = useCallback(() => {
    window.print();
    setPrinted(true);
    onPrinted();
  }, [onPrinted]);

  // Voice mode: say the papers are ready; "yes" prints them.
  useEffect(() => {
    let live = true;
    void speech.speak(t.ui.printReady, personLang).then(() => {
      if (live) setAnnounced(true);
    });
    return () => {
      live = false;
    };
  }, [speech, personLang, t.ui.printReady]);
  useListenForYes({ enabled: handsFree && !printed, ready: announced, lang: personLang, speech, onYes: doPrint });
  const docs = useMemo(() => {
    const isLetter = details.purpose === "letter";
    const build = isLetter ? buildLetter : buildRti;
    const pt = tpl(personLang);
    const kind = isLetter ? pt.ui.docLetter : pt.ui.docApplication;
    const officeLang = details.state ? officeLanguage(details.state) : "en";
    const list: { doc: BuiltDoc; testId: string; title: string }[] = [];
    if (officeLang !== "en") {
      list.push({ doc: build(details, officeLang), testId: "doc-office", title: `${kind} · ${pt.languageNames[officeLang]}` });
    }
    list.push({ doc: build(details, "en"), testId: "doc-english", title: `${kind} · ${pt.ui.englishCopy}` });
    list.push({
      doc: isLetter ? buildLetterInstructions(details, personLang) : buildInstructions(details, personLang),
      testId: "doc-instructions",
      title: isLetter ? pt.letterInstructions.heading : pt.instructions.heading,
    });
    return list;
  }, [details, personLang]);

  return (
    <section className="flex flex-col gap-4">
      <div className="no-print flex flex-col gap-3">
        <h1 className="pt-2 font-serif text-[1.9rem] font-medium leading-[1.15] tracking-[-0.01em]" lang={personLang} data-testid="prompt" data-step="print">
          {t.ui.printReady}
        </h1>
        <Button
          tone="primary"
          className="min-h-20 text-2xl"
          data-testid="print"
          onClick={doPrint}
        >
          <Icon name="print" /> {t.ui.print}
        </Button>
        {printed && <Notice>{t.ui.saved}</Notice>}
        {printed && <ProofForm lang={personLang} {...proof} />}
        <Button tone="quiet" onClick={onHome} data-testid="home">
          <Icon name="home" /> {t.ui.myCases}
        </Button>
      </div>
      {docs.map((d) => (
        <DocPage key={d.testId} {...d} />
      ))}
    </section>
  );
}
