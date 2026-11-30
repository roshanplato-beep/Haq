import { fill } from "@/lib/fill";
import { isConfirmed, officeLanguage, stateFee } from "@/lib/legal";
import { LEGAL_REFS, type LegalRefKey } from "@/lib/legalRefs";
import { tpl, type Template } from "@/lib/templates";
import type { CaseDetails, IsoDate, Lang, Purpose, RelationType, Scheme, StateCode } from "@/lib/types";
import { displayDate } from "@/lib/deadline";

/** Details with every field the application needs. */
export interface CompleteDetails {
  purpose: Purpose;
  scheme: Scheme;
  schemeName?: string;
  state: StateCode;
  district: string;
  appliedMonth: number;
  appliedYear: number;
  applicationNumber: string | null;
  name: string;
  relationType: RelationType;
  relationName: string;
  village: string;
  bpl: boolean;
}

export function missingFields(d: CaseDetails): string[] {
  const missing: string[] = [];
  if (!d.scheme) missing.push("scheme");
  if (d.scheme === "other_scheme" && !d.schemeName) missing.push("schemeName");
  if (!d.state) missing.push("state");
  if (!d.district) missing.push("district");
  if (!d.appliedMonth || !d.appliedYear) missing.push("monthYear");
  if (d.applicationNumber === undefined) missing.push("applicationNumber");
  if (!d.name) missing.push("name");
  if (!d.relationType) missing.push("relationType");
  if (!d.relationName) missing.push("relationName");
  if (!d.village) missing.push("village");
  if ((d.purpose ?? "rti") === "rti" && d.bpl === undefined) missing.push("bpl");
  return missing;
}

export function complete(d: CaseDetails): CompleteDetails {
  if (
    !d.scheme || !d.state || !d.district || !d.appliedMonth || !d.appliedYear ||
    d.applicationNumber === undefined || !d.name || !d.relationType || !d.relationName ||
    !d.village || missingFields(d).length > 0
  ) {
    throw new Error(`Details incomplete: ${missingFields(d).join(", ")}`);
  }
  return {
    // Cases saved before letters existed are RTI applications.
    purpose: d.purpose ?? "rti",
    scheme: d.scheme,
    ...(d.schemeName ? { schemeName: d.schemeName } : {}),
    state: d.state,
    district: d.district,
    appliedMonth: d.appliedMonth,
    appliedYear: d.appliedYear,
    applicationNumber: d.applicationNumber,
    name: d.name,
    relationType: d.relationType,
    relationName: d.relationName,
    village: d.village,
    bpl: d.bpl ?? false,
  };
}

export interface DocBlock {
  /** Template path, e.g. "rti.item1", so tests and the legal check can trace each line. */
  key: string;
  text: string;
}

export interface BuiltDoc {
  lang: Lang;
  blocks: DocBlock[];
}

/** A legal sentence is included only when every fact behind it is confirmed. */
function legalOk(key: LegalRefKey): boolean {
  return LEGAL_REFS[key].every((id) => isConfirmed(id));
}

export function monthYear(t: Template, month: number, year: number): string {
  const name = t.months[month - 1];
  if (!name) throw new RangeError(`Bad month ${month}`);
  return fill(t.monthYear, { month: name, year: String(year) });
}

export function formatFee(amountInr: number): string {
  return `Rs. ${amountInr}`;
}

/** Shared named values for filling any template in `lang`. */
export function baseParams(d: CompleteDetails, lang: Lang): Record<string, string> {
  const t = tpl(lang);
  return {
    office: t.office.districtCollector,
    district: d.district,
    state: t.states[d.state],
    name: d.name,
    relationLabel: t.relationLabels[d.relationType],
    relationName: d.relationName,
    village: d.village,
    monthYear: monthYear(t, d.appliedMonth, d.appliedYear),
    scheme: d.scheme === "other_scheme" && d.schemeName ? d.schemeName : t.schemes[d.scheme],
    ...(d.applicationNumber !== null ? { applicationNumber: d.applicationNumber } : {}),
  };
}

