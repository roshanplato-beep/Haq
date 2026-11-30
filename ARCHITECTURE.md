# Architecture

One Next.js 16 app (App Router, strict TypeScript 7, Tailwind 4). Almost everything runs in the browser. The server only proxies optional provider calls, so no key ever reaches the browser.

```mermaid
flowchart TD
  A["First screen: one big voice button<br/>no language picker"] -->|"first words: the problem"| DL["Detect language<br/>Wispr detected_language or script<br/>src/lib/detectLang.ts"]
  DL -->|Tamil, Hindi, Telugu or English| B["Interview engine<br/>src/lib/interview/engine.ts"]
  M[Microphone] -->|"listen(audio, language)"| S{"Speech provider<br/>src/config/providers.ts"}
  S -->|WISPR_API_KEY set| W["/api/stt → Wispr Flow"]
  S -->|no key| BR[Browser SpeechRecognition]
  W --> T[Text]
  BR --> T
  K["Typed text box (testing aid)<br/>Demo person buttons"] --> T
  TAP["Tap buttons / number pad"] --> B
  T --> B
  B -->|"keyword rules<br/>src/lib/parse.ts + data/lexicon.json"| B
  B -.->|"rules failed and a model key is set"| L["/api/llm-field: one field,<br/>zod-checked JSON"]
  L -.-> B
  B -->|each question| SP["speak(text, language)<br/>browser speechSynthesis"]
  B -->|all details known| C["Confirm sentence: yes / no → fix one detail"]
  C -->|yes| D["Fixed templates<br/>data/templates/*.json<br/>RTI application or letter to the officer"]
  LG["data/legal.json<br/>official sources only"] --> D
  D --> R["Read whole application aloud<br/>in the person's language"]
  R --> P["Print: office-language application,<br/>English copy, instruction sheet"]
  B <-->|every step| DB[("IndexedDB via Dexie<br/>on the device")]
  P --> DB
  DB --> P2["Part 2: proof photo, received date,<br/>day-25 reminder, .ics, first appeal"]
  CLK["Demo clock offset"] --> P2
```

## Modules

| Path | Job |
| --- | --- |
| `src/lib/types.ts` | Languages, states, schemes, case details |
| `src/lib/parse.ts`, `data/lexicon.json` | Keyword rules in six languages: problem type, state, month/year, yes/no, "I don't know", commands, which field to fix |
| `src/lib/interview/engine.ts` | Pure state machine: asks only missing details, one at a time; commands at every step |
| `src/lib/templates.ts`, `data/templates/*.json` | One fixed template file per language with named placeholders |
| `src/lib/fill.ts` | Fills placeholders; a missing value throws instead of printing a blank |
| `src/lib/legal.ts`, `src/lib/legalRefs.ts`, `data/legal.json` | Legal facts with source URL, section and date read; which sentence relies on which fact |
| `src/lib/documents.ts` | Builds the application, instruction sheet, confirm sentence and first appeal. A legal sentence whose fact is unconfirmed is left out |
| `src/lib/deadline.ts`, `src/lib/clock.ts` | Date-only arithmetic in UTC, reminder and appeal triggers, `.ics`, demo clock |
| `src/lib/db.ts` | Dexie database: cases and settings, on the device only |
| `src/config/providers.ts`, `src/lib/speech/*`, `app/api/*` | The speech interface `listen(audio, language)` / `speak(text, language)`, provider choice, server routes |
| `src/lib/advice.ts`, `src/lib/adviceClient.ts`, `src/lib/schemes.ts`, `data/schemes.json`, `app/api/advise/route.ts` | The advisor: Gemini asks about the person's situation and gives a plan made for them; scheme facts only from `data/schemes.json` (official sources); a guard removes sentences with numbers or websites no cited fact gave; `interviewFromAdvice` starts the RTI or letter past what was understood |
| `src/lib/form.ts`, `src/lib/formClient.ts`, `app/api/form/route.ts` | The camera form reader: Gemini reads a photo of any form into boxes (label, explanation in the person's language, kind); the person fills it box by box by speaking; each value is the person's own answer, spelled in the form's letters |
| `src/components/*` | Screens (`FormHelper.tsx` is the camera form reader) |

## Rules the code enforces

- A language model never writes legal text. It can only return one schema-checked value for one field, and the engine checks it again as if it were a tap.
- Every template has the same keys and placeholders in every language (unit test).
- Every sentence that states law is registered in `legalRefs.ts`, and every fact behind it has an official source URL in `data/legal.json` (unit test).
- The app never listens while it is speaking.
