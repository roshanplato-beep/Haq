import { normalizeText } from "@/lib/parse";
import type { Lang, Purpose } from "@/lib/types";

/**
 * Words for the two things Haq can write. Machine-assisted lists; need native-speaker review.
 * Matched on normalized text; English words as whole words.
 */
const WORDS: Record<Purpose, Record<Lang, readonly string[]>> = {
  rti: {
    en: ["rti", "information", "right to information", "status"],
    hi: ["आरटीआई", "सूचना", "जानकारी", "आर टी आई"],
    ta: ["ஆர்டிஐ", "தகவல்", "ஆர் டி ஐ"],
    te: ["ఆర్టీఐ", "సమాచారం", "సమాచార"],
    kn: ["ಆರ್‌ಟಿಐ", "ಮಾಹಿತಿ"],
    ml: ["ആർടിഐ", "വിവരം", "വിവരാവകാശ"],
  },
  letter: {
    en: ["letter", "complaint", "officer", "solve", "resolve", "grievance"],
    hi: ["पत्र", "चिट्ठी", "शिकायत", "अधिकारी", "हल"],
    ta: ["கடிதம்", "புகார்", "அதிகாரி", "தீர்வு"],
    te: ["లేఖ", "ఉత్తరం", "ఫిర్యాదు", "అధికారి", "పరిష్కార"],
    kn: ["ಪತ್ರ", "ದೂರು", "ಅಧಿಕಾರಿ"],
    ml: ["കത്ത്", "പരാതി", "ഓഫീസർ"],
  },
};

function matches(text: string, word: string, latin: boolean): boolean {
  const w = normalizeText(word);
  if (!latin) return text.includes(w);
  return new RegExp(`(^|\\s)${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`).test(text);
}

/** "rti" or "letter" from a spoken or typed answer; null when unclear or both. */
export function parsePurpose(text: string, lang: Lang): Purpose | null {
  const t = normalizeText(text);
  const hit = (p: Purpose): boolean =>
    [...WORDS[p][lang], ...WORDS[p].en].some((w) => matches(t, w, /^[a-z ]+$/.test(w)));
  const rti = hit("rti");
  const letter = hit("letter");
  if (rti === letter) return null;
  return rti ? "rti" : "letter";
}
