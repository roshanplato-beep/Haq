import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { expectStep, noHorizontalScroll, printCalls, say, stubPrint } from "./helpers";

const DISCLAIMER = "Prepared with Haq. This is a draft to check and sign, not legal advice.";

test.beforeEach(async ({ page }) => {
  await stubPrint(page);
});

/** Tell the problem on the first screen (typed through the testing aid instead of spoken). */
async function tellProblem(page: Page, story: string): Promise<void> {
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill(story);
  await page.getByTestId("home-send").click();
}

test("the app starts with no environment variables and opens on one big voice button", async ({ page, request }) => {
  await page.goto("/?testing=1");
  await expect(page.getByTestId("talk-home")).toBeVisible();
  await expect(page.getByTestId("privacy")).toHaveText("Your information stays on this phone. Haq is free.");
  const prompts = page.getByTestId("speak-prompts");
  await expect(prompts.locator('[lang="ta"]')).toBeVisible();
  await expect(prompts.locator('[lang="hi"]')).toBeVisible();
  await expect(prompts.locator('[lang="te"]')).toBeVisible();
  // No language picker.
  await expect(page.locator('[data-testid^="lang-"]')).toHaveCount(0);
  for (const n of [1, 2, 3]) await expect(page.getByTestId(`demo-${n}`)).toBeVisible();
  await noHorizontalScroll(page);

  const providers = await (await request.get("/api/providers")).json();
  expect(providers.stt.provider).toBe("browser");
  expect(providers.llm.status).toBe("key not set");
  expect((await request.post("/api/stt", { multipart: { lang: "auto" } })).status()).toBe(503);
  const llm = await request.post("/api/llm-field", { data: { field: "state", text: "Tamil Nadu", lang: "en" } });
  expect(llm.status()).toBe(503);
  expect((await llm.json()).status).toBe("key not set");
  await expect(page.getByTestId("provider-llm")).toContainText("key not set");
  await expect(page.getByTestId("provider-stt")).toContainText("using browser speech");
  await expect(page.getByTestId("provider-tts")).toContainText("no voice key set");
  const tts = await request.post("/api/tts", { data: { text: "Hello", lang: "en" } });
  expect(tts.status()).toBe(503);
  expect((await tts.json()).status).toBe("key not set");
});

test("touch targets are at least 48 px and body text at least 18 px", async ({ page }) => {
  await page.goto("/?testing=1");
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((b) => b.offsetParent !== null)
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.height < 48 || r.width < 48).length,
  );
  expect(small).toBe(0);
  const bodySize = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(bodySize).toBeGreaterThanOrEqual(18);
});

test.describe("the language is detected from the first thing said", () => {
  for (const [story, lang, name] of [
    ["என் ஓய்வூதியம் நின்றுவிட்டது", "ta", "தமிழ்"],
    ["मेरी पेंशन रुक गई है", "hi", "हिन्दी"],
    ["నా పెన్షన్ ఆగిపోయింది", "te", "తెలుగు"],
    ["My pension has stopped", "en", "English"],
  ] as const) {
    test(`${lang}`, async ({ page }) => {
      await tellProblem(page, story);
      await expect(page.getByTestId("speaking-in")).toContainText(name);
      await expect(page.getByTestId("prompt")).toHaveAttribute("lang", lang);
      // "Pension" without saying which: the next question, in that language, asks which pension.
      await expectStep(page, "pensionType");
    });
  }

  test("a language Haq does not speak is not accepted", async ({ page }) => {
    await tellProblem(page, "ನನ್ನ ಪಿಂಚಣಿ ನಿಂತಿದೆ");
    await expect(page.getByText("Please speak in Tamil, Hindi, Telugu or English.")).toBeVisible();
    await expect(page.getByTestId("talk-home")).toBeVisible();
  });
});

test("demo person 1: Tamil widow, no application number, Tamil + English RTI application", async ({ page }) => {
  await page.goto("/?testing=1");
  await page.getByTestId("demo-1").click();
  await expectStep(page, "readback");
  const readback = page.getByTestId("readback-doc");
  await expect(readback).toHaveAttribute("data-lang", "ta");
  await expect(readback).toContainText("லட்சுமி");
  await expectStep(page, "print");

  const office = page.getByTestId("doc-office");
  await expect(office).toHaveAttribute("data-lang", "ta");
  await expect(office).toContainText("லட்சுமி");
  const english = page.getByTestId("doc-english");
  await expect(english).toContainText("The Public Information Officer");
  await expect(english).toContainText("Office of the District Collector");
  await expect(english).toContainText("on or around March 2025, for widow pension");
  await expect(english).toContainText("4. Copies of the file notings on the application.");
  await expect(page.getByTestId("doc-instructions")).toHaveAttribute("data-lang", "ta");
  for (const d of await page.getByTestId("disclaimer").all()) await expect(d).toContainText(DISCLAIMER);

  await page.getByTestId("print").click();
  expect(await printCalls(page)).toBe(1);
  await page.getByTestId("home").click();
  await expect(page.getByTestId("case-list")).toHaveCount(0);
  await page.getByTestId("my-cases").click();
  await expect(page.getByTestId("case-card")).toHaveCount(1);
  await expect(page.getByTestId("case-card")).toContainText("லட்சுமி");
  await noHorizontalScroll(page);
});

