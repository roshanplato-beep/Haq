import { expect, type Page } from "@playwright/test";

/** Stop the print dialog from blocking the test browser; count calls instead. */
export async function stubPrint(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as Window & { __printCalls?: number };
    w.__printCalls = 0;
    window.print = () => {
      w.__printCalls = (w.__printCalls ?? 0) + 1;
    };
  });
}

export async function printCalls(page: Page): Promise<number> {
  return page.evaluate(() => (window as Window & { __printCalls?: number }).__printCalls ?? 0);
}

export async function expectStep(page: Page, step: string): Promise<void> {
  await expect(page.getByTestId("prompt")).toHaveAttribute("data-step", step);
}

/** Type an answer into the testing-aid text box and send it. */
export async function say(page: Page, text: string): Promise<void> {
  const box = page.getByTestId("answer");
  await box.fill(text);
  await page.getByTestId("send").click();
}

export async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
