import { z } from "zod";
import { fill } from "@/lib/fill";
import { tpl } from "@/lib/templates";
import type { Lang } from "@/lib/types";

/**
 * A complaint to the police, told by voice. The letter is a fixed template in each language;
 * "what happened" is the person's own words, exactly as they said them, and the other blanks
 * (the place, when, their name and phone) are their words too. No model writes the complaint.
 */
export const INCIDENTS = ["theft", "lost", "harassment", "cyber", "missing", "threat", "accident", "other"] as const;
export type Incident = (typeof INCIDENTS)[number];

const said = (max: number) => z.string().trim().min(1).max(max);

/** What the person said about the incident; every value is their own words. */
export const PoliceSchema = z.object({
  incident: z.enum(INCIDENTS).catch("other"),
  place: said(200),
  when: said(100).nullable().catch(null),
  suspect: said(300).nullable().catch(null),
  name: said(100).nullable().catch(null),
  phone: said(20).nullable().catch(null),
});
export type PoliceComplaint = z.infer<typeof PoliceSchema>;

export interface Gps {
  lat: number;
  lng: number;
}

/** A map link to the exact place, for the police. */
export function mapLink(g: Gps): string {
  return `https://www.google.com/maps?q=${g.lat.toFixed(5)},${g.lng.toFixed(5)}`;
}

/** A map search for police stations around the person (opened only when they tap it). */
export function nearestPoliceLink(g: Gps | null): string {
  return g ? `https://www.google.com/maps/search/police+station/@${g.lat.toFixed(5)},${g.lng.toFixed(5)},15z` : "https://www.google.com/maps/search/police+station";
}

export interface PoliceBlock {
  key: string;
  text: string;
}

/** The person's own sentences, one per line, as they said them. */
export function ownWords(sentences: readonly string[]): string {
  return sentences
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => `"${s}"`)
    .join("\n");
}

export function buildPolice(p: PoliceComplaint, lang: Lang, extras: { date: string; gps: Gps | null; words: string }): PoliceBlock[] {
  const t = tpl(lang).police;
  const params: Record<string, string> = {
    incident: t.incidents[p.incident],
    place: p.place,
    when: p.when ?? t.whenUnknown,
    name: p.name ?? "________________",
    phone: p.phone ?? "________________",
    date: extras.date,
  };
  const blocks: PoliceBlock[] = [];
  const add = (key: string, template: string, more: Record<string, string> = {}) => {
    blocks.push({ key, text: fill(template, { ...params, ...more }) });
  };
  add("heading", t.heading);
  add("to", t.to);
  add("subject", t.subject);
  add("salutation", t.salutation);
  add("body", t.body);
  if (extras.words) add("words", t.words, { words: extras.words });
  if (p.suspect) add("suspect", t.suspect, { suspect: p.suspect });
  if (extras.gps) add("location", t.location, { lat: extras.gps.lat.toFixed(5), lng: extras.gps.lng.toFixed(5), map: mapLink(extras.gps) });
  add("request", t.request);
  add("declaration", t.declaration);
  add("closing", t.closing);
  add("signature", t.signature);
  return blocks;
}

export function policeText(blocks: readonly PoliceBlock[]): string {
  return blocks.map((b) => b.text).join("\n\n");
}
