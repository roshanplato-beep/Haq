import { describe, expect, it } from "vitest";
import { buildPolice, INCIDENTS, mapLink, nearestPoliceLink, ownWords, policeText, type PoliceComplaint } from "@/lib/police";
import { resolveAction, verifyReply, type ModelReply, type Turn } from "@/lib/advice";
import { CHANNEL_ACTIONS, SCHEME_FACTS } from "@/lib/schemes";
import { LANGS } from "@/lib/types";
import { tpl } from "@/lib/templates";

const THEFT: PoliceComplaint = {
  incident: "theft",
  place: "Lajpat Nagar market, Delhi",
  when: "yesterday evening around 7",
  suspect: "a young man in a red shirt on a bike",
  name: "Priya Sharma",
  phone: "9800000000",
};
const WORDS = ownWords(["my phone was snatched in Lajpat Nagar market", "a man on a bike in a red shirt took it"]);

describe("the police complaint (fixed template)", () => {
  it("quotes the person's own words exactly, one sentence per line", () => {
    expect(WORDS).toBe('"my phone was snatched in Lajpat Nagar market"\n"a man on a bike in a red shirt took it"');
  });

  it("is built from what the person said, with the place on a map", () => {
    const text = policeText(buildPolice(THEFT, "en", { date: "30-11-2026", gps: { lat: 28.5677, lng: 77.2433 }, words: WORDS }));
    expect(text).toContain("Subject: Complaint about a theft");
    expect(text).toContain("It happened at Lajpat Nagar market, Delhi. When: yesterday evening around 7.");
    expect(text).toContain('What happened, in my own words:\n"my phone was snatched');
    expect(text).toContain("About the person or people involved: a young man in a red shirt on a bike");
    expect(text).toContain("Map: https://www.google.com/maps?q=28.56770,77.24330");
    expect(text).toContain("The facts above are true to the best of my knowledge.");
    expect(text).toContain("Name: Priya Sharma\nPhone: 9800000000\nDate: 30-11-2026");
  });

  it("leaves blanks to write in when the name, phone, time or suspect are not known", () => {
    const text = policeText(buildPolice({ ...THEFT, name: null, phone: null, when: null, suspect: null }, "en", { date: "30-11-2026", gps: null, words: "" }));
    expect(text).toContain("When: not known.");
    expect(text).toContain("Name: ________________\nPhone: ________________");
    expect(text).not.toContain("About the person");
    expect(text).not.toContain("GPS");
  });

  it("can be written for every kind of incident in all six languages", () => {
    for (const lang of LANGS) {
      for (const incident of INCIDENTS) {
        const text = policeText(buildPolice({ ...THEFT, incident }, lang, { date: "30-11-2026", gps: { lat: 1, lng: 2 }, words: WORDS }));
        expect(text, `${lang} ${incident}`).toContain(tpl(lang).police.incidents[incident]);
      }
    }
  });

  it("finds police stations near the person on a map", () => {
    expect(mapLink({ lat: 13.0827, lng: 80.2707 })).toBe("https://www.google.com/maps?q=13.08270,80.27070");
    expect(nearestPoliceLink({ lat: 13.0827, lng: 80.2707 })).toBe("https://www.google.com/maps/search/police+station/@13.08270,80.27070,15z");
    expect(nearestPoliceLink(null)).toBe("https://www.google.com/maps/search/police+station+near+me");
  });
});

describe("police channels (official sources)", () => {
  it("has Zero FIR and e-FIR facts, 1930 and the cyber crime portal, and Delhi Police pages", () => {
    expect(SCHEME_FACTS.get("police.zero_fir")?.statement).toContain("at any police station");
    expect(SCHEME_FACTS.get("police.efir")?.statement).toContain("electronic communication");
    expect(CHANNEL_ACTIONS.get("cyber.call")?.value).toBe("1930");
    expect(CHANNEL_ACTIONS.get("cyber.online")?.value).toBe("https://cybercrime.gov.in/");
    expect(CHANNEL_ACTIONS.get("dp.online")?.value).toBe("https://cctns.delhipolice.gov.in/citizenicms");
  });

  it("offers the Delhi Police page only for Delhi, the cyber portal for online fraud", () => {
    expect(resolveAction("dp.online", "my phone was stolen in Delhi")?.id).toBe("dp.online");
    expect(resolveAction("dp.online", "my phone was stolen in Chennai")).toBeNull();
    expect(resolveAction("cyber.call", "I lost money in a UPI fraud")?.value).toBe("1930");
    expect(resolveAction("write_police", "")?.kind).toBe("write_police");
  });

  it("a police plan keeps the person's details and its actions", () => {
    const turns: Turn[] = [{ who: "person", text: "my phone was snatched in Lajpat Nagar market, Delhi, yesterday at 7" }];
    const reply: ModelReply = {
      kind: "plan",
      say: "I am sorry. Let us write your police complaint now.",
      scheme: null,
      about: "",
      steps: ["Write the complaint with Haq.", "Submit it on the Delhi Police page."],
      documents: [],
      facts: ["police.efir"],
      write: null,
      category: null,
      schemeName: null,
      actions: ["write_police", "dp.online", "nearest_police"],
      complaint: null,
      police: THEFT,
    };
    const out = verifyReply(reply, turns);
    expect(out?.kind).toBe("plan");
    if (out?.kind !== "plan") return;
    expect(out.actions.map((a) => a.id)).toEqual(["write_police", "dp.online", "nearest_police"]);
    expect(out.police).toEqual(THEFT);
  });
});
