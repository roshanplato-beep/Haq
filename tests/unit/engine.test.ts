import { describe, expect, it } from "vitest";
import { handleInput, promptText, startInterview, type Input, type InterviewState } from "@/lib/interview/engine";
import { DEMO_PEOPLE } from "@/lib/demo";
import { tpl } from "@/lib/templates";

const TODAY = "2026-11-30";
const text = (t: string): Input => ({ kind: "text", text: t });
const choice = (v: string): Input => ({ kind: "choice", value: v });

/** Answer whatever is asked from the demo person's script until read-back. */
function runDemo(id: string): InterviewState {
  const person = DEMO_PEOPLE.find((p) => p.id === id);
  if (!person) throw new Error("no demo person");
  let st = startInterview(person.lang);
  const asked: string[] = [];
  for (let i = 0; i < 30 && st.step !== "readback"; i++) {
    const answer = person.answers[st.step];
    if (!answer) throw new Error(`demo ${id} has no answer for step ${st.step}`);
    asked.push(st.step);
    const out = handleInput(st, text(answer), TODAY);
    expect(out.understood, `step ${st.step} answer "${answer}"`).toBe(true);
    st = out.state;
  }
  expect(st.step).toBe("readback");
  return st;
}

describe("demo person 1: Tamil-speaking widow", () => {
  it("reaches read-back with every detail and no application number", () => {
    const st = runDemo("widow-ta");
    expect(st.details).toMatchObject({
      category: "pension",
      scheme: "pension_widow",
      state: "TN",
      district: "மதுரை",
      appliedMonth: 3,
      appliedYear: 2025,
      applicationNumber: null,
      name: "லட்சுமி",
      relationType: "husband",
      relationName: "முருகன்",
      village: "கோட்டூர்",
      bpl: true,
    });
  });
  it("never asks for the problem type again because the story named it", () => {
    let st = startInterview("ta");
    const person = DEMO_PEOPLE[0];
    if (!person?.answers.story) throw new Error("missing");
    st = handleInput(st, text(person.answers.story), TODAY).state;
    expect(st.details.scheme).toBe("pension_widow");
    expect(st.step).toBe("purpose");
  });
});

describe("demo person 2: Hindi-speaking worker in Chennai", () => {
  it("reaches read-back; Chennai in the story already gives the state", () => {
    const person = DEMO_PEOPLE[1];
    if (!person?.answers.story) throw new Error("missing");
    const afterStory = handleInput(startInterview("hi"), text(person.answers.story), TODAY).state;
    expect(afterStory.details.scheme).toBe("ration_card");
    expect(afterStory.details.state).toBe("TN");
    expect(afterStory.step).toBe("purpose");
    const st = runDemo("worker-hi");
    expect(st.details).toMatchObject({
      scheme: "ration_card",
      state: "TN",
      district: "चेन्नई",
      appliedMonth: 1,
      appliedYear: 2025,
      applicationNumber: "RC-2025-4512",
      name: "राजेश कुमार",
      relationType: "father",
      relationName: "सुरेश कुमार",
      bpl: false,
    });
  });
});

describe("confirmation and correction", () => {
  it("on 'no', fixes one detail and returns to the confirmation", () => {
    const person = DEMO_PEOPLE[1];
    if (!person) throw new Error("missing");
    let st = runDemo("worker-hi");
    st = handleInput({ ...st, step: "confirm", history: [...st.history] }, text("नहीं"), TODAY).state;
    expect(st.step).toBe("whichWrong");
    st = handleInput(st, text("नाम"), TODAY).state;
    expect(st.step).toBe("name");
    expect(st.details.name).toBeUndefined();
    st = handleInput(st, text("राजेश कुमार यादव"), TODAY).state;
    expect(st.step).toBe("confirm");
    expect(st.notice).toBe("changed");
    expect(st.details.name).toBe("राजेश कुमार यादव");
    expect(promptText(st)).toContain("राजेश कुमार यादव");
    expect(promptText(st).startsWith(tpl("hi").ui.changed)).toBe(true);
    st = handleInput(st, text("हाँ"), TODAY).state;
    expect(st.step).toBe("readback");
  });

  it("fixing the father's or husband's name asks which one, then the name", () => {
    let st = runDemo("widow-ta");
    st = { ...st, step: "confirm" };
    st = handleInput(st, choice("no"), TODAY).state;
    st = handleInput(st, choice("relationName"), TODAY).state;
    expect(st.step).toBe("relationType");
    st = handleInput(st, choice("husband"), TODAY).state;
    expect(st.step).toBe("relationName");
    st = handleInput(st, text("முருகன் சாமி"), TODAY).state;
    expect(st.step).toBe("confirm");
    expect(st.details.relationName).toBe("முருகன் சாமி");
  });

  it("the confirmation sentence uses the 'number not known' wording", () => {
    const st = { ...runDemo("widow-ta"), step: "confirm" as const };
    const en = { ...st, lang: "en" as const };
    expect(promptText(en)).toContain("number not known");
  });
});

