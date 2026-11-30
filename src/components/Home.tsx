"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui";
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

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <p className="text-4xl font-bold text-brand">Haq</p>
        <p className="text-xl font-bold" data-testid="privacy">
          Your information stays on this phone. Haq is free.
        </p>
      </header>

      <div className="flex flex-col gap-1" data-testid="which-language">
        {LANGS.map((l) => (
          <p key={l} lang={l} className={l === "en" ? "text-2xl font-bold" : "text-xl"}>
            {tpl(l).ui.whichLanguage}
          </p>
        ))}
      </div>

      <Button onClick={() => void sayAll()} data-testid="say-all">
        🔊 Hear the question
      </Button>
      {missingVoices.length > 0 && (
        <Notice tone="warn">
          No voice on this device for: {missingVoices.map((l) => LANG_SELF_NAMES[l]).join(", ")}. The words are shown on the screen.
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3">
        {LANGS.map((l) => (
          <Button key={l} tone="primary" lang={l} className="min-h-20 text-2xl" onClick={() => onPick(l)} data-testid={`lang-${l}`}>
            {LANG_SELF_NAMES[l]}
          </Button>
        ))}
      </div>

      <Button onClick={() => void listenForLanguage()} disabled={status.state === "listening"} data-testid="say-language">
        {status.state === "listening" ? "Listening…" : "🎤 Or say your language"}
      </Button>
      {notHeard && <Notice tone="warn">Please tap your language.</Notice>}
    </section>
  );
}
