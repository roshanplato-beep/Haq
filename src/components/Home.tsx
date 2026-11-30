"use client";

import { useState } from "react";
import { Button, Icon, Notice, VoiceCircle } from "@/components/ui";
import { detectSpeakingLang, greetingLanguage } from "@/lib/detectLang";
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
  onReadForm,
}: {
  speech: SpeechApi;
  status: SpeechStatus;
  textMode: boolean;
  onStart: (lang: SpeakingLang, story: string) => void;
  /** The camera button: read any form aloud and help fill it. */
  onReadForm: () => void;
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

  return (
    <section className="flex flex-col items-center gap-6 pt-4 text-center">
      <h1 className="font-serif text-[2.8rem] font-medium leading-[0.98] tracking-[-0.02em]">
        Tell us your <em className="italic">problem.</em>
      </h1>
      <p className="text-lg text-muted">Pensions, scholarships, government schemes.</p>

      <div className="mt-2">
        <VoiceCircle
          size={200}
          state={status.state}
          label="Tap and speak"
          testId="talk-home"
          onClick={() => {
            if (status.state === "listening") speech.cancel();
            else void talk();
          }}
        />
      </div>

      <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-lg font-semibold" data-testid="speak-prompts">
        {SPEAKING_LANGS.map((l, i) => (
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
        className="w-full max-w-sm rounded-3xl! text-base"
        data-testid="home-read-form"
      >
        <Icon name="camera" />
        <span className="flex flex-wrap justify-center gap-x-3 gap-y-0.5">
          {SPEAKING_LANGS.map((l) => (
            <span key={l} lang={l} className="whitespace-nowrap">
              {tpl(l).ui.readForm}
            </span>
          ))}
        </span>
      </Button>
      <p className="text-base text-muted" data-testid="privacy">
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
