import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { expectStep, printCalls, stubPrint } from "./helpers";

/**
 * Voice mode, driven only by "speech": a scripted stand-in for the browser's speech recogniser
 * hears the next answer each time Haq listens. The microphone is reported as granted. The only
 * tap is the first one on the big circle; every later answer is heard hands-free.
 */
async function fakeVoice(page: Page, answers: string[]): Promise<void> {
  await page.addInitScript((script: string[]) => {
    const w = window as unknown as Record<string, unknown>;
    w.__heard = [...script];
    w.__langs = [] as string[];
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      private done = false;
      start(): void {
        (w.__langs as string[]).push(this.lang);
        setTimeout(() => {
          if (this.done) return;
          const next = (w.__heard as string[]).shift();
          if (next === undefined) this.onerror?.({ error: "no-speech" });
          else this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: next }], { isFinal: true })] });
          this.end();
        }, 150);
      }
      stop(): void {
        this.end();
      }
      abort(): void {
        this.onerror?.({ error: "aborted" });
        this.end();
      }
      private end(): void {
        if (this.done) return;
        this.done = true;
        this.onend?.();
      }
    }
    w.SpeechRecognition = FakeRecognition;
    w.webkitSpeechRecognition = FakeRecognition;
    const media = navigator.mediaDevices;
    if (media) {
      media.enumerateDevices = async () => [{ kind: "audioinput", deviceId: "fake", groupId: "fake", label: "", toJSON: () => ({}) } as MediaDeviceInfo];
    }
    const perms = navigator.permissions;
    if (perms) {
      const original = perms.query.bind(perms);
      perms.query = async (d: PermissionDescriptor) =>
        d.name === ("microphone" as PermissionName) ? ({ state: "granted" } as PermissionStatus) : original(d);
    }
  }, answers);
}

test("voice mode: a whole Tamil case by speaking alone, from first words to print", async ({ page }) => {
  await stubPrint(page);
  await fakeVoice(page, [
    "என் கணவர் இறந்த பிறகு விதவை ஓய்வூதியம் வந்தது, இப்போது நின்றுவிட்டது", // the problem (language detected)
    "தகவல் அறியும் விண்ணப்பம்", // RTI
    "தமிழ்நாடு",
    "மதுரை",
    "மார்ச் 2025",
    "தெரியாது", // application number unknown
    "லட்சுமி",
    "கணவர்",
    "முருகன்",
    "கோட்டூர்",
    "ஆம்", // BPL card
    "ஆம்", // the details are right
    "ஆம்", // after the read-back: go on
    "ஆம்", // print
  ]);
  await page.goto("/");
  await page.getByTestId("talk-home").click(); // the only tap

  await expectStep(page, "print");
  await expect.poll(() => printCalls(page)).toBe(1);
  await expect(page.getByTestId("doc-office")).toHaveAttribute("data-lang", "ta");
  await expect(page.getByTestId("doc-english")).toContainText("on or around March 2025, for widow pension");
  // After the first words, every listen used Tamil.
  const langs = (await page.evaluate(() => (window as unknown as { __langs: string[] }).__langs)) ?? [];
  expect(langs.slice(1).every((l) => l === "ta-IN")).toBe(true);
  // No tap choices were needed: they stay folded away in voice mode.
  await expect(page.getByTestId("choice-rti")).toHaveCount(0);
});

test("voice mode: mixed English and Hindi (Hinglish) speech works hands-free", async ({ page }) => {
  await stubPrint(page);
  await fakeVoice(page, [
    "mera scholarship abhi tak nahi aaya", // Hindi in English letters → Hindi
    "officer ko letter",
    "Bihar",
    "Patna",
    "July 2025",
    "pata nahi",
    "Sita Devi",
    "pati",
    "Ram Prasad",
    "Kankarbagh",
    "haan", // details right
  ]);
  await page.goto("/");
  await page.getByTestId("talk-home").click();
  await expectStep(page, "readback");
  await expect(page.getByTestId("readback-doc")).toHaveAttribute("data-lang", "hi");
  await expect(page.getByTestId("readback-doc")).toContainText("Sita Devi");
});

test("voice mode: after silence Haq waits for a tap on the circle, then listens again", async ({ page }) => {
  // Telugu: this test machine has no Telugu voice, so Haq shows the question instead of reading it
  // aloud, and the test does not wait for speech.
  await fakeVoice(page, ["నా వితంతు పెన్షన్ ఆగిపోయింది"]);
  await page.goto("/");
  await page.getByTestId("talk-home").click();
  await expectStep(page, "purpose");
  // Nothing more is said: after one retry, the circle waits for a tap.
  await expect(page.getByTestId("voice-state")).toHaveText("మాట్లాడటానికి నొక్కండి", { timeout: 30_000 });
  await expect(page.getByTestId("talk")).toHaveAttribute("data-state", "idle", { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as { __heard: string[] }).__heard.push("అధికారికి లేఖ"));
  await page.getByTestId("talk").click();
  await expectStep(page, "state");
});
