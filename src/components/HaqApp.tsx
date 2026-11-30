"use client";

import { useCallback, useEffect, useState } from "react";
import Home from "@/components/Home";
import Interview from "@/components/Interview";
import TestingPanel from "@/components/TestingPanel";
import CaseList from "@/components/CaseList";
import { Button } from "@/components/ui";
import { useCaseReminder } from "@/lib/useCaseReminder";
import FormHelper from "@/components/FormHelper";
import { handleInput, startInterview, type InterviewState } from "@/lib/interview/engine";
import { detectSpeakingLang } from "@/lib/detectLang";
import { fill } from "@/lib/fill";
import { tpl } from "@/lib/templates";
import {
  CURRENT_CASE_KEY,
  DEMO_OFFSET_KEY,
  db,
  getCase,
  getSetting,
  listCases,
  newCaseId,
  removeSetting,
  saveCase,
  setSetting,
  type CaseRecord,
} from "@/lib/db";
import { todayWithOffset } from "@/lib/clock";
import type { DemoPerson } from "@/lib/demo";
import { fetchProviders, useStableSpeech, type ProviderRow } from "@/lib/speechApi";
import type { Lang, Purpose } from "@/lib/types";
import Advisor from "@/components/Advisor";
import { interviewFromAdvice, type AdvicePlan, type Turn } from "@/lib/advice";

