# Progress

## Phase 0: scaffold (done)
- Hand-written Next.js 16 App Router scaffold, strict TypeScript 7, Tailwind 4, Vitest 5, Playwright.
- Every dependency version checked with `npm view` on 2026-11-30 and pinned exactly.
- Core types (`src/lib/types.ts`) and the English master template (`data/templates/en.json`).

## Phase 1: core flow, spoken problem to printed RTI (done)
- Legal research from official sources into `data/legal.json` (19 facts, all confirmed; AP and Delhi official languages and district office names not confirmed).
- Templates in six languages (machine translation, needs native review), multilingual keyword lexicon, interview engine, documents, Dexie storage, speech layer (browser + Wispr), optional one-field LLM route.
- Screens: language picker, interview with tap buttons / number pad / text box, read-back, print view, testing panel with demo people.
- Verified: `npm run typecheck` clean; `npm test` 461 passed; `npm run build` ok; `npm run test:e2e` 8 passed (both demo people, correction, commands, reload mid-interview, no-mic tap path, no-keys start).

## Phase 2: proof, deadline, appeal (done)
- After printing: photo of the stamped copy or speed-post receipt (stored in IndexedDB with the case) and the date the office received it.
- Reply-by date from confirmed facts; from day 25 the case shows and speaks "The reply is due in N days" with an .ics download; on day 30 "due today"; after that, the appeal offer.
- First appeal drafted from fixed templates, addressed to the First Appellate Authority (Section 19(1)), read back in the person's language, printed in office language + English + instructions.
- Testing panel "Demo: move time forward" (+1, +5, +25, +31 days, reset).
- Verified: typecheck clean; 468 unit tests passed; build ok; 9 e2e tests passed.

## Phase 3: verification fixes (done)
- Legal audit subagent: no fact mismatches. Reworded the reply-by sentence to "By our count" (the Section 9 counting method is not confirmed for Section 7(1)) and the transfer sentence to "another public authority" (Section 6(3)) in all six languages. Registered `ui.dueToday` and `instructions.whichCopy` as legal statements. Added the remaining caveats to README "Needs checking".
- Visual check found "Ward 37" printed as "37": ward words removed from the place fillers, with a regression test.
- Verified: typecheck clean; 471 unit tests passed; build ok; 9 e2e tests passed.

## Phase 4: calm voice-first redesign (done)
- New look: warm-neutral ground, ink text, one green accent (the received-stamp), flat white sheets, fully round buttons, line icons instead of emoji, a stamp mark in a plain top bar.
- A voice orb replaces the talk button: it breathes in green while listening and pulses in ink while speaking (reduced-motion fallback).
- Spoken notices (no voice, mic blocked) moved under the orb as small text so the question and the orb lead.
- Project moved to the Desktop; git history copied back and dependencies reinstalled.
- Verified: typecheck clean; 471 unit tests passed; build ok; 9 e2e tests passed; checked at 375 px in the browser.

## Phase 5: Wispr Flow-inspired look (done)
- Warm cream ground, serif headlines (EB Garamond, with Noto Serif for the five Indian scripts) over a Figtree sans body.
- Main action: lilac with a thin ink outline; other actions: soft khaki or white pills.
- The voice control is a dark dictation pill with a microphone and a waveform: coral bars while listening, slow white bars while speaking.
- New font packages checked with npm view and pinned at 5.3.0 (eb-garamond, figtree, noto-serif-devanagari/tamil/telugu/kannada/malayalam).
- Verified: typecheck clean; 471 unit tests passed; build ok; 9 e2e tests passed; checked at 375 px.

## Phase 6: voice-first restructure (done)
- First screen: one big voice button, no language picker. The language (Tamil, Hindi, Telugu, English) is detected from the first thing said: Wispr Flow detects it from audio when its key is set; the script of the words decides otherwise.
- New "What shall I write?" step: RTI application or letter to the officer. New letter template and instruction sheet in all six languages (translations machine-made, need review). Other government schemes by name.
- Third demo person (Telugu, scholarship, letter).
- Verified: typecheck clean; unit tests pass; build ok; end-to-end tests pass (both checked again after the layout fixes below); checked at 375 px in the browser.

## Phase 7: voice mode, mixed speech, calmer layout (done)
- Hands-free voice mode with a large circle; buttons and typing are backup. Read-back and print also answer to "yes".
- Mixed and romanized Tamil, Hindi and Telugu detected and understood.
- All screen text switches to the detected language; testing aids folded away (open with ?testing=1).
- Verified: typecheck clean; 506 unit tests passed; build ok; 18 end-to-end tests passed, including three voice-only runs with a scripted speech recogniser (a whole Tamil case from first words to print with one tap; Hinglish; silence then tap). Checked at 375 px.

