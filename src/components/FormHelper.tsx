"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Icon, Notice, VoiceCircle } from "@/components/ui";
import { fieldPrompt, goTo, isDone, isSelfField, relabel, startFill, withAnswer, type FormFill } from "@/lib/form";
import { askForm, preparePhoto, readFormPhoto, type PhotoData } from "@/lib/formClient";
import { languageSwitch } from "@/lib/detectLang";
import { looksLikeQuestion } from "@/lib/llmClient";
import { fill as fillTemplate } from "@/lib/fill";
import { tpl } from "@/lib/templates";
import type { SpeechApi, SpeechStatus } from "@/lib/speechApi";
import type { Lang } from "@/lib/types";

type Problem = "keyNotSet" | "failed" | "notForm";

interface Props {
  /** Tells the app the person switched language, so every screen follows. */
  onLangChange?: (lang: Lang) => void;
  lang: Lang;
  speech: SpeechApi;
  status: SpeechStatus;
  /** Listen by itself after every box (off when typing or without a microphone). */
  handsFree: boolean;
  /** Gemini is set up; reading forms needs it. */
  brainAvailable: boolean;
  onClose: () => void;
}

/**
 * The camera: photograph any paper form, hear what it is for, then fill it box by box by
 * speaking. Haq says each box's label and what it asks for, the person says what to write,
 * and at the end Haq shows (and can print) what to write in every box. Buttons are the backup.
 */
