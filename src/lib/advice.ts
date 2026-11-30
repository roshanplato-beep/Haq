import { z } from "zod";
import { handleInput, startInterview, type InterviewState } from "@/lib/interview/engine";
import { CHANNEL_ACTIONS, SCHEMES, SCHEME_FACTS, hostOf, namesOf } from "@/lib/schemes";
import { ComplaintSchema, type Complaint } from "@/lib/complaint";
import { PoliceSchema, type PoliceComplaint } from "@/lib/police";
import { CATEGORIES, LANGS, PURPOSES, type Category, type IsoDate, type Lang, type Purpose } from "@/lib/types";

/**
 * The advisor: Haq first understands the person's own problem (asking a few questions), then
 * gives a plan made for them, with facts about the scheme taken only from official sources.
 * Writing an RTI application or a letter is one possible step, not the only answer.
 */

/** Haq's turns that carried a plan start with this mark, so the model knows a plan was given. */
export const PLAN_MARK = "[plan]";

export const TurnSchema = z.object({
  who: z.enum(["person", "haq"]),
  text: z.string().trim().min(1).max(1500),
});
export type Turn = z.infer<typeof TurnSchema>;

export const AdviseRequestSchema = z.object({
  lang: z.enum(LANGS),
  turns: z.array(TurnSchema).min(1).max(40),
});

const text = (max: number) => z.string().trim().min(1).max(max);

/**
 * What Haq can do itself: write the complaint letter (with photo and location), write the RTI
 * application or the letter to the officer, read a form, or add a follow-up reminder. Calls and
 * official web pages come from data/schemes.json (verified actions, e.g. "gcc.call").
 */
export const BUILTIN_ACTIONS = [
  "write_complaint",
  "write_police",
  "nearest_police",
  "find_municipal",
  "find_post",
  "find_csc",
  "find_electricity",
  "find_ration",
  "find_taluk",
  "find_hospital",
  "write_rti",
  "write_letter",
  "read_form",
  "remind",
] as const;
export type BuiltinAction = (typeof BUILTIN_ACTIONS)[number];

export const ResolvedActionSchema = z.object({
  id: z.string(),
  kind: z.enum(["call", "open", ...BUILTIN_ACTIONS]),
  /** The number to call or the page to open; null for Haq's own actions. */
  value: z.string().nullable(),
  /** Whose number or page it is. */
  name: z.string().nullable(),
});
export type ResolvedAction = z.infer<typeof ResolvedActionSchema>;

/** What Gemini must reply, checked before anything reaches the person. */
export const ModelReplySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ask"), say: text(600) }),
  z.object({ kind: z.literal("answer"), say: text(1200), facts: z.array(z.string()).max(12).catch([]) }),
  z.object({
    kind: z.literal("plan"),
    say: text(1200),
    scheme: z.string().trim().max(150).nullable().catch(null),
    about: z.string().trim().max(800).catch(""),
    steps: z.array(text(500)).min(1).max(8),
    documents: z.array(text(200)).max(12).catch([]),
    facts: z.array(z.string()).max(16).catch([]),
    write: z.enum(PURPOSES).nullable().catch(null),
    category: z.enum(CATEGORIES).nullable().catch(null),
    schemeName: z.string().trim().max(120).nullable().catch(null),
    actions: z.array(z.string()).max(8).catch([]),
    complaint: ComplaintSchema.nullable().catch(null),
    police: PoliceSchema.nullable().catch(null),
  }),
  z.object({ kind: z.literal("write"), which: z.enum(PURPOSES) }),
  z.object({ kind: z.literal("act"), action: z.string().min(1).max(60) }),
  z.object({ kind: z.literal("end"), say: text(600) }),
  // Any other question (general knowledge, how-to, maths, health basics…), answered by Gemini.
  z.object({ kind: z.literal("general"), say: text(1500) }),
]);
export type ModelReply = z.infer<typeof ModelReplySchema>;

export interface Source {
  name: string;
  url: string;
}

export interface AdvicePlan {
  say: string;
  scheme: string | null;
  about: string;
  steps: string[];
  documents: string[];
  sources: Source[];
  write: Purpose | null;
  category: Category | null;
  schemeName: string | null;
  /** What Haq can do now, in order. */
  actions: ResolvedAction[];
  /** A civic complaint, when one would help; every value is the person's own words. */
  complaint: Complaint | null;
  /** A police complaint, when one would help; every value is the person's own words. */
  police: PoliceComplaint | null;
}

