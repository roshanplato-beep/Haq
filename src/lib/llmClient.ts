import { CATEGORIES, STATES, type Lang } from "@/lib/types";

/**
 * Optional fallback: when the keyword rules cannot understand an answer, ask the server route
 * (which only runs if ANTHROPIC_API_KEY or OPENAI_API_KEY is set) to turn it into ONE field value.
 * The route validates the model's JSON; here it is mapped to the same tap-button value the
 * interview engine already accepts, so it is checked a second time there.
 */
export function llmValueToChoice(field: string, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  switch (field) {
    case "state":
      return typeof value === "string" && (STATES as readonly string[]).includes(value) ? value : null;
    case "category":
      return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value) ? value : null;
    case "relationType":
      return value === "father" || value === "husband" ? value : null;
    case "yesNo":
      return typeof value === "boolean" ? (value ? "yes" : "no") : null;
    case "monthYear": {
      if (typeof value !== "object") return null;
      const v = value as { month?: unknown; year?: unknown };
      if (typeof v.month !== "number" || typeof v.year !== "number") return null;
      if (!Number.isInteger(v.month) || v.month < 1 || v.month > 12 || !Number.isInteger(v.year)) return null;
      return `${v.year}-${String(v.month).padStart(2, "0")}`;
    }
    default:
      return null;
  }
}

export async function askLlmField(field: string, text: string, lang: Lang): Promise<string | null> {
  try {
    const res = await fetch("/api/llm-field", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ field, text, lang }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { value?: unknown };
    return llmValueToChoice(field, body.value);
  } catch {
    return null;
  }
}

export type BrainReply = { kind: "question"; reply: string } | { kind: "answer"; value: string } | { kind: "other" };

/** Ask the brain (Gemini, server side) what the person meant. Null when it is unavailable. */
export async function askBrain(lang: Lang, step: string, question: string, said: string): Promise<BrainReply | null> {
  try {
    const res = await fetch("/api/converse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lang, step, question, said }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { kind?: unknown; reply?: unknown; value?: unknown };
    if (body.kind === "question" && typeof body.reply === "string" && body.reply.trim()) return { kind: "question", reply: body.reply.trim() };
    if (body.kind === "answer" && typeof body.value === "string" && body.value.trim()) return { kind: "answer", value: body.value.trim() };
    return { kind: "other" };
  } catch {
    return null;
  }
}

/** Question words in Haq's languages (native script and English letters); machine-assisted. */
const QUESTION_WORDS = [
  "what", "why", "how", "when", "where", "who", "which", "can i", "should i", "do i", "is it", "will",
  "क्या", "कैसे", "क्यों", "कब", "कहाँ", "कहां", "कौन", "kya", "kaise", "kyon", "kyun", "kab", "kahan", "kaun",
  "என்ன", "எப்படி", "ஏன்", "எப்போது", "எங்கே", "யார்", "enna", "eppadi", "yen", "eppo", "enga", "yaar",
  "ఏమిటి", "ఏమి", "ఎలా", "ఎందుకు", "ఎప్పుడు", "ఎక్కడ", "ఎవరు", "emiti", "ela", "enduku", "eppudu", "ekkada",
];

/** True when the words sound like a question rather than an answer. */
export function looksLikeQuestion(text: string): boolean {
  const t = ` ${text.toLowerCase().replace(/[.,!]/g, " ")} `;
  if (text.includes("?")) return true;
  return QUESTION_WORDS.some((w) => (/^[a-z ]+$/.test(w) ? t.includes(` ${w} `) : t.includes(w)));
}
