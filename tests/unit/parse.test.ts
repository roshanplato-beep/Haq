import { describe, expect, it } from "vitest";
import type { Category, Command, Lang, Scheme, StateCode } from "@/lib/types";
import { LANGS, STATES } from "@/lib/types";
import lexicon from "@data/lexicon.json";
import {
  cleanName,
  cleanPlace,
  detectScheme,
  isDontKnow,
  normalizeText,
  parseApplicationNumber,
  parseCommand,
  parseFixField,
  parseMonthYear,
  parseRelationType,
  parseState,
  parseYesNo,
} from "@/lib/parse";

const TODAY = "2026-11-30";

interface LangCase {
  lang: Lang;
  scheme: {
    pension: string;
    ration_card: string;
    scholarship: string;
    certificate: string;
    pensionSub: [string, Scheme];
    certificateSub: [string, Scheme];
  };
  /** Month name with a year, and its expected month/year. */
  monthWithYear: [string, number, number];
  /** Month name alone that is not after November (stays in 2026). */
  monthThisYear: [string, number];
  /** "December" alone: after November 2026, so December 2025. */
  december: string;
  dontKnow: string;
  aName: string;
  yes: string;
  no: string;
  commands: Record<Command, string>;
  longSentence: string;
  states: Record<StateCode, string>;
}

