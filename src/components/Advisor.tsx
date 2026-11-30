"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Icon, VoiceCircle } from "@/components/ui";
import { ActionList, actionLabel, downloadReminder } from "@/components/Actions";
import ComplaintView from "@/components/ComplaintView";
import PoliceView, { openNearestPolice } from "@/components/PoliceView";
import { PLAN_MARK, type AdvicePlan, type BuiltinAction, type ResolvedAction, type Turn } from "@/lib/advice";
import { askAdvisor, type AdvisorResult } from "@/lib/adviceClient";
import { languageSwitch } from "@/lib/detectLang";
import { looksLikeQuestion } from "@/lib/llmClient";
import { parseYesNo } from "@/lib/parse";
import { lastLocation, requestLocation } from "@/lib/location";
import { nearbyLink, officeOfAction } from "@/lib/offices";
import type { Gps } from "@/lib/police";
import { fill } from "@/lib/fill";
import { tpl } from "@/lib/templates";
import type { SpeechApi, SpeechStatus } from "@/lib/speechApi";
import type { IsoDate, Lang, Purpose } from "@/lib/types";

interface Props {
  /** Tells the app the person switched language, so every screen follows. */
  onLangChange?: (lang: Lang) => void;
  lang: Lang;
  /** What the person said on the first screen; empty after a greeting alone. */
  story: string;
  speech: SpeechApi;
  status: SpeechStatus;
  /** Listen by itself after Haq speaks (off when typing or without a microphone). */
  handsFree: boolean;
  textMode: boolean;
  /** False while another screen (the camera) is on top: stop talking and listening. */
  active: boolean;
  onWrite: (which: Purpose, turns: Turn[], plan: AdvicePlan | null, lang: Lang) => void;
  onReadForm: (lang: Lang) => void;
  onClose: () => void;
  /** Today (the demo clock in testing), for the follow-up reminder. */
  today: IsoDate;
}

/**
 * The advisor: Haq listens to the person's problem, asks a few questions about their own
 * situation, and gives a plan made for them (scheme facts only from official websites). It can
 * then write the RTI application or the letter, read a form, or answer more questions.
 */
