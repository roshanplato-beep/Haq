/** Core domain types shared by every part of Haq. */

export const LANGS = ["hi", "ta", "te", "kn", "ml", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** BCP-47 tags sent to speech engines for each language. */
export const SPEECH_TAGS: Record<Lang, string> = {
  hi: "hi-IN",
  ta: "ta-IN",
  te: "te-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  en: "en-IN",
};

/** Each language's name written in its own script (shown on the first screen). */
export const LANG_SELF_NAMES: Record<Lang, string> = {
  hi: "हिन्दी",
  ta: "தமிழ்",
  te: "తెలుగు",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
  en: "English",
};

export const STATES = ["TN", "KA", "KL", "TG", "AP", "DL", "UP", "BR"] as const;
export type StateCode = (typeof STATES)[number];

export const CATEGORIES = ["pension", "ration_card", "scholarship", "certificate"] as const;
export type Category = (typeof CATEGORIES)[number];

export const SCHEMES = [
  "pension_old_age",
  "pension_widow",
  "pension_disability",
  "ration_card",
  "scholarship",
  "certificate_income",
  "certificate_caste",
  "certificate_residence",
] as const;
export type Scheme = (typeof SCHEMES)[number];

export const SCHEME_CATEGORY: Record<Scheme, Category> = {
  pension_old_age: "pension",
  pension_widow: "pension",
  pension_disability: "pension",
  ration_card: "ration_card",
  scholarship: "scholarship",
  certificate_income: "certificate",
  certificate_caste: "certificate",
  certificate_residence: "certificate",
};

/** Schemes to choose from once the category is known. Single-scheme categories resolve at once. */
export const CATEGORY_SCHEMES: Record<Category, readonly Scheme[]> = {
  pension: ["pension_old_age", "pension_widow", "pension_disability"],
  ration_card: ["ration_card"],
  scholarship: ["scholarship"],
  certificate: ["certificate_income", "certificate_caste", "certificate_residence"],
};

export type RelationType = "father" | "husband";

/** Details collected in the interview. `applicationNumber: null` means "I don't know". */
export interface CaseDetails {
  story?: string;
  category?: Category;
  scheme?: Scheme;
  state?: StateCode;
  district?: string;
  appliedMonth?: number; // 1-12
  appliedYear?: number;
  applicationNumber?: string | null;
  name?: string;
  relationType?: RelationType;
  relationName?: string;
  village?: string;
  bpl?: boolean;
}

/** Fields the person can correct at read-back. */
export const FIX_FIELDS = [
  "scheme",
  "state",
  "district",
  "monthYear",
  "applicationNumber",
  "name",
  "relationName",
  "village",
  "bpl",
] as const;
export type FixField = (typeof FIX_FIELDS)[number];

export type Command = "repeat" | "back" | "restart" | "slower";

/** Date-only value in the form YYYY-MM-DD (Indian calendar dates; no time zone). */
export type IsoDate = string;