const CASES: LangCase[] = [
  {
    lang: "hi",
    scheme: {
      pension: "मेरी पेंशन बंद हो गई है",
      ration_card: "राशन कार्ड अभी तक नहीं मिला",
      scholarship: "बेटी की छात्रवृत्ति नहीं आई",
      certificate: "प्रमाण पत्र नहीं बना",
      pensionSub: ["विधवा पेंशन नहीं मिल रही", "pension_widow"],
      certificateSub: ["जाति प्रमाण पत्र के लिए आवेदन किया", "certificate_caste"],
    },
    monthWithYear: ["जनवरी 2025", 1, 2025],
    monthThisYear: ["मार्च", 3],
    december: "दिसंबर",
    dontKnow: "मुझे नहीं पता",
    aName: "राजेश कुमार",
    yes: "हाँ",
    no: "नहीं",
    commands: { repeat: "फिर से बोलो", back: "पीछे जाओ", restart: "फिर से शुरू करो", slower: "धीरे बोलो" },
    longSentence: "मैंने पिछले साल आवेदन दिया था और फिर से पूछा लेकिन कुछ नहीं हुआ",
    states: {
      TN: "तमिलनाडु",
      KA: "कर्नाटक",
      KL: "केरल",
      TG: "तेलंगाना",
      AP: "आंध्र प्रदेश",
      DL: "दिल्ली",
      UP: "उत्तर प्रदेश",
      BR: "बिहार",
    },
  },
  {
    lang: "ta",
    scheme: {
      pension: "எனக்கு ஓய்வூதியம் வரவில்லை",
      ration_card: "குடும்ப அட்டை இன்னும் கிடைக்கவில்லை",
      scholarship: "என் மகளுக்கு ஸ்காலர்ஷிப் வரவில்லை",
      certificate: "சான்றிதழ் இன்னும் கிடைக்கவில்லை",
      pensionSub: ["முதியோர் உதவித்தொகை நின்றுவிட்டது", "pension_old_age"],
      certificateSub: ["வருமான சான்றிதழ் கிடைக்கவில்லை", "certificate_income"],
    },
    monthWithYear: ["மார்ச் 2025", 3, 2025],
    monthThisYear: ["ஜூன்", 6],
    december: "டிசம்பர்",
    dontKnow: "தெரியாது",
    aName: "லட்சுமி",
    yes: "ஆம்",
    no: "இல்லை",
    commands: {
      repeat: "திரும்ப சொல்லுங்க",
      back: "பின்னால் போ",
      restart: "மீண்டும் தொடங்கு",
      slower: "மெதுவாக பேசுங்க",
    },
    longSentence: "நான் போன வருஷம் விண்ணப்பித்தேன் மீண்டும் கேட்டேன் ஆனால் எதுவும் வரவில்லை",
    states: {
      TN: "தமிழ்நாடு",
      KA: "கர்நாடகா",
      KL: "கேரளா",
      TG: "தெலங்கானா",
      AP: "ஆந்திரப் பிரதேசம்",
      DL: "டெல்லி",
      UP: "உத்தரப் பிரதேசம்",
      BR: "பீகார்",
    },
  },
  {
    lang: "te",
    scheme: {
      pension: "నా పెన్షన్ రావడం లేదు",
      ration_card: "రేషన్ కార్డు ఇంకా రాలేదు",
      scholarship: "మా అమ్మాయికి స్కాలర్‌షిప్ రాలేదు",
      certificate: "సర్టిఫికేట్ ఇంకా రాలేదు",
      pensionSub: ["వితంతు పింఛను ఆగిపోయింది", "pension_widow"],
      certificateSub: ["కుల ధ్రువీకరణ పత్రం రాలేదు", "certificate_caste"],
    },
    monthWithYear: ["జనవరి 2024", 1, 2024],
    monthThisYear: ["మార్చి", 3],
    december: "డిసెంబర్",
    dontKnow: "తెలియదు",
    aName: "రాము",
    yes: "అవును",
    no: "కాదు",
    commands: {
      repeat: "మళ్ళీ చెప్పు",
      back: "వెనక్కి వెళ్ళు",
      restart: "మొదటి నుండి",
      slower: "నెమ్మదిగా చెప్పు",
    },
    longSentence: "నేను గత సంవత్సరం దరఖాస్తు చేశాను మళ్ళీ మళ్ళీ అడిగినా ఏమీ రాలేదు",
    states: {
      TN: "తమిళనాడు",
      KA: "కర్ణాటక",
      KL: "కేరళ",
      TG: "తెలంగాణ",
      AP: "ఆంధ్రప్రదేశ్",
      DL: "ఢిల్లీ",
      UP: "ఉత్తర ప్రదేశ్",
      BR: "బీహార్",
    },
  },
  {
    lang: "kn",
    scheme: {
      pension: "ನನ್ನ ಪಿಂಚಣಿ ಬರುತ್ತಿಲ್ಲ",
      ration_card: "ಪಡಿತರ ಚೀಟಿ ಇನ್ನೂ ಸಿಕ್ಕಿಲ್ಲ",
      scholarship: "ನನ್ನ ಮಗಳಿಗೆ ವಿದ್ಯಾರ್ಥಿ ವೇತನ ಬಂದಿಲ್ಲ",
      certificate: "ಪ್ರಮಾಣ ಪತ್ರ ಸಿಕ್ಕಿಲ್ಲ",
      pensionSub: ["ವಿಧವಾ ಪಿಂಚಣಿ ನಿಂತುಹೋಗಿದೆ", "pension_widow"],
      certificateSub: ["ಆದಾಯ ಪ್ರಮಾಣ ಪತ್ರ ಸಿಕ್ಕಿಲ್ಲ", "certificate_income"],
    },
    monthWithYear: ["ಏಪ್ರಿಲ್ 2025", 4, 2025],
    monthThisYear: ["ಮಾರ್ಚ್", 3],
    december: "ಡಿಸೆಂಬರ್",
    dontKnow: "ಗೊತ್ತಿಲ್ಲ",
    aName: "ರಾಮು",
    yes: "ಹೌದು",
    no: "ಇಲ್ಲ",
    commands: {
      repeat: "ಮತ್ತೆ ಹೇಳಿ",
      back: "ಹಿಂದೆ ಹೋಗಿ",
      restart: "ಮೊದಲಿನಿಂದ",
      slower: "ನಿಧಾನವಾಗಿ ಹೇಳಿ",
    },
    longSentence: "ನಾನು ಕಳೆದ ವರ್ಷ ಅರ್ಜಿ ಹಾಕಿದೆ ಆದರೆ ಮತ್ತೆ ಮತ್ತೆ ಕೇಳಿದರೂ ಏನೂ ಆಗಿಲ್ಲ",
    states: {
      TN: "ತಮಿಳುನಾಡು",
      KA: "ಕರ್ನಾಟಕ",
      KL: "ಕೇರಳ",
      TG: "ತೆಲಂಗಾಣ",
      AP: "ಆಂಧ್ರ ಪ್ರದೇಶ",
      DL: "ದೆಹಲಿ",
      UP: "ಉತ್ತರ ಪ್ರದೇಶ",
      BR: "ಬಿಹಾರ",
    },
  },
  {
    lang: "ml",
    scheme: {
      pension: "എന്റെ പെൻഷൻ കിട്ടുന്നില്ല",
      ration_card: "റേഷൻ കാർഡ് ഇതുവരെ കിട്ടിയില്ല",
      scholarship: "മകൾക്ക് സ്കോളർഷിപ്പ് കിട്ടിയില്ല",
      certificate: "സർട്ടിഫിക്കറ്റ് കിട്ടിയില്ല",
      pensionSub: ["വിധവ പെൻഷൻ നിന്നുപോയി", "pension_widow"],
      certificateSub: ["ജാതി സർട്ടിഫിക്കറ്റ് കിട്ടിയില്ല", "certificate_caste"],
    },
    monthWithYear: ["ഏപ്രിൽ 2025", 4, 2025],
    monthThisYear: ["മാർച്ച്", 3],
    december: "ഡിസംബർ",
    dontKnow: "അറിയില്ല",
    aName: "രാമു",
    yes: "അതെ",
    no: "ഇല്ല",
    commands: {
      repeat: "വീണ്ടും പറയൂ",
      back: "പിന്നോട്ട് പോകൂ",
      restart: "ആദ്യം മുതൽ",
      slower: "പതുക്കെ പറയൂ",
    },
    longSentence: "ഞാൻ കഴിഞ്ഞ വർഷം അപേക്ഷിച്ചു പക്ഷേ വീണ്ടും വീണ്ടും ചോദിച്ചിട്ടും ഒന്നും കിട്ടിയില്ല",
    states: {
      TN: "തമിഴ്നാട്",
      KA: "കർണാടക",
      KL: "കേരളം",
      TG: "തെലങ്കാന",
      AP: "ആന്ധ്രാപ്രദേശ്",
      DL: "ഡൽഹി",
      UP: "ഉത്തർപ്രദേശ്",
      BR: "ബീഹാർ",
    },
  },
  {
    lang: "en",
    scheme: {
      pension: "My pension has stopped",
      ration_card: "I applied for a ration card",
      scholarship: "My daughter's scholarship did not come",
      certificate: "I am still waiting for my certificate",
      pensionSub: ["The old age pension stopped", "pension_old_age"],
      certificateSub: ["Caste certificate is pending", "certificate_caste"],
    },
    monthWithYear: ["March 2025", 3, 2025],
    monthThisYear: ["march", 3],
    december: "December",
    dontKnow: "I don't know",
    aName: "Ravi Kumar",
    yes: "yes",
    no: "no",
    commands: { repeat: "say again", back: "go back", restart: "start over", slower: "slower please" },
    longSentence: "I applied last year and asked again and again but nothing happened",
    states: {
      TN: "Tamil Nadu",
      KA: "Karnataka",
      KL: "Kerala",
      TG: "Telangana",
      AP: "Andhra Pradesh",
      DL: "Delhi",
      UP: "Uttar Pradesh",
      BR: "Bihar",
    },
  },
];

