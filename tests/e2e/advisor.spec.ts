import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { noHorizontalScroll } from "./helpers";

const PLAN = {
  kind: "plan",
  say: "Your PM-KISAN money stopped because eKYC is mandatory. Finish eKYC at a Common Service Centre.",
  scheme: "PM-KISAN",
  about: "PM-KISAN gives ₹6,000 a year to land-holding farmer families.",
  steps: ["Do eKYC at a Common Service Centre.", "Check Know Your Status on pmkisan.gov.in.", "If it still does not come, ask the office in writing."],
  documents: ["Aadhaar card", "Bank passbook"],
  sources: [{ name: "PM-KISAN · pmkisan.gov.in", url: "https://pmkisan.gov.in/" }],
  write: "rti",
  category: "other_scheme",
  schemeName: "PM-KISAN",
  actions: [],
  complaint: null,
  police: null,
};

/** Pretend Gemini is set up; the advisor first asks one question, then gives the plan. */
async function fakeAdvisor(page: Page): Promise<unknown[]> {
  const asked: unknown[] = [];
  await page.route("**/api/providers", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ json: { ...body, llm: { provider: "gemini", status: "key set, not yet checked" } } });
  });
  await page.route("**/api/advise", async (route) => {
    const body = route.request().postDataJSON() as { turns: { who: string; text: string }[] };
    asked.push(body);
    const people = body.turns.filter((t) => t.who === "person").length;
    await route.fulfill({
      json: people === 1 ? { kind: "ask", say: "Is it the PM-KISAN payment or the Kisan Vikas Patra savings?" } : PLAN,
    });
  });
  return asked;
}

test("advisor: understands the problem, asks one question, gives a plan for this person, then writes the RTI", async ({ page }) => {
  const asked = await fakeAdvisor(page);
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill("my kisan vikas money is not coming");
  await page.getByTestId("home-send").click();

  await expect(page.getByTestId("advisor")).toBeVisible();
  await expect(page.getByTestId("advisor-line")).toHaveText("Is it the PM-KISAN payment or the Kisan Vikas Patra savings?");
  await page.getByTestId("advisor-answer").fill("the 6000 rupees farmer money, stopped last year");
  await page.getByTestId("advisor-send").click();

  await expect(page.getByTestId("advisor-scheme")).toHaveText("PM-KISAN");
  await expect(page.getByTestId("advisor-steps").locator("li")).toHaveCount(3);
  await expect(page.getByTestId("advisor-sources").getByRole("link")).toHaveAttribute("href", "https://pmkisan.gov.in/");
  await expect(page.getByTestId("advisor-note")).toContainText("not legal advice");
  await expect(page.getByTestId("advisor-line")).toContainText("Shall I write an RTI application for this?");
  await noHorizontalScroll(page);
  expect(asked).toHaveLength(2);

  // The RTI starts from what was understood: no going back over the problem or the purpose.
  await page.getByTestId("advisor-write-rti").click();
  await expect(page.getByTestId("prompt")).toBeVisible();
  const step = await page.getByTestId("prompt").getAttribute("data-step");
  expect(["story", "category", "schemeName", "purpose"]).not.toContain(step);
});

test("a new question clears the old plan and reply from the screen", async ({ page }) => {
  await fakeAdvisor(page);
  await page.route("**/api/advise", async (route) => {
    const body = route.request().postDataJSON() as { turns: { who: string }[] };
    const people = body.turns.filter((t) => t.who === "person").length;
    if (people < 3) {
      await route.fallback();
      return;
    }
    await new Promise((r) => setTimeout(r, 600));
    await route.fulfill({ json: { kind: "answer", say: "An RTI can ask why the payment stopped.", sources: [] } });
  });
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill("my kisan money is not coming");
  await page.getByTestId("home-send").click();
  await page.getByTestId("advisor-answer").fill("the farmer money");
  await page.getByTestId("advisor-send").click();
  await expect(page.getByTestId("advisor-plan")).toBeVisible();

  await page.getByTestId("advisor-answer").fill("will an RTI help?");
  await page.getByTestId("advisor-send").click();
  await expect(page.getByTestId("advisor-plan")).toHaveCount(0);
  await expect(page.getByTestId("advisor-heard")).toHaveText("will an RTI help?");
  await expect(page.getByTestId("advisor-line")).toHaveText("An RTI can ask why the payment stopped.");
});

test("the first screen is in English until the language is detected, then everything is in that language", async ({ page }) => {
  await fakeAdvisor(page);
  await page.goto("/?testing=1");
  await expect(page.getByTestId("home-title")).toHaveText("Tell us your problem.");
  await expect(page.getByTestId("home-read-form")).toHaveText("Read a form");
  await expect(page.getByTestId("speak-prompts").locator("[lang]")).toHaveCount(4);

  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill("என் கிசான் பணம் வரவில்லை");
  await page.getByTestId("home-send").click();
  await expect(page.getByTestId("advisor")).toHaveAttribute("lang", "ta");
  await expect(page.locator("header")).toContainText("Free உதவி");
  await page.getByTestId("advisor-close").click();

  await expect(page.getByTestId("home-title")).toContainText("சொல்லுங்க.");
  await expect(page.getByTestId("home-read-form")).toHaveText("Form-அ படி");
  await expect(page.getByTestId("speak-prompts").locator("[lang]")).toHaveCount(1);
  await expect(page.getByTestId("privacy")).toContainText("Haq free தான்");
});

test("without a Gemini key the first screen goes straight to writing, as before", async ({ page }) => {
  let advised = 0;
  await page.route("**/api/advise", async (route) => {
    advised++;
    await route.continue();
  });
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill("my widow pension stopped");
  await page.getByTestId("home-send").click();
  await expect(page.getByTestId("prompt")).toBeVisible();
  await expect(page.getByTestId("advisor")).toHaveCount(0);
  expect(advised).toBe(0);
});
