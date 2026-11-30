# Haq

Haq is a free, voice-first civic agent for India. A person taps one big voice button and talks **in Tamil, Hindi, Telugu or English**: about a street light, garbage, water, a stuck pension or scholarship, a theft or an online fraud, or a form they cannot read. Haq understands, explains, makes a plan for that person, and takes the actions with them (complaint letters, police complaints, RTI applications, verified helplines and official portals, reminders). See [docs/PRODUCT.md](docs/PRODUCT.md) for the full picture.

Haq helps people who are eligible for **scholarships, pensions and other government schemes** when their application is stuck. The person opens the app, taps one big voice button and tells the problem **in Tamil, Hindi, Telugu or English**. There is no language picker: Haq detects the language and guides them in it from then on.

Haq writes one of two things, the person's choice:

- **An RTI application** asking the office for the status of their application, the officer it is pending with, the time limit and the file notings. Haq tracks the reply deadline and drafts the first appeal if the office does not reply in time.
- **A letter to the officer** (the District Collector) asking for the pending application to be decided.

Each is written in the office's language with an English copy, and read back in the person's own language before they sign.

**Voice mode.** After the first tap, the person only talks: Haq asks each question aloud, listens by itself, and moves on. Mixed speech works ("என் pension இன்னும் வரவில்லை", "mera pension band ho gaya"). Tap choices and typing are there as backup. For judges, open http://localhost:3000/?testing=1 to see the testing aids (demo people, demo clock, typing). Haq greets the person in the language it detected ("வணக்கம்!"), and they can switch language on any turn.

**An advisor first, not a fixed form.** With a Gemini key, Haq first understands the person's own problem. It asks a few questions about their situation (which scheme exactly, e.g. the PM-KISAN payment or Kisan Vikas Patra savings; when it stopped; whether eKYC or Aadhaar linking was done), then gives a plan made for them: what the scheme gives, what to do and where, documents to keep ready, and links to the official pages its facts came from. The plan can be anything useful (eKYC at a Common Service Centre, a grievance on CPGRAMS, an RTI application, a letter to the officer); Haq offers to write the RTI application or the letter when that would help, and the person can say "yes". Scheme facts come only from `data/schemes.json` (PM-KISAN, Kisan Vikas Patra, old age / widow / disability pensions, the National Scholarship Portal, MGNREGA, Ayushman Bharat PM-JAY, NFSA ration, CPGRAMS), each read from an official government website with its source and date; any sentence with an amount, number or website that is not in those facts is removed before Haq says it. Without a Gemini key, Haq goes straight to writing the RTI application or letter.

**Read any form (camera).** Tap the camera button and photograph any paper form (a scholarship, pension or ration-card form, a bank form). Haq says what the form is for and which documents it asks for, then goes box by box: it says each box's label and what it asks for, the person says what to write (questions are answered on the way), and at the end Haq shows, and can print, what to write in every box, spelled in the form's own letters. Signature and photo boxes are left to the person. This needs a Gemini key; without one the camera says "key not set".

It is free. Everything stays on the phone (IndexedDB), except a form photo, which is sent to Gemini to be read and is not kept. It works with no keys at all. Every printout says: *"Prepared with Haq. This is a draft to check and sign, not legal advice."*

## Start it (one command)

```
docker compose up --build
```

Then open http://localhost:3000. No `.env` file and no keys are needed.

Without Docker (Node 20.9 or later):

```
npm install
npm run build
npm start
```

## 60-second judges' demo

Open http://localhost:3000/?testing=1 so the **Testing aids** box at the bottom of the first screen is open.