export function rtiSubject(d: CompleteDetails, lang: Lang): string {
  const t = tpl(lang);
  const p = baseParams(d, lang);
  return d.applicationNumber !== null ? fill(t.rti.subjectWithNumber, p) : fill(t.rti.subjectWithoutNumber, p);
}

/** The RTI application in `lang`: the office language, English, or the person's language for read-back. */
export function buildRti(details: CaseDetails, lang: Lang): BuiltDoc {
  const d = complete(details);
  const t = tpl(lang);
  const p = baseParams(d, lang);
  const blocks: DocBlock[] = [];
  const add = (key: string, template: string, params: Record<string, string> = p) => {
    blocks.push({ key, text: fill(template, params) });
  };
  if (legalOk("rti.heading")) add("rti.heading", t.rti.heading);
  add("rti.to", t.rti.to);
  blocks.push({
    key: d.applicationNumber !== null ? "rti.subjectWithNumber" : "rti.subjectWithoutNumber",
    text: rtiSubject(d, lang),
  });
  add("rti.salutation", t.rti.salutation);
  add("rti.request", t.rti.request);
  add("rti.item1", t.rti.item1);
  add("rti.item2", t.rti.item2);
  add("rti.item3", t.rti.item3);
  add("rti.item4", t.rti.item4);
  if (legalOk("rti.replyPeriod")) add("rti.replyPeriod", t.rti.replyPeriod);
  const fee = stateFee(d.state);
  if (d.bpl && legalOk("rti.feeBpl")) add("rti.feeBpl", t.rti.feeBpl);
  else if (fee.confirmed) add("rti.feePaid", t.rti.feePaid, { ...p, fee: formatFee(fee.amountInr) });
  else add("rti.feeCheck", t.rti.feeCheck);
  add("rti.closing", t.rti.closing);
  add("rti.signature", t.rti.signature);
  return { lang, blocks };
}

/** Instruction sheet in the person's language. */
export function buildInstructions(details: CaseDetails, personLang: Lang): BuiltDoc {
  const d = complete(details);
  const t = tpl(personLang);
  const officeLang = officeLanguage(d.state);
  const blocks: DocBlock[] = [];
  const add = (key: string, template: string, params: Record<string, string> = {}) => {
    blocks.push({ key, text: fill(template, params) });
  };
  add("instructions.heading", t.instructions.heading);
  if (officeLang !== "en" && legalOk("instructions.whichCopy")) {
    add("instructions.whichCopy", t.instructions.whichCopy, { officeLanguage: t.languageNames[officeLang] });
  }
  add("instructions.sign", t.instructions.sign);
  const fee = stateFee(d.state);
  if (d.bpl && legalOk("instructions.attachBpl")) add("instructions.attachBpl", t.instructions.attachBpl);
  else if (fee.confirmed) add("instructions.feeConfirmed", t.instructions.feeConfirmed, { fee: formatFee(fee.amountInr) });
  else add("instructions.feeCheck", t.instructions.feeCheck);
  add("instructions.submit", t.instructions.submit);
  if (legalOk("instructions.replyPeriod")) add("instructions.replyPeriod", t.instructions.replyPeriod);
  if (legalOk("instructions.helpWriting")) add("instructions.helpWriting", t.instructions.helpWriting);
  if (legalOk("instructions.transfer")) add("instructions.transfer", t.instructions.transfer);
  add("instructions.keep", t.instructions.keep);
  return { lang: personLang, blocks };
}

/** The one-sentence summary read back before the documents are made. */
export function buildConfirmSentence(details: CaseDetails, lang: Lang): string {
  const d = complete(details);
  const t = tpl(lang);
  const p = baseParams(d, lang);
  return d.applicationNumber !== null ? fill(t.ui.confirmWithNumber, p) : fill(t.ui.confirmWithoutNumber, p);
}

