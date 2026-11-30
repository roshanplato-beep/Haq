"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, Notice } from "@/components/ui";
import { buildLetter, buildRti } from "@/lib/documents";
import { officeLanguage } from "@/lib/legal";
import { tpl } from "@/lib/templates";
import type { SpeechApi } from "@/lib/speechApi";
import { useListenForYes } from "@/lib/useListenForYes";
import type { CaseDetails, Lang } from "@/lib/types";

/** Lines of underscores are for writing on paper; do not read them out. */
export function speakable(text: string): string {
  return text.replace(/_{2,}/g, " ").replace(/\s+\n/g, "\n").trim();
}

export default function Readback({
  details,
  lang,
  rate,
  speech,
  autoFinish,
  handsFree,
  onDone,
  onBack,
}: {
  details: CaseDetails;
  lang: Lang;
  rate: number;
  speech: SpeechApi;
  autoFinish: boolean;
  handsFree: boolean;
  onDone: () => void;
  onBack: () => void;
}) {
  const t = tpl(lang);
  const isLetter = details.purpose === "letter";
  const doc = useMemo(() => (isLetter ? buildLetter(details, lang) : buildRti(details, lang)), [details, lang, isLetter]);
  const introText = isLetter ? t.ui.letterReadbackIntro : t.ui.readbackIntro;
  const doneText = isLetter ? t.ui.letterReadbackDone : t.ui.readbackDone;
  const officeLang = details.state ? officeLanguage(details.state) : "en";
  const [current, setCurrent] = useState(-1);
  const [finished, setFinished] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const [round, setRound] = useState(0);
  const runId = useRef(0);

  const readAll = useCallback(async () => {
    const id = ++runId.current;
    setFinished(false);
    const say = async (text: string) => {
      const r = await speech.speak(speakable(text), lang, rate);
      if (!r.spoken && r.reason === "no-voice") setNoVoice(true);
    };
    await say(introText);
    for (let i = 0; i < doc.blocks.length; i++) {
      if (runId.current !== id) return;
      setCurrent(i);
      const block = doc.blocks[i];
      if (block) await say(block.text);
    }
    if (runId.current !== id) return;
    setCurrent(-1);
    setFinished(true);
    await say(doneText);
  }, [doc, lang, rate, speech, doneText, introText]);

  useEffect(() => {
    void readAll();
    return () => {
      runId.current++;
      speech.cancel();
    };
  }, [readAll, round, speech]);

  useListenForYes({ enabled: handsFree && !autoFinish, ready: finished, lang, speech, onYes: onDone });

  useEffect(() => {
    if (finished && autoFinish) {
      const timer = setTimeout(onDone, 600);
      return () => clearTimeout(timer);
    }
  }, [finished, autoFinish, onDone]);

  return (
    <section className="flex flex-col gap-4">
      <h1 className="pt-2 font-serif text-[1.9rem] font-medium leading-[1.15] tracking-[-0.01em]" lang={lang} data-testid="prompt" data-step="readback">
        {finished ? doneText : introText}
      </h1>
      {noVoice && <Notice tone="warn">{t.ui.noVoice}</Notice>}
      <article
        lang={lang}
        data-testid="readback-doc"
        data-lang={lang}
        data-office-lang={officeLang}
        className="flex flex-col gap-3 rounded-3xl bg-surface p-4 text-xl"
      >
        {doc.blocks.map((b, i) => (
          <p
            key={b.key}
            className={`doc-text rounded-lg px-2 py-1 ${i === current ? "bg-accent-tint" : ""}`}
            aria-current={i === current ? "true" : undefined}
          >
            {b.text}
          </p>
        ))}
      </article>
      <div className="grid grid-cols-1 gap-3">
        <Button tone="primary" className="min-h-20 text-2xl" onClick={onDone} data-testid="go-print">
          <Icon name="print" /> {t.ui.print}
        </Button>
        <Button tone="quiet" onClick={() => setRound((n) => n + 1)} data-testid="read-again">
          <Icon name="repeat" /> {t.ui.readAgain}
        </Button>
        <Button tone="quiet" onClick={onBack} data-testid="cmd-back">
          <Icon name="back" /> {t.ui.back}
        </Button>
      </div>
    </section>
  );
}