export default function FormHelper(props: Props) {
  const { lang: startLang, speech, status, handsFree, brainAvailable, onClose } = props;
  const [lang, setLang] = useState<Lang>(startLang);
  const [phase, setPhase] = useState<"photo" | "reading" | "fill">("photo");
  const [problem, setProblem] = useState<Problem | null>(brainAvailable ? null : "keyNotSet");
  const [form, setForm] = useState<FormFill | null>(null);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [waitingForTap, setWaitingForTap] = useState(false);
  const t = tpl(lang);

  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<PhotoData | null>(null);
  /** Every new action takes a number; older async work that finishes later is ignored. */
  const opRef = useRef(0);
  const formRef = useRef(form);
  formRef.current = form;
  const langRef = useRef(lang);
  const onLangChangeRef = useRef(props.onLangChange);
  onLangChangeRef.current = props.onLangChange;
  langRef.current = lang;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  // Set below, once `answer` exists; listening hands what it heard to it.
  const answerRef = useRef<(text: string, op?: number) => Promise<void>>(async () => undefined);

  const newOp = useCallback((): number => {
    speech.cancel();
    return ++opRef.current;
  }, [speech]);

  const show = useCallback((next: FormFill) => {
    formRef.current = next;
    setForm(next);
  }, []);

  // Say what to do when the screen opens; stop everything when it closes.
  useEffect(() => {
    const u = tpl(langRef.current).ui;
    void speech.speak(brainAvailable ? u.formTakePhoto : u.formKeyNotSet, langRef.current);
    return () => {
      opRef.current++;
      speech.cancel();
    };
  }, [speech, brainAvailable]);

  /** Listen for what to write in the current box. */
  const listenBox = useCallback(
    async (op: number, attempt = 0): Promise<void> => {
      setWaitingForTap(false);
      const r = await speech.listen(langRef.current);
      if (op !== opRef.current) return;
      if (r.ok && r.text.trim()) {
        await answerRef.current(r.text, op);
        return;
      }
      if (attempt < 1 && handsFreeRef.current && r.reason !== "aborted" && r.reason !== "blocked" && r.reason !== "unsupported") {
        await listenBox(op, attempt + 1);
        return;
      }
      setWaitingForTap(true);
    },
    [speech],
  );

  /** Say something first (an answer, "I will write …"), then the current box, then listen. */
  const sayBox = useCallback(
    async (f: FormFill, before: string, op: number): Promise<void> => {
      const u = tpl(langRef.current).ui;
      if (isDone(f)) {
        await speech.speak(`${before} ${u.formDone}`.trim(), langRef.current);
        return;
      }
      const field = f.form.fields[f.index];
      if (!field) return;
      const self = isSelfField(field);
      const r = await speech.speak(`${before} ${fieldPrompt(langRef.current, f)}`.trim(), langRef.current, 1, {
        bargeIn: handsFreeRef.current && !self,
      });
      if (op !== opRef.current || r.reason === "interrupted") return;
      if (self) {
        // A signature or photo box is done by hand: explain it and move on.
        const next = goTo(f, f.index + 1);
        show(next);
        await sayBox(next, "", op);
        return;
      }
      if (handsFreeRef.current) await listenBox(op);
      else setWaitingForTap(true);
    },
    [listenBox, show, speech],
  );

  /** Say just a reply (to a question), then listen again for this box. */
  const sayThenListen = useCallback(
    async (text: string, op: number): Promise<void> => {
      const r = await speech.speak(text, langRef.current, 1, { bargeIn: handsFreeRef.current });
      if (op !== opRef.current || r.reason === "interrupted") return;
      if (handsFreeRef.current) await listenBox(op);
      else setWaitingForTap(true);
    },
    [listenBox, speech],
  );

  /** Read the form again in a new language, keeping the answers, without interrupting. */
  const rereadIn = useCallback(
    async (to: Lang): Promise<void> => {
      const photo = photoRef.current;
      if (!photo) return;
      const r = await readFormPhoto(to, photo);
      const current = formRef.current;
      if (r.kind === "form" && current && langRef.current === to) show(relabel(current, r.form));
    },
    [show],
  );

  const answer = useCallback(
    async (text: string, opIn?: number): Promise<void> => {
      const op = opIn ?? newOp();
      const f = formRef.current;
      if (!f || isDone(f)) return;
      const field = f.form.fields[f.index];
      if (!field) return;
      setHeard(text);
      setReply("");
      setDraft("");
      // Any language at any time: switch, and explain the boxes again in the new language.
      const to = languageSwitch(text, langRef.current, looksLikeQuestion(text));
      if (to) {
        langRef.current = to;
        setLang(to);
        onLangChangeRef.current?.(to);
        void rereadIn(to);
      }
      setBusy(true);
      const b = await askForm(langRef.current, f.form.title, field, text);
      setBusy(false);
      if (op !== opRef.current) return;
      const u = tpl(langRef.current).ui;
      if (b?.kind === "question") {
        setReply(b.reply);
        await sayThenListen(b.reply, op);
        return;
      }
      if (b?.kind === "other") {
        await sayBox(f, "", op);
        return;
      }
      if (b?.kind === "back") {
        const prev = goTo(f, f.index - 1);
        show(prev);
        await sayBox(prev, "", op);
        return;
      }
      if (b?.kind === "skip") {
        const next = goTo(withAnswer(f, null), f.index + 1);
        show(next);
        await sayBox(next, "", op);
        return;
      }
      // An answer, or the person's own words when the brain cannot be reached.
      const value = b?.kind === "answer" ? b.value : text.trim();
      const next = goTo(withAnswer(f, value), f.index + 1);
      show(next);
      await sayBox(next, fillTemplate(u.formNoted, { value }), op);
    },
    [newOp, rereadIn, sayBox, sayThenListen, show],
  );
  answerRef.current = answer;

  const onPhoto = async (file: File) => {
    const op = newOp();
    setProblem(null);
    setPhase("reading");
    const photo = await preparePhoto(file);
    const r = photo ? await readFormPhoto(langRef.current, photo) : ({ kind: "failed" } as const);
    if (op !== opRef.current) return;
    if (r.kind !== "form") {
      setProblem(r.kind);
      setPhase("photo");
      const u = tpl(langRef.current).ui;
      void speech.speak(r.kind === "keyNotSet" ? u.formKeyNotSet : r.kind === "notForm" ? u.formNotForm : u.formFailed, langRef.current);
      return;
    }
    photoRef.current = photo;
    const f = startFill(r.form);
    show(f);
    setHeard("");
    setReply("");
    setPhase("fill");
    const u = tpl(langRef.current).ui;
    const docs = r.form.documents.length ? ` ${u.formDocuments}: ${r.form.documents.join(", ")}.` : "";
    await sayBox(f, `${r.form.summary}${docs} ${u.formFillStart}`, op);
  };

  /** A backup button: stop whatever Haq is doing and move to a box. */
  const moveTo = (index: number, blankCurrent = false) => {
    const f = formRef.current;
    if (!f) return;
    const op = newOp();
    const next = goTo(blankCurrent ? withAnswer(f, null) : f, index);
    show(next);
    void sayBox(next, "", op);
  };

  const onCircle = () => {
    if (status.state === "listening" || status.state === "thinking") {
      newOp();
      setWaitingForTap(true);
      return;
    }
    void listenBox(newOp(), 1);
  };

  const camera = (
    <input
      ref={fileRef}
      type="file"
      accept="image/*"
      capture="environment"
      className="hidden"
      data-testid="form-photo-input"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void onPhoto(file);
      }}
    />
  );

  if (phase !== "fill" || !form) {
    const reading = phase === "reading";
    return (
      <section className="flex flex-col items-center gap-5 pt-4 text-center" lang={lang} data-testid="form-helper">
        {camera}
        <h1 className="font-serif text-[2.2rem] font-medium leading-[1.05]">{t.ui.readForm}</h1>
        <VoiceCircle
          size={180}
          state={reading ? "thinking" : status.state}
          label={t.ui.formCamera}
          testId="form-camera-circle"
          onClick={() => {
            if (!reading && problem !== "keyNotSet") fileRef.current?.click();
          }}
        />
        <p className="max-w-[24rem] text-xl" data-testid="form-instruction">
          {reading ? t.ui.formReading : t.ui.formTakePhoto}
        </p>
        {problem && (
          <Notice tone="warn">
            <span data-testid="form-problem">
              {problem === "keyNotSet" ? t.ui.formKeyNotSet : problem === "notForm" ? t.ui.formNotForm : t.ui.formFailed}
            </span>
          </Notice>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Button tone="primary" disabled={reading || problem === "keyNotSet"} onClick={() => fileRef.current?.click()} data-testid="form-open-camera">
            <Icon name="camera" /> {t.ui.formCamera}
          </Button>
          <Button onClick={onClose} data-testid="form-close">
            <Icon name="close" /> {t.ui.formClose}
          </Button>
        </div>
        <p className="max-w-[24rem] text-base text-muted" data-testid="form-privacy">
          {t.ui.formPrivacy}
        </p>
      </section>
    );
  }

  const done = isDone(form);
  const field = form.form.fields[form.index];
  const voiceState = busy ? "thinking" : status.state;
  const stateLabel =
    voiceState === "listening" ? t.ui.listening : voiceState === "thinking" ? t.ui.thinking : voiceState === "speaking" ? t.ui.speaking : t.ui.tapToTalk;

  return (
    <section className="flex flex-col gap-4" lang={lang} data-testid="form-helper" aria-live="polite">
      {camera}
      <header className="text-center">
        <p className="text-base font-semibold text-muted" data-testid="form-title">
          {form.form.title}
        </p>
        <p className="no-print mt-1 text-lg" data-testid="form-summary">
          {form.form.summary}
        </p>
      </header>

      {!done && field && (
        <div className="no-print flex flex-col items-center gap-4 text-center">
          <VoiceCircle state={voiceState} label={stateLabel} onClick={onCircle} testId="form-talk" />
          <p className="min-h-7 text-lg font-semibold text-muted">{waitingForTap && voiceState === "idle" ? t.ui.tapToTalk : stateLabel}</p>
          <p className="text-base font-semibold text-muted" data-testid="form-box-number">
            {form.index + 1} / {form.form.fields.length}
          </p>
          <h1 className="max-w-[26rem] font-serif text-[1.75rem] font-medium leading-[1.2]" data-testid="form-box-label">
            {field.label}
          </h1>
          <p className="max-w-[26rem] text-lg" data-testid="form-box-explain">
            {field.explain}
          </p>
          {isSelfField(field) && <p className="rounded-full bg-lilac px-4 py-1 font-semibold">{t.ui.formYourself}</p>}
          {reply && (
            <p className="max-w-[26rem] rounded-3xl bg-surface px-5 py-3 text-left text-lg" data-testid="form-reply">
              {reply}
            </p>
          )}
          {heard && (
            <p className="max-w-[26rem] text-lg italic text-muted" data-testid="form-heard">
              {heard}
            </p>
          )}
          {field.kind === "tick" && field.options && (
            <div className="flex flex-wrap justify-center gap-2">
              {field.options.map((o) => (
                <Button key={o} onClick={() => void answer(o)} data-testid="form-option">
                  {o}
                </Button>
              ))}
            </div>
          )}
          <form
            className="flex w-full gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) void answer(draft);
            }}
          >
            <input
              className="min-h-14 min-w-0 flex-1 rounded-2xl bg-sunk px-4 text-xl outline-none focus:ring-2 focus:ring-accent"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={t.ui.typeHere}
              placeholder={t.ui.typeHere}
              data-testid="form-answer"
            />
            <Button tone="primary" type="submit" data-testid="form-send">
              {t.ui.send}
            </Button>
          </form>
          <nav className="flex flex-wrap justify-center gap-2" aria-label="Backup controls">
            <Button onClick={() => moveTo(form.index + 1, true)} data-testid="form-skip">
              {t.ui.formSkip}
            </Button>
            <Button onClick={() => moveTo(form.index - 1)} disabled={form.index === 0} data-testid="form-back">
              <Icon name="back" /> {t.ui.back}
            </Button>
            <Button onClick={() => moveTo(form.index)} data-testid="form-repeat">
              <Icon name="repeat" /> {t.ui.repeat}
            </Button>
            <Button onClick={onClose} data-testid="form-close">
              <Icon name="close" /> {t.ui.formClose}
            </Button>
          </nav>
        </div>
      )}

      {done && (
        <div className="flex flex-col gap-4" data-testid="form-done">
          <Notice tone="info">{t.ui.formDone}</Notice>
          <ol className="flex flex-col gap-2">
            {form.form.fields.map((f, i) => {
              const value = form.answers[i];
              return (
                <li key={`${i}-${f.label}`} className="rounded-2xl bg-surface p-3">
                  <button type="button" className="w-full text-left" onClick={() => moveTo(i)} data-testid="form-done-row">
                    <span className="block text-base font-semibold text-muted">
                      {i + 1}. {f.label}
                    </span>
                    <span className="block text-xl" data-testid="form-done-value">
                      {isSelfField(f) ? t.ui.formYourself : (value ?? t.ui.formBlank)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {form.form.documents.length > 0 && (
            <div className="rounded-2xl bg-surface p-3">
              <p className="font-semibold">{t.ui.formDocuments}</p>
              <ul className="list-disc pl-6">
                {form.form.documents.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-base font-semibold" data-testid="form-disclaimer">
            {t.disclaimer}
          </p>
          <div className="no-print flex flex-wrap gap-2">
            <Button tone="primary" onClick={() => window.print()} data-testid="form-print">
              <Icon name="print" /> {t.ui.formPrint}
            </Button>
            <Button onClick={() => fileRef.current?.click()} data-testid="form-another">
              <Icon name="camera" /> {t.ui.formAnother}
            </Button>
            <Button onClick={onClose} data-testid="form-close">
              <Icon name="close" /> {t.ui.formClose}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