/** First appeal in `lang`, addressed as Section 19(1) says. */
export function buildAppeal(details: CaseDetails, lang: Lang, receivedDate: IsoDate, dueDate: IsoDate): BuiltDoc {
  const d = complete(details);
  const t = tpl(lang);
  const p: Record<string, string> = {
    ...baseParams(d, lang),
    receivedDate: displayDate(receivedDate),
    dueDate: displayDate(dueDate),
    applicationSubject: rtiSubject(d, lang).replace(/^[^:]*:\s*/, ""),
  };
  const blocks: DocBlock[] = [];
  const add = (key: string, template: string) => {
    blocks.push({ key, text: fill(template, p) });
  };
  if (!legalOk("appeal.to")) throw new Error("First appeal authority is not confirmed in data/legal.json");
  if (legalOk("appeal.heading")) add("appeal.heading", t.appeal.heading);
  add("appeal.to", t.appeal.to);
  add("appeal.subject", t.appeal.subject);
  add("appeal.salutation", t.appeal.salutation);
  add("appeal.facts", t.appeal.facts);
  if (legalOk("appeal.noReply")) add("appeal.noReply", t.appeal.noReply);
  if (legalOk("appeal.request")) add("appeal.request", t.appeal.request);
  add("appeal.attached", t.appeal.attached);
  add("appeal.closing", t.appeal.closing);
  add("appeal.signature", t.appeal.signature);
  return { lang, blocks };
}

export function buildAppealInstructions(personLang: Lang, dueDate: IsoDate, appealBy: IsoDate): BuiltDoc {
  const t = tpl(personLang);
  const p = { dueDate: displayDate(dueDate), appealBy: displayDate(appealBy) };
  const blocks: DocBlock[] = [];
  const add = (key: string, template: string) => {
    blocks.push({ key, text: fill(template, p) });
  };
  add("appealInstructions.heading", t.appealInstructions.heading);
  add("appealInstructions.sign", t.appealInstructions.sign);
  add("appealInstructions.attach", t.appealInstructions.attach);
  if (legalOk("appealInstructions.submit")) add("appealInstructions.submit", t.appealInstructions.submit);
  if (legalOk("appealInstructions.period")) add("appealInstructions.period", t.appealInstructions.period);
  return { lang: personLang, blocks };
}

export function docText(doc: BuiltDoc): string {
  return doc.blocks.map((b) => b.text).join("\n\n");
}

/** The letter to the officer: asks for the pending application to be decided. No legal claims. */
export function buildLetter(details: CaseDetails, lang: Lang): BuiltDoc {
  const d = complete(details);
  const t = tpl(lang);
  const p: Record<string, string> = { ...baseParams(d, lang), officer: t.office.collector };
  const blocks: DocBlock[] = [];
  const add = (key: string, template: string) => {
    blocks.push({ key, text: fill(template, p) });
  };
  add("letter.heading", t.letter.heading);
  add("letter.to", t.letter.to);
  if (d.applicationNumber !== null) add("letter.subjectWithNumber", t.letter.subjectWithNumber);
  else add("letter.subjectWithoutNumber", t.letter.subjectWithoutNumber);
  add("letter.salutation", t.letter.salutation);
  add("letter.applied", t.letter.applied);
  if (d.applicationNumber !== null) add("letter.number", t.letter.number);
  add("letter.pending", t.letter.pending);
  add("letter.request", t.letter.request);
  add("letter.closing", t.letter.closing);
  add("letter.signature", t.letter.signature);
  return { lang, blocks };
}

/** Instruction sheet for the letter, in the person's language. */
export function buildLetterInstructions(details: CaseDetails, personLang: Lang): BuiltDoc {
  const d = complete(details);
  const t = tpl(personLang);
  const officeLang = officeLanguage(d.state);
  const blocks: DocBlock[] = [];
  const add = (key: string, template: string, params: Record<string, string> = {}) => {
    blocks.push({ key, text: fill(template, params) });
  };
  add("letterInstructions.heading", t.letterInstructions.heading);
  if (officeLang !== "en" && legalOk("instructions.whichCopy")) {
    add("letterInstructions.whichCopy", t.letterInstructions.whichCopy, { officeLanguage: t.languageNames[officeLang] });
  }
  add("letterInstructions.sign", t.letterInstructions.sign);
  add("letterInstructions.attach", t.letterInstructions.attach);
  add("letterInstructions.submit", t.letterInstructions.submit);
  add("letterInstructions.next", t.letterInstructions.next);
  return { lang: personLang, blocks };
}
