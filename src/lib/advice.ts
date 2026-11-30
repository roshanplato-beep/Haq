import { z } from "zod";
import { handleInput, startInterview, type InterviewState } from "@/lib/interview/engine";
import { SCHEMES, SCHEME_FACTS, hostOf } from "@/lib/schemes";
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
  }),
  z.object({ kind: z.literal("write"), which: z.enum(PURPOSES) }),
  z.object({ kind: z.literal("end"), say: text(600) }),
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
}

/** What the page receives. */
export type AdviceReply =
  | { kind: "ask"; say: string }
  | { kind: "answer"; say: string; sources: Source[] }
  | ({ kind: "plan" } & AdvicePlan)
  | { kind: "write"; which: Purpose }
  | { kind: "end"; say: string };

const SourceSchema = z.object({ name: z.string(), url: z.string().url() });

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
  }),
  z.object({ kind: z.literal("write"), which: z.enum(PURPOSES) }),
  z.object({ kind: z.literal("end"), say: text(1200) }),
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
    case "plan": {
      const about = [reply.scheme, reply.schemeName, reply.say, reply.about, ...reply.steps, ...reply.documents].filter(Boolean).join(" ");
      const facts = relevantFacts(reply.facts, about);
      const allowed = allowedFrom(facts, personWords, extraAllowedText);
      const steps = reply.steps.map((s) => keepVerified(s, allowed)).filter(Boolean);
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