const COMMANDS: readonly Command[] = ["repeat", "back", "restart", "slower"];
const CATEGORY_KEYS = ["pension", "ration_card", "scholarship", "certificate"] as const satisfies readonly Category[];
const SINGLE_SCHEME: Partial<Record<Category, Scheme>> = { ration_card: "ration_card", scholarship: "scholarship" };

describe("lexicon", () => {
  it("has a native-speaker review note", () => {
    expect(lexicon._note).toMatch(/native/i);
  });

  it.each(LANGS)("%s has twelve months and every state", (lang) => {
    expect(lexicon[lang].months).toHaveLength(12);
    for (const s of STATES) expect(lexicon[lang].states[s].length).toBeGreaterThan(0);
  });
});

describe.each(CASES)("language $lang", (c) => {
  describe("detectScheme", () => {
    it.each(CATEGORY_KEYS)("finds category %s", (category) => {
      const expected: { category: Category; scheme?: Scheme } = { category };
      const single = SINGLE_SCHEME[category];
      if (single) expected.scheme = single;
      expect(detectScheme(c.scheme[category], c.lang)).toEqual(expected);
    });

    it("finds a pension subtype", () => {
      const [text, scheme] = c.scheme.pensionSub;
      expect(detectScheme(text, c.lang)).toEqual({ category: "pension", scheme });
    });

    it("finds a certificate subtype", () => {
      const [text, scheme] = c.scheme.certificateSub;
      expect(detectScheme(text, c.lang)).toEqual({ category: "certificate", scheme });
    });
  });

  describe("parseMonthYear", () => {
    it("reads a native month name with a year", () => {
      const [text, month, year] = c.monthWithYear;
      expect(parseMonthYear(text, c.lang, TODAY)).toEqual({ month, year });
    });

    it("places a month without a year in the current year when it is not after today", () => {
      const [text, month] = c.monthThisYear;
      expect(parseMonthYear(text, c.lang, TODAY)).toEqual({ month, year: 2026 });
    });

    it("places a later month in the previous year (year boundary)", () => {
      expect(parseMonthYear(c.december, c.lang, TODAY)).toEqual({ month: 12, year: 2025 });
    });

    it("rejects a future year", () => {
      expect(parseMonthYear(`${c.monthWithYear[0].split(" ")[0] ?? ""} 2027`, c.lang, TODAY)).toBeNull();
    });
  });

  it("isDontKnow is true on the phrase and false on a name", () => {
    expect(isDontKnow(c.dontKnow, c.lang)).toBe(true);
    expect(isDontKnow(c.aName, c.lang)).toBe(false);
  });

  it("parseYesNo reads yes and no", () => {
    expect(parseYesNo(c.yes, c.lang)).toBe("yes");
    expect(parseYesNo(c.no, c.lang)).toBe("no");
    expect(parseYesNo(c.aName, c.lang)).toBeNull();
  });

  it.each(COMMANDS)("parseCommand recognises %s", (command) => {
    expect(parseCommand(c.commands[command], c.lang)).toBe(command);
  });

  it("parseCommand ignores a long sentence", () => {
    expect(parseCommand(c.longSentence, c.lang)).toBeNull();
  });

  it.each(STATES)("parseState finds %s", (state) => {
    expect(parseState(c.states[state], c.lang)).toBe(state);
  });
});

