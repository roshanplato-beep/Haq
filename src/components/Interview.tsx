"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, CategoryPicture, Icon, VoiceCircle, type IconName } from "@/components/ui";
import Readback from "@/components/Readback";
import PrintView, { type ProofHandlers } from "@/components/PrintView";
import { handleInput, promptText, FREE_TEXT_STEPS, STEP_LLM_FIELD, type Input, type InterviewState } from "@/lib/interview/engine";
import { askBrain, askLlmField, looksLikeQuestion } from "@/lib/llmClient";
import { greetingLanguage, languageSwitch } from "@/lib/detectLang";

const greetingOnly = (t: string): boolean => greetingLanguage(t) !== null;
import { tpl } from "@/lib/templates";
import type { DemoPerson } from "@/lib/demo";
import type { SpeechApi, SpeechStatus } from "@/lib/speechApi";
import { CATEGORIES, CATEGORY_SCHEMES, FIX_FIELDS, STATES, type IsoDate } from "@/lib/types";

interface Props {
  interview: InterviewState;
  onChange: (next: InterviewState) => void;
  onExit: () => void;
  onPrinted: () => void;
  proof: ProofHandlers;
  speech: SpeechApi;
  status: SpeechStatus;
  today: IsoDate;
  textMode: boolean;
  onTextMode: (on: boolean) => void;
  demo: DemoPerson | null;
  llmAvailable: boolean;
  /** Gemini is set up: side questions get spoken answers. */
  brainAvailable: boolean;
  /** "I will talk with you in …", said once before the first question after the language was detected. */
  intro: string | null;
  onIntroShown: () => void;
}

const DEMO_DELAY_MS = 700;
/** Listen again this many times after silence before waiting for a tap on the circle. */
const MAX_SILENT_RETRIES = 1;

