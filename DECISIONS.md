# Decisions and assumptions

Every choice made without asking, so a reviewer can disagree with a specific line.

## Stack and tooling
1. **Node 26 LTS in Docker.** On 2026-11-30 nodejs.org's release index listed v26.13.1 "Lithium" as the newest LTS, so the image is `node:26-alpine`. Local development was done on Node 24, which Next.js 16 also supports (`engines: >=20.9.0`).
2. **Exact versions.** Every dependency version came from `npm view` on 2026-11-30 and is pinned exactly: next 16.4.6, react 19.3.1, dexie 4.4.7, zod 4.6.7, TypeScript 7.0.2, Tailwind 4.3.5, Vitest 5.1.2, Playwright 1.65.1, fake-indexeddb 6.2.8, @fontsource Noto 5.3.0.
3. **TypeScript 7.** It is the `latest` tag and `next build` type-checks cleanly with it, so it was kept.
4. **No create-next-app.** The scaffold (package.json, tsconfig, next.config, postcss) was written by hand.
5. **Fonts from `@fontsource` npm packages** (Noto Sans plus Devanagari, Tamil, Telugu, Kannada and Malayalam, weights 400 and 700). They are bundled into the build, so printing works offline.
6. **No SDKs for providers.** The server routes use `fetch`, so there are fewer dependencies and nothing loads at build time.
7. **Vitest runs in the Node environment.** IndexedDB tests use `fake-indexeddb`. Browser behaviour is covered by Playwright.
8. **E2E tests run against the production build** (`next start`) on port 3100, with every key forced empty, at 360 × 780 px in Chromium.

## Product and flow
9. **The language screen is outside the interview engine.** "Start again" returns there.
10. **Saying the language.** The first screen listens with the `en-IN` recogniser and matches language names in English or their own script. Tapping always works.
11. **The story fills in what it can.** Problem type and state (including major cities such as Chennai → Tamil Nadu) are taken from the story. Month, number and names are always asked, because a story such as "for six months" is not an application date.
12. **One question per detail, in a fixed order:** problem type (pictures if unsure) → pension or certificate subtype → state → district → month and year → application number → name → father or husband → their name → village or ward → BPL card → confirm sentence.
13. **Father's or husband's name.** The person chooses which one. The documents write "father's name X" or "husband's name X" rather than S/o, D/o or W/o, because the app does not ask gender.
14. **Correction.** On "no" the app asks which detail is wrong (spoken, or tapped from a list). It clears only that detail, asks it again, and returns to the confirm sentence. Saying "the name is wrong" straight away also works.
15. **Commands work at every step** except inside the free story, where a word like "again" is part of the story. Spoken commands count only when the utterance is short (at most 4 words). The buttons always work.
16. **"Slower"** multiplies the speech rate by 0.75 each time, down to 0.5.
17. **Read-back** reads the application in the person's own language, paragraph by paragraph, and highlights the paragraph being read. Lines of underscores are skipped when speaking.
18. **What is printed:** (1) the application in the office language, (2) an English copy, (3) the instruction sheet in the person's language. Each page carries the disclaimer in English, and also in its own language when that is not English. The instruction sheet says to hand in the office-language copy and keep the English one.
19. **Names and places are printed exactly as spoken or typed,** in whatever script they came in. No transliteration is done. A Hindi speaker's name in a Tamil application therefore appears in Devanagari. This is listed as a known limit.
20. **Office.** Every application is addressed to "The Public Information Officer, Office of the District Collector, [district], [state]". No mapping from problem type to a specific office was confirmed from an official source, so the app relies on the confirmed transfer rule (Section 6(3)), which the instruction sheet also explains.
21. **Office language.** This is the state's official language as recorded in `data/legal.json`, but only when confirmed from an official source. Otherwise the app uses Hindi, which Section 6(1) allows everywhere, provided that fact is confirmed; failing that, English.
22. **A legal sentence is printed only if every fact behind it is confirmed** (`src/lib/legalRefs.ts`). A state fee that is not confirmed prints as "check at the office".
23. **BPL.** If the person has a BPL card, the application says a copy is attached and that no fee is payable (Section 7(5) proviso), and the instruction sheet says to attach a photocopy.
24. **Saving.** The case is saved to IndexedDB after every answer, so a reload resumes at the same question. A case abandoned before any story is told is deleted.
25. **Demo people** feed their typed answers, one per question, into the same pipeline that speech uses. They do this after a short pause, without waiting for speech to finish. When there is a voice, read-back still plays in full before the print page opens.
26. **Mic blocked or unsupported.** The app shows the message and a text box. Every fixed-answer question always has big tap buttons, and the application number has a number pad.
27. **Voice wait.** Speech waits up to 1.5 s for Chrome's voices the first time only, so a device with no voices does not stall on every line.