describe("normalizeText", () => {
  it.each([
    ["Devanagari", "२०२५", "2025"],
    ["Tamil", "௨௦௨௫", "2025"],
    ["Telugu", "౨౦౨౫", "2025"],
    ["Kannada", "೨೦೨೫", "2025"],
    ["Malayalam", "൨൦൨൫", "2025"],
  ])("converts %s digits", (_script, input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it("lowercases Latin, strips punctuation, keeps hyphen and slash, collapses spaces", () => {
    expect(normalizeText("  Hello,   World!  RC-2025/45. ")).toBe("hello world rc-2025/45");
  });

  it("strips Devanagari danda and keeps marks", () => {
    expect(normalizeText("राशन कार्ड नहीं मिला।")).toBe("राशन कार्ड नहीं मिला");
  });

  it("turns old-style Malayalam chillu into atomic letters and drops joiners", () => {
    expect(normalizeText("പെന്‍ഷന്‍")).toBe("പെൻഷൻ");
    expect(normalizeText("స్కాలర్‌షిప్")).toBe("స్కాలర్షిప్");
  });

  it("removes apostrophes without splitting words", () => {
    expect(normalizeText("I don't know")).toBe("i dont know");
  });
});

describe("parseMonthYear: other forms", () => {
  it.each([
    ["3/2025", { month: 3, year: 2025 }],
    ["03-2025", { month: 3, year: 2025 }],
    ["2025-03", { month: 3, year: 2025 }],
    ["15/03/2025", { month: 3, year: 2025 }],
    ["applied on 2025-03-15", { month: 3, year: 2025 }],
    ["११/२०२६", { month: 11, year: 2026 }],
  ])("numeric %s", (text, expected) => {
    expect(parseMonthYear(text, "en", TODAY)).toEqual(expected);
  });

  it.each([
    ["13/2025"],
    ["2027-01"],
    ["12/2026"],
    ["March 2027"],
    ["December 2026"],
    ["March 1999"],
    ["मुझे याद नहीं"],
    ["I may have applied"],
  ])("returns null for %s", (text) => {
    expect(parseMonthYear(text, "en", TODAY)).toBeNull();
  });

  it.each<[string, Lang]>([
    ["मार्च २०२५", "hi"],
    ["மார்ச் ௨௦௨௫", "ta"],
    ["మార్చి ౨౦౨౫", "te"],
    ["ಮಾರ್ಚ್ ೨೦೨೫", "kn"],
    ["മാർച്ച് ൨൦൨൫", "ml"],
  ])("reads Indic digits in %s", (text, lang) => {
    expect(parseMonthYear(text, lang, TODAY)).toEqual({ month: 3, year: 2025 });
  });

  it("accepts the current month and rejects a later month this year", () => {
    expect(parseMonthYear("November 2026", "en", TODAY)).toEqual({ month: 11, year: 2026 });
    expect(parseMonthYear("this year December", "en", TODAY)).toBeNull();
  });

  it("uses a two-digit year only next to a month name", () => {
    expect(parseMonthYear("March 25", "en", TODAY)).toEqual({ month: 3, year: 2025 });
    expect(parseMonthYear("25", "en", TODAY)).toBeNull();
  });

  it("prefers a four-digit year over a day number", () => {
    expect(parseMonthYear("March 15 2025", "en", TODAY)).toEqual({ month: 3, year: 2025 });
    expect(parseMonthYear("15 मार्च 2024", "hi", TODAY)).toEqual({ month: 3, year: 2024 });
  });

  it("handles last year and this year", () => {
    expect(parseMonthYear("last year March", "en", TODAY)).toEqual({ month: 3, year: 2025 });
    expect(parseMonthYear("पिछले साल मार्च", "hi", TODAY)).toEqual({ month: 3, year: 2025 });
    expect(parseMonthYear("இந்த வருஷம் ஜனவரி", "ta", TODAY)).toEqual({ month: 1, year: 2026 });
  });

  it("handles the year boundary relative to another today", () => {
    expect(parseMonthYear("February", "en", "2026-01-15")).toEqual({ month: 2, year: 2025 });
    expect(parseMonthYear("जनवरी", "hi", "2026-01-15")).toEqual({ month: 1, year: 2026 });
  });

  it("treats weak abbreviations carefully", () => {
    expect(parseMonthYear("may 2025", "en", TODAY)).toEqual({ month: 5, year: 2025 });
    expect(parseMonthYear("Sep", "en", TODAY)).toEqual({ month: 9, year: 2026 });
    expect(parseMonthYear("Feb", "en", TODAY)).toEqual({ month: 2, year: 2026 });
  });

  it("returns null for a bad today value", () => {
    expect(parseMonthYear("March 2025", "en", "yesterday")).toBeNull();
  });
});

describe("detectScheme: rules", () => {
  it("returns {} when nothing matches", () => {
    expect(detectScheme("मेरा काम नहीं हो रहा", "hi")).toEqual({});
    expect(detectScheme("", "en")).toEqual({});
  });

  it("returns {} when two categories tie", () => {
    expect(detectScheme("pension and ration card", "en")).toEqual({});
  });

  it("a subtype word alone gives the scheme", () => {
    expect(detectScheme("widow", "en")).toEqual({ category: "pension", scheme: "pension_widow" });
    expect(detectScheme("मैं विधवा हूँ", "hi")).toEqual({ category: "pension", scheme: "pension_widow" });
  });

  it("finds English words mixed into another language", () => {
    expect(detectScheme("मेरी pension नहीं आई", "hi")).toEqual({ category: "pension" });
    expect(detectScheme("என் ration card வரவில்லை", "ta")).toEqual({
      category: "ration_card",
      scheme: "ration_card",
    });
    expect(detectScheme("income certificate வரவில்லை", "ta")).toEqual({
      category: "certificate",
      scheme: "certificate_income",
    });
  });

  it("does not see 'age' inside other words", () => {
    expect(detectScheme("my package and my age", "en")).toEqual({});
  });

  it("does not read Hindi आय inside आया", () => {
    expect(detectScheme("वह आया था", "hi")).toEqual({});
  });

  it("returns only the category when two subtypes are named", () => {
    expect(detectScheme("income and caste certificate", "en")).toEqual({ category: "certificate" });
  });

  it("a category word outweighs a stray subtype word", () => {
    expect(detectScheme("scholarship for my caste", "en")).toEqual({
      category: "scholarship",
      scheme: "scholarship",
    });
  });

  it("recognises Malayalam compounds", () => {
    expect(detectScheme("ക്ഷേമപെൻഷൻ കിട്ടിയില്ല", "ml")).toEqual({ category: "pension" });
  });
});

describe("parseState: traps and cities", () => {
  it("Andhra Pradesh does not match inside Uttar Pradesh", () => {
    expect(parseState("Uttar Pradesh", "en")).toBe("UP");
    expect(parseState("उत्तर प्रदेश", "hi")).toBe("UP");
    expect(parseState("Andhra Pradesh", "en")).toBe("AP");
  });

  it("Pradesh alone is not a state", () => {
    expect(parseState("Pradesh", "en")).toBeNull();
    expect(parseState("Madhya Pradesh", "en")).toBeNull();
    expect(parseState("मध्य प्रदेश", "hi")).toBeNull();
  });

  it("abbreviations are case-sensitive unless they are the whole answer", () => {
    expect(parseState("TN", "en")).toBe("TN");
    expect(parseState("I live in UP", "en")).toBe("UP");
    expect(parseState("up", "en")).toBe("UP");
    expect(parseState("I will not give up", "en")).toBeNull();
  });

  it("two different states make it unsure", () => {
    expect(parseState("Bihar or Delhi", "en")).toBeNull();
  });

  it.each<[string, StateCode]>([
    ["Chennai", "TN"],
    ["Madurai", "TN"],
    ["Coimbatore", "TN"],
    ["Bengaluru", "KA"],
    ["Bangalore", "KA"],
    ["Mysuru", "KA"],
    ["Thiruvananthapuram", "KL"],
    ["Kochi", "KL"],
    ["Hyderabad", "TG"],
    ["Warangal", "TG"],
    ["Visakhapatnam", "AP"],
    ["Vijayawada", "AP"],
    ["New Delhi", "DL"],
    ["Lucknow", "UP"],
    ["Kanpur", "UP"],
    ["Varanasi", "UP"],
    ["Patna", "BR"],
    ["Gaya", "BR"],
    ["मदुरै", "TN"],
    ["சென்னையில் வேலை செய்கிறேன்", "TN"],
    ["మదురై", "TN"],
    ["ಮೈಸೂರು", "KA"],
    ["കൊച്ചിയിൽ", "KL"],
    ["హైదరాబాద్‌లో", "TG"],
    ["విజయవాడ", "AP"],
    ["लखनऊ", "UP"],
    ["వారణాసి", "UP"],
    ["പട്നയിൽ", "BR"],
    ["गयाजी", "BR"],
    ["ಗಯಾ", "BR"],
  ])("city %s -> %s", (city, state) => {
    expect(parseState(city, "en")).toBe(state);
  });

  it("Hindi गया (went) is not the city Gaya", () => {
    expect(parseState("पेंशन बंद हो गया", "hi")).toBeNull();
    expect(parseState("pension band ho gaya", "hi")).toBeNull();
    expect(parseState("गया", "hi")).toBe("BR");
  });
});

describe("parseYesNo: traps", () => {
  it.each<[string, Lang, "yes" | "no" | null]>([
    ["जी हाँ", "hi", "yes"],
    ["हां", "hi", "yes"],
    ["जी नहीं", "hi", "no"],
    ["सही नहीं है", "hi", "no"],
    ["हाँ नहीं", "hi", null],
    ["not correct", "en", "no"],
    ["yes that is right", "en", "yes"],
    ["சரி இல்லை", "ta", "no"],
    ["ஆமாம்", "ta", "yes"],
    ["ശരിയല്ല", "ml", "no"],
    ["ಸರಿ", "kn", "yes"],
    ["ಇಲ್ಲಿ", "kn", null],
    ["లేదు", "te", "no"],
    ["ok", "ta", "yes"],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(parseYesNo(text, lang)).toBe(expected);
  });
});

describe("isDontKnow: more phrases", () => {
  it.each<[string, Lang]>([
    ["पता नहीं", "hi"],
    ["मालूम नहीं", "hi"],
    ["தெரியல", "ta"],
    ["తెలీదు", "te"],
    ["ಗೊತ್ತು ಇಲ್ಲ", "kn"],
    ["dont know", "ta"],
    ["no idea", "en"],
    ["not known", "en"],
  ])("%s (%s)", (text, lang) => {
    expect(isDontKnow(text, lang)).toBe(true);
  });

  it("is false on a plain number", () => {
    expect(isDontKnow("RC-2025-4512", "en")).toBe(false);
  });
});

describe("parseCommand: more", () => {
  it.each<[string, Lang, Command | null]>([
    ["repeat", "hi", "repeat"],
    ["again", "en", "repeat"],
    ["back", "en", "back"],
    ["restart", "ta", "restart"],
    ["start again", "en", "restart"],
    ["दोहराओ", "hi", "repeat"],
    ["शुरू से", "hi", "restart"],
    ["மீண்டும்", "ta", "repeat"],
    ["మళ్ళీ మొదలు పెట్టు", "te", "restart"],
    ["வேணும்", "ta", null],
    ["I applied again", "en", null],
    ["back in March", "en", null],
    ["ಆರು ತಿಂಗಳ ಹಿಂದೆ", "kn", null],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(parseCommand(text, lang)).toBe(expected);
  });
});

describe("parseRelationType", () => {
  it.each<[string, Lang, "father" | "husband" | null]>([
    ["पिता", "hi", "father"],
    ["पति", "hi", "husband"],
    ["கணவர்", "ta", "husband"],
    ["அப்பா", "ta", "father"],
    ["నాన్న", "te", "father"],
    ["భర్త", "te", "husband"],
    ["ತಂದೆ", "kn", "father"],
    ["ಗಂಡ", "kn", "husband"],
    ["അച്ഛൻ", "ml", "father"],
    ["ഭർത്താവ്", "ml", "husband"],
    ["my father", "en", "father"],
    ["husband", "hi", "husband"],
    ["Lakshmi", "en", null],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(parseRelationType(text, lang)).toBe(expected);
  });
});

describe("parseFixField", () => {
  it.each<[string, Lang, string | null]>([
    ["नाम", "hi", "name"],
    ["पिता का नाम", "hi", "relationName"],
    ["father's name", "en", "relationName"],
    ["my name", "en", "name"],
    ["गाँव का नाम", "hi", "village"],
    ["जिला", "hi", "district"],
    ["மாவட்டம்", "ta", "district"],
    ["பெயர்", "ta", "name"],
    ["கணவர் பெயர்", "ta", "relationName"],
    ["ஊர்", "ta", "village"],
    ["రాష్ట్రం", "te", "state"],
    ["నెల", "te", "monthYear"],
    ["ಹೆಸರು", "kn", "name"],
    ["ಸಂಖ್ಯೆ", "kn", "applicationNumber"],
    ["ಯೋಜನೆ", "kn", "scheme"],
    ["വാർഡ്", "ml", "village"],
    ["സംസ്ഥാനം", "ml", "state"],
    ["നമ്പർ", "ml", "applicationNumber"],
    ["महीना", "hi", "monthYear"],
    ["तारीख", "hi", "monthYear"],
    ["नंबर", "hi", "applicationNumber"],
    ["योजना", "hi", "scheme"],
    ["pension", "hi", "scheme"],
    ["BPL", "ta", "bpl"],
    ["गरीबी रेखा", "hi", "bpl"],
    ["राज्य", "hi", "state"],
    ["something else", "en", null],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(parseFixField(text, lang)).toBe(expected);
  });
});

describe("parseApplicationNumber", () => {
  it.each<[string, Lang, string | null]>([
    ["RC-2025-4512", "hi", "RC-2025-4512"],
    ["my application number is rc-2025-4512", "en", "RC-2025-4512"],
    ["आवेदन संख्या ४५१२ है", "hi", "4512"],
    ["45 12 98", "en", "451298"],
    ["TN 2025 4512", "en", "TN 2025 4512"],
    ["எண் 4512", "ta", "4512"],
    ["rc/2025/77", "en", "RC/2025/77"],
    ["ಅರ್ಜಿ ಸಂಖ್ಯೆ ೭೭೮", "kn", "778"],
    ["അപേക്ഷ നമ്പർ ൪൫ ൧൨", "ml", "4512"],
    ["దరఖాస్తు సంఖ్య AP 99", "te", "AP 99"],
    ["मेरा नंबर नहीं पता", "hi", null],
    ["no", "en", null],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(parseApplicationNumber(text, lang)).toBe(expected);
  });
});

describe("cleanName", () => {
  it.each<[string, Lang, string]>([
    ["मेरा नाम राजेश कुमार है", "hi", "राजेश कुमार"],
    ["मेरे पिता का नाम रामलाल है।", "hi", "रामलाल"],
    ["லட்சுமி", "ta", "லட்சுமி"],
    ["என் பெயர் லட்சுமி", "ta", "லட்சுமி"],
    ["என் கணவர் பெயர் முருகன்", "ta", "முருகன்"],
    ["నా పేరు రాము", "te", "రాము"],
    ["ನನ್ನ ಹೆಸರು ರಾಮು", "kn", "ರಾಮು"],
    ["എന്റെ പേര് രാമു ആണ്", "ml", "രാമു"],
    ["My name is Ravi Kumar.", "en", "Ravi Kumar"],
    ["my father's name is Suresh", "en", "Suresh"],
    ["  R. Lakshmi  ", "en", "R. Lakshmi"],
    ["my name is", "en", ""],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(cleanName(text, lang)).toBe(expected);
  });
});

describe("cleanPlace", () => {
  it.each<[string, Lang, string]>([
    ["I live in Madurai", "en", "Madurai"],
    ["my village is Rampur", "en", "Rampur"],
    ["district is Madurai", "en", "Madurai"],
    ["Madurai district", "en", "Madurai"],
    ["मैं रामपुर में रहता हूँ", "hi", "रामपुर"],
    ["हमारा गाँव सीतापुर है", "hi", "सीतापुर"],
    ["எங்க ஊர் மேலூர்", "ta", "மேலூர்"],
    ["Rampur", "en", "Rampur"],
  ])("%s (%s) -> %s", (text, lang, expected) => {
    expect(cleanPlace(text, lang)).toBe(expected);
  });
});

describe("demo: Tamil", () => {
  const story =
    "என் கணவர் இறந்த பிறகு எனக்கு விதவை ஓய்வூதியம் வந்தது. இப்போது ஆறு மாதமாக ஓய்வூதியம் நின்றுவிட்டது.";

  it("works end to end", () => {
    expect(detectScheme(story, "ta")).toEqual({ category: "pension", scheme: "pension_widow" });
    expect(parseState("தமிழ்நாடு", "ta")).toBe("TN");
    expect(parseMonthYear("மார்ச் 2025", "ta", TODAY)).toEqual({ month: 3, year: 2025 });
    expect(isDontKnow("தெரியாது", "ta")).toBe(true);
    expect(cleanName("லட்சுமி", "ta")).toBe("லட்சுமி");
    expect(parseRelationType("கணவர்", "ta")).toBe("husband");
    expect(parseYesNo("ஆம்", "ta")).toBe("yes");
    expect(parseCommand(story, "ta")).toBeNull();
  });
});

describe("demo: Hindi", () => {
  const story =
    "मैं चेन्नई में काम करता हूँ। मैंने राशन कार्ड के लिए आवेदन दिया था लेकिन अभी तक कार्ड नहीं मिला।";

  it("works end to end", () => {
    expect(detectScheme(story, "hi")).toEqual({ category: "ration_card", scheme: "ration_card" });
    expect(parseState(story, "hi")).toBe("TN");
    expect(parseMonthYear("जनवरी 2025", "hi", TODAY)).toEqual({ month: 1, year: 2025 });
    expect(parseApplicationNumber("RC-2025-4512", "hi")).toBe("RC-2025-4512");
    expect(parseRelationType("पिता", "hi")).toBe("father");
    expect(parseYesNo("नहीं", "hi")).toBe("no");
    expect(parseYesNo("हाँ", "hi")).toBe("yes");
    expect(parseFixField("नाम", "hi")).toBe("name");
    expect(parseFixField("पिता का नाम", "hi")).toBe("relationName");
    expect(cleanName("मेरा नाम राजेश कुमार है", "hi")).toBe("राजेश कुमार");
    expect(parseCommand(story, "hi")).toBeNull();
  });
});

describe("ward numbers are kept in places", () => {
  it.each([
    ["वार्ड 37, पेरम्बूर", "hi", "वार्ड 37 पेरम्बूर"],
    ["Ward 12, Kankarbagh", "en", "Ward 12 Kankarbagh"],
    ["I live in ward 5", "en", "ward 5"],
  ] as const)("%s", (text, lang, expected) => {
    expect(cleanPlace(text, lang)).toBe(expected);
  });
});
