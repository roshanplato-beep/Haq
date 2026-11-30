"use client";

import { useState } from "react";
import { Button, Icon, Notice, VoiceCircle } from "@/components/ui";
import { detectSpeakingLang, greetingLanguage } from "@/lib/detectLang";
import { tpl } from "@/lib/templates";
import type { SpeechApi, SpeechStatus } from "@/lib/speechApi";
import { SPEAKING_LANGS, type Lang, type SpeakingLang } from "@/lib/types";

/** Shown when the language could not be told from the speech, in all four languages. */
const NOT_DETECTED = "Please speak in Tamil, Hindi, Telugu or English. தமிழ் · हिन्दी · తెలుగు · English";

/**
 * The first screen has no language picker. The person taps the big button and tells their
 * problem in their own language; Haq detects the language from what it hears (or from the
 * script of what is typed) and talks in that language from then on.
 */
export default function Home({
  speech,
  status,
  textMode,
  onStart,
  onReadForm,
  uiLang,
}: {
  speech: SpeechApi;
  status: SpeechStatus;
  textMode: boolean;
  onStart: (lang: SpeakingLang, story: string) => void;
  /** The camera button: read any form aloud and help fill it. */
  onReadForm: () => void;
  /** The person's language once detected; null before (the screen is then in English). */
  uiLang: Lang | null;
}) {
  const [notDetected, setNotDetected] = useState(false);
  const [micProblem, setMicProblem] = useState(false);
  const [draft, setDraft] = useState("");

  const begin = (text: string, reported?: Parameters<typeof detectSpeakingLang>[1]) => {
    const lang = detectSpeakingLang(text, reported);
    if (lang && text.trim()) {
      setNotDetected(false);
      // A greeting alone ("Vanakkam") sets the language; Haq then asks what happened.
      onStart(lang, greetingLanguage(text) ? "" : text.trim());
    } else {
      setNotDetected(true);
    }
  };

  const talk = async () => {
    setNotDetected(false);
    const r = await speech.listen("auto");
    if (r.ok && r.text.trim()) begin(r.text, r.language);
    else if (r.reason === "blocked" || r.reason === "unsupported") setMicProblem(true);
    else setNotDetected(true);
  };

  const showBox = textMode || micProblem || status.micState === "blocked" || status.micState === "unsupported";
  // Before any language is known, the screen is in English and only "Tap to talk" is in all four
  // languages; once Haq has detected the person's language, all of it is in that language.
  const t = tpl(uiLang ?? "en");
  const promptLangs: readonly Lang[] = uiLang ? [uiLang] : SPEAKING_LANGS;

  return (
    <section className="flex flex-col items-center gap-6 pt-4 text-center" lang={uiLang ?? "en"}>
      <h1 className="font-serif text-[2.8rem] font-medium leading-[0.98] tracking-[-0.02em]" data-testid="home-title">
        {t.ui.homeTitleLead} <em className="italic">{t.ui.homeTitleEmph}</em>
      </h1>
      <p className="text-lg text-muted">{t.ui.homeSubtitle}</p>

      <div className="mt-2">
        <VoiceCircle
          size={200}
          state={status.state}
          label={t.ui.tapToTalk}
          testId="talk-home"
          onClick={() => {
            if (status.state === "listening") speech.cancel();
            else void talk();
          }}
        />
      </div>

      <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-lg font-semibold" data-testid="speak-prompts">
        {promptLangs.map((l, i) => (
          <span key={l} lang={l} className={i > 0 ? "before:mr-3 before:text-muted before:content-['·']" : ""}>
            {status.state === "listening" ? tpl(l).ui.listening : status.state === "thinking" ? tpl(l).ui.thinking : tpl(l).ui.tapToTalk}
          </span>
        ))}
      </p>
      <Button
        onClick={() => {
          speech.cancel();
          onReadForm();
        }}
        className="rounded-full!"
        data-testid="home-read-form"
      >
        <Icon name="camera" /> {t.ui.readForm}
      </Button>
      <p className="text-base text-muted" data-testid="privacy">
        {t.ui.homePrivacy}
      </p>

      {notDetected && <Notice tone="warn">{NOT_DETECTED}</Notice>}
      {micProblem && <Notice tone="warn">{t.ui.homeMicOff}</Notice>}

      {showBox && (
        <form
          className="flex w-full flex-col gap-3 rounded-3xl bg-surface p-4 text-left"
          onSubmit={(e) => {
            e.preventDefault();
            begin(draft);
          }}
        >
          <label className="text-base font-semibold text-muted" htmlFor="home-answer">
            {textMode ? "Testing aid: type your problem in any of the four languages" : t.ui.homeTypeLabel}
          </label>
          <textarea
            id="home-answer"
            data-testid="home-answer"
            className="min-h-24 rounded-2xl bg-sunk p-3 text-xl outline-none focus:ring-2 focus:ring-accent"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button tone="primary" type="submit" className="self-end" data-testid="home-send">
            <Icon name="check" /> {t.ui.homeStart}
          </Button>
        </form>
      )}
    </section>
  );
}
