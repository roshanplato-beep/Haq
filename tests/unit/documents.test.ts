import { describe, expect, it } from "vitest";
import {
  buildAppeal,
  buildAppealInstructions,
  buildConfirmSentence,
  buildInstructions,
  buildRti,
  docText,
  formatFee,
} from "@/lib/documents";
import { isConfirmed, officeLanguage, stateFee } from "@/lib/legal";
import { LANGS, STATES, type CaseDetails } from "@/lib/types";

const widow: CaseDetails = {
  category: "pension",
  scheme: "pension_widow",
  state: "TN",
  district: "Madurai",
  appliedMonth: 3,
  appliedYear: 2025,
  applicationNumber: null,
  name: "Lakshmi",
  relationType: "husband",
  relationName: "Murugan",
  village: "Kottur",
  bpl: true,
};
const worker: CaseDetails = {
  category: "ration_card",
  scheme: "ration_card",
  state: "TN",
  district: "Chennai",
  appliedMonth: 1,
  appliedYear: 2025,
  applicationNumber: "RC-2025-4512",
  name: "Rajesh Kumar",
  relationType: "father",
  relationName: "Suresh Kumar",
  village: "Ward 37, Perambur",
  bpl: false,
};

describe("the 'I don't know' wording", () => {
  it("uses the name, relation, village, month and scheme when the number is unknown", () => {
    const text = docText(buildRti(widow, "en"));
    expect(text).toContain(
      "Subject: Information about the application submitted by Lakshmi, husband's name Murugan, Kottur, on or around March 2025, for widow pension",
    );
    expect(text).not.toContain("application number");
  });
  it("uses the number when it is known", () => {
    expect(docText(buildRti(worker, "en"))).toContain("Information about application number RC-2025-4512, submitted by Rajesh Kumar");
  });
});

describe("the RTI application asks for records, not reasons", () => {
  const text = docText(buildRti(worker, "en"));
  it("is addressed to the Public Information Officer of the District Collector's office", () => {
    expect(text).toContain("To\nThe Public Information Officer\nOffice of the District Collector\nChennai, Tamil Nadu");
  });
  it("asks the four questions", () => {
    expect(text).toContain("1. The current status of the application, with the date of each action taken on it.");
    expect(text).toContain("2. The name and designation of the officer with whom the application is now pending.");
    expect(text).toContain("3. The time limit for processing such applications under your office's rules or citizen's charter.");
    expect(text).toContain("4. Copies of the file notings on the application.");
  });
  it("cites the 30-day period only because it is confirmed", () => {
    expect(isConfirmed("reply_period_days")).toBe(true);
    expect(text).toContain("within 30 days");
  });
});

describe("fees", () => {
  it("a BPL applicant attaches the card and pays no fee", () => {
    const text = docText(buildRti(widow, "en"));
    if (isConfirmed("bpl_fee_exemption")) expect(text).toContain("A copy of my BPL card is attached");
    const sheet = docText(buildInstructions(widow, "en"));
    if (isConfirmed("bpl_fee_exemption")) expect(sheet).toContain("Attach a photocopy of your BPL card");
  });
  it.each(STATES)("in %s the fee is the confirmed amount or 'check at the office'", (state) => {
    const d = { ...worker, state };
    const sheet = docText(buildInstructions(d, "en"));
    const fee = stateFee(state);
    if (fee.confirmed) expect(sheet).toContain(`Pay the application fee of ${formatFee(fee.amountInr)}`);
    else expect(sheet).toContain("check at the office");
  });
});

describe("every template fills with no missing placeholders", () => {
  const variants: CaseDetails[] = [widow, worker, { ...widow, bpl: false }, { ...worker, applicationNumber: null, bpl: true }];
  for (const lang of LANGS) {
    it(`in ${lang}`, () => {
      for (const d of variants) {
        for (const doc of [
          buildRti(d, lang),
          buildInstructions(d, lang),
          buildAppeal(d, lang, "2026-01-31", "2026-03-02"),
          buildAppealInstructions(lang, "2026-03-02", "2026-04-01"),
        ]) {
          const text = docText(doc);
          expect(text).not.toMatch(/\{\{|\}\}/);
          expect(doc.lang).toBe(lang);
          expect(doc.blocks.length).toBeGreaterThan(3);
        }
        expect(buildConfirmSentence(d, lang)).not.toMatch(/\{\{/);
      }
    });
  }
  it("refuses incomplete details instead of printing blanks", () => {
    expect(() => buildRti({ ...worker, name: undefined }, "en")).toThrow(/name/);
  });
});

describe("office language", () => {
  it.each([
    ["TN", "ta"],
    ["KA", "kn"],
    ["KL", "ml"],
    ["TG", "te"],
    ["AP", "te"],
    ["DL", "hi"],
    ["UP", "hi"],
    ["BR", "hi"],
  ] as const)("%s → %s when confirmed (Hindi otherwise, which Section 6(1) allows)", (state, lang) => {
    expect([lang, "hi"]).toContain(officeLanguage(state));
  });
  it("the instruction sheet names the office language in the person's language", () => {
    expect(docText(buildInstructions(worker, "en"))).toContain(`written in ${officeLanguage("TN") === "ta" ? "Tamil" : "Hindi"}`);
  });
});

describe("first appeal", () => {
  it("goes to the First Appellate Authority with the dates and the deemed refusal", () => {
    const text = docText(buildAppeal(widow, "en", "2026-01-31", "2026-03-02"));
    expect(text).toContain("The First Appellate Authority\n(the officer senior in rank to the Public Information Officer)");
    expect(text).toContain("received on 31-01-2026");
    expect(text).toContain("The reply was due by 02-03-2026");
    expect(text).toContain("about: Information about the application submitted by Lakshmi");
  });
  it("tells the person the last day to appeal", () => {
    expect(docText(buildAppealInstructions("en", "2026-03-02", "2026-04-01"))).toContain("by 01-04-2026");
  });
});
