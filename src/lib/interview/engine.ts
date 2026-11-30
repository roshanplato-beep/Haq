/**
 * The interview as a pure state machine. Speech, typing, tap buttons and the demo runner
 * all feed the same `handleInput`, so every path is tested the same way.
 */
import {
  cleanName,
  cleanPlace,
  detectScheme,
  isDontKnow,
  parseApplicationNumber,
  parseCommand,
  parseFixField,
  parseMonthYear,
  parseRelationType,
  parseState,
  parseYesNo,
} from "@/lib/parse";
import { buildConfirmSentence } from "@/lib/documents";
import { parsePurpose } from "@/lib/purpose";
import { isIsoDate } from "@/lib/deadline";
import { tpl, type UiKey } from "@/lib/templates";
import {
  CATEGORIES,
  CATEGORY_SCHEMES,
  FIX_FIELDS,
  PURPOSES,
  SCHEME_CATEGORY,
  STATES,
  type CaseDetails,
  type Category,
  type Command,
  type FixField,
  type IsoDate,
  type Lang,
  type Scheme,
} from "@/lib/types";

export const STEPS = [
  "story",
  "category",
  "pensionType",
  "certificateType",
  "schemeName",
  "purpose",
  "state",
  "district",
  "monthYear",
  "applicationNumber",
  "name",
  "relationType",
  "relationName",
  "village",
  "bpl",
  "confirm",
  "whichWrong",
  "readback",
  "print",
] as const;
export type StepId = (typeof STEPS)[number];

export interface InterviewState {
  version: 1;
  lang: Lang;
  step: StepId;
  details: CaseDetails;
  history: StepId[];
  /** The field being corrected after a "no" at the confirmation, if any. */
  fixing: FixField | null;
  /** Speech rate; "slower" lowers it. */
  rate: number;
  notice: "notUnderstood" | "changed" | null;
}

export type Input = { kind: "text"; text: string } | { kind: "choice"; value: string };

/** What the UI must do besides showing the new state. */
export type Effect = "none" | "repeat" | "toLanguage";

export interface Outcome {
  state: InterviewState;
  effect: Effect;
  understood: boolean;
}

export const MIN_RATE = 0.5;

export function startInterview(lang: Lang): InterviewState {
  return { version: 1, lang, step: "story", details: {}, history: [], fixing: null, rate: 1, notice: null };
}

/** The first question still unanswered, or "confirm" when everything is known. */
export function nextMissingStep(d: CaseDetails): StepId {
  if (!d.category) return "category";
  if (!d.scheme) return d.category === "pension" ? "pensionType" : "certificateType";
  if (d.scheme === "other_scheme" && !d.schemeName) return "schemeName";
  if (!d.purpose) return "purpose";
  if (!d.state) return "state";
  if (!d.district) return "district";
  if (!d.appliedMonth || !d.appliedYear) return "monthYear";
  if (d.applicationNumber === undefined) return "applicationNumber";
  if (!d.name) return "name";
  if (!d.relationType) return "relationType";
  if (!d.relationName) return "relationName";
  if (!d.village) return "village";
  // The fee question only matters for an RTI application.
  if (d.purpose === "rti" && d.bpl === undefined) return "bpl";
  return "confirm";
}

function withCategory(d: CaseDetails, category: Category): CaseDetails {
  const options = CATEGORY_SCHEMES[category];
  const keepScheme = d.scheme && SCHEME_CATEGORY[d.scheme] === category ? d.scheme : undefined;
  const only = options.length === 1 ? options[0] : undefined;
  const scheme = keepScheme ?? only;
  const next: CaseDetails = { ...d, category };
  if (scheme) next.scheme = scheme;
  else delete next.scheme;
  return next;
}

function withScheme(d: CaseDetails, scheme: Scheme): CaseDetails {
  return { ...d, category: SCHEME_CATEGORY[scheme], scheme };
}

/** Remove a field so the interview asks it again. */
function cleared(d: CaseDetails, field: FixField): CaseDetails {
  const n: CaseDetails = { ...d };
  switch (field) {
    case "scheme":
      delete n.category;
      delete n.scheme;
      delete n.schemeName;
      break;
    case "monthYear":
      delete n.appliedMonth;
      delete n.appliedYear;
      break;
    case "relationName":
      delete n.relationType;
      delete n.relationName;
      break;
    case "applicationNumber":
      delete n.applicationNumber;
      break;
    default:
      delete n[field];
  }
  return n;
}

const isOneOf = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v);

const COMMAND_CHOICES: Record<string, Command> = {
  "cmd:repeat": "repeat",
  "cmd:back": "back",
  "cmd:restart": "restart",
  "cmd:slower": "slower",
};

