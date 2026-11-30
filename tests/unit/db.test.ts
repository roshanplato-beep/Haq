import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { HaqDb, getCase, getSetting, listCases, newCaseId, removeSetting, saveCase, setSetting, type CaseRecord } from "@/lib/db";
import { startInterview } from "@/lib/interview/engine";

describe("on-device storage", () => {
  it("saves, reloads and lists cases newest first", async () => {
    const database = new HaqDb(`test-${Math.random()}`);
    const make = (lang: "ta" | "hi"): CaseRecord => ({
      id: newCaseId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lang,
      status: "interview",
      interview: startInterview(lang),
    });
    const a = make("ta");
    await saveCase(a, database);
    await new Promise((r) => setTimeout(r, 5));
    const b = make("hi");
    await saveCase({ ...b, interview: { ...b.interview, step: "district", details: { scheme: "ration_card" } } }, database);

    const back = await getCase(b.id, database);
    expect(back?.interview.step).toBe("district");
    expect(back?.interview.details.scheme).toBe("ration_card");
    const all = await listCases(database);
    expect(all.map((c) => c.id)).toEqual([b.id, a.id]);
  });

  it("keeps settings such as the current case and the demo clock", async () => {
    const database = new HaqDb(`test-${Math.random()}`);
    expect(await getSetting("demoOffsetDays", database)).toBeUndefined();
    await setSetting("demoOffsetDays", "25", database);
    expect(await getSetting("demoOffsetDays", database)).toBe("25");
    await removeSetting("demoOffsetDays", database);
    expect(await getSetting("demoOffsetDays", database)).toBeUndefined();
  });
});