/** What the page receives. */
export type AdviceReply =
  | { kind: "ask"; say: string }
  | { kind: "answer"; say: string; sources: Source[] }
  | ({ kind: "plan" } & AdvicePlan)
  | { kind: "write"; which: Purpose }
  | { kind: "act"; action: ResolvedAction }
  | { kind: "end"; say: string }
  | { kind: "general"; say: string };

const SourceSchema = z.object({ name: z.string(), url: z.string().url() });

/** An action id inside whatever the model wrote: one of Haq's own, or a verified "place.kind". */
const ACTION_ID = new RegExp(`\\b(${[...BUILTIN_ACTIONS, "[a-z_]+\\.[a-z_]+"].join("|")})\\b`);

function isBuiltin(id: string): id is BuiltinAction {
  return (BUILTIN_ACTIONS as readonly string[]).includes(id);
}

/** Does the conversation or reply name this channel's place or service (e.g. "Chennai")? */
function channelRelevant(schemeId: string, about: string): boolean {
  const t = about.toLowerCase();
  return namesOf(schemeId).some((n) => t.includes(n.toLowerCase()));
}

/**
 * Turn an action id into something Haq can do. A call or page must be a verified one, and must
 * belong to what the conversation is about: Haq never offers Chennai's number to someone in Delhi.
 */
export function resolveAction(raw: string, about: string): ResolvedAction | null {
  // The model may write "[gcc.call]" or "gcc.call (call 1913)": take the id itself.
  const id = ACTION_ID.exec(raw.toLowerCase())?.[1] ?? "";
  if (isBuiltin(id)) return { id, kind: id, value: null, name: null };
  const a = CHANNEL_ACTIONS.get(id);
  if (!a || !channelRelevant(a.schemeId, about)) return null;
  return { id, kind: a.kind, value: a.value, name: a.schemeName };
}

/** The page checks the route's reply too, so a broken reply is never spoken. */
export const AdviceReplySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ask"), say: text(1200) }),
  z.object({ kind: z.literal("answer"), say: text(1200), sources: z.array(SourceSchema) }),
  z.object({
    kind: z.literal("plan"),
    say: text(1200),
    scheme: z.string().nullable(),
    about: z.string(),
    steps: z.array(text(500)).min(1),
    documents: z.array(z.string()),
    sources: z.array(SourceSchema),
    write: z.enum(PURPOSES).nullable(),
    category: z.enum(CATEGORIES).nullable(),
    schemeName: z.string().nullable(),
    actions: z.array(ResolvedActionSchema),
    complaint: ComplaintSchema.nullable(),
    police: PoliceSchema.nullable(),
  }),
  z.object({ kind: z.literal("write"), which: z.enum(PURPOSES) }),
  z.object({ kind: z.literal("act"), action: ResolvedActionSchema }),
  z.object({ kind: z.literal("end"), say: text(1200) }),
  z.object({ kind: z.literal("general"), say: text(1500) }),
]);

/** Digit blocks Haq may see: ASCII, Devanagari, Tamil, Telugu, Kannada, Malayalam. */
const DIGIT_ZEROS = [0x30, 0x966, 0xbe6, 0xc66, 0xce6, 0xd66];

function asciiDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    const zero = DIGIT_ZEROS.find((z) => code >= z && code <= z + 9);
    out += zero === undefined ? ch : String(code - zero);
  }
  return out;
}

/** The numbers in a text, as plain digits without separators: "₹6,000" → "6000". */
export function numbersIn(s: string): string[] {
  const found = asciiDigits(s).match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  return found.map((n) => n.replace(/,/g, "").replace(/\.0+$/, ""));
}

/** Website names in a text: "pmkisan.gov.in", "https://pgportal.gov.in/x" → hosts. */
export function sitesIn(s: string): string[] {
  const found = s.match(/\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:in|com|org|net|gov))\b/gi) ?? [];
  return found.map((m) => hostOf(m.startsWith("http") ? m : `https://${m}`).toLowerCase());
}

/** Small numbers (counting steps, "three instalments") need no source. */
const FREE_NUMBER_MAX = 10;

export interface Allowed {
  numbers: Set<string>;
  sites: Set<string>;
}

