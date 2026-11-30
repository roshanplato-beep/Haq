import { z } from "zod";
import raw from "@data/legal.json";
import { LANGS, type Lang, type StateCode } from "@/lib/types";

/** Every legal statement the app makes must trace to one of these facts (see src/lib/legalRefs.ts). */
const FactSchema = z.object({
  statement: z.string().min(1),
  confirmed: z.boolean(),
  law: z.string(),
  section: z.string(),
  sourceUrl: z.string(),
  dateRead: z.string(),
  quote: z.string(),
  value: z.union([z.number(), z.string()]).optional(),
  notes: z.string().optional(),
});

const FeeSchema = z.object({
  confirmed: z.boolean(),
  amountInr: z.number().nullable(),
  rule: z.string(),
  sourceUrl: z.string(),
  notes: z.string().optional(),
});

const StateSchema = z.object({
  name: z.string(),
  officialLanguage: z.string(),
  officialLanguageConfirmed: z.boolean(),
  officialLanguageSource: z.string(),
  officialLanguageSection: z.string().optional(),
  applicationFee: FeeSchema,
  bplExemptionNotes: z.string().optional(),
  districtHeadOfficeName: z.string().nullable().optional(),
  districtHeadOfficeSource: z.string().optional(),
});

const LegalSchema = z.object({
  dateRead: z.string(),
  facts: z.record(z.string(), FactSchema),
  states: z.record(z.string(), StateSchema),
});

export type Fact = z.infer<typeof FactSchema>;
export type LegalData = z.infer<typeof LegalSchema>;

export const LEGAL: LegalData = LegalSchema.parse(raw);

export function fact(id: string): Fact | undefined {
  return LEGAL.facts[id];
}

/** True only when the fact exists, is marked confirmed and has an official source URL. */
export function isConfirmed(id: string): boolean {
  const f = LEGAL.facts[id];
  return f !== undefined && f.confirmed && f.sourceUrl.startsWith("http");
}

/** Numeric value of a confirmed fact, or undefined. */
export function factNumber(id: string): number | undefined {
  const f = LEGAL.facts[id];
  if (!f || !isConfirmed(id)) return undefined;
  return typeof f.value === "number" ? f.value : undefined;
}

function isLang(code: string): code is Lang {
  return (LANGS as readonly string[]).includes(code);
}

/**
 * Language for the office copy of the application.
 * Section 6(1) allows English, Hindi or the official language of the area. When the state's
 * official language is not confirmed from an official source we fall back to Hindi, which
 * Section 6(1) permits everywhere (only if that fact itself is confirmed; otherwise English).
 */
export function officeLanguage(state: StateCode): Lang {
  const s = LEGAL.states[state];
  if (s && s.officialLanguageConfirmed && s.officialLanguageSource.startsWith("http") && isLang(s.officialLanguage)) {
    return s.officialLanguage;
  }
  return isConfirmed("application_languages") ? "hi" : "en";
}

export type FeeInfo = { confirmed: true; amountInr: number; source: string } | { confirmed: false };

export function stateFee(state: StateCode): FeeInfo {
  const fee = LEGAL.states[state]?.applicationFee;
  if (fee && fee.confirmed && fee.amountInr !== null && fee.sourceUrl.startsWith("http")) {
    return { confirmed: true, amountInr: fee.amountInr, source: fee.sourceUrl };
  }
  return { confirmed: false };
}
