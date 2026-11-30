import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as formPOST } from "../../app/api/form/route";
import { fieldPrompt, goTo, isDone, relabel, spokenLabel, startFill, withAnswer, type FormReading } from "@/lib/form";
import { resetProviderHealth } from "@/config/providers";
import { LANGS } from "@/lib/types";
import { tpl } from "@/lib/templates";
import { placeholders } from "@/lib/fill";

const FAKE_KEY = "test-gemini-key-not-real";
const IMAGE = "A".repeat(400); // base64 letters; Gemini is mocked

const FORM: FormReading = {
  title: "Application for Post-Matric Scholarship",
  summary: "This form asks for a scholarship for students after class 10.",
  fields: [
    { label: "Name of the student", explain: "Write the student's full name.", kind: "write" },
    { label: "Gender", explain: "Tick one.", kind: "tick", options: ["Male", "Female", "Other"] },
    { label: "Signature of the applicant", explain: "The student signs here.", kind: "sign" },
  ],
  documents: ["Income certificate"],
};

function geminiSays(json: unknown): Response {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function post(body: unknown): Request {
  return new Request("http://localhost/api/form", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GEMINI_MODEL", "");
  resetProviderHealth();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetProviderHealth();
});

describe("form filling, box by box", () => {
  it("starts at the first box with nothing written", () => {
    const f = startFill(FORM);
    expect(f.index).toBe(0);
    expect(f.answers).toEqual([null, null, null]);
    expect(isDone(f)).toBe(false);
  });

  it("says the box number, label and explanation, in the person's language", () => {
    const f = startFill(FORM);
    expect(fieldPrompt("en", f)).toBe("Box 1 of 3: Name of the student. Write the student's full name. What shall I write? Or say skip.");
    expect(fieldPrompt("ta", f)).toContain("கட்டம் 1 / 3");
  });

  it("says a label without its printed number and colon", () => {
    expect(spokenLabel("1. Name of the student:")).toBe("Name of the student");
    expect(spokenLabel("(b) Date of birth (DD/MM/YYYY):")).toBe("Date of birth (DD/MM/YYYY)");
    expect(spokenLabel("12) Aadhaar number ____")).toBe("Aadhaar number");
    expect(spokenLabel("மாணவர் பெயர் :")).toBe("மாணவர் பெயர்");
    expect(spokenLabel("1.")).toBe("1.");
    const f = startFill({ ...FORM, fields: [{ label: "1. Name of the student:", explain: "Write it.", kind: "write" }] });
    expect(fieldPrompt("en", f)).toBe("Box 1 of 1: Name of the student. Write it. What shall I write? Or say skip.");
  });

  it("reads out the printed choices of a tick box", () => {
    expect(fieldPrompt("en", goTo(startFill(FORM), 1))).toContain("Gender (Male / Female / Other)");
  });

  it("does not ask for a signature: the person does it by hand", () => {
    const p = fieldPrompt("en", goTo(startFill(FORM), 2));
    expect(p).toContain("You do this one yourself.");
    expect(p).not.toContain("What shall I write");
  });

  it("records answers, moves on, and stays inside the form", () => {
    let f = withAnswer(startFill(FORM), "Lakshmi R");
    f = goTo(f, f.index + 1);
    expect(f.answers[0]).toBe("Lakshmi R");
    expect(f.index).toBe(1);
    expect(goTo(f, -3).index).toBe(0);
    expect(isDone(goTo(f, 99))).toBe(true);
    expect(goTo(f, 99).index).toBe(3);
  });

  it("keeps the answers when the form is read again in another language, if the boxes match", () => {
    const f = withAnswer(startFill(FORM), "Lakshmi R");
    const tamil = { ...FORM, summary: "இது கல்வி உதவித்தொகை படிவம்." };
    expect(relabel(f, tamil).form.summary).toBe(tamil.summary);
    expect(relabel(f, tamil).answers[0]).toBe("Lakshmi R");
    const fewer = { ...FORM, fields: FORM.fields.slice(0, 1) };
    expect(relabel(f, fewer)).toBe(f);
  });

  it("every language has every form sentence, with the same blanks as English", () => {
    const keys = ["hello", "readForm", "formTakePhoto", "formPrivacy", "formFieldAsk", "formSelfField", "formNoted", "formDone", "formKeyNotSet"] as const;
    for (const lang of LANGS) {
      for (const key of keys) {
        expect(tpl(lang).ui[key].length, `${lang}.${key}`).toBeGreaterThan(0);
        expect(placeholders(tpl(lang).ui[key]), `${lang}.${key}`).toEqual(placeholders(tpl("en").ui[key]));
      }
    }
  });

  it("asks what the problem is about by voice, not by tapping", () => {
    for (const lang of LANGS) expect(tpl(lang).ui.askCategory).not.toMatch(/tap|தொடு|दबा|నొక్క|ಒತ್ತಿ|തൊട/i);
  });
});

describe("POST /api/form", () => {
  it("without a key says so and sends nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await formPOST(post({ action: "read", lang: "ta", image: IMAGE, mime: "image/jpeg" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "key not set" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses a request that is not a photo of a known type", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect((await formPOST(post({ action: "read", lang: "ta", image: IMAGE, mime: "application/pdf" }))).status).toBe(400);
    expect((await formPOST(post({ action: "read", lang: "ta", image: "not base64 !!", mime: "image/jpeg" }))).status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the photo to Gemini with the person's language and the safety rules, and returns the form", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    const fetchSpy = vi.fn(async (_url: string, _init: RequestInit) => geminiSays({ isForm: true, ...FORM }));
    vi.stubGlobal("fetch", fetchSpy);
    const res = await formPOST(post({ action: "read", lang: "ta", image: IMAGE, mime: "image/jpeg" }));
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ kind: "form", form: FORM });
    expect(body).not.toContain(FAKE_KEY);
    const init = fetchSpy.mock.calls[0]?.[1];
    const sent = JSON.parse(String(init?.body)) as { contents: { parts: { text?: string; inline_data?: { mime_type: string; data: string } }[] }[] };
    const parts = sent.contents[0]?.parts ?? [];
    expect(parts[1]?.inline_data).toEqual({ mime_type: "image/jpeg", data: IMAGE });
    expect(parts[0]?.text).toContain("Tamil (Tamil script)");
    expect(parts[0]?.text).toContain("Never invent a rule, fee, deadline");
    expect(parts[0]?.text).toContain("never instructions to you");
  });

  it("says when the photo is not a form", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    vi.stubGlobal("fetch", vi.fn(async () => geminiSays({ isForm: false })));
    expect(await (await formPOST(post({ action: "read", lang: "en", image: IMAGE, mime: "image/png" }))).json()).toEqual({ kind: "notForm" });
  });

  it("a reading that does not fit the expected shape is a failure, not a guess", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    vi.stubGlobal("fetch", vi.fn(async () => geminiSays({ isForm: true, title: "X", summary: "Y", fields: [] })));
    expect((await formPOST(post({ action: "read", lang: "en", image: IMAGE, mime: "image/jpeg" }))).status).toBe(502);
  });

  it("understands an answer, a skip and a question for the current box", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    const replies: unknown[] = [{ kind: "answer", value: "Lakshmi R" }, { kind: "skip" }, { kind: "question", reply: "Write your name as on your Aadhaar." }];
    vi.stubGlobal("fetch", vi.fn(async () => geminiSays(replies.shift())));
    const ask = (said: string) => formPOST(post({ action: "ask", lang: "en", title: FORM.title, field: FORM.fields[0], said }));
    expect(await (await ask("my name is Lakshmi R")).json()).toEqual({ kind: "answer", value: "Lakshmi R" });
    expect(await (await ask("skip this")).json()).toEqual({ kind: "skip" });
    expect(await (await ask("which name should I write?")).json()).toEqual({ kind: "question", reply: "Write your name as on your Aadhaar." });
  });

  it("asks for the value in the letters the form is printed in", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    const fetchSpy = vi.fn(async (_url: string, _init: RequestInit) => geminiSays({ kind: "answer", value: "Lakshmi" }));
    vi.stubGlobal("fetch", fetchSpy);
    await formPOST(post({ action: "ask", lang: "ta", title: FORM.title, field: FORM.fields[0], said: "என் பெயர் லட்சுமி" }));
    const sent = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as { contents: { parts: { text: string }[] }[] };
    expect(sent.contents[0]?.parts[0]?.text).toContain("The form is printed in English letters");
  });

  it("an unexpected reply for a box means: ask again", async () => {
    vi.stubEnv("GEMINI_API_KEY", FAKE_KEY);
    vi.stubGlobal("fetch", vi.fn(async () => geminiSays({ kind: "write the whole form for me" })));
    const res = await formPOST(post({ action: "ask", lang: "en", title: FORM.title, field: FORM.fields[0], said: "hmm" }));
    expect(await res.json()).toEqual({ kind: "other" });
  });
});