describe("commands at every step", () => {
  it("'repeat' and 'slower' re-speak the question; slower lowers the rate to a floor", () => {
    let st = handleInput(startInterview("en"), text("my widow pension stopped"), TODAY).state;
    st = handleInput(st, choice("rti"), TODAY).state;
    expect(st.step).toBe("state");
    const rep = handleInput(st, text("repeat"), TODAY);
    expect(rep.effect).toBe("repeat");
    expect(rep.state.step).toBe("state");
    for (let i = 0; i < 6; i++) st = handleInput(st, text("slower"), TODAY).state;
    expect(st.rate).toBe(0.5);
  });
  it("'go back' returns to the previous question", () => {
    let st = handleInput(startInterview("en"), text("my widow pension stopped"), TODAY).state;
    st = handleInput(st, text("an RTI application"), TODAY).state;
    st = handleInput(st, choice("TN"), TODAY).state;
    expect(st.step).toBe("district");
    st = handleInput(st, text("go back"), TODAY).state;
    expect(st.step).toBe("state");
    st = handleInput(st, choice("KA"), TODAY).state;
    expect(st.details.state).toBe("KA");
    expect(st.step).toBe("district");
  });
  it("'go back' at the first question and 'start again' leave the interview", () => {
    expect(handleInput(startInterview("hi"), choice("cmd:back"), TODAY).effect).toBe("toLanguage");
    const st = handleInput(startInterview("en"), text("ration card"), TODAY).state;
    const out = handleInput(st, text("start again"), TODAY);
    expect(out.effect).toBe("toLanguage");
    expect(out.state.details).toEqual({});
  });
  it("a story is never mistaken for a command", () => {
    const out = handleInput(startInterview("en"), text("again"), TODAY);
    expect(out.effect).toBe("none");
    expect(out.state.details.story).toBe("again");
  });
});

describe("unclear answers", () => {
  it("asks again with an apology and shows picture buttons when the problem is unclear", () => {
    let st = handleInput(startInterview("en"), text("nobody at the office listens to me"), TODAY).state;
    expect(st.step).toBe("category");
    const out = handleInput(st, text("blah"), TODAY);
    expect(out.understood).toBe(false);
    expect(promptText(out.state)).toContain(tpl("en").ui.notUnderstood);
    st = handleInput(out.state, choice("certificate"), TODAY).state;
    expect(st.step).toBe("certificateType");
    st = handleInput(st, choice("certificate_caste"), TODAY).state;
    expect(st.details.scheme).toBe("certificate_caste");
  });
  it("rejects a tapped month in the future", () => {
    let st = handleInput(startInterview("en"), text("scholarship"), TODAY).state;
    st = handleInput(st, choice("letter"), TODAY).state;
    st = handleInput(st, choice("BR"), TODAY).state;
    st = handleInput(st, text("Patna"), TODAY).state;
    expect(st.step).toBe("monthYear");
    expect(handleInput(st, choice("2026-12"), TODAY).understood).toBe(false);
    expect(handleInput(st, choice("2026-11"), TODAY).understood).toBe(true);
  });
  it("accepts 'I don't know' as a tap or in words for the application number", () => {
    const base: InterviewState = { ...startInterview("en"), step: "applicationNumber" };
    expect(handleInput(base, choice("dontKnow"), TODAY).state.details.applicationNumber).toBeNull();
    expect(handleInput(base, text("I don't know"), TODAY).state.details.applicationNumber).toBeNull();
    expect(handleInput(base, choice("4512"), TODAY).state.details.applicationNumber).toBe("4512");
  });
});

describe("demo person 3: Telugu-speaking mother, letter to the officer", () => {
  it("reaches read-back without the BPL question, as a letter", () => {
    const st = runDemo("mother-te");
    expect(st.details).toMatchObject({
      purpose: "letter",
      scheme: "scholarship",
      state: "TG",
      district: "వరంగల్",
      appliedMonth: 6,
      appliedYear: 2025,
      applicationNumber: null,
      relationType: "husband",
    });
    expect(st.details.bpl).toBeUndefined();
    expect(st.history).not.toContain("bpl");
  });
});

describe("other government schemes", () => {
  it("asks the scheme's name when the story names no listed scheme", () => {
    let st = handleInput(startInterview("hi"), text("मेरी योजना का पैसा नहीं आया"), TODAY).state;
    expect(st.details.category).toBe("other_scheme");
    expect(st.step).toBe("schemeName");
    st = handleInput(st, text("प्रधानमंत्री आवास योजना"), TODAY).state;
    expect(st.details.schemeName).toBe("प्रधानमंत्री आवास योजना");
    expect(st.step).toBe("purpose");
  });
});

describe("answers in mixed or romanized language reach the end", () => {
  function run(lang: "hi" | "ta", answers: string[]): InterviewState {
    let st = startInterview(lang);
    for (const a of answers) {
      const out = handleInput(st, text(a), TODAY);
      expect(out.understood, `step ${st.step} answer "${a}"`).toBe(true);
      st = out.state;
    }
    return st;
  }

  it("Hinglish (Hindi in English letters, with English words)", () => {
    const st = run("hi", [
      "mera vidhwa pension band ho gaya hai",
      "RTI",
      "Uttar Pradesh",
      "Lucknow",
      "march 2025",
      "pata nahi",
      "Sunita Devi",
      "pati",
      "Ramesh Kumar",
      "Gomti Nagar",
      "haan",
      "haan",
    ]);
    expect(st.step).toBe("readback");
    expect(st.details).toMatchObject({ scheme: "pension_widow", purpose: "rti", state: "UP", applicationNumber: null, relationType: "husband", bpl: true });
  });

  it("Tanglish (Tamil script and English letters mixed)", () => {
    const st = run("ta", [
      "என் appa oda old age pension innum varala",
      "officer-க்கு letter",
      "Tamil Nadu",
      "Madurai",
      "March 2025",
      "theriyala",
      "Selvi",
      "appa",
      "Murugan",
      "Kottur",
      "aama",
    ]);
    expect(st.step).toBe("readback");
    expect(st.details).toMatchObject({ scheme: "pension_old_age", purpose: "letter", state: "TN", applicationNumber: null, relationType: "father" });
  });
});
