/**
 * Rule-based understanding layer: turns what a person said (or typed) in Hindi, Tamil,
 * Telugu, Kannada, Malayalam or English into structured answers. Every word list lives in
 * data/lexicon.json; this file only holds the matching rules.
 */
import type {
  Category,
  Command,
  FixField,
  IsoDate,
  Lang,
  RelationType,
  Scheme,
  StateCode,
} from "@/lib/types";
import { CATEGORIES, LANGS, SCHEME_CATEGORY, STATES } from "@/lib/types";
import lexicon from "@data/lexicon.json";

// ---------------------------------------------------------------------------
// Lexicon shape
// ---------------------------------------------------------------------------

/** Schemes that are a subtype of a broader category (pension and certificate kinds). */
type SubScheme = Exclude<Scheme, "ration_card" | "scholarship" | "other_scheme">;

const SUB_SCHEMES: readonly SubScheme[] = [
  "pension_old_age",
  "pension_widow",
  "pension_disability",
  "certificate_income",
  "certificate_caste",
  "certificate_residence",
];

interface FillerLists {
  leading: string[];
  trailing: string[];
}

interface LangLexicon {
  scheme: {
    category: Partial<Record<Category, string[]>>;
    subtype: Record<SubScheme, string[]>;
  };
  states: Record<StateCode, string[]>;
  /** Twelve lists, January first. */
  months: string[][];
  relativeYear: { last: string[]; this: string[] };
  yes: string[];
  no: string[];
  dontKnow: string[];
  commands: Record<Command, string[]>;
  relation: Record<RelationType, string[]>;
  fixField: Record<FixField, string[]>;
  appNumberFillers: string[];
  nameFillers: FillerLists;
  placeFillers: FillerLists;
}

interface Lexicon {
  _note: string;
  hi: LangLexicon;
  ta: LangLexicon;
  te: LangLexicon;
  kn: LangLexicon;
  ml: LangLexicon;
  en: LangLexicon;
  cities: Record<StateCode, string[]>;
}

const LEX: Lexicon = lexicon;

const LANG_LEX: Record<Lang, LangLexicon> = {
  hi: LEX.hi,
  ta: LEX.ta,
  te: LEX.te,
  kn: LEX.kn,
  ml: LEX.ml,
  en: LEX.en,
};

/** The person's language list followed by the English list (people mix English words in). */
function listsFor(lang: Lang, pick: (l: LangLexicon) => readonly string[]): string[] {
  const own = pick(LANG_LEX[lang]);
  return lang === "en" ? [...own] : [...own, ...pick(LANG_LEX.en)];
}