## Speech and providers
28. **Wispr Flow** is used only when `WISPR_API_KEY` is set, via `POST https://platform-api.wisprflow.ai/api/v1/dash/api` with a bearer key and base64 16 kHz WAV, as read from api-docs.wisprflow.ai on 2026-11-30. The docs site said Wispr is not taking new API partners, so it may not be possible to get a key.
29. **"Connected"** is shown only after a real request to that provider has succeeded in the running server. Until then the status reads "key set, not yet checked". With no key it reads "key not set", and browser speech reads "using browser speech".
30. **Language model.** Anthropic (`claude-haiku-5-5`) is preferred when both keys are set; OpenAI defaults to `gpt-6-luna`. Either can be overridden with `ANTHROPIC_MODEL` / `OPENAI_MODEL`. It is used only for category, state, month/year, father-or-husband and yes/no. Free-text fields stay with the rules.

## Translations
31. All non-English text (templates and lexicon) was machine-written by an AI model and needs native-speaker review. See README, "Needs native-speaker review".

## Voice-first restructure (requested 2026-11-30)
32. **No language picker.** The first screen is one big voice button. The first thing the person says is both their problem (the story) and how Haq learns their language.
33. **Four speaking languages: Tamil, Hindi, Telugu, English.** The request named Tamil, English, Hindi "and another one". Telugu was chosen because it covers two of the eight states (Telangana, Andhra Pradesh). Changing it is one line: `SPEAKING_LANGS` in `src/lib/types.ts`.
34. **Detection.** With Wispr Flow, `/api/stt` sends `language: ["ta","hi","te","en"]`; Wispr's docs say a list restricts detection to those languages, and its reply carries `detected_language`. In every case Haq also reads the script of the words (Tamil, Devanagari, Telugu or Latin letters), and the script wins over a reported language. Text in a language Haq does not speak (Kannada, Malayalam) is politely refused in all four languages.
35. **"What shall I write?"** is asked right after the problem type: an RTI application (information) or a letter to the officer (solve it). It is a separate choice because the two documents have different uses and different next steps.
36. **The letter** goes to "The District Collector" of the district, asks for the pending application to be decided and for the decision in writing, and asks which document is missing, if any. It deliberately makes **no legal claims** (no sections, no time limits), so it needs no entry in `data/legal.json`; a unit test checks it has no section numbers or the number 30. The fee and BPL question is skipped for letters, and Part 2 reminders and the appeal apply only to RTI applications.
37. **Other government schemes.** If the story mentions a scheme ("yojana", "திட்டம்", "పథకం") but none of the listed ones, Haq asks the scheme's name and writes it as said.
38. **"I will talk with you in Tamil."** is shown and spoken once, before the first question, so the person knows the language was understood.
39. **A third demo person** (Telugu-speaking mother in Telangana, scholarship, letter) shows the fourth language and the letter.

## Voice mode and mixed speech (requested 2026-11-30)
40. **Voice mode.** After every question Haq listens by itself; the person only talks. If nothing is heard it listens once more, then waits for a tap on the big circle. Tapping the circle while Haq speaks interrupts it and listens. A result that arrives after the question has changed is ignored, so a late answer can never fill the wrong field.
41. **Buttons are backup.** Tap choices, the number pad and typing sit behind small round icons at the bottom, and open by themselves when the microphone is blocked or unavailable, when typing is chosen, and for the demo people.
42. **The read-back and print screens are voice-driven too:** after reading the document Haq listens for "yes" to go on, and on the print screen "yes" opens the print dialog.
43. **The whole screen follows the detected language:** header, labels, document titles and the page's `lang` attribute. The testing aids are folded away and hidden during an interview; `?testing=1` opens them (judges' link and tests).
44. **Mixed speech.** A few letters of an Indian script decide the language even with English words mixed in ("என் pension இன்னும் வரவில்லை"). Hindi, Tamil and Telugu written in English letters are recognised from common everyday words (two or more decide), and about 190 romanized words were added to the lexicon so answers like "haan", "pata nahi", "theriyala", "appa" work at every question. Machine-assisted; needs native review.

