import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

// The phone allows its location (Chennai for the street light, Delhi for the police complaint).
test.use({ permissions: ["geolocation", "clipboard-read", "clipboard-write"], geolocation: { latitude: 28.5677, longitude: 77.2433 } });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64");

const BASE_PLAN = {
  kind: "plan",
  scheme: null,
  about: "",
  documents: [],
  sources: [],
  write: null,
  category: null,
  schemeName: null,
  complaint: null,
  police: null,
};

const STREETLIGHT_PLAN = {
  ...BASE_PLAN,
  say: "The street light in front of the Murugan temple has been out for two weeks. In Chennai you can call 1913.",
  steps: ["Write the complaint letter.", "Call 1913.", "Check again in 7 days."],
  actions: [
    { id: "write_complaint", kind: "write_complaint", value: null, name: null },
    { id: "gcc.call", kind: "call", value: "1913", name: "Greater Chennai Corporation complaints" },
    { id: "remind", kind: "remind", value: null, name: null },
  ],
  complaint: { issue: "streetlight", place: "in front of the Murugan temple", area: "4th street, K K Nagar", city: "Chennai", since: "about 2 weeks", name: "Roshan" },
};

const POLICE_PLAN = {
  ...BASE_PLAN,
  say: "I am sorry this happened. Let us write your police complaint now.",
  steps: ["Write the complaint with Haq.", "Submit it on the Delhi Police page."],
  actions: [
    { id: "write_police", kind: "write_police", value: null, name: null },
    { id: "dp.online", kind: "open", value: "https://cctns.delhipolice.gov.in/citizenicms", name: "Delhi Police online complaints" },
    { id: "nearest_police", kind: "nearest_police", value: null, name: null },
  ],
  police: {
    incident: "theft",
    place: "Lajpat Nagar market, Delhi",
    when: "yesterday evening around 7",
    suspect: "a young man in a red shirt on a bike",
    name: "Priya Sharma",
    phone: "9800000000",
  },
};

/** Pretend Gemini is set up; the advisor replies with `replies` in turn. */
async function fakeAgent(page: Page, replies: unknown[]): Promise<void> {
  await page.route("**/api/providers", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ json: { ...body, llm: { provider: "gemini", status: "key set, not yet checked" } } });
  });
  let i = 0;
  await page.route("**/api/advise", async (route) => {
    await route.fulfill({ json: replies[Math.min(i, replies.length - 1)] });
    i++;
  });
  // The phone's share sheet: record what would be shared.
  await page.addInitScript(() => {
    const w = window as Window & { __shared?: string[] };
    w.__shared = [];
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: { text?: string }) => {
        w.__shared?.push(data.text ?? "");
      },
    });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => false });
  });
}

async function tell(page: Page, words: string): Promise<void> {
  await page.goto("/?testing=1");
  await page.getByTestId("toggle-text-mode").click();
  await page.getByTestId("home-answer").fill(words);
  await page.getByTestId("home-send").click();
}