export default function HaqApp() {
  const { api, status } = useStableSpeech();
  const [ready, setReady] = useState(false);
  const [record, setRecord] = useState<CaseRecord | null>(null);
  const [openCaseId, setOpenCaseId] = useState<string | null>(null);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [textMode, setTextMode] = useState(false);
  const [demo, setDemo] = useState<DemoPerson | null>(null);
  /** "I will talk with you in Tamil." shown and spoken once, when the language was detected. */
  const [intro, setIntro] = useState<string | null>(null);
  const [offsetDays, setOffsetDays] = useState(0);
  const [providers, setProviders] = useState<ProviderRow[] | null>(null);
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [brainAvailable, setBrainAvailable] = useState(false);
  /** The camera's form reader is open, in this language. */
  const [formLang, setFormLang] = useState<Lang | null>(null);
  /** The advisor is open: understanding the person's problem before any document. */
  const [advice, setAdvice] = useState<{ lang: Lang; story: string } | null>(null);
  /**
   * The app's language: null (English, with "Tap to talk" in all four languages) until Haq
   * detects the person's language; then every screen, the case list and the header follow it.
   */
  const [uiLang, setUiLang] = useState<Lang | null>(null);
  const today = todayWithOffset(offsetDays);
  const handsFree = !textMode && status.micState !== "blocked" && status.micState !== "unsupported";

  const refreshCases = useCallback(async () => setCases(await listCases()), []);
  /** "My cases" is its own screen, opened from a button on the home screen. */
  const [showCases, setShowCases] = useState(false);
  const savedCases = cases.filter((c) => c.status !== "interview").length;
  const onHome = !record && !formLang && !advice && !showCases;
  const reminderDue = useCaseReminder(cases, today, uiLang ?? "en", api, onHome);

  // Once the language is known, the whole page is in it (screen readers and fonts follow).
  useEffect(() => {
    document.documentElement.lang = uiLang ?? "en";
  }, [uiLang]);

  // Load saved state: resume an unfinished interview after a reload.
  useEffect(() => {
    let live = true;
    void (async () => {
      const offset = Number((await getSetting(DEMO_OFFSET_KEY)) ?? "0");
      const currentId = await getSetting(CURRENT_CASE_KEY);
      const current = currentId ? await getCase(currentId) : undefined;
      const all = await listCases();
      if (!live) return;
      setOffsetDays(Number.isFinite(offset) ? offset : 0);
      if (current && (current.status === "interview" || current.status === "ready")) {
        setRecord(current);
        setUiLang(current.interview.lang);
      }
      setCases(all);
      setReady(true);
    })();
    void fetchProviders().then((r) => {
      if (!live) return;
      setProviders(r.rows);
      setLlmAvailable(r.llmAvailable);
      setBrainAvailable(r.brainAvailable);
    });
    return () => {
      live = false;
    };
  }, []);

  /** Open a new case at the given point of the interview and save it on the phone. */
  const openCase = async (lang: Lang, interview: InterviewState, person: DemoPerson | null, greet: boolean) => {
    const now = new Date().toISOString();
    const rec: CaseRecord = { id: newCaseId(), createdAt: now, updatedAt: now, lang, status: "interview", interview };
    await saveCase(rec);
    await setSetting(CURRENT_CASE_KEY, rec.id);
    setDemo(person);
    // Greet in the detected language first: "வணக்கம்! I will talk with you in Tamil."
    setIntro(greet ? `${tpl(lang).ui.hello} ${fill(tpl(lang).ui.speakingIn, { language: tpl(lang).languageNames[lang] })}` : null);
    if (person) setTextMode(true);
    setRecord(rec);
  };

  /**
   * The person told their problem in the detected language. With Gemini, Haq first understands
   * it and gives a plan made for them (the advisor); otherwise, and for the demo people, it goes
   * straight to writing the RTI application or letter.
   */
  const startCase = async (lang: Lang, person: DemoPerson | null, story: string) => {
    api.cancel();
    setUiLang(lang);
    if (!person && brainAvailable) {
      setAdvice({ lang, story });
      return;
    }
    const interview = story ? handleInput(startInterview(lang), { kind: "text", text: story }, today).state : startInterview(lang);
    await openCase(lang, interview, person, true);
  };

  /** From the advisor: write the RTI application or letter, starting from what was understood. */
  const writeFromAdvice = async (which: Purpose, turns: Turn[], plan: AdvicePlan | null, lang: Lang) => {
    api.cancel();
    setAdvice(null);
    setUiLang(lang);
    await openCase(lang, interviewFromAdvice(lang, turns, plan, which, today), null, false);
  };

  const updateInterview = (next: InterviewState) => {
    setUiLang(next.lang);
    setRecord((prev) => {
      if (!prev) return prev;
      const status = next.step === "print" ? "ready" : prev.status === "printed" ? "printed" : "interview";
      const rec: CaseRecord = { ...prev, interview: next, status };
      void saveCase(rec);
      return rec;
    });
  };

  const exitToHome = async () => {
    api.cancel();
    if (record && record.status === "interview" && record.interview.step === "story" && !record.interview.details.story) {
      await db().cases.delete(record.id);
    }
    setRecord(null);
    setDemo(null);
    await removeSetting(CURRENT_CASE_KEY);
    await refreshCases();
  };

  const markPrinted = async () => {
    if (!record) return;
    const rec: CaseRecord = { ...record, status: "printed", printedAt: new Date().toISOString() };
    setRecord(rec);
    await saveCase(rec);
    await refreshCases();
  };

  const savePhoto = async (photo: Blob) => {
    if (!record) return;
    const rec: CaseRecord = { ...record, proofPhoto: photo, proofSavedAt: new Date().toISOString() };
    setRecord(rec);
    await saveCase(rec);
  };

  const saveReceived = async (date: string) => {
    if (!record) return;
    await saveCase({ ...record, receivedDate: date, status: "printed" });
    setRecord(null);
    setDemo(null);
    await removeSetting(CURRENT_CASE_KEY);
    await refreshCases();
    // Show the reply-by date right away.
    setShowCases(true);
  };

  const changeOffset = async (days: number) => {
    setOffsetDays(days);
    await setSetting(DEMO_OFFSET_KEY, String(days));
  };

  if (!ready) {
    return <main className="mx-auto max-w-xl px-4 py-6 text-xl">…</main>;
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 pb-8 pt-3">
      <header className="no-print flex min-h-12 items-center justify-between">
        <span className="inline-flex items-center gap-2 font-serif text-2xl font-medium">
          {/* The mark: a round received-stamp, the moment Haq works towards. */}
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
            <circle cx="14" cy="14" r="12.5" fill="none" stroke="var(--color-ink)" strokeWidth="2.5" />
            <circle cx="14" cy="14" r="7" fill="var(--color-accent)" />
          </svg>
          Haq
        </span>
        <span className="rounded-full bg-sunk px-3 py-1 text-base font-semibold" lang={uiLang ?? "en"}>
          {tpl(uiLang ?? "en").ui.freeHelp}
        </span>
      </header>
      {formLang && (
        <FormHelper
          lang={formLang}
          speech={api}
          status={status}
          handsFree={handsFree}
          brainAvailable={brainAvailable}
          onClose={() => setFormLang(null)}
          onLangChange={setUiLang}
        />
      )}
      {advice && (
        // Kept while the camera is on top, so the conversation is still there when it closes.
        <div className={formLang ? "hidden" : ""}>
          <Advisor
            lang={advice.lang}
            story={advice.story}
            speech={api}
            status={status}
            handsFree={handsFree}
            textMode={textMode}
            active={!formLang}
            today={today}
            onWrite={(which, turns, plan, lang) => void writeFromAdvice(which, turns, plan, lang)}
            onReadForm={setFormLang}
            onLangChange={setUiLang}
            onClose={() => {
              api.cancel();
              setAdvice(null);
            }}
          />
        </div>
      )}
      {formLang || advice ? null : record ? (
        <Interview
          onReadForm={setFormLang}
          key={record.id}
          interview={record.interview}
          onChange={updateInterview}
          onExit={() => void exitToHome()}
          onPrinted={() => void markPrinted()}
          proof={{
            today,
            hasPhoto: record.proofPhoto !== undefined,
            onPhoto: (p) => void savePhoto(p),
            onReceived: (d) => void saveReceived(d),
          }}
          speech={api}
          status={status}
          today={today}
          textMode={textMode}
          onTextMode={setTextMode}
          demo={demo}
          llmAvailable={llmAvailable}
          brainAvailable={brainAvailable}
          intro={intro}
          onIntroShown={() => setIntro(null)}
        />
      ) : showCases ? (
        <CaseList
          uiLang={uiLang ?? "en"}
          cases={cases}
          today={today}
          speech={api}
          openId={openCaseId}
          onOpen={setOpenCaseId}
          onChanged={() => void refreshCases()}
          onBack={() => {
            setOpenCaseId(null);
            setShowCases(false);
          }}
        />
      ) : (
        <>
          <Home
            speech={api}
            status={status}
            textMode={textMode}
            onStart={(l, story) => void startCase(l, null, story)}
            // Before any language is detected the camera speaks English, like the rest of the screen.
            onReadForm={() => setFormLang(uiLang ?? "en")}
            uiLang={uiLang}
          />
          {savedCases > 0 && (
            // The list itself is on its own screen; a dot shows that a reply is due or late.
            <Button tone="quiet" className="self-center rounded-full!" onClick={() => setShowCases(true)} data-testid="my-cases">
              {tpl(uiLang ?? "en").ui.myCases} ({savedCases})
              {reminderDue && <span className="size-3 rounded-full bg-accent" data-testid="my-cases-due" aria-label="!" />}
            </Button>
          )}
        </>
      )}
      {!record && !formLang && !advice && (
      <TestingPanel
        textMode={textMode}
        onTextMode={setTextMode}
        onDemo={(p) => {
          const story = p.answers.story ?? "";
          void startCase(detectSpeakingLang(story) ?? p.lang, p, story);
        }}
        today={today}
        offsetDays={offsetDays}
        onOffset={(d) => void changeOffset(d)}
        providers={providers}
      />
      )}
    </main>
  );
}
