import { AdviceReplySchema, type AdviceReply, type Turn } from "@/lib/advice";
import type { Lang } from "@/lib/types";

export type AdvisorResult = AdviceReply | { kind: "failed" } | { kind: "keyNotSet" };

/** Ask the advisor (Gemini, server side) for the next step in the conversation. */
export async function askAdvisor(lang: Lang, turns: readonly Turn[]): Promise<AdvisorResult> {
  try {
    const res = await fetch("/api/advise", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lang, turns: turns.slice(-40) }),
    });
    if (res.status === 503) return { kind: "keyNotSet" };
    if (!res.ok) return { kind: "failed" };
    const parsed = AdviceReplySchema.safeParse(await res.json());
    return parsed.success ? parsed.data : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
