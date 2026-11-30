import type { Gps } from "@/lib/police";

/**
 * Finding a public office near the person: a map search around their location (with their
 * permission), opened only from their tap. Haq never states an office address itself: no
 * official, India-wide list of offices with addresses is available to check one against.
 */
export const OFFICE_KINDS = ["municipal", "police", "post", "csc", "electricity", "ration", "taluk", "hospital"] as const;
export type OfficeKind = (typeof OFFICE_KINDS)[number];

/** What to search the map for (map search understands these English names across India). */
const QUERIES: Record<OfficeKind, string> = {
  municipal: "municipal corporation office",
  police: "police station",
  post: "post office",
  csc: "common service centre",
  electricity: "electricity board office",
  ration: "ration shop",
  taluk: "taluk office",
  hospital: "government hospital",
};

/** A map of these offices around the person, or around the phone's own idea of "near me". */
export function nearbyLink(kind: OfficeKind, gps: Gps | null): string {
  const q = encodeURIComponent(QUERIES[kind]).replace(/%20/g, "+");
  return gps
    ? `https://www.google.com/maps/search/${q}/@${gps.lat.toFixed(5)},${gps.lng.toFixed(5)},15z`
    : `https://www.google.com/maps/search/${q}+near+me`;
}

/** The action id for finding an office ("find_municipal"); the police one keeps its old name. */
export function officeOfAction(id: string): OfficeKind | null {
  if (id === "nearest_police") return "police";
  const m = /^find_([a-z]+)$/.exec(id);
  const kind = m?.[1];
  return kind && (OFFICE_KINDS as readonly string[]).includes(kind) ? (kind as OfficeKind) : null;
}