## Phase 8: natural voice with ElevenLabs (done)
- `/api/tts` calls ElevenLabs (eleven_v4) when `ELEVENLABS_API_KEY` is set; every question and read-back is spoken in that voice, with the device voice only as a fallback. Clips are cached in memory.
- Settings show "ElevenLabs: key not set / key set, not yet checked / connected / last request failed".
- Verified: unit tests for the route (request format, key never leaked, errors) and the client wrapper (natural voice used, cache, fallbacks, never listens while speaking); 18 end-to-end tests pass. Not verified with a real ElevenLabs key.

## Phase 9: Gemini and Sarvam layers (done)
- Listening chain Wispr → Gemini → Sarvam, voice chain ElevenLabs → Sarvam, understanding chain Anthropic → Gemini → OpenAI; settings show the chains.
- Verified with mocked providers: request formats, language detection passed back, fallbacks, silence, all-failed error, keys never in replies. Not verified with real Gemini or Sarvam keys.

## Phase 10: hearing fix and three voice animations (done)
- Real test with generated speech: Gemini models were busy (503) or took 7-77 s, so recordings timed out. Sarvam answered in 0.7 s. Listening order is now Wispr → Sarvam → Gemini; Gemini has 8 s per model and 12 s in total; the recorder waits up to 30 s and hears quieter voices.
- Haq's /api/stt now answers real speech in 0.5 s (Sarvam).
- Voice circle: listening (coral, breathing, spreading rings, fast waveform), thinking (lilac, turning arc, rising dots), speaking (ink, slow waveform, soft rings); "Thinking…" in six languages.

## Phase 11: any language at any time (done)
- Greetings alone set the language; any later turn in another script, romanized Hindi/Tamil/Telugu, or an English question switches Haq to that language; questions at the first step go to the brain.
- Gemini lite models first; real brain test: "what is RTI" after a Tamil start answered in English in 1.6 s.
- Verified: 537 unit tests and 18 end-to-end tests pass. Not verified with a real microphone.

## Phase 12: greeting, backup buttons, camera form reader (done)
- Haq greets in the detected language; the problem-type question is spoken, not "tap a picture"; choices always visible as backup.
- Camera: Gemini reads any form photo (real test on a sample scholarship form: read in 2.2-3.3 s, 9 boxes, office-use part left out, explained in Tamil); answers, questions, skip understood in 0.7-1.3 s; a Tamil-spoken name is written "Lakshmi Ramasamy" for an English form.
- Verified: 554 unit tests and 21 end-to-end tests. Not verified: photos of real paper forms, a real microphone.

## Phase 13: the advisor (done)
- /api/advise with Gemini: asks about the person's situation, then a plan made for them with facts only from data/schemes.json (25 facts from official sites); a guard removes sentences with unverified numbers or websites.
- Real test: "my kisan vikas money is not coming" -> asked PM-KISAN or Kisan Vikas Patra -> asked about eKYC -> PM-KISAN plan with eKYC steps and pmkisan.gov.in sources; "yes please write it" -> RTI; Tamil old-age pension conversation -> Salem plan in Tamil. Replies 0.9-2.0 s.
- Google Search grounding refused on the free key (quota exceeded), so not used.
- Verified: 568 unit tests, 23 end-to-end tests. Not verified: a real microphone.

## Phase 14: one app language, clean advisor screen (done)
- English first screen (only "Tap to talk" in four languages); after detection everything, including home, case list and header, is in that language.
- Advisor shows only the newest exchange; facts from another scheme are dropped with their numbers and sources.
- Verified: 569 unit tests, 25 end-to-end tests.

## Phase 15: My cases behind a button (done)
- Home shows a "My cases" button with a due dot; the list has its own screen; the reminder is still spoken on home.
- Verified: 569 unit tests, 25 end-to-end tests.

## Phase 16: police complaints and the product document (done)
- Police complaint by voice: location permission, read-back, spoken "yes", then copied and the official page lit up (Delhi Police, cyber crime portal), 1930/112, nearest police station map, print for any station (Zero FIR).
- Real test: phone snatching in Delhi -> asked name and phone -> police plan with write_police, nearest_police, dp.online; UPI fraud (Hindi) -> 1930 first. Replies 1.6-1.8 s.
- Silent browser tests. docs/PRODUCT.md: name, pitch, non-technical and technical details.
- Verified: 590 unit tests, 29 end-to-end tests.

## Phase 17: offices near me, any question, Chennai Tamil (done)
- find_* actions: map of the nearest offices with location permission; real test: Tamil "corporation office எங்க இருக்கு?" -> find_municipal in 1.3 s.
- general replies: real test "why is the sun so hot?" in Chennai Tamil (1.5 s), "25 x 4, who wrote Thirukkural?" (1.2 s).
- All 143 Tamil screen strings rewritten in Chennai Tamil; Gemini told to speak Chennai Tamil.
- Verified: 599 unit tests, 31 end-to-end tests.