test("police: told by voice, location allowed, read back, confirmed, then sent through the official page", async ({ page }) => {
  await fakeAgent(page, [POLICE_PLAN]);
  await tell(page, "my phone was snatched in Lajpat Nagar market, Delhi, yesterday at 7");

  await expect(page.getByTestId("action-write_police")).toBeVisible();
  await page.getByTestId("action-write_police").click();
  await expect(page.getByTestId("police-view")).toBeVisible();
  await expect(page.getByTestId("police-112")).toHaveAttribute("href", "tel:112");
  await expect(page.getByTestId("police-location")).toBeVisible();

  const letter = page.getByTestId("police-letter");
  await expect(letter).toContainText("Subject: Complaint about a theft");
  await expect(letter).toContainText('"my phone was snatched in Lajpat Nagar market, Delhi, yesterday at 7"');
  await expect(letter).toContainText("Map: https://www.google.com/maps?q=28.56770,77.24330");
  await expect(letter).toContainText("Prepared with Haq. This is a draft to check and sign, not legal advice.");

  await page.getByTestId("police-confirm").click();
  await expect(page.getByTestId("police-sent")).toBeVisible();
  await expect(page.getByTestId("police-copied")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Lajpat Nagar market, Delhi");
  const portal = page.getByTestId("action-dp.online");
  await expect(portal).toHaveAttribute("href", "https://cctns.delhipolice.gov.in/citizenicms");
  await expect(portal).toHaveAttribute("data-lit", "yes");
  await expect(page.getByTestId("police-nearest")).toHaveAttribute("href", /police\+station\/@28\.56770,77\.24330/);
  await expect(page.getByTestId("police-not-direct")).toContainText("cannot file it with the police by itself");
});

test("street light: plan, verified helpline, complaint letter with photo and GPS, share and reminder", async ({ page }) => {
  await fakeAgent(page, [STREETLIGHT_PLAN]);
  await tell(page, "the street light in front of the Murugan temple, K K Nagar, Chennai is not working for 2 weeks, I am Roshan");

  await expect(page.getByTestId("action-gcc.call")).toHaveAttribute("href", "tel:1913");
  await page.getByTestId("action-write_complaint").click();
  const letter = page.getByTestId("complaint-letter");
  await expect(letter).toContainText("Subject: Complaint about a street light that is not working at in front of the Murugan temple, 4th street, K K Nagar");
  await expect(letter).toContainText("Name: Roshan");

  await page.getByTestId("complaint-photo-input").setInputFiles({ name: "light.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("complaint-photo")).toBeVisible();
  await expect(page.getByTestId("complaint-gps")).toBeVisible();
  await expect(letter).toContainText("A photograph of the problem is attached.");
  await expect(letter).toContainText("Location (GPS): 28.56770, 77.24330");

  await page.getByTestId("complaint-share").click();
  const shared = await page.evaluate(() => (window as Window & { __shared?: string[] }).__shared ?? []);
  expect(shared[0]).toContain("Murugan temple");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("action-remind").click()]);
  expect(download.suggestedFilename()).toBe("haq-follow-up.ics");
});

test('"yes" to the offered police complaint opens it at once, without asking the model again', async ({ page }) => {
  let calls = 0;
  await fakeAgent(page, [POLICE_PLAN]);
  page.on("request", (r) => {
    if (r.url().includes("/api/advise")) calls++;
  });
  await tell(page, "my phone was snatched in Lajpat Nagar market, Delhi");
  await expect(page.getByTestId("advisor-line")).toContainText("Shall I write your police complaint?");
  await page.getByTestId("advisor-answer").fill("yes");
  await page.getByTestId("advisor-send").click();
  await expect(page.getByTestId("police-view")).toBeVisible();
  expect(calls).toBe(1);
});

test("'where is the corporation office near me?': location allowed, map of offices around the person lit up", async ({ page }) => {
  const act = { kind: "act", action: { id: "find_municipal", kind: "find_municipal", value: null, name: null } };
  await fakeAgent(page, [act]);
  await tell(page, "where is the corporation office near me?");
  const map = page.getByTestId("action-find_municipal");
  await expect(map).toHaveAttribute("data-lit", "yes");
  await expect(map).toContainText("Show municipal office near me (map)");
  await expect(map).toHaveAttribute("href", "https://www.google.com/maps/search/municipal+corporation+office/@28.56770,77.24330,15z");
  await expect(page.getByTestId("advisor-line")).toContainText("I'll show the nearest municipal office on a map");
});

test("any other question gets an answer", async ({ page }) => {
  await fakeAgent(page, [{ kind: "general", say: "Plants make their food from sunlight, water and air. This is called photosynthesis." }]);
  await tell(page, "how do plants make food?");
  await expect(page.getByTestId("advisor-line")).toHaveText("Plants make their food from sunlight, water and air. This is called photosynthesis.");
});

test('"call them": the verified call is lit up for the person to tap', async ({ page }) => {
  const act = { kind: "act", action: { id: "gcc.call", kind: "call", value: "1913", name: "Greater Chennai Corporation complaints" } };
  await fakeAgent(page, [STREETLIGHT_PLAN, act]);
  await tell(page, "street light not working near Murugan temple, K K Nagar, Chennai");
  await expect(page.getByTestId("action-gcc.call")).toHaveAttribute("data-lit", "no");
  await page.getByTestId("advisor-answer").fill("call them");
  await page.getByTestId("advisor-send").click();
  await expect(page.getByTestId("action-gcc.call")).toHaveAttribute("data-lit", "yes");
  await expect(page.getByTestId("advisor-line")).toContainText("Tap the green button to do it: Call 1913.");
});
