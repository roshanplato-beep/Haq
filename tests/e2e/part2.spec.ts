import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { expectStep, printCalls, stubPrint } from "./helpers";

// A 1x1 PNG standing in for the photo of the stamped copy.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("Part 2: proof, reply-by date, day-25 reminder, calendar file, appeal with the demo clock", async ({ page }) => {
  await stubPrint(page);
  await page.goto("/?testing=1");
  await page.getByTestId("clock-reset").click();
  await page.getByTestId("demo-1").click();
  await expectStep(page, "print");
  await page.getByTestId("print").click();

  // After printing: photo of the stamped copy and the date the office received it.
  const proof = page.getByTestId("proof-form");
  await expect(proof).toBeVisible();
  await page.getByTestId("proof-photo").setInputFiles({ name: "stamped.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("photo-saved")).toBeVisible();
  const today = await page.getByTestId("received-date").inputValue();
  expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await page.getByTestId("save-received").click();

  const card = page.getByTestId("case-card");
  await expect(card).toHaveCount(1);
  await expect(page.getByTestId("reply-by")).toBeVisible();
  await expect(page.getByTestId("case-alert")).toHaveCount(0);

  // The photo survives a reload. The home screen shows only a "My cases" button, not the list.
  await page.reload();
  await expect(page.getByTestId("case-list")).toHaveCount(0);
  await expect(page.getByTestId("my-cases-due")).toHaveCount(0);
  await page.getByTestId("my-cases").click();
  await expect(card.getByTestId("photo-saved")).toBeVisible();

  // Day 25: the reply is due in 5 days; offer a calendar file.
  await page.getByTestId("clock-plus-25").click();
  const alert = page.getByTestId("case-alert");
  await expect(alert).toHaveAttribute("data-kind", "dueSoon");
  await expect(alert).toContainText("5");
  // Back on the home screen the button shows that a reply is due.
  await page.getByTestId("cases-back").click();
  await expect(page.getByTestId("my-cases-due")).toBeVisible();
  await page.getByTestId("my-cases").click();
  // Back on the home screen the button shows that a reply is due.
  await page.getByTestId("cases-back").click();
  await expect(page.getByTestId("my-cases-due")).toBeVisible();
  await page.getByTestId("my-cases").click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("add-calendar").click()]);
  expect(download.suggestedFilename()).toBe("haq-rti-reply-due.ics");
  const ics = await readFile(await download.path(), "utf8");
  expect(ics).toContain("BEGIN:VEVENT");
  expect(ics).toMatch(/DTSTART;VALUE=DATE:\d{8}/);

  // Day 30: due today. Day 31: the office has not replied in time.
  await page.getByTestId("clock-plus-5").click();
  await expect(alert).toHaveAttribute("data-kind", "dueToday");
  await page.getByTestId("clock-plus-1").click();
  await expect(alert).toHaveAttribute("data-kind", "overdue");

  // On yes: the first appeal is drafted, read back in Tamil and printed.
  await page.getByTestId("appeal-yes").click();
  await expect(page.getByTestId("appeal-view")).toBeVisible();
  await expect(page.getByTestId("appeal-readback")).toHaveAttribute("data-lang", "ta");
  await expect(page.getByTestId("appeal-readback")).toContainText("லட்சுமி");
  await page.getByText("Show the pages that will print").click();
  const english = page.getByTestId("appeal-english-preview");
  await expect(english).toContainText("The First Appellate Authority");
  await expect(english).toContainText("(the officer senior in rank to the Public Information Officer)");
  await expect(english).toContainText("Prepared with Haq. This is a draft to check and sign, not legal advice.");
  await expect(page.getByTestId("appeal-office-preview")).toHaveAttribute("data-lang", "ta");
  await page.getByTestId("print-appeal").click();
  expect(await printCalls(page)).toBe(1);
  await page.getByTestId("close-appeal").click();
  await expect(page.getByTestId("case-alert")).toHaveCount(0);

  await page.getByTestId("clock-reset").click();
});