export default function Advisor(props: Props) {
  const { story, speech, status, handsFree, textMode, active, onWrite, onReadForm, onClose } = props;
  const [lang, setLang] = useState<Lang>(props.lang);
  const [line, setLine] = useState("");
  const [heard, setHeard] = useState("");
  const [plan, setPlan] = useState<AdvicePlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [waitingForTap, setWaitingForTap] = useState(false);
  const [draft, setDraft] = useState("");
  const t = tpl(lang);

  const opRef = useRef(0);
  const turnsRef = useRef<Turn[]>([]);
  const langRef = useRef(lang);
  const onLangChangeRef = useRef(props.onLangChange);
  onLangChangeRef.current = props.onLangChange;
  langRef.current = lang;
  /** The latest plan, kept after it leaves the screen, for writing the RTI or letter from it. */
  const planRef = useRef<AdvicePlan | null>(null);
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const sendRef = useRef<(text: string, op: number) => Promise<void>>(async () => undefined);
  /** Set below: carry out an action the person asked for by voice. */
  const actRef = useRef<(action: ResolvedAction, op: number) => Promise<void>>(async () => undefined);
  /** The complaint letter screen is open. */
  const [complaintOpen, setComplaintOpen] = useState(false);
  /** The police complaint screen is open. */
  const [policeOpen, setPoliceOpen] = useState(false);
  /** The action Haq just offered ("Shall I write your police complaint?"). */
  const offeredRef = useRef<BuiltinAction | null>(null);
  /** Set below: do one of Haq's own actions. */
  const doBuiltinRef = useRef<(kind: BuiltinAction) => boolean>(() => false);
  /** A call or page the person asked for by voice: lit up, waiting for their tap. */
  const [highlight, setHighlight] = useState<string | null>(null);
  /** What Haq can do now (from the latest plan), shown as big buttons. */
  const [actions, setActions] = useState<ResolvedAction[]>([]);
  /** The person's location, once they allow it, for "near me" maps. */
  const [gps, setGps] = useState<Gps | null>(lastLocation());

  const newOp = useCallback((): number => {
    speech.cancel();
    return ++opRef.current;
  }, [speech]);

  const listen = useCallback(
    async (op: number, attempt = 0): Promise<void> => {
      setWaitingForTap(false);
      const r = await speech.listen(langRef.current);
      if (op !== opRef.current) return;
      if (r.ok && r.text.trim()) {
        await sendRef.current(r.text, op);
        return;
      }
      if (attempt < 1 && handsFreeRef.current && r.reason !== "aborted" && r.reason !== "blocked" && r.reason !== "unsupported") {
        await listen(op, attempt + 1);
        return;
      }
      setWaitingForTap(true);
    },
    [speech],
  );

  /** Say something, then listen for the answer (interrupting is allowed). */
  const say = useCallback(
    async (text: string, op: number): Promise<void> => {
      setLine(text);
      const r = await speech.speak(text, langRef.current, 1, { bargeIn: handsFreeRef.current });
      if (op !== opRef.current || r.reason === "interrupted") return;
      if (handsFreeRef.current) await listen(op);
      else setWaitingForTap(true);
    },
    [listen, speech],
  );

  const handle = useCallback(
    async (r: AdvisorResult, op: number): Promise<void> => {
      if (op !== opRef.current) return;
      const u = tpl(langRef.current).ui;
      switch (r.kind) {
        case "ask":
        case "answer":
        case "general":
          turnsRef.current.push({ who: "haq", text: r.say });
          await say(r.say, op);
          return;
        case "plan": {
          const p: AdvicePlan = {
            say: r.say,
            scheme: r.scheme,
            about: r.about,
            steps: r.steps,
            documents: r.documents,
            sources: r.sources,
            write: r.write,
            category: r.category,
            schemeName: r.schemeName,
            actions: r.actions,
            complaint: r.complaint,
            police: r.police,
          };
          setPlan(p);
          setActions(r.actions);
          setHighlight(null);
          if (r.actions.some((a) => officeOfAction(a.kind))) void requestLocation().then((g) => g && setGps(g));
          planRef.current = p;
          turnsRef.current.push({ who: "haq", text: `${PLAN_MARK} ${r.say} ${r.steps.join(" ")}`.slice(0, 1500) });
          const canPolice = r.police !== null && r.actions.some((a) => a.kind === "write_police");
          const canComplain = r.complaint !== null && r.actions.some((a) => a.kind === "write_complaint");
          // What Haq offers now; a plain "yes" does it at once (see `send`).
          offeredRef.current = canPolice ? "write_police" : canComplain ? "write_complaint" : r.write === "rti" ? "write_rti" : r.write === "letter" ? "write_letter" : null;
          const offer = canPolice
            ? u.adviseOfferPolice
            : canComplain
            ? u.adviseOfferComplaint
            : r.write === "rti"
              ? u.adviseOfferRti
              : r.write === "letter"
                ? u.adviseOfferLetter
                : u.adviseAskMore;
          await say(`${r.say} ${offer}`, op);
          return;
        }
        case "write":
          onWrite(r.which, turnsRef.current.slice(), planRef.current, langRef.current);
          return;
        case "act":
          await actRef.current(r.action, op);
          return;
        case "end":
          setLine(r.say);
          await speech.speak(r.say, langRef.current);
          if (op === opRef.current) onClose();
          return;
        default:
          // The helper could not be reached or its reply was unclear: say so and listen again.
          turnsRef.current.pop();
          await say(u.adviseFailed, op);
      }
    },
    [onClose, onWrite, say, speech],
  );

  /** The person said something: add it to the conversation and ask the advisor. */
  const send = useCallback(
    async (text: string, opIn?: number): Promise<void> => {
      const op = opIn ?? newOp();
      // A new turn: only what the person just said stays on screen until Haq's new reply comes.
      // The last plan is kept (planRef) so "write it" still works, but it is no longer shown.
      setHeard(text);
      setLine("");
      setPlan(null);
      setActions([]);
      setHighlight(null);
      setDraft("");
      const to = languageSwitch(text, langRef.current, looksLikeQuestion(text));
      if (to) {
        langRef.current = to;
        setLang(to);
        onLangChangeRef.current?.(to);
      }
      // "Yes" to what Haq just offered: do it now, without asking the model again.
      const offered = offeredRef.current;
      offeredRef.current = null;
      if (offered && parseYesNo(text, langRef.current) === "yes" && doBuiltinRef.current(offered)) return;
      turnsRef.current.push({ who: "person", text: text.trim().slice(0, 1500) });
      setBusy(true);
      const r = await askAdvisor(langRef.current, turnsRef.current);
      setBusy(false);
      await handle(r, op);
    },
    [handle, newOp],
  );
  sendRef.current = send;

  // Start: greet in the person's language while the advisor thinks about what they said.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const op = ++opRef.current;
    const u = tpl(langRef.current).ui;
    const greeting = `${u.hello} ${fill(u.speakingIn, { language: tpl(langRef.current).languageNames[langRef.current] })}`;
    void (async () => {
      if (!story.trim()) {
        await say(`${greeting} ${u.tellMe}`, op);
        return;
      }
      setHeard(story);
      turnsRef.current.push({ who: "person", text: story.trim().slice(0, 1500) });
      setBusy(true);
      const reply = askAdvisor(langRef.current, turnsRef.current);
      setLine(greeting);
      await speech.speak(greeting, langRef.current);
      const r = await reply;
      setBusy(false);
      await handle(r, op);
    })();
  }, [handle, say, speech, story]);

  // Another screen on top (the camera): stop; coming back: wait for a tap.
  useEffect(() => {
    if (active) return;
    opRef.current++;
    speech.cancel();
    setWaitingForTap(true);
  }, [active, speech]);

  useEffect(
    () => () => {
      opRef.current++;
      speech.cancel();
    },
    [speech],
  );

  const onCircle = () => {
    if (status.state === "listening" || status.state === "thinking") {
      newOp();
      setWaitingForTap(true);
      return;
    }
    void listen(newOp(), 1);
  };

  const write = (which: Purpose) => {
    newOp();
    onWrite(which, turnsRef.current.slice(), planRef.current, langRef.current);
  };

  /** Haq's own actions run at once (from a tap or from the person's words). */
  const doBuiltin = (kind: BuiltinAction): boolean => {
    switch (kind) {
      case "write_complaint":
        if (!planRef.current?.complaint) return false;
        newOp();
        setComplaintOpen(true);
        return true;
      case "write_police":
        if (!planRef.current?.police) return false;
        newOp();
        setPoliceOpen(true);
        return true;
      case "nearest_police":
        // Opened from a tap (a browser opens new pages only from a tap), with the phone's location if allowed.
        openNearestPolice();
        return true;
      case "find_municipal":
      case "find_post":
      case "find_csc":
      case "find_electricity":
      case "find_ration":
      case "find_taluk":
      case "find_hospital": {
        const office = officeOfAction(kind);
        if (office) window.open(nearbyLink(office, lastLocation()), "_blank", "noopener,noreferrer");
        return true;
      }
      case "write_rti":
        write("rti");
        return true;
      case "write_letter":
        write("letter");
        return true;
      case "read_form":
        newOp();
        onReadForm(langRef.current);
        return true;
      case "remind":
        downloadReminder(langRef.current, props.today);
        return true;
    }
  };

  doBuiltinRef.current = doBuiltin;

  // The person asked for an action by voice. A call or an official page is never placed by Haq
  // on its own: it is lit up, and Haq says "tap the green button"; the person's tap does it.
  actRef.current = async (action: ResolvedAction, op: number): Promise<void> => {
    const u = tpl(langRef.current).ui;
    const office = officeOfAction(action.kind);
    if (office) {
      const p = planRef.current;
      setActions(p ? [action, ...p.actions.filter((a) => a.id !== action.id)] : [action]);
      setPlan(p);
      setHighlight(action.id);
      void requestLocation().then((g) => g && setGps(g));
      await say(fill(u.actFindSay, { office: tpl(langRef.current).offices[office] }), op);
      return;
    }
    if (action.kind === "call" || action.kind === "open") {
      const p = planRef.current;
      const list = p ? [action, ...p.actions.filter((a) => a.id !== action.id)] : [action];
      setActions(list);
      setPlan(p);
      setHighlight(action.id);
      await say(fill(u.actTap, { label: actionLabel(action, langRef.current) }), op);
      return;
    }
    if (!doBuiltin(action.kind)) {
      await say(u.adviseAskMore, op);
      return;
    }
    if (action.kind === "remind") await say(u.saved, op);
  };

  const voiceState = busy ? "thinking" : status.state;
  const stateLabel =
    voiceState === "listening" ? t.ui.listening : voiceState === "thinking" ? t.ui.thinking : voiceState === "speaking" ? t.ui.speaking : t.ui.tapToTalk;

  const police = planRef.current?.police ?? null;
  if (policeOpen && police) {
    return (
      <PoliceView
        complaint={police}
        words={turnsRef.current.filter((x) => x.who === "person").map((x) => x.text)}
        lang={lang}
        actions={planRef.current?.actions ?? []}
        speech={speech}
        handsFree={handsFree}
        today={props.today}
        onBack={() => {
          newOp();
          setPoliceOpen(false);
          setWaitingForTap(true);
        }}
      />
    );
  }

  const complaint = planRef.current?.complaint ?? null;
  if (complaintOpen && complaint) {
    return (
      <ComplaintView
        complaint={complaint}
        lang={lang}
        actions={planRef.current?.actions ?? []}
        speech={speech}
        today={props.today}
        onBack={() => {
          newOp();
          setComplaintOpen(false);
          setWaitingForTap(true);
        }}
      />
    );
  }

  return (
    <section className="flex flex-col items-center gap-4 text-center" lang={lang} data-testid="advisor" aria-live="polite">
      <div className="flex flex-col items-center gap-3 py-2">
        <VoiceCircle state={voiceState} label={stateLabel} onClick={onCircle} testId="advisor-talk" size={plan ? 132 : 184} />
        <p className="min-h-7 text-lg font-semibold text-muted">{waitingForTap && voiceState === "idle" ? t.ui.tapToTalk : stateLabel}</p>
      </div>

      {line && (
        <h1
          className={`max-w-[26rem] font-serif font-medium tracking-[-0.01em] ${line.length > 140 ? "text-[1.2rem] leading-[1.4]" : "text-[1.6rem] leading-[1.25]"}`}
          data-testid="advisor-line"
        >
          {line}
        </h1>
      )}
      {heard && (
        <p className="max-w-[26rem] text-lg italic text-muted" data-testid="advisor-heard">
          {heard}
        </p>
      )}

      {actions.length > 0 && (
        <div className="w-full text-left">
          <ActionList actions={actions} lang={lang} highlight={highlight} gps={gps} onBuiltin={(k) => void doBuiltin(k)} />
        </div>
      )}

      {plan && (
        <article className="flex w-full flex-col gap-3 rounded-3xl bg-surface p-4 text-left" data-testid="advisor-plan">
          {plan.scheme && (
            <h2 className="font-serif text-2xl font-medium" data-testid="advisor-scheme">
              {plan.scheme}
            </h2>
          )}
          {plan.about && <p className="text-lg">{plan.about}</p>}
          <h3 className="text-base font-bold text-muted">{t.ui.adviseSteps}</h3>
          <ol className="flex list-decimal flex-col gap-2 pl-6 text-lg" data-testid="advisor-steps">
            {plan.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {plan.documents.length > 0 && (
            <>
              <h3 className="text-base font-bold text-muted">{t.ui.adviseDocuments}</h3>
              <ul className="list-disc pl-6 text-lg">
                {plan.documents.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </>
          )}
          {plan.sources.length > 0 && (
            <>
              <h3 className="text-base font-bold text-muted">{t.ui.adviseSources}</h3>
              <ul className="flex flex-col gap-1 text-base" data-testid="advisor-sources">
                {plan.sources.map((s) => (
                  <li key={s.url}>
                    <a className="underline" href={s.url} target="_blank" rel="noreferrer noopener">
                      {s.name}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="text-base font-semibold" data-testid="advisor-note">
            {t.ui.adviseNote}
          </p>
        </article>
      )}

      {(textMode || !handsFree) && (
        <form
          className="flex w-full gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void send(draft);
          }}
        >
          <input
            className="min-h-14 min-w-0 flex-1 rounded-2xl bg-sunk px-4 text-xl outline-none focus:ring-2 focus:ring-accent"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={t.ui.typeHere}
            placeholder={t.ui.typeHere}
            data-testid="advisor-answer"
          />
          <Button tone="primary" type="submit" data-testid="advisor-send">
            {t.ui.send}
          </Button>
        </form>
      )}

      <nav className="flex w-full flex-col gap-2" aria-label="Backup controls">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button tone={plan?.write === "rti" ? "primary" : "secondary"} onClick={() => write("rti")} data-testid="advisor-write-rti">
            {t.ui.adviseWriteRti}
          </Button>
          <Button tone={plan?.write === "letter" ? "primary" : "secondary"} onClick={() => write("letter")} data-testid="advisor-write-letter">
            {t.ui.adviseWriteLetter}
          </Button>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              newOp();
              onReadForm(langRef.current);
            }}
            data-testid="advisor-read-form"
          >
            <Icon name="camera" /> {t.ui.readForm}
          </Button>
          <Button
            onClick={() => {
              const op = newOp();
              if (line) void say(line, op);
            }}
            data-testid="advisor-repeat"
          >
            <Icon name="repeat" /> {t.ui.repeat}
          </Button>
          <Button
            onClick={() => {
              newOp();
              onClose();
            }}
            data-testid="advisor-close"
          >
            <Icon name="close" /> {t.ui.adviseDone}
          </Button>
        </div>
      </nav>
    </section>
  );
}