export default function Interview(props: Props) {
  const { interview: st, onChange, onExit, speech, status, today, textMode, demo, llmAvailable, brainAvailable } = props;
  const [aside, setAside] = useState("");
  const t = tpl(st.lang);
  const [repeatTick, setRepeatTick] = useState(0);
  const [noVoice, setNoVoice] = useState(false);
  const [micProblem, setMicProblem] = useState(false);
  const [heard, setHeard] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [waitingForTap, setWaitingForTap] = useState(false);
  const stRef = useRef(st);
  stRef.current = st;
  // Set after listenOnce is defined; used by submit for barge-in during a spoken answer.
  const listenOnceRef = useRef<(attempt: number) => Promise<void>>(async () => undefined);

  /**
   * Voice mode: after every question Haq listens by itself, so the person only talks.
   * Typing (testing aid), the demo people and a blocked microphone switch it off; the tap
   * choices and the keyboard are the backup.
   */
  const micOff = micProblem || status.micState === "blocked" || status.micState === "unsupported";
  const handsFree = !textMode && !demo && !micOff;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const [choicesOpen, setChoicesOpen] = useState(false);
  const showChoices = choicesOpen || !handsFree;
  const showTextBox = textMode || micOff;

  const prompt = promptText(st);
  const speaksItself = st.step === "readback" || st.step === "print";

  const introRef = useRef(props.intro);
  const [introShown] = useState(props.intro);
  // Callbacks from the parent change on every render; read them through refs so the "ask, then
  // listen" effect runs only when the question itself changes.
  const onIntroShownRef = useRef(props.onIntroShown);
  onIntroShownRef.current = props.onIntroShown;

  const submit = useCallback(
    async (input: Input) => {
      let current = stRef.current;
      speech.cancel();
      // Any language at any time: a clear change switches the whole conversation.
      if (input.kind === "text") {
        const to = languageSwitch(input.text, current.lang, looksLikeQuestion(input.text));
        if (to) {
          current = { ...current, lang: to };
          stRef.current = current;
          onChange(current);
        }
      }
      setWaitingForTap(false);
      if (input.kind === "text") setHeard(input.text);
      // A question or greeting during the story step must not be taken as the story.
      const aside = brainAvailable && input.kind === "text" && current.step === "story" && (looksLikeQuestion(input.text) || greetingOnly(input.text));
      let out = aside ? { state: { ...current, notice: "notUnderstood" as const }, effect: "none" as const, understood: false } : handleInput(current, input, today);
      // The brain: a side question gets a spoken answer, then Haq asks its question again; an
      // answer the rules could not read is rewritten plainly and checked by the rules again.
      if (brainAvailable && input.kind === "text" && out.effect === "none" && (!out.understood || looksLikeQuestion(input.text) || (current.step === "story" && greetingOnly(input.text)))) {
        setBusy(true);
        const b = await askBrain(current.lang, current.step, promptText(current), input.text);
        setBusy(false);
        if (stRef.current !== current) return;
        if (b?.kind === "question") {
          setAside(b.reply);
          setDraft("");
          const r = await speech.speak(b.reply, current.lang, current.rate, { bargeIn: handsFreeRef.current });
          if (stRef.current !== current) return;
          if (r.reason === "barge-in" && handsFreeRef.current) {
            void listenOnceRef.current(0);
            return;
          }
          setRepeatTick((n) => n + 1);
          return;
        }
        if (b?.kind === "answer") {
          const again = handleInput(current, { kind: "text", text: b.value }, today);
          if (again.understood) out = again;
        }
      }
      const llmField = STEP_LLM_FIELD[current.step];
      if (!out.understood && input.kind === "text" && llmAvailable && llmField) {
        setBusy(true);
        const value = await askLlmField(llmField, input.text, current.lang);
        setBusy(false);
        if (value) out = handleInput(current, { kind: "choice", value }, today);
      }
      if (out.effect === "toLanguage") {
        onExit();
        return;
      }
      if (out.effect === "repeat") setRepeatTick((n) => n + 1);
      setDraft("");
      onChange(out.state);
    },
    [brainAvailable, llmAvailable, onChange, onExit, speech, today],
  );

  /** Listen for one answer. A result that arrives after the question changed is ignored. */
  const listenOnce = useCallback(
    async (attempt: number): Promise<void> => {
      const asked = stRef.current;
      setWaitingForTap(false);
      const r = await speech.listen(asked.lang);
      if (stRef.current !== asked) return;
      if (r.ok && r.text.trim()) {
        await submit({ kind: "text", text: r.text });
      } else if (r.reason === "blocked" || r.reason === "unsupported") {
        setMicProblem(true);
      } else if (r.reason === "aborted") {
        setWaitingForTap(true);
      } else if (attempt < MAX_SILENT_RETRIES && handsFreeRef.current) {
        await listenOnce(attempt + 1);
      } else {
        setWaitingForTap(true);
      }
    },
    [speech, submit],
  );

  listenOnceRef.current = listenOnce;

  // Ask every new question aloud (and again on "repeat" / "slower"), then listen by itself.
  useEffect(() => {
    if (speaksItself) return;
    let live = true;
    const first = introRef.current;
    introRef.current = null;
    if (first) onIntroShownRef.current();
    void speech.speak(first ? `${first} ${prompt}` : prompt, st.lang, st.rate, { bargeIn: handsFreeRef.current }).then((r) => {
      if (!live) return;
      if (!r.spoken && r.reason === "no-voice") setNoVoice(true);
      if (r.reason !== "interrupted" && handsFreeRef.current) void listenOnceRef.current(0);
    });
    return () => {
      live = false;
    };
  }, [prompt, repeatTick, st.lang, st.rate, speaksItself, speech]);

  // Demo people answer by typing into the same pipeline.
  useEffect(() => {
    if (!demo) return;
    const answer = demo.answers[st.step];
    if (!answer) return;
    const timer = setTimeout(() => void submit({ kind: "text", text: answer }), DEMO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [demo, st.step, st.notice, submit]);

  /** The circle: tap to talk, tap while Haq speaks to interrupt and answer, tap while listening to stop. */
  const onCircle = () => {
    if (status.state === "listening" || status.state === "thinking") {
      speech.cancel();
      setWaitingForTap(true);
      return;
    }
    speech.cancel();
    void listenOnce(MAX_SILENT_RETRIES);
  };

  const choose = (value: string) => void submit({ kind: "choice", value });

  if (st.step === "readback") {
    return (
      <Readback
        details={st.details}
        lang={st.lang}
        rate={st.rate}
        speech={speech}
        autoFinish={demo !== null}
        handsFree={handsFree}
        onDone={() => choose("done")}
        onBack={() => choose("cmd:back")}
      />
    );
  }

  if (st.step === "print") {
    return (
      <PrintView
        details={st.details}
        personLang={st.lang}
        onPrinted={props.onPrinted}
        onHome={onExit}
        proof={props.proof}
        speech={speech}
        handsFree={handsFree}
      />
    );
  }

  const voiceState = busy ? "thinking" : status.state;
  const stateLabel =
    voiceState === "listening"
      ? t.ui.listening
      : voiceState === "thinking"
        ? t.ui.thinking
        : voiceState === "speaking"
          ? t.ui.speaking
          : t.ui.tapToTalk;

  return (
    <section className="flex min-h-[calc(100dvh-6rem)] flex-col items-center gap-4 text-center" aria-live="polite">
      {introShown && st.history.length <= 1 && (
        <p className="rounded-full bg-lilac px-4 py-1 text-base font-semibold" lang={st.lang} data-testid="speaking-in">
          {introShown}
        </p>
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-4">
        <VoiceCircle state={voiceState} label={stateLabel} onClick={onCircle} testId="talk" />
        <p className="min-h-7 text-lg font-semibold text-muted" lang={st.lang} data-testid="voice-state">
          {waitingForTap && voiceState === "idle" ? t.ui.tapToTalk : stateLabel}
        </p>
      </div>

      <h1
        lang={st.lang}
        className={`max-w-[26rem] font-serif font-medium tracking-[-0.01em] ${
          prompt.length > 90 ? "text-[1.35rem] leading-[1.35]" : "text-[1.75rem] leading-[1.2]"
        }`}
        data-testid="prompt"
        data-step={st.step}
      >
        {prompt}
      </h1>

      {aside && (
        <p className="max-w-[26rem] rounded-3xl bg-surface px-5 py-3 text-left text-lg" data-testid="brain-reply" lang={st.lang}>
          {aside}
        </p>
      )}
      {heard && (
        <p className="max-w-[26rem] text-lg italic text-muted" data-testid="heard" lang={st.lang}>
          {heard}
        </p>
      )}
      {(noVoice || micOff) && (
        <p className="max-w-[26rem] text-base text-muted" role="status" lang={st.lang}>
          {micOff ? t.ui.micBlocked : <span data-testid="no-voice">{t.ui.noVoice}</span>}
        </p>
      )}

      {showChoices && (
        <div className="w-full text-left">
          <Choices step={st.step} interview={st} today={today} onChoose={choose} />
        </div>
      )}

      {showTextBox && (
        <form
          className="flex w-full flex-col gap-3 rounded-3xl bg-surface p-4 text-left"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void submit({ kind: "text", text: draft });
          }}
        >
          <label className="text-base font-bold text-muted" htmlFor="answer">
            {textMode ? t.ui.typeInstead : t.ui.typeHere}
          </label>
          <textarea
            id="answer"
            lang={st.lang}
            data-testid="answer"
            className="min-h-24 rounded-2xl bg-sunk p-3 text-xl outline-none focus:ring-2 focus:ring-accent"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (draft.trim()) void submit({ kind: "text", text: draft });
              }
            }}
          />
          <Button tone="primary" type="submit" data-testid="send" className="self-end">
            {t.ui.send}
          </Button>
        </form>
      )}

      <nav className="mt-auto flex flex-wrap justify-center gap-3 pt-2" aria-label="Backup controls" lang={st.lang}>
        {!textMode && (
          <RoundButton label={t.ui.typeInstead} icon="keyboard" testId="try-without-mic" onClick={() => props.onTextMode(true)} />
        )}
        {handsFree && (
          <RoundButton
            label={t.ui.askCategory}
            icon="grid"
            testId="show-choices"
            pressed={choicesOpen}
            onClick={() => setChoicesOpen((o) => !o)}
          />
        )}
        <RoundButton label={t.ui.repeat} icon="repeat" testId="cmd-repeat" onClick={() => choose("cmd:repeat")} />
        <RoundButton label={t.ui.slower} icon="slower" testId="cmd-slower" onClick={() => choose("cmd:slower")} />
        <RoundButton label={t.ui.back} icon="back" testId="cmd-back" onClick={() => choose("cmd:back")} />
        <RoundButton label={t.ui.restart} icon="close" testId="cmd-restart" danger onClick={() => choose("cmd:restart")} />
      </nav>
    </section>
  );
}

