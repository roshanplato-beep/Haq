import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { noHorizontalScroll, printCalls, stubPrint } from "./helpers";

/** A 1×1 PNG: the photo itself does not matter, Gemini is replaced by a fixed reading. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64");

const FORM = {
  title: "Application for Post-Matric Scholarship",
  summary: "This form asks for a scholarship for students after class 10.",
  fields: [
    { label: "Name of the student", explain: "Write the student's full name.", kind: "write" },
    { label: "Gender", explain: "Tick one.", kind: "tick", options: ["Male", "Female", "Other"] },
    { label: "Signature of the applicant", explain: "The student signs here.", kind: "sign" },
  ],
  documents: ["Income certificate"],
};

/** Pretend Gemini is set up: the providers list says so and /api/form gives fixed answers. */
async function fakeGemini(page: Page): Promise<string[]> {
  const sent: string[] = [];
  await page.route("**/api/providers", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ json: { ...body, llm: { provider: "gemini", status: "key set, not yet checked" } } });
  });
  await page.route("**/api/form", async (route) => {
    const body = route.request().postDataJSON() as { action: string; said?: string; image?: string; mime?: string };
    sent.push(body.action);
    if (body.action === "read") {
      expect(body.mime).toBe("image/jpeg");
      expect((body.image ?? "").length).toBeGreaterThan(50);
      await route.fulfill({ json: { kind: "form", form: FORM } });
      return;
    }
    await route.fulfill({ json: { kind: "answer", value: (body.said ?? "").replace(/^my name is /i, "") } });
  });
  return sent;
}

test.beforeEach(async ({ page }) => {
  await stubPrint(page);
});

test("camera: read a form, explain it, fill it box by box, then show and print what to write", async ({ page }) => {
  const sent = await fakeGemini(page);
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-read-form").click();

  await expect(page.getByTestId("form-helper")).toBeVisible();
  await expect(page.getByTestId("form-privacy")).toContainText("Google Gemini");
  await expect(page.getByTestId("form-problem")).toHaveCount(0);
  await page.getByTestId("form-photo-input").setInputFiles({ name: "form.png", mimeType: "image/png", buffer: PNG });

  await expect(page.getByTestId("form-summary")).toHaveText(FORM.summary);
  await expect(page.getByTestId("form-box-label")).toHaveText("Name of the student");
  await expect(page.getByTestId("form-box-number")).toHaveText("1 / 3");
  await noHorizontalScroll(page);

  await page.getByTestId("form-answer").fill("my name is Lakshmi R");
  await page.getByTestId("form-send").click();
  await expect(page.getByTestId("form-box-label")).toHaveText("Gender");
  await page.getByTestId("form-option").filter({ hasText: "Female" }).click();

  // The signature box is explained and left to the person; then the list is shown.
  await expect(page.getByTestId("form-done")).toBeVisible();
  const values = page.getByTestId("form-done-value");
  await expect(values.nth(0)).toHaveText("Lakshmi R");
  await expect(values.nth(1)).toHaveText("Female");
  await expect(values.nth(2)).toHaveText("You sign or stick this yourself");
  await expect(page.getByTestId("form-disclaimer")).toHaveText("Prepared with Haq. This is a draft to check and sign, not legal advice.");
  await page.getByTestId("form-print").click();
  expect(await printCalls(page)).toBe(1);
  expect(sent).toEqual(["read", "ask", "ask"]);

  // Tapping a line goes back to that box to change it.
  await page.getByTestId("form-done-row").first().click();
  await expect(page.getByTestId("form-box-label")).toHaveText("Name of the student");
  await page.getByTestId("form-close").click();
  await expect(page.getByTestId("talk-home")).toBeVisible();
});

test("camera without a Gemini key says key not set and sends nothing", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/form", async (route) => {
    calls++;
    await route.continue();
  });
  await page.goto("/?testing=1");
  await page.getByTestId("home-read-form").click();
  await expect(page.getByTestId("form-problem")).toContainText("key not set");
  await expect(page.getByTestId("form-open-camera")).toBeDisabled();
  expect(calls).toBe(0);
});

test("a greeting starts in that language with a spoken hello; choices stay on screen as a backup; camera is there", async ({ page }) => {
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill("Vanakkam");
  await page.getByTestId("home-send").click();
  await expect(page.getByTestId("speaking-in")).toContainText("வணக்கம்!");
  await expect(page.getByTestId("choice-pension")).toBeVisible();
  await page.getByTestId("read-form").click();
  await expect(page.getByTestId("form-helper")).toHaveAttribute("lang", "ta");
});