test("demo person 2: Hindi worker in Chennai; Tamil + English RTI application, read back in Hindi", async ({ page }) => {
  await page.goto("/?testing=1");
  await page.getByTestId("demo-2").click();
  await expectStep(page, "readback");
  await expect(page.getByTestId("readback-doc")).toHaveAttribute("data-lang", "hi");
  await expect(page.getByTestId("readback-doc")).toHaveAttribute("data-office-lang", "ta");
  await expect(page.getByTestId("readback-doc")).toContainText("राजेश कुमार");
  await expectStep(page, "print");
  await expect(page.getByTestId("doc-office")).toHaveAttribute("data-lang", "ta");
  await expect(page.getByTestId("doc-english")).toContainText("application number RC-2025-4512");
  await expect(page.getByTestId("doc-english")).toContainText("Tamil Nadu");
  await expect(page.getByTestId("doc-instructions")).toHaveAttribute("data-lang", "hi");
});

test("demo person 3: Telugu mother; letter to the officer in Telugu + English", async ({ page }) => {
  await page.goto("/?testing=1");
  await page.getByTestId("demo-3").click();
  await expectStep(page, "readback");
  await expect(page.getByTestId("readback-doc")).toHaveAttribute("data-lang", "te");
  await expectStep(page, "print");
  await expect(page.getByTestId("doc-office")).toHaveAttribute("data-lang", "te");
  const english = page.getByTestId("doc-english");
  await expect(english).toContainText("The District Collector");
  await expect(english).toContainText("Request to decide my application for scholarship, submitted on or around June 2025");
  await expect(english).not.toContainText("Public Information Officer");
  await expect(page.getByTestId("doc-instructions")).toHaveAttribute("data-lang", "te");
});

test("typed Hindi answers with a correction at the read-back of details", async ({ page }) => {
  await tellProblem(page, "मेरी बेटी की छात्रवृत्ति नहीं आई");
  await expectStep(page, "purpose");
  await say(page, "आरटीआई आवेदन");
  await expectStep(page, "state");
  await say(page, "बिहार");
  await say(page, "पटना");
  await expectStep(page, "monthYear");
  await say(page, "जुलाई 2025");
  await say(page, "मुझे नहीं पता");
  await say(page, "सीता देवी");
  await expectStep(page, "relationType");
  await say(page, "पति");
  await say(page, "राम प्रसाद");
  await say(page, "वार्ड 12, कंकड़बाग");
  await expectStep(page, "bpl");
  await say(page, "हाँ");
  await expectStep(page, "confirm");
  await expect(page.getByTestId("prompt")).toContainText("सीता देवी");

  // "No": fix the name by voice (typed here), then confirm.
  await say(page, "नहीं");
  await expectStep(page, "whichWrong");
  await say(page, "नाम");
  await expectStep(page, "name");
  await say(page, "सीता कुमारी");
  await expectStep(page, "confirm");
  await expect(page.getByTestId("prompt")).toContainText("सीता कुमारी");
  await say(page, "हाँ");
  await expectStep(page, "readback");
  await page.getByTestId("go-print").click();
  await expectStep(page, "print");
  await expect(page.getByTestId("doc-office")).toHaveAttribute("data-lang", "hi");
  await expect(page.getByTestId("doc-english")).toContainText("सीता कुमारी");
  await expect(page.getByTestId("doc-english")).toContainText("on or around July 2025, for scholarship");
});

test("commands work: repeat, slower, go back and start again", async ({ page }) => {
  await tellProblem(page, "my old age pension has stopped");
  await expectStep(page, "purpose");
  await page.getByTestId("choice-rti").click();
  await expectStep(page, "state");
  await page.getByTestId("choice-KA").click();
  await expectStep(page, "district");
  await say(page, "go back");
  await expectStep(page, "state");
  await page.getByTestId("cmd-repeat").click();
  await expectStep(page, "state");
  await page.getByTestId("cmd-slower").click();
  await expectStep(page, "state");
  await say(page, "start again");
  await expect(page.getByTestId("talk-home")).toBeVisible();
});

test("a reload in the middle of the interview resumes at the same question", async ({ page }) => {
  await tellProblem(page, "my caste certificate application is stuck");
  await say(page, "a letter to the officer");
  await expectStep(page, "state");
  await page.getByTestId("choice-UP").click();
  await say(page, "Lucknow");
  await expectStep(page, "monthYear");

  await page.reload();
  await expectStep(page, "monthYear");
  await page.getByTestId("try-without-mic").click();
  await say(page, "May 2025");
  await expectStep(page, "applicationNumber");
  await page.getByTestId("choice-dontKnow").click();
  await expectStep(page, "name");
});

test("with no microphone every fixed question offers tap buttons and a number pad", async ({ page }) => {
  await tellProblem(page, "என் ரேஷன் கார்டு இன்னும் வரவில்லை");
  await expectStep(page, "purpose");
  await page.getByTestId("choice-rti").click();
  await expectStep(page, "state");
  await page.getByTestId("choice-TN").click();
  await say(page, "சென்னை");
  await expectStep(page, "monthYear");
  await page.getByTestId("year-2025").click();
  await page.getByTestId("month-2").click();
  await expectStep(page, "applicationNumber");
  const pad = page.getByRole("group", { name: "Number pad" });
  await pad.getByRole("button", { name: "4", exact: true }).click();
  await pad.getByRole("button", { name: "2", exact: true }).click();
  await expect(page.getByTestId("numpad-value")).toHaveText("42");
  await pad.getByRole("button", { name: "✓", exact: true }).click();
  await expectStep(page, "name");
});
