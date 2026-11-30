import { z } from "zod";
import raw from "@data/schemes.json";
import { CATEGORIES } from "@/lib/types";

/**
 * Facts about government schemes, each read from an official government website (data/schemes.json).
 * The advisor may state amounts, eligibility, deadlines, helplines and websites only from these.
 */
const SchemeFactSchema = z.object({
  statement: z.string().min(1),
  sourceUrl: z.string().url().startsWith("https://"),
  dateRead: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quote: z.string().min(1),
});

/** Something Haq can do for the person through an official channel; `fact` confirms it. */
const SchemeActionSchema = z.object({
  id: z.string().regex(/^[a-z_]+\.[a-z_]+$/),
  kind: z.enum(["call", "open"]),
  value: z.string().min(1),
  fact: z.string().min(1),
});

const SchemeSchema = z.object({
  name: z.string().min(1),
  aliases: z.array(z.string().min(1)),
  category: z.enum(CATEGORIES).nullable(),
  facts: z.record(z.string(), SchemeFactSchema),
  actions: z.array(SchemeActionSchema),
});

const SchemesSchema = z.object({
  dateRead: z.string(),
  note: z.string(),
  schemes: z.record(z.string(), SchemeSchema),
});

export type SchemeFact = z.infer<typeof SchemeFactSchema> & { id: string; schemeId: string; schemeName: string };

export const SCHEMES = SchemesSchema.parse(raw);

/** Every fact, by its id ("pm_kisan.amount"). */
export const SCHEME_FACTS: ReadonlyMap<string, SchemeFact> = new Map(
  Object.entries(SCHEMES.schemes).flatMap(([schemeId, s]) =>
    Object.entries(s.facts).map(([id, f]) => [id, { ...f, id, schemeId, schemeName: s.name }] as const),
  ),
);

export type ChannelAction = z.infer<typeof SchemeActionSchema> & { schemeId: string; schemeName: string };

/** Every verified call or web page, by its id ("gcc.call"). */
export const CHANNEL_ACTIONS: ReadonlyMap<string, ChannelAction> = new Map(
  Object.entries(SCHEMES.schemes).flatMap(([schemeId, s]) => s.actions.map((a) => [a.id, { ...a, schemeId, schemeName: s.name }] as const)),
);

/** The verified actions as lines for the model: "[gcc.call] call 1913 (Greater Chennai Corporation complaints)". */
export function channelActionsText(): string {
  return [...CHANNEL_ACTIONS.values()]
    .map((a) => `  [${a.id}] ${a.kind === "call" ? `call ${a.value}` : `open ${hostOf(a.value)}`} (${a.schemeName})`)
    .join("\n");
}

/** The names a scheme or channel is known by. */
export function namesOf(schemeId: string): string[] {
  const s = SCHEMES.schemes[schemeId];
  return s ? [s.name, s.name.split(" (")[0] ?? s.name, ...s.aliases] : [];
}

/** The facts as lines for the model: "[id] statement". */
export function schemeFactsText(): string {
  return Object.values(SCHEMES.schemes)
    .map((s) => {
      const facts = Object.entries(s.facts).map(([id, f]) => `  [${id}] ${f.statement}`);
      return [`${s.name} (also called: ${s.aliases.join(", ")})`, ...facts].join("\n");
    })
    .join("\n");
}

/** The host of a URL without "www.", e.g. "pmkisan.gov.in". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