/** What may be stated: numbers and websites from the cited facts and from the person's own words. */
export function allowedFrom(factIds: readonly string[], personWords: readonly string[], extraText = ""): Allowed {
  const numbers = new Set<string>();
  const sites = new Set<string>();
  const cited = factIds.map((id) => SCHEME_FACTS.get(id)).filter((f) => f !== undefined);
  // A cited fact allows the numbers of every fact of the same scheme (the model may cite one and use another).
  const schemes = new Set(cited.map((f) => f.schemeId));
  for (const f of SCHEME_FACTS.values()) {
    if (!schemes.has(f.schemeId)) continue;
    for (const n of numbersIn(`${f.statement} ${f.quote}`)) numbers.add(n);
    for (const s of sitesIn(f.statement)) sites.add(s);
    sites.add(hostOf(f.sourceUrl));
  }
  for (const w of [...personWords, extraText]) {
    for (const n of numbersIn(w)) numbers.add(n);
    for (const s of sitesIn(w)) sites.add(s);
  }
  return { numbers, sites };
}

function sentenceOk(sentence: string, allowed: Allowed): boolean {
  const numbersOk = numbersIn(sentence).every((n) => allowed.numbers.has(n) || (Number(n) <= FREE_NUMBER_MAX && !n.includes(".")));
  const sitesOk = sitesIn(sentence).every((s) => allowed.sites.has(s));
  return numbersOk && sitesOk;
}

/** Words that make a number a phone or helpline number, in Haq's languages. */
const CONTACT_WORDS = /\b(call|dial|phone|helpline|toll[- ]?free|whatsapp|sms|contact|number)\b|அழை|கால்|போன்|ஃபோன்|நம்பர்|எண்ணுக்கு|कॉल|फ़ोन|फोन|नंबर|हेल्पलाइन|डायल|కాల్|ఫోన్|నంబర్|హెల్ప్‌లైన్/i;

/**
 * In a general answer: does this sentence give a phone number or a website that no official
 * fact (or the person, or Haq earlier) gave? Ordinary numbers (years, sums, sizes) are fine.
 */
export function inventsContact(sentence: string, allowed: Allowed): boolean {
  if (sitesIn(sentence).some((s) => !allowed.sites.has(s))) return true;
  if (!CONTACT_WORDS.test(sentence)) return false;
  return numbersIn(sentence).some((n) => n.replace(/\D/g, "").length >= 3 && !allowed.numbers.has(n));
}

/**
 * Remove every sentence that states a number or a website no official fact (or the person) gave.
 * This is how "never invent an amount, deadline, helpline or website" is enforced, not just asked.
 */
export function keepVerified(s: string, allowed: Allowed): string {
  return s
    .split(/(?<=[.!?।])\s+/)
    .filter((sentence) => sentence.trim() && sentenceOk(sentence, allowed))
    .join(" ")
    .trim();
}

/**
 * Keep only cited facts whose scheme the reply is really about (its name or another name of it
 * appears). A reply about Sukanya Samriddhi must not borrow Kisan Vikas Patra's facts, numbers
 * or source just because both are post office savings schemes.
 */
export function relevantFacts(factIds: readonly string[], text: string): string[] {
  const t = text.toLowerCase();
  return factIds.filter((id) => {
    const f = SCHEME_FACTS.get(id);
    const s = f ? SCHEMES.schemes[f.schemeId] : undefined;
    if (!s) return false;
    const names = [s.name, s.name.split(" (")[0] ?? s.name, ...s.aliases];
    return names.some((n) => t.includes(n.toLowerCase()));
  });
}

/** The sources behind the cited facts, one per website page. */
export function sourcesFor(factIds: readonly string[]): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const id of factIds) {
    const f = SCHEME_FACTS.get(id);
    if (!f || seen.has(f.sourceUrl)) continue;
    seen.add(f.sourceUrl);
    out.push({ name: `${f.schemeName} · ${hostOf(f.sourceUrl)}`, url: f.sourceUrl });
  }
  return out;
}

