import { SPEAKING_LANGS, type Lang, type SpeakingLang } from "@/lib/types";

/**
 * Which language a piece of text is in, from its script. Hindi, Tamil, Telugu, Kannada and
 * Malayalam each have their own script, so the letters decide; Latin letters mean English.
 * Digits, punctuation and spaces are ignored. The script with the most letters wins.
 */
const SCRIPTS: ReadonlyArray<{ lang: Lang; from: number; to: number }> = [
  { lang: "hi", from: 0x0900, to: 0x097f },
  { lang: "ta", from: 0x0b80, to: 0x0bff },
  { lang: "te", from: 0x0c00, to: 0x0c7f },
  { lang: "kn", from: 0x0c80, to: 0x0cff },
  { lang: "ml", from: 0x0d00, to: 0x0d7f },
];

export function detectScriptLanguage(text: string): Lang | null {
  const counts = new Map<Lang, number>();
  for (const ch of text.normalize("NFC")) {
    const code = ch.codePointAt(0) ?? 0;
    let lang: Lang | null = null;
    if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) lang = "en";
    else {
      for (const s of SCRIPTS) {
        if (code >= s.from && code <= s.to) {
          lang = s.lang;
          break;
        }
      }
    }
    if (lang) counts.set(lang, (counts.get(lang) ?? 0) + 1);
  }
  let best: Lang | null = null;
  let bestCount = 0;
  for (const [lang, n] of counts) {
    if (n > bestCount) {
      best = lang;
      bestCount = n;
    }
  }
  return best;
}

export function isSpeakingLang(lang: Lang | null | undefined): lang is SpeakingLang {
  return lang !== null && lang !== undefined && (SPEAKING_LANGS as readonly string[]).includes(lang);
}

/**
 * The language to talk in, from what the person said. A language reported by the speech service
 * (Wispr Flow detects it from the audio) is used when the text itself has no telling script.
 */
export function detectSpeakingLang(text: string, reported?: Lang): SpeakingLang | null {
  const fromScript = detectScriptLanguage(text);
  if (fromScript && fromScript !== "en") return isSpeakingLang(fromScript) ? fromScript : null;
  if (isSpeakingLang(reported)) return reported;
  return fromScript === "en" ? "en" : null;
}