## Natural voice (requested 2026-11-30)
45. **ElevenLabs speaks when `ELEVENLABS_API_KEY` is set.** Wispr Flow only listens, so a separate service is needed for a natural voice. ElevenLabs' `eleven_v4` lists Tamil, Hindi, Telugu, Kannada, Malayalam and English (docs read 2026-11-30). The request follows the API reference exactly: `POST /v1/text-to-speech/{voice_id}/stream?output_format=mp3_44100_128`, header `xi-api-key`, body `{ text, model_id, language_code }`.
46. **All speech goes through it when the key is set,** not only the languages the device lacks, because the person asked not to hear the computer's voice. The computer's voice remains a fallback for any line ElevenLabs cannot give (network, quota, error), so Haq never goes silent.
47. **Default voice** is the voice id used in ElevenLabs' own API examples; choose a voice suited to Indian languages from the ElevenLabs library and set `ELEVENLABS_VOICE_ID`.
48. **Cost control:** the last 40 clips are kept in memory, so "repeat" and a re-asked question do not call ElevenLabs again. Only Haq's own fixed text is sent, never the person's recording.

## Gemini and Sarvam layers (requested 2026-11-30)
49. **Three layers, each a chain of services with keys.** Listening: Wispr Flow → Gemini → Sarvam (STT_ORDER). Speaking: ElevenLabs → Sarvam Bulbul. Understanding one unclear field: Anthropic → Gemini → OpenAI. A failing service hands over to the next; with no key in a layer, the browser (or the keyword rules) is used. Settings show each chain.
50. **Request formats from the official docs (read 2026-11-30):** Sarvam speech-to-text `POST https://api.sarvam.ai/speech-to-text` (multipart, header `api-subscription-key`, `model=saaras:v4`, `language_code=unknown` to detect); Sarvam text-to-speech `POST https://api.sarvam.ai/text-to-speech` (`bulbul:v3`, BCP-47 `language_code`, base64 `audios`); Gemini `POST /v1beta/models/{model}:generateContent` (header `x-goog-api-key`, inline base64 audio, JSON response schema), model `gemini-4-hydrogen` as named in Google's audio docs.
51. **Sarvam voices** are the ones Sarvam recommends per language (Tamil ishita, Hindi priya, Telugu priya, Kannada ishita, Malayalam pooja, English ishita).
52. **Gemini transcribes without translating,** in each language's own script, and reports the language; Haq still checks the script itself (decision 34).

