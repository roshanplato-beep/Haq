"use client";

import { useState } from "react";
import { Button, Icon, Notice } from "@/components/ui";
import { detectSpeakingLang } from "@/lib/detectLang";
import { tpl } from "@/lib/templates";
import type { SpeechApi, SpeechStatus } from "@/lib/speechApi";
import { SPEAKING_LANGS, type SpeakingLang } from "@/lib/types";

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
}: {
  speech: SpeechApi;
  status: SpeechStatus;
  textMode: boolean;
  onStart: (lang: SpeakingLang, story: string) => void;
}) {
  const [notDetected, setNotDetected] = useState(false);
  const [micProblem, setMicProblem] = useState(false);
  const [draft, setDraft] = useState("");

  const begin = (text: string, reported?: Parameters<typeof detectSpeakingLang>[1]) => {
    const lang = detectSpeakingLang(text, reported);
    if (lang && text.trim()) {
      setNotDetected(false);
      onStart(lang, text.trim());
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

  return (
    <section className="flex flex-col items-center gap-6 pt-4 text-center">
      <h1 className="font-serif text-[2.8rem] font-medium leading-[0.98] tracking-[-0.02em]">
        Tell us your <em className="italic">problem.</em>
      </h1>

      <button
        type="button"
        onClick={() => void talk()}
        disabled={status.state === "listening"}
        data-testid="talk-home"
        data-state={status.state}
        aria-label="Tap and speak"
        className={`press relative grid size-44 place-items-center rounded-full text-white disabled:opacity-80 ${
          status.state === "listening" ? "orb-breathe bg-accent" : "bg-ink hover:bg-black"
        }`}
      >
        {status.state === "listening" && (
          <>
            <span aria-hidden="true" className="orb-ring absolute inset-0 rounded-full bg-accent" />
            <span aria-hidden="true" className="orb-ring orb-ring-late absolute inset-0 rounded-full bg-accent" />
          </>
        )}
        <span className="relative flex flex-col items-center gap-2">
          <Icon name="mic" size={56} />
          <span className="text-lg font-semibold">{status.state === "listening" ? "Listening…" : "Tap and speak"}</span>
        </span>
      </button>

      <div className="flex flex-col gap-2 text-lg leading-snug" data-testid="speak-prompts">
        {SPEAKING_LANGS.map((l) => (
          <p key={l} lang={l} className={l === "en" ? "font-semibold" : "text-muted"}>
            {tpl(l).ui.speakPrompt}
          </p>
        ))}
      </div>
      <p className="max-w-[24rem] text-lg leading-snug">
        RTI applications and letters to officers, for pensions, scholarships and government schemes.
      </p>
      <p className="max-w-[22rem] text-base text-muted" data-testid="privacy">
        Your information stays on this phone. Haq is free.
      </p>

      {notDetected && <Notice tone="warn">{NOT_DETECTED}</Notice>}
      {micProblem && <Notice tone="warn">The microphone is not available. Please type below.</Notice>}

      {showBox && (
        <form
          className="flex w-full flex-col gap-3 rounded-3xl bg-surface p-4 text-left"
          onSubmit={(e) => {
            e.preventDefault();
            begin(draft);
          }}
        >
          <label className="text-base font-semibold text-muted" htmlFor="home-answer">
            {textMode ? "Testing aid: type your problem in any of the four languages" : "Type your problem in your language"}
          </label>
          <textarea
            id="home-answer"
            data-testid="home-answer"
            className="min-h-24 rounded-2xl bg-sunk p-3 text-xl outline-none focus:ring-2 focus:ring-accent"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button tone="primary" type="submit" className="self-end" data-testid="home-send">
            <Icon name="check" /> Start
          </Button>
        </form>
      )}
    </section>
  );
}
