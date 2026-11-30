import { test as base, expect } from "@playwright/test";

/**
 * Every browser test runs with a silent voice. The browser's speech synthesis speaks through
 * the computer's own voice (Windows SAPI) even in a headless browser, so a test run would talk
 * out loud. Here `speak` still fires `start` and `end` like a real voice, without any sound.
 * The list of installed voices is left as it is, so "no voice for this language" still works.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      const synth = window.speechSynthesis;
      if (!synth) return;
      let busy = false;
      Object.defineProperty(synth, "speaking", { get: () => busy, configurable: true });
      Object.defineProperty(synth, "pending", { get: () => false, configurable: true });
      Object.defineProperty(synth, "speak", {
        configurable: true,
        value: (u: SpeechSynthesisUtterance) => {
          busy = true;
          setTimeout(() => {
            u.onstart?.(new SpeechSynthesisEvent("start", { utterance: u }));
            setTimeout(() => {
              busy = false;
              u.onend?.(new SpeechSynthesisEvent("end", { utterance: u }));
            }, 30);
          }, 10);
        },
      });
      Object.defineProperty(synth, "cancel", {
        configurable: true,
        value: () => {
          busy = false;
        },
      });
    });
    await use(page);
  },
});

export { expect };