/** The same list from every language (used for proper nouns such as state names). */
function listsFromAll(pick: (l: LangLexicon) => readonly string[]): string[] {
  return LANGS.flatMap((l) => pick(LANG_LEX[l]));
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

/** Code points of the digit zero in Devanagari, Tamil, Telugu, Kannada and Malayalam. */
const DIGIT_ZEROS = [0x0966, 0x0be6, 0x0c66, 0x0ce6, 0x0d66] as const;
const INDIC_DIGIT = /[०-९௦-௯౦-౯೦-೯൦-൯]/gu;

/** Old-style Malayalam chillu (consonant + virama + ZWJ) to the atomic chillu letters. */
const CHILLU: Readonly<Record<string, string>> = {
  "ക": "ൿ",
  "ണ": "ൺ",
  "ന": "ൻ",
  "ര": "ർ",
  "ല": "ൽ",
  "ള": "ൾ",
};

function indicDigitToAscii(ch: string): string {
  const cp = ch.codePointAt(0) ?? 0;
  for (const zero of DIGIT_ZEROS) {
    if (cp >= zero && cp <= zero + 9) return String(cp - zero);
  }
  return ch;
}

function normalizeCore(text: string, lower: boolean): string {
  let s = text.normalize("NFC");
  s = s.replace(/([കണനരലള])്‍/gu, (_m: string, c: string) => CHILLU[c] ?? c);
  if (lower) s = s.toLowerCase();
  s = s.replace(INDIC_DIGIT, indicDigitToAscii);
  s = s.replace(/[‐-―−]/gu, "-");
  // Invisible joiners and apostrophes are removed without leaving a gap ("don't" -> "dont").
  s = s.replace(/[­​-‍⁠﻿'‘’ʼ`]/gu, "");
  s = s.replace(/[^\p{L}\p{M}0-9\s/-]/gu, " ");
  return s.replace(/\s+/gu, " ").trim();
}

/**
 * NFC, lowercase Latin, Indic digits to ASCII, punctuation removed (letters and marks of every
 * script, digits, spaces, hyphen and slash are kept), runs of spaces collapsed.
 */
export function normalizeText(text: string): string {
  return normalizeCore(text, true);
}

/** Spelling variants that should match each other: Devanagari nukta and candrabindu. */
function fold(s: string): string {
  return s.replace(/़/gu, "").replace(/ँ/gu, "ं");
}

/** Matching key: normalized, folded, with hyphens and slashes treated as spaces. */
function keyText(text: string): string {
  return fold(normalizeText(text)).replace(/[-/]/gu, " ").replace(/\s+/gu, " ").trim();
}

// ---------------------------------------------------------------------------
// Phrase matching
// ---------------------------------------------------------------------------

type MatchMode = "prefix" | "exact" | "substring" | "whole" | "case";

interface Entry {
  mode: MatchMode;
  weak: boolean;
  /** Tokens to compare (case-preserved for mode "case", keys otherwise). */
  tokens: readonly string[];
  /** Lowercase key of the whole entry. */
  text: string;
}

interface Prepared {
  words: readonly string[];
  joined: string;
  caseWords: readonly string[];
}

interface Span {
  start: number;
  end: number;
  weak: boolean;
}

const LATIN_TOKEN = /^[a-z0-9]+$/u;
const VIRAMA_END = /[्்్್്]$/u;
const entryCache = new Map<string, Entry>();

function splitWords(s: string): string[] {
  return s === "" ? [] : s.split(" ");
}

function compile(raw: string): Entry {
  const cached = entryCache.get(raw);
  if (cached) return cached;
  let s = raw;
  let weak = false;
  if (s.startsWith("?")) {
    weak = true;
    s = s.slice(1);
  }
  const marker = s.charAt(0);
  let mode: MatchMode = "prefix";
  if (marker === "=") mode = "exact";
  else if (marker === "~") mode = "substring";
  else if (marker === "!") mode = "whole";
  else if (marker === "^") mode = "case";
  if (mode !== "prefix") s = s.slice(1);
  const text = keyText(s);
  const tokens =
    mode === "case"
      ? splitWords(normalizeCore(s, false).replace(/[-/]/gu, " ").replace(/\s+/gu, " ").trim())
      : splitWords(text);
  const entry: Entry = { mode, weak, tokens, text };
  entryCache.set(raw, entry);
  return entry;
}

function prepare(text: string): Prepared {
  const joined = keyText(text);
  const caseJoined = normalizeCore(text, false).replace(/[-/]/gu, " ").replace(/\s+/gu, " ").trim();
  return { words: splitWords(joined), joined, caseWords: splitWords(caseJoined) };
}

/** A stem for suffix matching: a final virama is dropped so consonant-final words match inflections. */
function stem(pattern: string): string {
  return pattern.length > 2 && VIRAMA_END.test(pattern) ? pattern.slice(0, -1) : pattern;
}

function tokenMatches(word: string, pattern: string, isLast: boolean, exact: boolean): boolean {
  if (!isLast || exact || LATIN_TOKEN.test(pattern)) return word === pattern;
  return word.startsWith(stem(pattern));
}

function sequenceSpans(words: readonly string[], tokens: readonly string[], exact: boolean, weak: boolean): Span[] {
  const out: Span[] = [];
  const n = tokens.length;
  if (n === 0) return out;
  for (let i = 0; i + n <= words.length; i++) {
    let ok = true;
    for (let j = 0; j < n; j++) {
      const w = words[i + j];
      const p = tokens[j];
      if (w === undefined || p === undefined || !tokenMatches(w, p, j === n - 1, exact)) {
        ok = false;
        break;
      }
    }
    if (ok) out.push({ start: i, end: i + n, weak });
  }
  return out;
}

function countSpaces(s: string): number {
  let n = 0;
  for (const ch of s) if (ch === " ") n++;
  return n;
}

function entrySpans(input: Prepared, entry: Entry, forceExact: boolean): Span[] {
  const whole: Span[] = [{ start: 0, end: input.words.length, weak: entry.weak }];
  switch (entry.mode) {
    case "whole":
      return input.joined !== "" && input.joined === entry.text ? whole : [];
    case "case": {
      const spans = sequenceSpans(input.caseWords, entry.tokens, true, entry.weak);
      if (spans.length > 0) return spans;
      return input.joined !== "" && input.joined === entry.text ? whole : [];
    }
    case "substring": {
      const out: Span[] = [];
      if (entry.text === "") return out;
      let idx = input.joined.indexOf(entry.text);
      while (idx !== -1) {
        const start = countSpaces(input.joined.slice(0, idx));
        out.push({ start, end: start + countSpaces(entry.text) + 1, weak: entry.weak });
        idx = input.joined.indexOf(entry.text, idx + 1);
      }
      return out;
    }
    case "exact":
    case "prefix":
      return sequenceSpans(input.words, entry.tokens, forceExact || entry.mode === "exact", entry.weak);
  }
}

/** Every place where any phrase of the list occurs. `forceExact` disables suffix matching. */
function spansOf(input: Prepared, list: readonly string[], forceExact = false): Span[] {
  return list.flatMap((raw) => entrySpans(input, compile(raw), forceExact));
}

function hasAny(input: Prepared, list: readonly string[], forceExact = false): boolean {
  return spansOf(input, list, forceExact).length > 0;
}

function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Number of separate places mentioned (overlapping matches of one idea count once). */
function countPlaces(spans: readonly Span[]): number {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);
  let count = 0;
  let end = -1;
  for (const s of sorted) {
    if (s.start >= end) {
      count++;
      end = s.end;
    } else if (s.end > end) {
      end = s.end;
    }
  }
  return count;
}

// ---------------------------------------------------------------------------
// Scheme detection
// ---------------------------------------------------------------------------

interface SchemeHit {
  category: Category;
  sub?: SubScheme;
  span: Span;
}

/**
 * Keyword rules for the problem type. A category word counts twice as much as a subtype word;
 * if two categories score the same, the result is {} so the app can show picture buttons.
 */
export function detectScheme(text: string, lang: Lang): { category?: Category; scheme?: Scheme } {
  const input = prepare(text);
  if (input.words.length === 0) return {};

  const hits: SchemeHit[] = [];
  for (const category of CATEGORIES) {
    for (const span of spansOf(input, listsFor(lang, (l) => l.scheme.category[category] ?? []))) {
      hits.push({ category, span });
    }
  }
  for (const sub of SUB_SCHEMES) {
    for (const span of spansOf(input, listsFor(lang, (l) => l.scheme.subtype[sub]))) {
      hits.push({ category: SCHEME_CATEGORY[sub], sub, span });
    }
  }

  // A longer phrase wins over a shorter phrase of another category inside it
  // (Tamil "முதியோர் உதவித்தொகை" is a pension, although "உதவித்தொகை" alone is a scholarship).
  const len = (s: Span): number => s.end - s.start;
  const kept = hits.filter(
    (h) =>
      !hits.some(
        (o) =>
          o.category !== h.category &&
          o.span.start <= h.span.start &&
          h.span.end <= o.span.end &&
          len(o.span) > len(h.span),
      ),
  );

  let best: Category | undefined;
  let bestScore = 0;
  let tie = false;
  for (const category of CATEGORIES) {
    const catSpans = kept.filter((h) => h.category === category && h.sub === undefined).map((h) => h.span);
    const subSpans = kept.filter((h) => h.category === category && h.sub !== undefined).map((h) => h.span);
    const score = 2 * countPlaces(catSpans) + countPlaces(subSpans);
    if (score > bestScore) {
      best = category;
      bestScore = score;
      tie = false;
    } else if (score > 0 && score === bestScore) {
      tie = true;
    }
  }
  if (best === undefined || tie) return {};
  const category: Category = best;

  if (category === "ration_card" || category === "scholarship") return { category, scheme: category };

  const subCounts = SUB_SCHEMES.filter((s) => SCHEME_CATEGORY[s] === category)
    .map((sub) => ({ sub, count: countPlaces(kept.filter((h) => h.sub === sub).map((h) => h.span)) }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
  const top = subCounts[0];
  const second = subCounts[1];
  if (top && (second === undefined || top.count > second.count)) return { category, scheme: top.sub };
  return { category };
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

function uniqueState(input: Prepared, listFor: (s: StateCode) => readonly string[]): StateCode | null | undefined {
  const found = STATES.filter((s) => hasAny(input, listFor(s)));
  if (found.length === 0) return undefined;
  return found.length === 1 ? (found[0] ?? null) : null;
}

/**
 * State from a state name (any of the six languages, plus abbreviations such as "TN" or "UP"),
 * else from a large city. Names of two different states make the answer unsure (null).
 * The language does not narrow the search: state and city names cannot collide across scripts.
 */
export function parseState(text: string, _lang: Lang): StateCode | null {
  const input = prepare(text);
  if (input.words.length === 0) return null;
  const byName = uniqueState(input, (s) => listsFromAll((l) => l.states[s]));
  if (byName !== undefined) return byName;
  return uniqueState(input, (s) => LEX.cities[s]) ?? null;
}

// ---------------------------------------------------------------------------
// Month and year
// ---------------------------------------------------------------------------

interface YearMonth {
  year: number;
  month: number;
}

function parseToday(today: IsoDate): YearMonth | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(today);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? { year, month } : null;
}

function validMonthYear(month: number, year: number, now: YearMonth): { month: number; year: number } | null {
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(year) || year < 2000 || year > now.year) return null;
  if (year === now.year && month > now.month) return null;
  return { month, year };
}

interface MonthHit {
  month: number;
  span: Span;
}

/** undefined: no month name at all; null: a month was named but the date is not usable. */
function monthFromWords(input: Prepared, lang: Lang, now: YearMonth): { month: number; year: number } | null | undefined {
  const hits: MonthHit[] = [];
  for (let m = 0; m < 12; m++) {
    for (const span of spansOf(input, listsFor(lang, (l) => l.months[m] ?? []))) hits.push({ month: m + 1, span });
  }
  if (hits.length === 0) return undefined;

  const years = input.words.flatMap((w, index) => {
    const m = /^(\d{4})(?!\d)/u.exec(w);
    return m?.[1] ? [{ index, value: Number(m[1]) }] : [];
  });
  const twoDigitAfter = (h: MonthHit): number | undefined => {
    const w = input.words[h.span.end];
    return w !== undefined && /^\d{2}$/u.test(w) ? 2000 + Number(w) : undefined;
  };
  const yearNextTo = (h: MonthHit): boolean =>
    years.some((y) => y.index === h.span.end || y.index === h.span.start - 1) || twoDigitAfter(h) !== undefined;

  // Weak names ("may", "mar", 3-letter forms) count only beside a year or in a very short answer.
  const usable = hits.filter((h) => !h.span.weak || input.words.length <= 3 || yearNextTo(h));
  if (usable.length === 0) return undefined;

  const distance = (h: MonthHit, index: number): number =>
    index >= h.span.end ? index - h.span.end : h.span.start - index;
  const nearestYear = (h: MonthHit): { index: number; value: number } | undefined =>
    [...years].sort((a, b) => distance(h, a.index) - distance(h, b.index) || a.index - b.index)[0];

  const ordered = [...usable].sort((a, b) => {
    if (years.length > 0) {
      const da = distance(a, nearestYear(a)?.index ?? 0);
      const db = distance(b, nearestYear(b)?.index ?? 0);
      if (da !== db) return da - db;
    }
    return a.span.start - b.span.start;
  });
  const chosen = ordered[0];
  if (!chosen) return undefined;

  const explicit = nearestYear(chosen);
  if (explicit) return validMonthYear(chosen.month, explicit.value, now);

  const yy = twoDigitAfter(chosen);
  if (yy !== undefined && yy <= now.year) return validMonthYear(chosen.month, yy, now);

  if (hasAny(input, listsFor(lang, (l) => l.relativeYear.last))) {
    return validMonthYear(chosen.month, now.year - 1, now);
  }
  if (hasAny(input, listsFor(lang, (l) => l.relativeYear.this))) {
    return validMonthYear(chosen.month, now.year, now);
  }
  // Month alone: the most recent such month that is not after today.
  return validMonthYear(chosen.month, chosen.month <= now.month ? now.year : now.year - 1, now);
}

function monthFromDigits(normalized: string, now: YearMonth): { month: number; year: number } | null {
  const ym = /(?<!\d)(\d{4})[-/](\d{1,2})(?!\d)/u.exec(normalized);
  if (ym) return validMonthYear(Number(ym[2]), Number(ym[1]), now);
  const my = /(?<!\d)(\d{1,2})[-/](\d{4})(?!\d)/u.exec(normalized);
  if (my) return validMonthYear(Number(my[1]), Number(my[2]), now);
  return null;
}

/**
 * Gregorian month (and year) from a month name in the person's language or English, or from
 * "3/2025", "03-2025", "2025-03". Without a year, the most recent such month up to today.
 * Future dates and years before 2000 give null.
 */
export function parseMonthYear(text: string, lang: Lang, today: IsoDate): { month: number; year: number } | null {
  const now = parseToday(today);
  if (!now) return null;
  const fromWords = monthFromWords(prepare(text), lang, now);
  if (fromWords !== undefined) return fromWords;
  return monthFromDigits(normalizeText(text), now);
}

// ---------------------------------------------------------------------------
// Yes / no, don't know, commands, relation, fix field
// ---------------------------------------------------------------------------

/** "yes", "no", or null when neither or both appear. A "no" phrase hides a "yes" word inside it. */
export function parseYesNo(text: string, lang: Lang): "yes" | "no" | null {
  const input = prepare(text);
  const noSpans = spansOf(input, listsFor(lang, (l) => l.no), true);
  const yesSpans = spansOf(input, listsFor(lang, (l) => l.yes), true).filter(
    (y) => !noSpans.some((n) => overlaps(n, y)),
  );
  if (noSpans.length > 0 && yesSpans.length > 0) return null;
  if (noSpans.length > 0) return "no";
  if (yesSpans.length > 0) return "yes";
  return null;
}

/** "I don't know" in the person's language or English. Call this before parseYesNo. */
export function isDontKnow(text: string, lang: Lang): boolean {
  return hasAny(prepare(text), listsFor(lang, (l) => l.dontKnow));
}

/** Checked in this order: restart shares words with repeat and must win. */
const COMMAND_ORDER: readonly Command[] = ["restart", "slower", "back", "repeat"];
const MAX_COMMAND_WORDS = 4;

/** A voice command, only for short utterances (at most four words). */
export function parseCommand(text: string, lang: Lang): Command | null {
  const input = prepare(text);
  if (input.words.length === 0 || input.words.length > MAX_COMMAND_WORDS) return null;
  for (const command of COMMAND_ORDER) {
    if (hasAny(input, listsFor(lang, (l) => l.commands[command]))) return command;
  }
  return null;
}

/** Father or husband; null when neither or both are mentioned. */
export function parseRelationType(text: string, lang: Lang): RelationType | null {
  const input = prepare(text);
  const father = hasAny(input, listsFor(lang, (l) => l.relation.father));
  const husband = hasAny(input, listsFor(lang, (l) => l.relation.husband));
  if (father === husband) return null;
  return father ? "father" : "husband";
}

/** More specific fields first: "पिता का नाम" is relationName, "गाँव का नाम" is village. */
const FIX_FIELD_ORDER: readonly FixField[] = [
  "relationName",
  "applicationNumber",
  "monthYear",
  "district",
  "state",
  "village",
  "bpl",
  "scheme",
  "name",
];

function fixFieldWords(l: LangLexicon, field: FixField): string[] {
  const own = l.fixField[field];
  switch (field) {
    case "relationName":
      return [...own, ...l.relation.father, ...l.relation.husband];
    case "monthYear":
      return [...own, ...l.months.flat().filter((w) => !w.startsWith("?"))];
    case "scheme":
      return [
        ...own,
        ...CATEGORIES.flatMap((c) => l.scheme.category[c] ?? []),
        ...SUB_SCHEMES.flatMap((s) => l.scheme.subtype[s]),
      ];
    default:
      return own;
  }
}

/** Which detail the person wants to correct at read-back. */
export function parseFixField(text: string, lang: Lang): FixField | null {
  const input = prepare(text);
  if (input.words.length === 0) return null;
  for (const field of FIX_FIELD_ORDER) {
    if (hasAny(input, listsFor(lang, (l) => fixFieldWords(l, field)))) return field;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Free-text answers: application number, names, places
// ---------------------------------------------------------------------------

function wordSet(list: readonly string[]): Set<string> {
  return new Set(list.flatMap((phrase) => splitWords(keyText(phrase))));
}

/**
 * The application number with filler words removed: Indic digits become ASCII, letters are
 * uppercased, hyphens and slashes are kept. Digit groups are joined only when every word is
 * digits ("45 12" -> "4512"). Null when no digit remains.
 */
export function parseApplicationNumber(text: string, lang: Lang): string | null {
  const fillers = wordSet(listsFor(lang, (l) => l.appNumberFillers));
  const kept: string[] = [];
  for (const token of splitWords(normalizeText(text))) {
    if (fillers.has(fold(token))) continue;
    // Application numbers are Latin letters, digits, hyphens and slashes; words in other
    // scripts (and suffixes glued to digits, as in Tamil "4512ஆகும்") are not part of them.
    const cleaned = token.replace(/[^a-z0-9/-]/gu, "");
    if (cleaned !== "") kept.push(cleaned);
  }
  if (kept.length === 0) return null;
  const allDigits = kept.every((t) => /^\d+$/u.test(t));
  const joined = allDigits ? kept.join("") : kept.join(" ").replace(/\s*([-/])\s*/gu, "$1");
  const result = joined.replace(/^[-/]+|[-/]+$/gu, "").toUpperCase();
  return /\d/u.test(result) ? result : null;
}

const SURROUNDING_PUNCT = /^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu;
/** Punctuation that separates words; dots and apostrophes stay (initials, "D'Souza"). */
const SEPARATORS = /[,;:!?"“”()[\]{}|।॥]+/gu;

function stripFillers(text: string, leading: Set<string>, trailing: Set<string>): string {
  const tokens = text.normalize("NFC").replace(SEPARATORS, " ").split(/\s+/u).filter((t) => t !== "");
  const isFiller = (token: string | undefined, set: Set<string>): boolean => {
    if (token === undefined) return false;
    const key = keyText(token);
    return key === "" || set.has(key);
  };
  let start = 0;
  let end = tokens.length;
  while (start < end && isFiller(tokens[start], leading)) start++;
  while (end > start && isFiller(tokens[end - 1], trailing)) end--;
  return tokens.slice(start, end).join(" ").replace(SURROUNDING_PUNCT, "");
}

/** The name as typed, without "my name is", "मेरा नाम ... है", "என் கணவர் பெயர்" and similar. */
export function cleanName(text: string, lang: Lang): string {
  return stripFillers(
    text,
    wordSet(listsFor(lang, (l) => l.nameFillers.leading)),
    wordSet(listsFor(lang, (l) => l.nameFillers.trailing)),
  );
}

/** The place as typed, without "I live in", "मैं ... में रहता हूँ", "my village is" and similar. */
export function cleanPlace(text: string, lang: Lang): string {
  return stripFillers(
    text,
    wordSet(listsFor(lang, (l) => l.placeFillers.leading)),
    wordSet(listsFor(lang, (l) => l.placeFillers.trailing)),
  );
}
