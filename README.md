# Haq

Haq helps a person whose government application is stuck (a pension, ration card, scholarship or certificate) file a **Right to Information (RTI) application by speaking in their own language**. It writes the application in the office's language with an English copy, reads it back in the person's language before they sign, and tracks the reply deadline. If the office does not reply in time, it drafts the first appeal.

It is free. Everything stays on the phone (IndexedDB). It works with no keys at all. Every printout says: *"Prepared with Haq. This is a draft to check and sign, not legal advice."*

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

All of these controls are in the dashed **Testing aids** box at the bottom of every screen.

1. **0–10 s.** Open http://localhost:3000. The first screen shows "Which language?" in all six languages and the line "Your information stays on this phone. Haq is free." Tap **Hear the question** to hear it in each language.
2. **10–25 s.** Tap **Demo person 1** (a Tamil-speaking widow in Tamil Nadu whose pension stopped). Watch it answer each question in Tamil, one at a time. The application number is "தெரியாது" (I don't know). It confirms the details in one sentence, reads the whole application aloud in Tamil, and opens the print page: the Tamil application, the English copy ("…on or around March 2025, for widow pension") and the Tamil instruction sheet.
3. **25–30 s.** Tap **Print**, then **My cases**.
4. **30–45 s.** Tap **Demo person 2** (a Hindi-speaking worker in Chennai whose ration card is stuck). The application comes out in **Tamil and English** and is **read back in Hindi**.
5. **45–60 s.** Part 2: on the print page, add a photo of the stamped copy (any image) and enter the date the office received it. Go to **My cases**. Tap **Demo: move time forward +25 days**: the case says and shows "The reply is due in 5 days" and offers **Add to calendar** (.ics). Tap **+5 days**, then **+1 day**: "The office has not replied in time. You can now appeal. Shall I write it?" Tap **Yes**. The first appeal is drafted, read back and ready to print.

To try it yourself without a microphone, tap **Try without a microphone**. Every question then gets a text box that feeds the same pipeline as speech.

## Languages and states

- **Speaking languages:** Hindi, Tamil, Telugu, Kannada, Malayalam, English.
- **States:** Tamil Nadu, Karnataka, Kerala, Telangana, Andhra Pradesh, Delhi, Uttar Pradesh, Bihar.
- **Application language:** the official language of the office's state, as confirmed in `data/legal.json`, plus English.
- **Problem types:** pension (old age, widow, disability), ration card, scholarship, certificate (income, caste, residence).

## Optional keys

Copy `.env.example` to `.env` only if you want to try a provider. **Settings → providers** (in the Testing aids box) shows each one as "connected", "key set, not yet checked", "key not set" or "using browser speech".

| Key | What it does without the key | With the key |
| --- | --- | --- |
| `WISPR_API_KEY` | Browser SpeechRecognition | Wispr Flow speech-to-text through `/api/stt` |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Keyword rules only | If the rules cannot understand an answer, one field is turned into checked JSON through `/api/llm-field`. Never used for legal text. |

Text-to-speech is always the browser's `speechSynthesis`.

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

## Needs native-speaker review

All non-English text was machine-written by an AI model. Nothing has been reviewed by a native speaker yet.

- `data/templates/hi.json`, `ta.json`, `te.json`, `kn.json`, `ml.json`: the application, first appeal, instruction sheets and every spoken question. Specific doubtful terms are listed in `data/templates/TRANSLATION_NOTES.md`.
- `data/lexicon.json`: keywords, month names, yes/no words, "I don't know" phrases, commands and city names, in all six languages.
- The demo answers in `src/lib/demo.ts`.

## Known limits

- Names and places are printed exactly as spoken or typed. Nothing is transliterated, so a Hindi speaker's name in a Tamil application appears in Devanagari.
- Numbers spoken as words ("four five one two") are not converted. Browser recognition usually returns digits.
- Every application goes to the District Collector's office. Haq relies on the office's legal duty to transfer it if it belongs elsewhere.
- Choosing a language by voice uses the English recogniser to catch language names.
- Wispr Flow was not tested with a real key; its docs say it is not taking new API partners. The language-model routes were tested only against mocked responses.
- Speech recognition quality for Indian languages depends on the browser and device.
- Cases live only on this device. Clearing browser data deletes them.

## Next

- Reading the office's reply aloud from a photo.
- Helper mode for volunteers who file for many people.
- First-time applications (not only stuck ones).
- Civic complaints (roads, water, electricity).

## More

- [ARCHITECTURE.md](ARCHITECTURE.md): flow diagram and modules
- [DECISIONS.md](DECISIONS.md): every assumption
- [PROGRESS.md](PROGRESS.md): build log
- Licence: MIT ([LICENSE](LICENSE))
