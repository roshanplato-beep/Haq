import { z } from "zod";
import { fill } from "@/lib/fill";
import { tpl } from "@/lib/templates";
import type { Lang } from "@/lib/types";

/**
 * A civic complaint (street light, garbage, water, drain, road, power) to the local body.
 * The letter is a fixed template in each language; only the person's own words (the place,
 * since when, their name) and the photo's GPS fill its blanks. No model writes the letter.
 */
export const ISSUES = ["streetlight", "garbage", "water", "drainage", "road", "power", "other"] as const;
export type Issue = (typeof ISSUES)[number];

const said = (max: number) => z.string().trim().min(1).max(max);

/** What the person said about the problem; every value is their own words. */
export const ComplaintSchema = z.object({
  issue: z.enum(ISSUES).catch("other"),
  place: said(200),
  area: said(150).nullable().catch(null),
  city: said(100).nullable().catch(null),
  since: said(100).nullable().catch(null),
  name: said(100).nullable().catch(null),
});
export type Complaint = z.infer<typeof ComplaintSchema>;

export interface ComplaintExtras {
  /** The date shown on the letter, DD-MM-YYYY. */
  date: string;
  photo: boolean;
  gps: { lat: number; lng: number } | null;
}

export interface ComplaintBlock {
  key: string;
  text: string;
}

/** The complaint letter in one language. */
export function buildComplaint(c: Complaint, lang: Lang, extras: ComplaintExtras): ComplaintBlock[] {
  const t = tpl(lang).complaint;
  const place = [c.place, c.area].filter((v): v is string => Boolean(v)).join(", ");
  const params: Record<string, string> = {
    issue: t.issues[c.issue],
    place,
    city: c.city ?? c.area ?? c.place,
    since: c.since ?? t.sinceUnknown,
    name: c.name ?? "________________",
    date: extras.date,
  };
  const blocks: ComplaintBlock[] = [];
  const add = (key: string, template: string, more: Record<string, string> = {}) => {
    blocks.push({ key, text: fill(template, { ...params, ...more }) });
  };
  add("heading", t.heading);
  add("to", t.to);
  add("subject", t.subject);
  add("salutation", t.salutation);
  add("body", t.body);
  add("since", t.since);
  add("request", t.request);
  if (extras.photo) add("photo", t.photo);
  if (extras.gps) add("location", t.location, { lat: extras.gps.lat.toFixed(5), lng: extras.gps.lng.toFixed(5) });
  add("closing", t.closing);
  add("signature", t.signature);
  return blocks;
}

/** The letter as plain text, for sharing. */
export function complaintText(blocks: readonly ComplaintBlock[]): string {
  return blocks.map((b) => b.text).join("\n\n");
}
