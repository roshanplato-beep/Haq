import { LANGS, LANG_SELF_NAMES, type Lang } from "@/lib/types";

/** Words a person might say on the first screen to pick a language (own script and English). */
const NAMES: Record<Lang, readonly string[]> = {
  hi: [LANG_SELF_NAMES.hi, "हिंदी", "hindi"],
  ta: [LANG_SELF_NAMES.ta, "tamil", "thamizh", "tamizh"],
  te: [LANG_SELF_NAMES.te, "telugu"],
  kn: [LANG_SELF_NAMES.kn, "kannada"],
  ml: [LANG_SELF_NAMES.ml, "malayalam"],
  en: [LANG_SELF_NAMES.en, "english", "angrezi", "इंग्लिश", "अंग्रेजी", "ஆங்கிலம்"],
};

export function parseLanguageChoice(text: string): Lang | null {
  const t = text.normalize("NFC").toLowerCase();
  const hits = LANGS.filter((l) => NAMES[l].some((n) => t.includes(n.normalize("NFC").toLowerCase())));
  return hits.length === 1 && hits[0] ? hits[0] : null;
}