## Brain and barge-in (requested 2026-11-30)
53. **Gemini is the brain** (`/api/converse`). When the person's words sound like a question, or the rules cannot read an answer, Gemini decides: a side question gets a short spoken answer in the person's language and Haq then asks its question again; a loose answer is rewritten plainly and checked again by the rules. It may state law only from the confirmed facts in data/legal.json and must otherwise say "check at the office"; it never writes or changes the documents (decision 1 of the brief stands).
54. **Barge-in.** While Haq speaks in voice mode, a microphone level monitor (echo cancellation on, the first 0.5 s of playback sets the level of the room plus Haq's own voice, then 0.3 s of clear voice) stops Haq and listens. Speakers that are loud and close to the microphone can still trigger it; headphones avoid this.
55. **Gemini model order** is gemini-3.5-flash-lite, then gemini-flash-lite-latest, then gemini-3.1-flash-lite: in a real timing race the lite models answered in under a second while the larger ones took several seconds or were busy. Brain replies took 0.8–1.9 s.

## Any language at any time (requested 2026-11-30)
56. **A greeting alone sets the language and starts nothing.** "Vanakkam", "namaste", "namaskaram" or "hello" (with "sir", "ji", "madam", "amma" or "anna") on the first screen starts the case in that language and Haq asks what happened; the greeting is not taken as the story.
57. **The language can change on any turn.** An Indian script or romanized Hindi, Tamil or Telugu in what the person says switches Haq to that language at once. English letters alone switch to English only for a question or a sentence of seven or more words, because names, places and scheme names are often said in English inside another language.
58. **Questions at the first question go to the brain.** If the person asks something ("what is RTI?") instead of telling their story, Gemini answers in the language they asked in and Haq then asks for the story again; without a Gemini key Haq simply asks again.

## Greeting, backup buttons and the camera (requested 2026-11-30)
59. **Haq greets in the detected language** ("வணக்கம்! I will talk with you in Tamil.") before its first question, and the question about the kind of problem is now asked by voice ("a pension, a scholarship, a ration card…?") instead of "tap a picture".
60. **Backup buttons are always on screen** under the question while Haq listens; the grid button that hid them is gone. Speaking stays the main way.
61. **The camera reads any form with Gemini** (`/api/form`). Gemini returns the title, a short summary and each box (label as printed, a one-line explanation in the person's language, and its kind); boxes marked for office use are left out. It may explain only what the form itself says and use only the confirmed legal facts; it never invents rules, fees or deadlines.
62. **Haq never decides what to write in a form.** Each value is the person's own answer; Gemini only tidies it (names spelled in the letters the form is printed in, dates as DD/MM/YYYY, a tick box's printed option). Signature and photo boxes are explained and left to the person. The done screen lists every box, can be printed with the standard disclaimer, and says to check with the office before signing.
63. **The photo goes to Gemini only after the person sees the privacy line** on the camera screen ("The photo is sent to Google Gemini to read it. Haq does not keep it."). It is shrunk to 1600 px JPEG on the phone first and is not stored on the server or in the case database.
64. **Form language** is the last case's language, else the phone's language; any spoken answer in another language switches it and the form is read again in that language, keeping answers when the boxes match.

## The advisor: understand the problem, then a plan for this person (requested 2026-11-30)
65. **With a Gemini key, the first thing Haq does is understand, not write.** The story goes to the advisor (`/api/advise`), which asks at most four questions about the person's own situation and then gives a plan: what the scheme gives, steps for this person, documents, and the official sources of its facts. Writing an RTI application or a letter is offered when it would help; it is one possible step among others (eKYC, status check, CPGRAMS grievance, visiting an office). Without a key, and for the demo people, Haq goes straight to writing as before, so the app still works with no keys.
66. **Scheme facts come only from official websites** (`data/schemes.json`, 25 facts on 8 schemes and services, each with source URL, date read and the quote). A test checks every number in a fact is in its quote and every source is a .gov.in or .nic.in page.
67. **A guard enforces "never invent".** Every sentence the advisor would say or show is checked: any number (in any of the six scripts) or website that is not in a cited fact, an RTI fact, or the person's own words is removed. Numbers up to 10 are allowed for counting. A plan with no checked steps left is not shown; Haq says it could not think it through and listens again.
68. **Google Search grounding is not used.** It was tried with the project's free Gemini key and every grounded request was refused with "quota exceeded", while plain requests worked; a curated, checked fact file is also closer to the brief's rule that legal and scheme facts come from official sources.
69. **"Kisan Vikas" is ambiguous on purpose in the facts:** PM-KISAN (₹6,000 a year payment) and Kisan Vikas Patra (a post office savings certificate) are both listed, so the advisor asks which one the person means.
70. **From advice to writing,** the conversation's words become the story and the understood problem type, scheme name and purpose fill those questions, so the interview starts at the person's details. The advisor stays open under the camera so the conversation is not lost; it is not saved across a reload.

## One language for the whole app (requested 2026-11-30)
71. **English until the language is detected.** The first screen, the camera button, "My cases" and the header are in English, and only "Tap to talk" is shown in Tamil, Hindi, Telugu and English. Once Haq detects the person's language (first words, a greeting, or a switch later in the conversation), every screen follows it, including the home screen and the case list when they come back to it. It is not saved: after closing and reopening the app it starts in English again, except when an unfinished case is resumed (then its language). The appeal read-back stays in the language the person used for that case.
72. **Only the newest exchange is on screen in the advisor.** When the person says something new, Haq's previous reply and plan leave the screen; the last plan is kept in memory so "write it" still works.
73. **A cited fact must be about the scheme being discussed.** A reply's facts count (for its numbers and its sources) only when the reply names that fact's scheme; a Sukanya Samriddhi plan can no longer show Kisan Vikas Patra as its source or borrow its minimum deposit.

## "My cases" behind a button (requested 2026-11-30)
74. **The home screen no longer shows the case list.** A "My cases (n)" button appears when there are saved cases, with a coral dot when a reply is due soon, due today or late; the list (proof photo, reply-by date, calendar file, appeal) opens on its own screen with a Back button. The most urgent reminder is still spoken on the home screen, and after saving the date the office received the application the list opens by itself to show the reply-by date. Nothing was deleted.

## All-in-one civic agent (requested 2026-11-30)
75. **Civic problems join schemes.** The advisor now handles street lights, garbage, water, drains, roads, power cuts and danger (keep away, call 112 first), explains who is usually responsible, and plans actions.
76. **Haq takes actions; the person confirms external ones.** Its own actions run on a tap or a spoken "yes": write a civic complaint (fixed template in six languages, filled only with the person's words, plus photo and GPS), write an RTI or letter, read a form, add a 7-day follow-up reminder. Calls and official pages come only from verified entries in data/schemes.json (Chennai 1913 and online form, Bengaluru 1533, Delhi 155305, Mumbai 1916, Hyderabad GHMC, electricity 1912, emergency 112, CPGRAMS and others) and only for the person's own city; Haq lights the button up and the person's tap places the call or opens the page. Sharing uses the phone's share sheet (WhatsApp, SMS, email).

## Police complaints by voice (requested 2026-11-30)
77. **A police complaint is told by voice and confirmed by voice.** The advisor gathers what happened, where, when, anything about the person involved, the name and phone; the letter is a fixed template in six languages with "what happened" quoted in the person's own words. Haq asks for the phone's location (the phone shows its own permission question; if refused, the place they said is used), reads the complaint back, and sends it on a spoken "yes" or a tap.
78. **"Goes directly to the police" is done the only honest way available.** No police department offers apps a way to file on someone's behalf, so on "yes" Haq copies the complaint and lights up the official page where there is a verified one (Delhi Police online complaints and lost reports, the National Cyber Crime Reporting Portal), plus 1930 for online fraud and 112 for danger; anywhere else it is printed or shared for any police station, which must accept it under Zero FIR (PIB). The screen says plainly that Haq cannot file it by itself.
79. **"Nearest police station" opens a map search** (Google Maps) around the allowed location, only when the person taps it. Tamil Nadu's police portal could not be verified (certificate error) and is not offered.
80. **A plain "yes" right after Haq's offer does the offered action at once**, without another model call (faster, and the model sometimes repeated the plan instead).
81. **Browser tests are silent.** Speech synthesis is replaced in tests by a silent stand-in that still fires start and end, and the test browser is muted; the app itself still speaks.

## Offices near me, any question, Chennai Tamil (requested 2026-11-30)
82. **"Where is the municipal office near me?"** opens a map search of that kind of office (municipal/corporation office, police station, post office, Common Service Centre, electricity office, ration shop, taluk office, government hospital) around the person's location, asked with the phone's own permission question. Haq never states an office address itself: there is no official India-wide list to check one against, and a free OpenStreetMap lookup was tried and did not answer reliably. The map shows addresses and directions; the person's tap opens it.
83. **Gemini is the brain for any question.** A new `general` reply answers anything (general knowledge, maths, health basics, farming, studies). Ordinary numbers are kept; a sentence that gives a phone or helpline number or a website that no verified fact gave is removed, so an invented helpline can never reach the person. Gemini says so when asked about live news, weather or prices.
84. **Tamil is everyday Chennai Tamil** with the English words people use (form, office, apply, complaint, status), on every screen and in what Gemini says. Letters that go to an office (RTI, appeal, letter to the Collector, civic and police complaints) stay in formal Tamil, as offices expect.
