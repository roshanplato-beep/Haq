import { describe, expect, it } from "vitest";
import { detectScriptLanguage, detectSpeakingLang, greetingLanguage, languageSwitch } from "@/lib/detectLang";
import { parsePurpose } from "@/lib/purpose";
import { buildLetter, buildLetterInstructions, docText } from "@/lib/documents";
import { DEMO_PEOPLE } from "@/lib/demo";
import { LANGS, type CaseDetails } from "@/lib/types";

describe("language is detected from what the person says", () => {
  it.each([
    ["என் ஓய்வூதியம் நின்றுவிட்டது", "ta"],
    ["मेरी पेंशन रुक गई है", "hi"],
    ["నా పెన్షన్ ఆగిపోయింది", "te"],
    ["My pension has stopped", "en"],
    ["मेरा RC-2025-4512 नंबर वाला आवेदन", "hi"], // a Latin code inside Hindi speech stays Hindi
  ] as const)("%s → %s", (text, lang) => {
    expect(detectSpeakingLang(text)).toBe(lang);
  });

  it("each demo person's story is detected as their language", () => {
    for (const p of DEMO_PEOPLE) expect(detectSpeakingLang(p.answers.story ?? ""), p.id).toBe(p.lang);
  });

  it("Kannada and Malayalam are recognised but are not speaking languages", () => {
    expect(detectScriptLanguage("ನನ್ನ ಪಿಂಚಣಿ ನಿಂತಿದೆ")).toBe("kn");
    expect(detectSpeakingLang("ನನ್ನ ಪಿಂಚಣಿ ನಿಂತಿದೆ")).toBeNull();
    expect(detectSpeakingLang("എന്റെ പെൻഷൻ നിന്നു")).toBeNull();
  });

  it("digits and punctuation alone tell nothing; the speech service's report is used then", () => {
    expect(detectSpeakingLang("4512 ...")).toBeNull();
    expect(detectSpeakingLang("4512", "ta")).toBe("ta");
    expect(detectSpeakingLang("", "kn")).toBeNull();
  });

  it("the script of the words wins over a different reported language", () => {
    expect(detectSpeakingLang("मेरी पेंशन", "en")).toBe("hi");
  });
});

describe("RTI application or letter", () => {
  it.each([
    ["an RTI application", "en", "rti"],
    ["write a letter to the officer", "en", "letter"],
    ["आरटीआई आवेदन", "hi", "rti"],
    ["अधिकारी को पत्र", "hi", "letter"],
    ["தகவல் அறியும் விண்ணப்பம்", "ta", "rti"],
    ["அதிகாரிக்கு கடிதம்", "ta", "letter"],
    ["సమాచారం కావాలి", "te", "rti"],
    ["అధికారికి లేఖ రాయండి", "te", "letter"],
  ] as const)("%s → %s", (text, lang, expected) => {
    expect(parsePurpose(text, lang)).toBe(expected);
  });
  it("is unclear when it names neither or both", () => {
    expect(parsePurpose("hello", "en")).toBeNull();
    expect(parsePurpose("RTI or letter", "en")).toBeNull();
  });
});

describe("the letter to the officer", () => {
  const d: CaseDetails = {
    purpose: "letter",
    category: "scholarship",
    scheme: "scholarship",
    state: "TG",
    district: "Warangal",
    appliedMonth: 6,
    appliedYear: 2025,
    applicationNumber: null,
    name: "Saroja",
    relationType: "husband",
    relationName: "Ramesh",
    village: "Hanamkonda",
  };

  it("asks the District Collector to decide the pending application", () => {
    const text = docText(buildLetter(d, "en"));
    expect(text).toContain("To\nThe District Collector\nWarangal, Telangana");
    expect(text).toContain("Subject: Request to decide my application for scholarship, submitted on or around June 2025");
    expect(text).toContain("I, Saroja, husband's name Ramesh, of Hanamkonda, applied for scholarship in June 2025.");
    expect(text).not.toContain("application number is");
    expect(docText(buildLetter({ ...d, applicationNumber: "SC-77" }, "en"))).toContain("My application number is SC-77.");
  });

  it("makes no legal claims (no sections, no time limits)", () => {
    for (const lang of LANGS) {
      const text = docText(buildLetter(d, lang)) + docText(buildLetterInstructions(d, lang));
      expect(text, lang).not.toMatch(/\d+\(\d+\)/);
      expect(text, lang).not.toMatch(/\b30\b/);
    }
  });

  it("fills in every language with no placeholder left, for a named other scheme too", () => {
    const other: CaseDetails = { ...d, category: "other_scheme", scheme: "other_scheme", schemeName: "PM Awas Yojana", applicationNumber: "A1" };
    for (const lang of LANGS) {
      for (const details of [d, other]) {
        const text = docText(buildLetter(details, lang)) + docText(buildLetterInstructions(details, lang));
        expect(text, lang).not.toMatch(/\{\{|\}\}/);
      }
      expect(docText(buildLetter(other, lang))).toContain("PM Awas Yojana");
    }
  });

  it("does not need the BPL answer", () => {
    expect(() => buildLetter(d, "en")).not.toThrow();
  });
});

describe("mixed speech: English words inside Tamil, Hindi or Telugu", () => {
  it.each([
    ["என் pension இன்னும் வரவில்லை", "ta"],
    ["मेरी pension रुक गई है", "hi"],
    ["నా pension ఇంకా రాలేదు", "te"],
    ["mera pension band ho gaya hai", "hi"],
    ["en appa oda pension innum varala", "ta"],
    ["naa pinchan inka raaledu", "te"],
    ["My pension has not come for six months", "en"],
    ["I applied for a ration card in March", "en"],
  ] as const)("%s → %s", (text, lang) => {
    expect(detectSpeakingLang(text)).toBe(lang);
  });
});

describe("any language at any time", () => {
  it("a greeting alone tells the language", () => {
    expect(greetingLanguage("Vanakkam")).toBe("ta");
    expect(greetingLanguage("namaste ji")).toBe("hi");
    expect(greetingLanguage("నమస్కారం")).toBe("te");
    expect(greetingLanguage("Hello!")).toBe("en");
    expect(greetingLanguage("vanakkam en pension varala")).toBeNull();
    expect(detectSpeakingLang("vanakkam")).toBe("ta");
  });
  it("switches on a clear change, not on an English name or place", () => {
    expect(languageSwitch("what is RTI", "ta", true)).toBe("en");
    expect(languageSwitch("ஆர்டிஐனா என்ன?", "en", true)).toBe("ta");
    expect(languageSwitch("mera pension band ho gaya", "ta", false)).toBe("hi");
    expect(languageSwitch("Ravi Kumar", "ta", false)).toBeNull();
    expect(languageSwitch("Gomti Nagar Lucknow", "hi", false)).toBeNull();
    expect(languageSwitch("என் பெயர் லட்சுமி", "ta", false)).toBeNull();
  });
});