function RoundButton({
  label,
  icon,
  testId,
  onClick,
  danger,
  pressed,
}: {
  label: string;
  icon: IconName;
  testId: string;
  onClick: () => void;
  danger?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      data-testid={testId}
      className={`press grid size-14 place-items-center rounded-full ${pressed ? "bg-ink text-white" : "bg-sunk hover:bg-[#e0dfc8]"} ${
        danger ? "text-danger" : pressed ? "" : "text-ink"
      }`}
    >
      <Icon name={icon} />
    </button>
  );
}

function Choices({
  step,
  interview,
  today,
  onChoose,
}: {
  step: InterviewState["step"];
  interview: InterviewState;
  today: IsoDate;
  onChoose: (value: string) => void;
}) {
  const t = tpl(interview.lang);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [digits, setDigits] = useState("");

  if (step === "story" || step === "category") {
    return (
      <div className="grid grid-cols-2 gap-3">
        {CATEGORIES.map((c) => (
          <Button key={c} className="min-h-36 flex-col rounded-3xl! py-5" onClick={() => onChoose(c)} data-testid={`choice-${c}`}>
            <CategoryPicture category={c} />
            <span lang={interview.lang}>{t.categories[c]}</span>
          </Button>
        ))}
      </div>
    );
  }
  if (step === "pensionType" || step === "certificateType") {
    const list = CATEGORY_SCHEMES[step === "pensionType" ? "pension" : "certificate"];
    return (
      <div className="grid grid-cols-1 gap-3">
        {list.map((s) => (
          <Button key={s} className="min-h-16 justify-start text-xl" onClick={() => onChoose(s)} data-testid={`choice-${s}`}>
            <span lang={interview.lang}>{t.schemes[s]}</span>
          </Button>
        ))}
      </div>
    );
  }
  if (step === "state") {
    return (
      <div className="grid grid-cols-2 gap-3">
        {STATES.map((s) => (
          <Button key={s} onClick={() => onChoose(s)} data-testid={`choice-${s}`}>
            <span lang={interview.lang}>{t.states[s]}</span>
          </Button>
        ))}
      </div>
    );
  }
  if (step === "monthYear") {
    const thisYear = Number(today.slice(0, 4));
    const thisMonth = Number(today.slice(5, 7));
    const years = [thisYear, thisYear - 1, thisYear - 2, thisYear - 3, thisYear - 4];
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Year">
          {years.map((y) => (
            <Button key={y} tone={y === year ? "primary" : "secondary"} onClick={() => setYear(y)} data-testid={`year-${y}`}>
              {y}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {t.months.map((m, i) => (
            <Button
              key={m}
              disabled={year === thisYear && i + 1 > thisMonth}
              onClick={() => onChoose(`${year}-${String(i + 1).padStart(2, "0")}`)}
              data-testid={`month-${i + 1}`}
            >
              <span lang={interview.lang}>{m}</span>
            </Button>
          ))}
        </div>
      </div>
    );
  }
  if (step === "applicationNumber") {
    return (
      <div className="flex flex-col gap-3">
        <Button className="min-h-16 text-xl" onClick={() => onChoose("dontKnow")} data-testid="choice-dontKnow">
          <span lang={interview.lang}>{t.ui.dontKnow}</span>
        </Button>
        <output className="min-h-14 rounded-2xl bg-surface px-5 py-3 text-center text-3xl font-bold tracking-[0.15em] tabular-nums" data-testid="numpad-value">
          {digits || " "}
        </output>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Number pad">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✓"].map((k) => (
            <Button
              key={k}
              tone={k === "✓" ? "primary" : "secondary"}
              className="min-h-16 text-2xl"
              disabled={k === "✓" && digits === ""}
              onClick={() => {
                if (k === "⌫") setDigits((d) => d.slice(0, -1));
                else if (k === "✓") onChoose(digits);
                else setDigits((d) => (d.length < 30 ? d + k : d));
              }}
            >
              {k}
            </Button>
          ))}
        </div>
      </div>
    );
  }
  if (step === "purpose") {
    return (
      <div className="grid grid-cols-1 gap-3">
        <Button className="min-h-18 justify-start rounded-2xl! text-left text-xl" onClick={() => onChoose("rti")} data-testid="choice-rti">
          <span lang={interview.lang}>{t.ui.purposeRti}</span>
        </Button>
        <Button className="min-h-18 justify-start rounded-2xl! text-left text-xl" onClick={() => onChoose("letter")} data-testid="choice-letter">
          <span lang={interview.lang}>{t.ui.purposeLetter}</span>
        </Button>
      </div>
    );
  }
  if (step === "relationType") {
    return (
      <div className="grid grid-cols-2 gap-3">
        <Button className="min-h-16 text-xl" onClick={() => onChoose("father")} data-testid="choice-father">{t.ui.father}</Button>
        <Button className="min-h-16 text-xl" onClick={() => onChoose("husband")} data-testid="choice-husband">{t.ui.husband}</Button>
      </div>
    );
  }
  if (step === "bpl" || step === "confirm") {
    return (
      <div className="grid grid-cols-2 gap-3">
        <Button tone="primary" className="min-h-18 text-2xl" onClick={() => onChoose("yes")} data-testid="choice-yes">
          <Icon name="check" /> {t.ui.yes}
        </Button>
        <Button className="min-h-18 text-2xl" onClick={() => onChoose("no")} data-testid="choice-no">
          <Icon name="close" /> {t.ui.no}
        </Button>
      </div>
    );
  }
  if (step === "whichWrong") {
    return (
      <div className="grid grid-cols-1 gap-2">
        {FIX_FIELDS.filter((f) => !(f === "bpl" && interview.details.purpose === "letter")).map((f) => (
          <Button key={f} className="justify-start" onClick={() => onChoose(f)} data-testid={`fix-${f}`}>
            <span lang={interview.lang}>{t.fieldNames[f]}</span>
          </Button>
        ))}
      </div>
    );
  }
  if (FREE_TEXT_STEPS.includes(step)) return null;
  return null;
}