1. **0–10 s.** Open http://localhost:3000. The first screen is one big voice button, with "Tap the button and tell me your problem" in Tamil, Hindi, Telugu and English. There is no language picker.
2. **10–25 s.** Tap **Demo person 1** (a Tamil-speaking widow in Tamil Nadu whose pension stopped). Watch it answer each question in Tamil, one at a time. The application number is "தெரியாது" (I don't know). It confirms the details in one sentence, reads the whole application aloud in Tamil, and opens the print page: the Tamil application, the English copy ("…on or around March 2025, for widow pension") and the Tamil instruction sheet.
3. **25–30 s.** Tap **Print**, then **My cases**.
4. **30–45 s.** Tap **Demo person 2** (a Hindi-speaking worker in Chennai whose ration card is stuck). The application comes out in **Tamil and English** and is **read back in Hindi**. Then tap **Demo person 3** (a Telugu-speaking mother in Telangana whose daughter's scholarship has not come). She asks for a **letter to the officer**, not an RTI: no fee question, and the letter comes out in Telugu and English.
5. **45–60 s.** Part 2: on the print page, add a photo of the stamped copy (any image) and enter the date the office received it. Go to **My cases**. Tap **Demo: move time forward +25 days**: the case says and shows "The reply is due in 5 days" and offers **Add to calendar** (.ics). Tap **+5 days**, then **+1 day**: "The office has not replied in time. You can now appeal. Shall I write it?" Tap **Yes**. The first appeal is drafted, read back and ready to print.

To try it yourself without a microphone, tap **Try without a microphone**. The first screen then has a box to type your problem in any of the four languages (the language is detected from the script), and every question gets a text box that feeds the same pipeline as speech.

## Languages and states

- **Speaking languages (detected automatically):** Tamil, Hindi, Telugu, English.
- **How the language is detected:** with `WISPR_API_KEY` set, Wispr Flow detects which of the four was spoken, from the audio. Without it, the browser recogniser listens in the phone's own language (the first of the four in the phone's language settings, else Indian English), and Haq reads the language from the script of what was heard or typed.
- **Office languages for printed documents:** the official language of the office's state (Tamil, Kannada, Malayalam, Telugu or Hindi), plus English.
- **States:** Tamil Nadu, Karnataka, Kerala, Telangana, Andhra Pradesh, Delhi, Uttar Pradesh, Bihar.
- **Application language:** the official language of the office's state, as confirmed in `data/legal.json`, plus English.
- **Problem types:** pension (old age, widow, disability), scholarship, ration card, certificate (income, caste, residence), and any other government scheme by name.
- **What Haq writes:** an RTI application, or a letter to the District Collector asking for the application to be decided.

## Optional keys

Each layer uses the first service that has a key, and falls back to the next if one fails:

| Layer | Order (only services with a key) | Without any key |
| --- | --- | --- |
| Listening | Wispr Flow → Sarvam → Gemini (`STT_ORDER` changes it) | The browser's speech recognition |
| Speaking | ElevenLabs → Sarvam Bulbul | The device's own voices |
| Understanding an unclear answer (one field) | Anthropic → Gemini → OpenAI | Keyword rules only |
| Side questions ("what is RTI?") and reading forms with the camera | Gemini | Haq asks its question again; the camera says "key not set" |

One free Gemini key gives listening with language detection from the audio. A Sarvam key gives Indian-language listening and a natural Indian voice in one.

### All keys

Copy `.env.example` to `.env` only if you want to try a provider. **Settings → providers** (in the Testing aids box) shows each one as "connected", "key set, not yet checked", "key not set" or "using browser speech".

| Key | What it does without the key | With the key |
| --- | --- | --- |
| `WISPR_API_KEY` | Browser SpeechRecognition | Wispr Flow speech-to-text through `/api/stt` |
| `ELEVENLABS_API_KEY` | The device's own voices (none on many computers for Tamil, Telugu, Kannada, Malayalam) | A natural ElevenLabs voice for every question and read-back, in the detected language, through `/api/tts`. The device voice is used only if ElevenLabs fails. Optional: `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL` (default `eleven_v4`). |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Keyword rules only | If the rules cannot understand an answer, one field is turned into checked JSON through `/api/llm-field`. Never used for legal text. |

Without `ELEVENLABS_API_KEY`, speech uses the browser's `speechSynthesis`.

## Browser support

- **Chrome (desktop or Android)** is the target. Speech recognition needs Chrome, and it needs **localhost or HTTPS**: on a plain `http://` LAN address the microphone is blocked, and the app falls back to tap buttons and a text box.
- Spoken output depends on which voices the device has. If there is no voice for a language, the app shows the text large and says so.
- Printing uses the browser's print dialog. The Noto fonts for all five Indian scripts are bundled, so printing works offline.

## Development

```
npm install
npx playwright install chromium
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Needs checking

Every legal statement the app makes is in `data/legal.json` with its official source URL, section and date read (2026-11-30). All 19 facts were confirmed from official sources (see item 15 for which source each came from). The items below were **not** confirmed, or depend on a reading that needs checking. Where the app cannot be sure, it says "check at the office".

1. **Andhra Pradesh official language: not confirmed.** The AP Official Language Act could not be opened on an official site. AP applications are therefore written in **Hindi** + English, which Section 6(1) allows everywhere. Telugu is expected; confirm it, then set `officialLanguageConfirmed` in `data/legal.json`.
2. **Delhi official language: not confirmed** as text. India Code has only a scanned Hindi gazette. The app uses Hindi, which Section 6(1) allows anyway.
3. **District office names: not confirmed for any state.** Every application goes to "Office of the District Collector". In some states the usual name differs (for example Deputy Commissioner or District Magistrate). The app relies on the confirmed duty to transfer (Section 6(3)).
4. **Due-date counting.** The app excludes the day of receipt and counts 30 days (General Clauses Act, Section 9). Section 9 applies to periods worded "from". Section 7(1) says "within thirty days of the receipt", and no official source read applies Section 9 to it. Treat the due date as a careful estimate.
5. **Time waiting for extra fees** is not counted in the 30 days (Section 7(3)(a)). The app does not model this.
6. **Telangana and Andhra Pradesh fees are tiered:** nil for village-level offices, Rs. 5 for mandal-level, Rs. 10 for others. The app always addresses a district office, so it prints Rs. 10.
7. **Bihar charges Rs. 50 for a first appeal** (state rules, Schedule-1 item 3, marked amended). The appeal instruction sheet does not mention this fee. In Bihar, check at the office.
8. **Rules not fully read:** Karnataka's 2019 RTI amendment rules; Andhra Pradesh amendments after 2014; the Delhi RTI rules text (the Rs. 10 fee comes from the Delhi government's RTI portal guidelines).
9. **BPL proof.** The fee exemption is in the Act (Section 7(5) proviso), but what proof each state accepts was not confirmed. The Tamil Nadu rules read had no BPL clause. The app says to attach a photocopy of the BPL card; check at the office.
10. **File notings** are confirmed as disclosable only through DoPT guidance (OM 1/20/2009-IR), not the text of the Act.
11. **Payment modes** (cash, postal order, demand draft, court-fee stamp) differ by state. The instruction sheet says only to pay at the office and keep the receipt.
12. **BPL limits by state.** Karnataka's rules waive fees for BPL applicants only up to 100 pages (Rule 4(6)), and Kerala's rules are unclear on whether the application fee itself is waived. The app's line "no fee is payable" follows the Act. Check at the office in those states.
13. **Rules the app does not apply:**
    - the extra 5 days when the application is given to an Assistant PIO (Section 5(2));
    - the 48-hour limit where life or liberty is involved (Section 7(1) proviso);
    - moving a due date that falls on a holiday to the next open day (General Clauses Act, Section 10);
    - when the 30 days start for an application that has been transferred.
14. **Late appeals.** After the 30 days for appeal have passed, the app still offers the appeal. Section 19(1) allows a late appeal only if the appellate authority accepts there was sufficient cause.
15. **Sources behind the facts.** Of the 19 confirmed facts, 17 come from the RTI Act and the RTI Rules, 2012. One (file notings) comes from DoPT guidance, and one (day counting) from the General Clauses Act.
16. **Calendar file.** The .ics reminder text is in English only.
17. **Scheme facts.** `data/schemes.json` holds 25 facts read on 2026-11-30 from pmkisan.gov.in, nsiindia.gov.in, myscheme.gov.in, pib.gov.in, scholarships.gov.in and pgportal.gov.in. Two were read from a search excerpt of the PIB page rather than the full page (Ayushman Vay Vandana card and helpline 14555; NFSA entitlements) and should be checked against the full page. Amounts change: State top-ups to pensions are not listed. Schemes not in the file (State schemes, PMAY housing, Ujjwala and others) get general guidance and "ask at the office", never amounts.

## Needs native-speaker review

All non-English text was machine-written by an AI model. Nothing has been reviewed by a native speaker yet.

- `data/templates/hi.json`, `ta.json`, `te.json`, `kn.json`, `ml.json`: the application, first appeal, instruction sheets and every spoken question. Specific doubtful terms are listed in `data/templates/TRANSLATION_NOTES.md`.
- `data/lexicon.json`: keywords, month names, yes/no words, "I don't know" phrases, commands and city names, in all six languages.
- The demo answers in `src/lib/demo.ts`.

## Known limits

- **Language detection without Wispr Flow.** A browser can only recognise speech in a language chosen before it listens. Without a Wispr key, Haq listens in the phone's own language; if the phone is set to English and the person speaks Tamil, the browser may not hear it correctly. Typing always detects the language. Hindi typed in Latin letters ("mera pension") is treated as English.
- Kannada and Malayalam are not speaking languages (by request: four languages). They remain office languages for applications to offices in Karnataka and Kerala.
- Names and places are printed exactly as spoken or typed. Nothing is transliterated, so a Hindi speaker's name in a Tamil application appears in Devanagari.
- Numbers spoken as words ("four five one two") are not converted. Browser recognition usually returns digits.
- Every application goes to the District Collector's office. Haq relies on the office's legal duty to transfer it if it belongs elsewhere.
- Choosing a language by voice uses the English recogniser to catch language names.
- Wispr Flow was not tested with a real key; its docs say it is not taking new API partners. The language-model routes were tested only against mocked responses.
- Speech recognition quality for Indian languages depends on the browser and device.
- Cases live only on this device. Clearing browser data deletes them.
- **The advisor's plans.** The guard removes any sentence with a number or website not found in the official facts, but other claims are not checked word by word: in a real test Gemini told a PM-KISAN farmer about eKYC "through the mobile app using face authentication", which is not in the fact file. Office names in plans (taluk office, BDO, VAO) are general guidance. Every plan says it is information, not legal advice, and to check at the office. Google Search grounding was tried and is not available on a free Gemini key (every grounded call returned "quota exceeded"), so Haq does not search the web. The conversation is not saved if the page is reloaded.
- **Reading forms.** Gemini's explanation of a form and its spelling of names in the form's letters are machine-made and not checked by a person; the done screen tells the person to check with the office before signing. One photo is one page: a long form is read a page at a time. Handwriting and blurred or dark photos may not be read. If the person switches language while filling, the form is read again in the new language and the answers are kept when the boxes match. Tested with real Gemini on a printed sample form, not on photos of real forms.

## Next

- Reading the office's reply aloud from a photo.
- Helper mode for volunteers who file for many people.
- First-time applications (not only stuck ones).
- Civic complaints (roads, water, electricity).

## More

- [docs/PRODUCT.md](docs/PRODUCT.md): the product, the pitch, and how it is built (start here)
- [ARCHITECTURE.md](ARCHITECTURE.md): flow diagram and modules
- [DECISIONS.md](DECISIONS.md): every assumption
- [PROGRESS.md](PROGRESS.md): build log
- Licence: MIT ([LICENSE](LICENSE))
