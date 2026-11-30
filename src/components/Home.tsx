"use client";

import { useState } from "react";
import { Button, Icon, Notice, VoiceOrb } from "@/components/ui";
import { parseLanguageChoice } from "@/lib/languageChoice";
import { tpl } from "@/lib/templates";
import type { SpeechApi, SpeechStatus } from "@/lib/speechApi";
import { LANGS, LANG_SELF_NAMES, type Lang } from "@/lib/types";

export default function Home({
  speech,
  status,
  onPick,
}: {
  speech: SpeechApi;
  status: SpeechStatus;
  onPick: (lang: Lang) => void;
}) {
  const [missingVoices, setMissingVoices] = useState<Lang[]>([]);
  const [notHeard, setNotHeard] = useState(false);

  /** Speak "Which language?" in every language, one after another. */
  const sayAll = async () => {
    const missing: Lang[] = [];
    for (const lang of LANGS) {
      const r = await speech.speak(tpl(lang).ui.whichLanguage, lang, 1);
      if (!r.spoken && r.reason === "interrupted") return;
      if (!r.spoken) missing.push(lang);
    }
    setMissingVoices(missing);
  };

  const listenForLanguage = async () => {
    setNotHeard(false);
    const r = await speech.listen("en");
    const lang = r.ok ? parseLanguageChoice(r.text) : null;
    if (lang) onPick(lang);
    else setNotHeard(true);
  };

  const others = LANGS.filter((l) => l !== "en");

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-4 pt-8 text-center" data-testid="which-language">
        <h1 className="font-serif text-[3.25rem] font-medium leading-[0.98] tracking-[-0.02em]">
          Which <em className="italic">language?</em>
        </h1>
        <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 font-serif text-2xl leading-snug text-muted">
          {others.map((l) => (
            <span key={l} lang={l}>
              {tpl(l).ui.whichLanguage}
            </span>
          ))}
        </p>
        <p className="max-w-[22rem] text-lg font-semibold" data-testid="privacy">
          Your information stays on this phone. Haq is free.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {LANGS.map((l) => (
          <Button
            key={l}
            lang={l}
            className="min-h-18 rounded-2xl! text-2xl"
            onClick={() => onPick(l)}
            data-testid={`lang-${l}`}
          >
            {LANG_SELF_NAMES[l]}
          </Button>
        ))}
      </div>

      <VoiceOrb
        size={112}
        state={status.state}
        label={status.state === "listening" ? "Listening…" : "Or say your language"}
        onClick={() => void listenForLanguage()}
        disabled={status.state === "listening"}
        testId="say-language"
      />
      {notHeard && <Notice tone="warn">Please tap your language.</Notice>}

      <Button tone="quiet" className="self-center" onClick={() => void sayAll()} data-testid="say-all">
        <Icon name="speaker" /> Hear the question
      </Button>
      {missingVoices.length > 0 && (
        <Notice tone="warn">
          No voice on this device for: {missingVoices.map((l) => LANG_SELF_NAMES[l]).join(", ")}. The words are shown on the screen.
        </Notice>
      )}
    </section>
  );
}
