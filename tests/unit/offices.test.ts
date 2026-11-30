import { describe, expect, it } from "vitest";
import { nearbyLink, officeOfAction, OFFICE_KINDS } from "@/lib/offices";
import { resolveAction, verifyReply, type Turn } from "@/lib/advice";
import { LANGS } from "@/lib/types";
import { tpl } from "@/lib/templates";

const ASKED: Turn[] = [{ who: "person", text: "where is the corporation office near me in K K Nagar?" }];

describe("finding an office near the person", () => {
  it("opens a map of that kind of office around the person's location", () => {
    expect(nearbyLink("municipal", { lat: 13.0405, lng: 80.199 })).toBe("https://www.google.com/maps/search/municipal+corporation+office/@13.04050,80.19900,15z");
    expect(nearbyLink("ration", null)).toBe("https://www.google.com/maps/search/ration+shop+near+me");
  });

  it("knows which office each action is for", () => {
    expect(officeOfAction("find_municipal")).toBe("municipal");
    expect(officeOfAction("nearest_police")).toBe("police");
    expect(officeOfAction("find_moon")).toBeNull();
    expect(officeOfAction("gcc.call")).toBeNull();
  });

  it("'where is the municipal office?' becomes the find action", () => {
    expect(resolveAction("find_municipal", "")?.kind).toBe("find_municipal");
    expect(verifyReply({ kind: "act", action: "find_municipal" }, ASKED)).toEqual({
      kind: "act",
      action: { id: "find_municipal", kind: "find_municipal", value: null, name: null },
    });
  });

  it("every office has a name in all six languages, and the finder sentence fits it", () => {
    for (const lang of LANGS) {
      for (const kind of OFFICE_KINDS) expect(tpl(lang).offices[kind].length, `${lang} ${kind}`).toBeGreaterThan(0);
      expect(tpl(lang).ui.actFind).toContain("{{office}}");
      expect(tpl(lang).ui.actFindSay).toContain("{{office}}");
    }
  });
});

describe("Gemini answers any question", () => {
  const turns: Turn[] = [{ who: "person", text: "what is 25 times 4, and when did India become independent?" }];

  it("keeps ordinary numbers in a general answer", () => {
    expect(verifyReply({ kind: "general", say: "25 times 4 is 100. India became independent in 1947." }, turns)).toEqual({
      kind: "general",
      say: "25 times 4 is 100. India became independent in 1947.",
    });
  });

  it("removes an invented helpline or website, never a verified one", () => {
    const out = verifyReply(
      { kind: "general", say: "Drink clean water. Call the helpline 1800-555-0199 for advice. See healthtips.in for more. For an emergency call 112." },
      [{ who: "person", text: "how do I avoid typhoid?" }],
    );
    expect(out).toEqual({ kind: "general", say: "Drink clean water. For an emergency call 112." });
  });

  it("an answer with nothing left is not spoken", () => {
    expect(verifyReply({ kind: "general", say: "Call 98765 43210 now." }, turns)).toBeNull();
  });
});

describe("Tamil sounds like Chennai, not a textbook", () => {
  it("uses everyday words and the English words people use", () => {
    const ui = tpl("ta").ui;
    expect(ui.tellMe).toBe("என்ன ஆச்சுன்னு சொல்லுங்க.");
    expect(ui.askMonthYear).toContain("apply பண்ணீங்க");
    expect(ui.yes).toBe("ஆமா");
    expect(ui.homeTitleEmph).toBe("சொல்லுங்க.");
  });

  it("letters to offices stay formal", () => {
    expect(tpl("ta").complaint.salutation).toBe("ஐயா / அம்மா,");
    expect(tpl("ta").police.request).toContain("கேட்டுக்கொள்கிறேன்");
  });
});