/** A tapped month button sends "YYYY-MM"; it must be a real month, not in the future. */
function monthChoice(value: string, today: IsoDate): { month: number; year: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m || !m[1] || !m[2]) return null;
  if (!isIsoDate(`${m[1]}-${m[2]}-01`)) return null;
  if (`${m[1]}-${m[2]}` > today.slice(0, 7)) return null;
  return { month: Number(m[2]), year: Number(m[1]) };
}

/** Apply one answer to the current step. Returns null when the answer was not understood. */
function applyAnswer(state: InterviewState, input: Input, today: IsoDate): CaseDetails | null {
  const { lang, details: d } = state;
  const text = input.kind === "text" ? input.text.trim() : "";
  const choice = input.kind === "choice" ? input.value : "";

  switch (state.step) {
    case "story": {
      // With no microphone, a person can tap a picture instead of telling the story.
      if (choice && isOneOf(CATEGORIES, choice)) return withCategory(d, choice);
      if (!text) return null;
      let n: CaseDetails = { ...d, story: text };
      const found = detectScheme(text, lang);
      if (found.scheme) n = withScheme(n, found.scheme);
      else if (found.category) n = withCategory(n, found.category);
      else if (parseFixField(text, lang) === "scheme") n = withCategory(n, "other_scheme");
      const st = parseState(text, lang);
      if (st) n.state = st;
      return n;
    }
    case "category": {
      if (choice && isOneOf(CATEGORIES, choice)) return withCategory(d, choice);
      const found = detectScheme(text, lang);
      if (found.scheme) return withScheme(d, found.scheme);
      if (found.category) return withCategory(d, found.category);
      if (parseFixField(text, lang) === "scheme") return withCategory(d, "other_scheme");
      return null;
    }
    case "schemeName": {
      const v = cleanPlace(text, lang);
      return v ? { ...d, schemeName: v } : null;
    }
    case "purpose": {
      const p = choice && isOneOf(PURPOSES, choice) ? choice : parsePurpose(text, lang);
      return p ? { ...d, purpose: p } : null;
    }
    case "pensionType":
    case "certificateType": {
      const allowed = CATEGORY_SCHEMES[state.step === "pensionType" ? "pension" : "certificate"];
      if (choice && isOneOf(allowed, choice)) return withScheme(d, choice);
      const found = detectScheme(text, lang);
      if (found.scheme && allowed.includes(found.scheme)) return withScheme(d, found.scheme);
      return null;
    }
    case "state": {
      if (choice && isOneOf(STATES, choice)) return { ...d, state: choice };
      const st = parseState(text, lang);
      return st ? { ...d, state: st } : null;
    }
    case "district": {
      const v = cleanPlace(text, lang);
      return v ? { ...d, district: v } : null;
    }
    case "monthYear": {
      const my = choice ? monthChoice(choice, today) : parseMonthYear(text, lang, today);
      return my ? { ...d, appliedMonth: my.month, appliedYear: my.year } : null;
    }
    case "applicationNumber": {
      if (choice === "dontKnow" || (text !== "" && isDontKnow(text, lang))) return { ...d, applicationNumber: null };
      const num = parseApplicationNumber(text || choice, lang);
      return num ? { ...d, applicationNumber: num } : null;
    }
    case "name": {
      const v = cleanName(text, lang);
      return v ? { ...d, name: v } : null;
    }
    case "relationType": {
      const r = choice === "father" || choice === "husband" ? choice : parseRelationType(text, lang);
      return r ? { ...d, relationType: r } : null;
    }
    case "relationName": {
      const v = cleanName(text, lang);
      return v ? { ...d, relationName: v } : null;
    }
    case "village": {
      const v = cleanPlace(text, lang);
      return v ? { ...d, village: v } : null;
    }
    case "bpl": {
      const yn = choice === "yes" || choice === "no" ? choice : parseYesNo(text, lang);
      return yn ? { ...d, bpl: yn === "yes" } : null;
    }
    default:
      return null;
  }
}

function move(state: InterviewState, details: CaseDetails, step: StepId, extra: Partial<InterviewState> = {}): InterviewState {
  const history = step === state.step ? state.history : [...state.history, state.step];
  return { ...state, details, step, history, notice: null, ...extra };
}

function runCommand(state: InterviewState, cmd: Command): Outcome {
  switch (cmd) {
    case "repeat":
      return { state: { ...state, notice: null }, effect: "repeat", understood: true };
    case "slower":
      return {
        state: { ...state, notice: null, rate: Math.max(MIN_RATE, Math.round(state.rate * 0.75 * 100) / 100) },
        effect: "repeat",
        understood: true,
      };
    case "restart":
      return { state: startInterview(state.lang), effect: "toLanguage", understood: true };
    case "back": {
      const prev = state.history[state.history.length - 1];
      if (!prev) return { state, effect: "toLanguage", understood: true };
      return {
        state: { ...state, step: prev, history: state.history.slice(0, -1), notice: null },
        effect: "none",
        understood: true,
      };
    }
  }
}

