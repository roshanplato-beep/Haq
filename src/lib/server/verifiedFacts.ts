import { LEGAL } from "@/lib/legal";

/** Only confirmed legal facts with an official source are given to Gemini, one per line. */
export function verifiedFacts(): string {
  return Object.values(LEGAL.facts)
    .filter((f) => f.confirmed && f.sourceUrl.startsWith("http"))
    .map((f) => `- ${f.statement} (${f.law}, ${f.section})`)
    .join("\n");
}
