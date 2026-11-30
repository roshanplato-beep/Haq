import { describe, expect, it } from "vitest";
import { resolveAction, verifyReply, type ModelReply, type Turn } from "@/lib/advice";
import { buildComplaint, complaintText, ISSUES, type Complaint } from "@/lib/complaint";
import { CHANNEL_ACTIONS, SCHEME_FACTS, hostOf } from "@/lib/schemes";
import { LANGS } from "@/lib/types";
import { tpl } from "@/lib/templates";

const CHENNAI: Turn[] = [
  { who: "person", text: "the street light near my house is not working" },
  { who: "haq", text: "Which city, and what is the landmark?" },
  { who: "person", text: "in front of the Murugan temple, 4th street, K K Nagar, Chennai, for 2 weeks, my name is Roshan" },
];

const STREETLIGHT: Complaint = {
  issue: "streetlight",
  place: "in front of the Murugan temple",
  area: "4th street, K K Nagar",
  city: "Chennai",
  since: "about 2 weeks",
  name: "Roshan",
};

describe("verified civic channels (data/schemes.json)", () => {
  it("every call and page is confirmed by a fact from an official website", () => {
    expect(CHANNEL_ACTIONS.size).toBeGreaterThanOrEqual(12);
    for (const a of CHANNEL_ACTIONS.values()) {
      const f = SCHEME_FACTS.get(a.fact);
      expect(f, `${a.id}: fact ${a.fact}`).toBeDefined();
      if (!f) continue;
      if (a.kind === "call") {
        // The number dialled is the one the official page gives (spaces and dashes aside).
        const digits = (s: string) => s.replace(/[^0-9]/g, "");
        expect(digits(`${f.statement} ${f.quote}`), a.id).toContain(digits(a.value));
      } else {
        const host = hostOf(a.value);
        expect(host.endsWith(".gov.in") || host.endsWith(".nic.in"), `${a.id}: ${host}`).toBe(true);
      }
    }
  });

  it("has the emergency number, electricity and big-city helplines", () => {
    expect(CHANNEL_ACTIONS.get("emergency.call")?.value).toBe("112");
    expect(CHANNEL_ACTIONS.get("power.call")?.value).toBe("1912");
    expect(CHANNEL_ACTIONS.get("gcc.call")?.value).toBe("1913");
    expect(CHANNEL_ACTIONS.get("mcd.call")?.value).toBe("155305");
    expect(CHANNEL_ACTIONS.get("bmc.call")?.value).toBe("1916");
    expect(CHANNEL_ACTIONS.get("blr.call")?.value).toBe("1533");
  });
});

describe("actions", () => {
  it("Haq's own actions are always available", () => {
    expect(resolveAction("write_complaint", "")).toEqual({ id: "write_complaint", kind: "write_complaint", value: null, name: null });
    expect(resolveAction("remind", "")?.kind).toBe("remind");
  });

  it("a city's helpline is offered only when the conversation is about that city", () => {
    expect(resolveAction("gcc.call", "street light in K K Nagar, Chennai")?.value).toBe("1913");
    expect(resolveAction("gcc.call", "garbage in Delhi")).toBeNull();
    expect(resolveAction("made.up", "Chennai")).toBeNull();
  });

  it("reads the id even when the model wraps it", () => {
    expect(resolveAction("[gcc.call]", "Chennai")?.id).toBe("gcc.call");
    expect(resolveAction("gcc.call (call 1913)", "Chennai")?.id).toBe("gcc.call");
  });

  it("a plan keeps the right actions and may say the verified number", () => {
    const reply: ModelReply = {
      kind: "plan",
      say: "Your street light has been out for two weeks. In Chennai you can call 1913.",
      scheme: null,
      about: "",
      steps: ["1. We will write the complaint letter.", "2. Call 1913 to register it.", "3. Call 1800-000-0000 too."],
      documents: [],
      facts: [],
      write: null,
      category: null,
      schemeName: null,
      actions: ["write_complaint", "gcc.call", "mcd.call", "remind", "write_complaint"],
      complaint: STREETLIGHT,
      police: null,
    };
    const out = verifyReply(reply, CHENNAI);
    expect(out?.kind).toBe("plan");
    if (out?.kind !== "plan") return;
    expect(out.actions.map((a) => a.id)).toEqual(["write_complaint", "gcc.call", "remind"]);
    expect(out.say).toContain("1913");
    expect(out.steps).toEqual(["We will write the complaint letter.", "Call 1913 to register it."]);
    expect(out.complaint).toEqual(STREETLIGHT);
    expect(out.sources.map((s) => s.url)).toContain("https://chennaicorporation.gov.in/gcc/complaints/");
  });

  it('"call them" after a plan lights up the verified call', () => {
    const turns: Turn[] = [...CHENNAI, { who: "haq", text: "[plan] In Chennai you can call 1913." }, { who: "person", text: "call them" }];
    expect(verifyReply({ kind: "act", action: "gcc.call" }, turns)).toEqual({
      kind: "act",
      action: { id: "gcc.call", kind: "call", value: "1913", name: "Greater Chennai Corporation complaints" },
    });
  });

  it("a number Haq already said (and checked) may be repeated in an answer", () => {
    const turns: Turn[] = [...CHENNAI, { who: "haq", text: "[plan] In Chennai you can call 1913." }, { who: "person", text: "what number again?" }];
    const out = verifyReply({ kind: "answer", say: "The number is 1913.", facts: [] }, turns);
    expect(out).toEqual({ kind: "answer", say: "The number is 1913.", sources: [] });
  });
});

describe("the complaint letter (fixed template)", () => {
  const extras = { date: "30-11-2026", photo: false, gps: null };

  it("is built from the person's own words in English", () => {
    const text = complaintText(buildComplaint(STREETLIGHT, "en", extras));
    expect(text).toContain("Subject: Complaint about a street light that is not working at in front of the Murugan temple, 4th street, K K Nagar");
    expect(text).toContain("Since when: about 2 weeks");
    expect(text).toContain("Name: Roshan\nDate: 30-11-2026");
    expect(text).toContain("Chennai");
    expect(text).not.toContain("photograph");
    expect(text).not.toContain("GPS");
  });

  it("adds the photo line and the GPS location only when there are a photo and a location", () => {
    const text = complaintText(buildComplaint(STREETLIGHT, "en", { date: "30-11-2026", photo: true, gps: { lat: 13.04121, lng: 80.19987 } }));
    expect(text).toContain("A photograph of the problem is attached.");
    expect(text).toContain("Location (GPS): 13.04121, 80.19987");
  });

  it("leaves a line to sign a name on when none was given, and says 'for some time' when no date", () => {
    const text = complaintText(buildComplaint({ ...STREETLIGHT, name: null, since: null }, "en", extras));
    expect(text).toContain("Name: ________________");
    expect(text).toContain("Since when: for some time");
  });

  it("can be written for every problem in all six languages", () => {
    for (const lang of LANGS) {
      for (const issue of ISSUES) {
        const blocks = buildComplaint({ ...STREETLIGHT, issue }, lang, { date: "30-11-2026", photo: true, gps: { lat: 1, lng: 2 } });
        expect(blocks.length, `${lang} ${issue}`).toBe(11);
        expect(complaintText(blocks)).toContain(tpl(lang).complaint.issues[issue]);
      }
    }
  });

  it("the Tamil letter is in Tamil", () => {
    const text = complaintText(buildComplaint(STREETLIGHT, "ta", extras));
    expect(text).toContain("தெருவிளக்கு எரியாதது");
    expect(text).toContain("பெயர்: Roshan");
  });
});