function yesNoOf(input: Input, lang: Lang): "yes" | "no" | null {
  if (input.kind === "choice") return input.value === "yes" || input.value === "no" ? input.value : null;
  return parseYesNo(input.text, lang);
}

export function handleInput(state: InterviewState, input: Input, today: IsoDate): Outcome {
  // Commands work at every step. A story is free speech, so only tapped commands count there.
  const cmd =
    input.kind === "choice"
      ? COMMAND_CHOICES[input.value]
      : state.step === "story"
        ? null
        : parseCommand(input.text, state.lang);
  if (cmd) return runCommand(state, cmd);

  const notUnderstood: Outcome = { state: { ...state, notice: "notUnderstood" }, effect: "none", understood: false };
  const text = input.kind === "text" ? input.text : "";

  if (state.step === "confirm") {
    const yn = yesNoOf(input, state.lang);
    if (yn === "yes") return { state: move(state, state.details, "readback", { fixing: null }), effect: "none", understood: true };
    if (yn === "no") return { state: move(state, state.details, "whichWrong"), effect: "none", understood: true };
    // "The name is wrong", said straight away, also works.
    const field = input.kind === "text" ? parseFixField(text, state.lang) : null;
    if (field) {
      const details = cleared(state.details, field);
      return { state: move(state, details, nextMissingStep(details), { fixing: field }), effect: "none", understood: true };
    }
    return notUnderstood;
  }

  if (state.step === "whichWrong") {
    const field =
      input.kind === "choice" ? (isOneOf(FIX_FIELDS, input.value) ? input.value : null) : parseFixField(text, state.lang);
    if (!field) return notUnderstood;
    const details = cleared(state.details, field);
    return { state: move(state, details, nextMissingStep(details), { fixing: field }), effect: "none", understood: true };
  }

  if (state.step === "readback") {
    if ((input.kind === "choice" && input.value === "done") || yesNoOf(input, state.lang) === "yes") {
      return { state: move(state, state.details, "print"), effect: "none", understood: true };
    }
    return notUnderstood;
  }

  if (state.step === "print") return notUnderstood;

  const details = applyAnswer(state, input, today);
  if (!details) return notUnderstood;
  const next = nextMissingStep(details);
  const moved = move(state, details, next);
  if (state.fixing && next === "confirm") {
    return { state: { ...moved, notice: "changed", fixing: null }, effect: "none", understood: true };
  }
  return { state: moved, effect: "none", understood: true };
}

/** The question or message for the current step, in the person's language. */
export function promptText(state: InterviewState): string {
  const t = tpl(state.lang);
  const u = (k: UiKey): string => t.ui[k];
  const main = ((): string => {
    switch (state.step) {
      case "story": return u("tellMe");
      case "category": return u("askCategory");
      case "pensionType": return u("askPensionType");
      case "certificateType": return u("askCertificateType");
      case "schemeName": return u("askSchemeName");
      case "purpose": return u("askPurpose");
      case "state": return u("askState");
      case "district": return u("askDistrict");
      case "monthYear": return u("askMonthYear");
      case "applicationNumber": return u("askApplicationNumber");
      case "name": return u("askName");
      case "relationType": return u("askRelationType");
      case "relationName": return state.details.relationType === "husband" ? u("askHusbandName") : u("askFatherName");
      case "village": return u("askVillage");
      case "bpl": return u("askBpl");
      case "confirm": return buildConfirmSentence(state.details, state.lang);
      case "whichWrong": return u("askWhichWrong");
      case "readback": return state.details.purpose === "letter" ? u("letterReadbackIntro") : u("readbackIntro");
      case "print": return u("printReady");
    }
  })();
  if (state.notice === "notUnderstood") return `${u("notUnderstood")} ${main}`;
  if (state.notice === "changed") return `${u("changed")} ${main}`;
  return main;
}

/** Steps answered with free words (names, places); with no microphone the UI shows a text box. */
export const FREE_TEXT_STEPS: readonly StepId[] = ["story", "schemeName", "district", "name", "relationName", "village", "applicationNumber"];

/** The field name sent to the optional language-model route when rules cannot parse an answer. */
export const STEP_LLM_FIELD: Partial<Record<StepId, string>> = {
  category: "category",
  state: "state",
  monthYear: "monthYear",
  relationType: "relationType",
  bpl: "yesNo",
  confirm: "yesNo",
};