/** Check the model's reply against the facts and turn it into what the page shows and says. */
export function verifyReply(reply: ModelReply, turns: readonly Turn[], extraAllowedText = ""): AdviceReply | null {
  const personWords = turns.filter((t) => t.who === "person").map((t) => t.text);
  // What Haq already said was checked when it was said, so its numbers may be repeated ("call 1913").
  extraAllowedText = [extraAllowedText, ...turns.filter((t) => t.who === "haq").map((t) => t.text)].join(" ");
  switch (reply.kind) {
    case "ask": {
      const say = keepVerified(reply.say, allowedFrom([], personWords, extraAllowedText));
      return say ? { kind: "ask", say } : null;
    }
    case "write":
      return reply;
    case "end": {
      const say = keepVerified(reply.say, allowedFrom([], personWords, extraAllowedText));
      return say ? { kind: "end", say } : null;
    }
    case "answer": {
      const facts = relevantFacts(reply.facts, [reply.say, ...personWords].join(" "));
      const say = keepVerified(reply.say, allowedFrom(facts, personWords, extraAllowedText));
      return say ? { kind: "answer", say, sources: sourcesFor(facts) } : null;
    }
    case "general": {
      // A free answer, except that it can never hand out a phone number or website no official
      // fact gave: an invented helpline is the one mistake that sends a person the wrong way.
      const allowed = allowedFrom(relevantFacts([...SCHEME_FACTS.keys()], [reply.say, ...personWords].join(" ")), personWords, extraAllowedText);
      const say = reply.say
        .split(/(?<=[.!?।])\s+/)
        .filter((s) => s.trim() && !inventsContact(s, allowed))
        .join(" ")
        .trim();
      return say ? { kind: "general", say } : null;
    }
    case "act": {
      const about = turns.map((t) => t.text).join(" ");
      const action = resolveAction(reply.action, about);
      return action ? { kind: "act", action } : null;
    }
    case "plan": {
      const about = [reply.scheme, reply.schemeName, reply.say, reply.about, ...reply.steps, ...reply.documents, ...personWords]
        .filter(Boolean)
        .join(" ");
      const actions = [...new Set(reply.actions)]
        .map((id) => resolveAction(id, about))
        .filter((a): a is ResolvedAction => a !== null);
      // A verified call or page carries its fact: its number may then be said ("call 1913").
      const actionFacts = actions.flatMap((a) => {
        const c = CHANNEL_ACTIONS.get(a.id);
        return c ? [c.fact] : [];
      });
      const facts = relevantFacts([...new Set([...reply.facts, ...actionFacts])], about);
      const allowed = allowedFrom(facts, personWords, extraAllowedText);
      // The page numbers the steps itself, so "1. Do this" loses its "1.".
      const steps = reply.steps.map((s) => keepVerified(s.replace(/^\s*\d{1,2}\s*[.)]\s*/, ""), allowed)).filter(Boolean);
      const say = keepVerified(reply.say, allowed);
      if (!say || steps.length === 0) return null;
      return {
        kind: "plan",
        say,
        scheme: reply.scheme,
        about: keepVerified(reply.about, allowed),
        steps,
        documents: reply.documents.map((d) => keepVerified(d, allowed)).filter(Boolean),
        sources: sourcesFor(facts),
        write: reply.write,
        category: reply.category,
        schemeName: reply.schemeName,
        actions,
        complaint: reply.complaint,
        police: reply.police,
      };
    }
  }
}

/**
 * Start writing the RTI application or letter from the conversation: the person's own words
 * are the story, and the problem type and scheme name the advisor understood fill those
 * questions, so the interview goes straight to the details it still needs.
 */
export function interviewFromAdvice(
  lang: Lang,
  turns: readonly Turn[],
  plan: Pick<AdvicePlan, "category" | "schemeName"> | null,
  which: Purpose,
  today: IsoDate,
): InterviewState {
  const story = turns
    .filter((t) => t.who === "person")
    .map((t) => t.text)
    .join(". ")
    .slice(0, 1400);
  let st = handleInput(startInterview(lang), { kind: "text", text: story }, today).state;
  for (let i = 0; i < 6; i++) {
    let next: InterviewState | null = null;
    if (st.step === "category" && plan?.category) next = handleInput(st, { kind: "choice", value: plan.category }, today).state;
    else if (st.step === "schemeName" && plan?.schemeName) next = handleInput(st, { kind: "text", text: plan.schemeName }, today).state;
    else if (st.step === "purpose") next = handleInput(st, { kind: "choice", value: which }, today).state;
    if (!next || next.step === st.step) break;
    st = next;
  }
  // The first question is about the person's details, so it does not go back over what was said.
  return { ...st, history: [] };
}
