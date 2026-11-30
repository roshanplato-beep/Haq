import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/lib/templates";
import { placeholders, fill, MissingPlaceholderError } from "@/lib/fill";
import { LEGAL, isConfirmed } from "@/lib/legal";
import { LEGAL_REFS } from "@/lib/legalRefs";
import { LANGS, STATES } from "@/lib/types";

/** Flatten a template into "path" → string. */
function flatten(value: unknown, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "string") out.set(prefix, value);
  else if (Array.isArray(value)) value.forEach((v, i) => flatten(v, `${prefix}[${i}]`).forEach((s, k) => out.set(k, s)));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k).forEach((s, p) => out.set(p, s));
  }
  return out;
}

const en = flatten(TEMPLATES.en);

describe("fill", () => {
  it("fills named placeholders and refuses to leave one blank", () => {
    expect(fill("To {{name}} in {{district}}", { name: "Lakshmi", district: "Madurai" })).toBe("To Lakshmi in Madurai");
    expect(() => fill("To {{name}}", {})).toThrow(MissingPlaceholderError);
    expect(() => fill("To {{name}}", { name: "  " })).toThrow(MissingPlaceholderError);
    expect(placeholders("{{b}} {{a}} {{b}}")).toEqual(["a", "b"]);
  });
});

describe.each(LANGS.filter((l) => l !== "en"))("template %s", (lang) => {
  const other = flatten(TEMPLATES[lang]);

  it("has exactly the same keys as English", () => {
    expect([...other.keys()].sort()).toEqual([...en.keys()].sort());
  });

  it("has the same placeholders in every string", () => {
    for (const [path, text] of en) {
      expect(placeholders(other.get(path) ?? ""), `${lang}:${path}`).toEqual(placeholders(text));
    }
  });

  it("has 12 months, its own code, and no empty strings", () => {
    expect(TEMPLATES[lang].months).toHaveLength(12);
    expect(TEMPLATES[lang].lang).toBe(lang);
    for (const [path, text] of other) expect(text.trim(), `${lang}:${path}`).not.toBe("");
  });

  it("keeps every section number of the English text", () => {
    for (const [path, text] of en) {
      const sections = text.match(/\d+\(\d+\)/g) ?? [];
      for (const s of sections) expect(other.get(path), `${lang}:${path} must cite ${s}`).toContain(s);
    }
  });
});

describe("legal statements trace to data/legal.json", () => {
  it("every registered template path exists", () => {
    for (const key of Object.keys(LEGAL_REFS)) expect(en.has(key), key).toBe(true);
  });

  it("every fact behind a statement exists with an official source URL, section and date read", () => {
    const ids = new Set(Object.values(LEGAL_REFS).flat());
    for (const id of ids) {
      const f = LEGAL.facts[id];
      expect(f, `fact ${id}`).toBeDefined();
      expect(f?.sourceUrl, `fact ${id} sourceUrl`).toMatch(/^https?:\/\//);
      expect(f?.section, `fact ${id} section`).not.toBe("");
      expect(f?.dateRead, `fact ${id} dateRead`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("every English sentence that states law is registered", () => {
    const LEGAL_WORDS = /Section \d|\d+ days|no fee|do not have to pay|free of charge|must (reply|help|send)|refusal|senior in rank|First Appellate|not replied in time/;
    const registered = new Set(Object.keys(LEGAL_REFS));
    const exempt = new Set([
      // Fee amounts come from the state's entry in legal.json, not from LEGAL_REFS.
      "rti.feePaid",
      "instructions.feeConfirmed",
      // A follow-up reminder the person chooses ("Remind me in 7 days"), not a legal time limit.
      "ui.actRemind",
    ]);
    for (const [path, text] of en) {
      if (LEGAL_WORDS.test(text) && !exempt.has(path)) expect(registered.has(path), `${path}: "${text}"`).toBe(true);
    }
  });

  it("every state's fee and official language is either confirmed with a source or marked unconfirmed", () => {
    for (const s of STATES) {
      const st = LEGAL.states[s];
      expect(st, s).toBeDefined();
      if (st?.applicationFee.confirmed) expect(st.applicationFee.sourceUrl).toMatch(/^https?:\/\//);
      if (st?.officialLanguageConfirmed) expect(st.officialLanguageSource).toMatch(/^https?:\/\//);
    }
  });

  it("core facts used by the reminder and appeal are confirmed", () => {
    for (const id of ["reply_period_days", "reply_period_start", "first_appeal_authority", "first_appeal_period"]) {
      expect(isConfirmed(id), id).toBe(true);
    }
    expect(LEGAL.facts.reply_period_days?.value).toBe(30);
    expect(LEGAL.facts.first_appeal_period?.value).toBe(30);
  });
});
