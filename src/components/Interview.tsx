"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, CategoryPicture, Icon, Notice, VoiceOrb } from "@/components/ui";
import Readback from "@/components/Readback";
import PrintView, { type ProofHandlers } from "@/components/PrintView";
import { handleInput, promptText, FREE_TEXT_STEPS, STEP_LLM_FIELD, type Input, type InterviewState } from "@/lib/interview/engine";
import { askLlmField } from "@/lib/llmClient";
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
  /** "I will talk with you in …", said once before the first question after the language was detected. */
  intro: string | null;
  onIntroShown: () => void;
}

const DEMO_DELAY_MS = 700;

export default function Interview(props: Props) {
  const { interview: st, onChange, onExit, speech, status, today, textMode, demo, llmAvailable } = props;
  const t = tpl(st.lang);
  const [repeatTick, setRepeatTick] = useState(0);
  const [noVoice, setNoVoice] = useState(false);
  const [micProblem, setMicProblem] = useState(false);
  const [heard, setHeard] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const stRef = useRef(st);
  stRef.current = st;

  const prompt = promptText(st);
  const speaksItself = st.step === "readback" || st.step === "print";

  const introRef = useRef(props.intro);
  const [introShown] = useState(props.intro);
  const onIntroShown = props.onIntroShown;

  // Speak every new question (and again on "repeat" / "slower").
  useEffect(() => {
    if (speaksItself) return;
    let live = true;
    const first = introRef.current;
    introRef.current = null;
    if (first) onIntroShown();
    void speech.speak(first ? `${first} ${prompt}` : prompt, st.lang, st.rate).then((r) => {
      if (live && !r.spoken && r.reason === "no-voice") setNoVoice(true);
    });
    return () => {
      live = false;
    };
  }, [prompt, repeatTick, st.lang, st.rate, speaksItself, speech, onIntroShown]);

  const submit = useCallback(
    async (input: Input) => {
      const current = stRef.current;
      speech.cancel();
      if (input.kind === "text") setHeard(input.text);
      let out = handleInput(current, input, today);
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
    [llmAvailable, onChange, onExit, speech, today],
  );

  // Demo people answer by typing into the same pipeline.
  useEffect(() => {
    if (!demo) return;
    const answer = demo.answers[st.step];
    if (!answer) return;
    const timer = setTimeout(() => void submit({ kind: "text", text: answer }), DEMO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [demo, st.step, st.notice, submit]);

  const talk = async () => {
    const r = await speech.listen(st.lang);
    if (r.ok && r.text.trim()) {
      await submit({ kind: "text", text: r.text });
    } else if (r.reason === "blocked" || r.reason === "unsupported") {
      setMicProblem(true);
    }
  };

  const choose = (value: string) => void submit({ kind: "choice", value });
  const showTextBox = textMode || micProblem || status.micState === "blocked" || status.micState === "unsupported";

  if (st.step === "readback") {
    return (
      <Readback
        details={st.details}
        lang={st.lang}
        rate={st.rate}
        speech={speech}
        autoFinish={demo !== null}
        onDone={() => choose("done")}
        onBack={() => choose("cmd:back")}
      />
    );
  }

  if (st.step === "print") {
    return <PrintView details={st.details} personLang={st.lang} onPrinted={props.onPrinted} onHome={onExit} proof={props.proof} />;
  }

  return (
    <section className="flex flex-col gap-5" aria-live="polite">
      {introShown && (
        <p className="self-start rounded-full bg-lilac px-4 py-1 text-base font-semibold" lang={st.lang} data-testid="speaking-in">
          {introShown}
        </p>
      )}
      <h1
        lang={st.lang}
        className={`pt-2 font-serif font-medium tracking-[-0.01em] ${
          prompt.length > 90 ? "text-[1.45rem] leading-[1.3]" : "text-[1.9rem] leading-[1.15]"
        }`}
        data-testid="prompt"
        data-step={st.step}
      >
        {prompt}
      </h1>

      {heard && (
        <p className="self-end rounded-3xl rounded-br-md bg-sunk px-4 py-2 text-lg" data-testid="heard" lang={st.lang}>
          {heard}
        </p>
      )}

      <VoiceOrb
        state={status.state}
        label={status.state === "listening" ? t.ui.listening : status.state === "speaking" ? t.ui.speaking : t.ui.tapToTalk}
        onClick={() => void talk()}
        disabled={status.state === "listening" || busy}
        testId="talk"
      />
      {(noVoice || micProblem || status.micState === "blocked") && (
        <div className="-mt-2 flex flex-col gap-1 text-center text-base text-muted" role="status" lang={st.lang}>
          {noVoice && <p data-testid="no-voice">{t.ui.noVoice}</p>}
          {(micProblem || status.micState === "blocked") && <p>{t.ui.micBlocked}</p>}
        </div>
      )}

      <Choices step={st.step} interview={st} today={today} onChoose={choose} />

      {showTextBox && (
        <form
          className="flex flex-col gap-3 rounded-3xl bg-surface p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void submit({ kind: "text", text: draft });
          }}
        >
          <label className="text-base font-bold text-muted" htmlFor="answer">
            {textMode ? "Testing aid: type instead of speaking" : t.ui.typeHere}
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

      {!textMode && (
        <Button tone="quiet" className="self-center text-base" onClick={() => props.onTextMode(true)} data-testid="try-without-mic">
          <Icon name="keyboard" /> Try without a microphone (testing aid)
        </Button>
      )}

      <nav className="flex flex-wrap justify-center gap-2 pt-2" aria-label="Commands">
        <Button tone="quiet" className="text-base" onClick={() => choose("cmd:repeat")} data-testid="cmd-repeat">
          <Icon name="repeat" size={18} /> {t.ui.repeat}
        </Button>
        <Button tone="quiet" className="text-base" onClick={() => choose("cmd:slower")} data-testid="cmd-slower">
          <Icon name="slower" size={18} /> {t.ui.slower}
        </Button>
        <Button tone="quiet" className="text-base" onClick={() => choose("cmd:back")} data-testid="cmd-back">
          <Icon name="back" size={18} /> {t.ui.back}
        </Button>
        <Button tone="quiet" className="text-base text-danger" onClick={() => choose("cmd:restart")} data-testid="cmd-restart">
          <Icon name="restart" size={18} /> {t.ui.restart}
        </Button>
      </nav>
    </section>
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
