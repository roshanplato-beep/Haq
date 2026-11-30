# Haq — speak your problem, Haq does the rest

**Haq** (हक़, "what is rightfully yours") is a free, voice-first civic agent for India. A person taps one button and talks, in Tamil, Hindi, Telugu or English (or a mix). Haq understands the problem, explains it, makes a plan for *that* person, and then does the work with them: it writes the complaint, the RTI application or the police complaint, adds the photo and the location, lights up the right official helpline or portal, reads any paper form aloud, and reminds them to follow up.

---

## 1. The pitch

### The problem
Every Indian is entitled to working street lights, clean streets, water, a pension that arrives, a scholarship that is paid, a police station that registers a complaint. Getting any of it means knowing **which office**, **which form**, **which number**, **in which language**, and **writing it down** the way an office expects. Hundreds of millions of people cannot do that easily: they read little, they speak a language the form is not printed in, or they simply do not know where to start. So the street light stays dark, the pension stays stuck, and the theft is never reported.

### The solution
One voice button. No menus, no language picker, no forms.

> *"The street light in front of the Murugan temple in K K Nagar has not worked for two weeks."*
>
> Haq: *"Since when, and what is your name?"* … *"In Chennai the Corporation is responsible; you can call 1913. Shall I write the complaint letter for you?"* … *"Yes."*
>
> A complaint letter appears in Tamil with an English copy for the office, with the photo and the GPS location. One tap shares it on WhatsApp, one tap calls 1913, one tap sets a reminder to check in a week.

The same voice handles a stuck widow pension (an RTI application or a letter to the Collector), "my kisan money is not coming" (it asks *PM-KISAN payment or Kisan Vikas Patra savings?*, then explains eKYC), a snatched phone (a police complaint with the location, read back and confirmed by voice), a UPI fraud ("call 1930 now"), and any paper form ("take a photo, I will read it to you box by box").

### Why it is different
| | Typical chatbot | Haq |
| --- | --- | --- |
| Input | Typing, English, menus | Voice, four languages, mixed speech, any time |
| Output | Advice text | **Actions**: letters, calls, portals, reminders, forms filled |
| Facts | Whatever the model says | Only **verified official facts** (each with its government source and date read); a guard removes any sentence with a number or website that is not in them |
| Documents | Model-written | **Fixed templates**; the person's own words fill the blanks; a model never writes legal text |
| Data | Cloud account | Stays on the phone; no login |
| Cost | Subscription | Free; runs with **no keys at all** (browser voice) and gets better with keys |

### Who it is for
People who are owed something by the state and cannot easily claim it: elderly and widowed pensioners, students waiting for scholarships, farmers, daily-wage workers, families in a street with no light or water, victims of theft or online fraud, anyone holding a form they cannot read.

### Impact we can measure
Complaints and applications **written**, **sent** (shared, called, submitted on the official page), and **followed up**; replies received within the legal time limit; appeals filed when they were not. All counted on the device, without collecting anyone's data.

### Why now
Indian-language speech recognition and voices (Sarvam), low-cost multilingual models (Gemini), and a government that now accepts complaints online (CPGRAMS, e-FIR, Zero FIR, city complaint portals) make a voice agent that *acts* possible for the first time, on a cheap phone.

### Business model (free for people, always)
- Government and city partnerships: a city adds its complaint API, and Haq files directly (today it opens the official page with the complaint copied).
- CSR and NGO deployments: Common Service Centres, legal aid clinics, self-help groups, NGOs running help desks with Haq on a tablet.
- Open source core; paid hosting and analytics for partners.

### Roadmap
1. Direct filing through official APIs where they exist (city complaint systems, CPGRAMS, state police e-FIR).
2. More cities and states in the verified-channel file; Kannada, Malayalam, Bengali and Marathi as speaking languages.
3. Track complaints on the device: complaint number, status checks, automatic escalation (local body → CPGRAMS → RTI → appeal).
4. Offline voice on the phone; SMS and IVR versions for feature phones.
5. Native-speaker review of every template, and a review board for the fact file.

---

## 2. What Haq does (non-technical)

### One voice, every public service
- **Talk, don't type.** Tap the circle and speak. Haq listens, thinks (the circle changes), and answers aloud. Interrupt it any time by speaking. Buttons are always there as a backup.
- **Any language, any time.** The first screen is in English, with "Tap to talk" in all four languages. Haq detects the language from the first words ("Vanakkam" is enough), greets you in it, and the whole app switches. Switch mid-conversation and Haq follows. Haq talks the way people talk: Tamil is everyday Chennai Tamil with the English words people use ("form", "apply", "complaint"), while letters to offices stay formal.
- **Understands first, then plans.** Haq asks a few short questions about *your* situation (which scheme, which city, since when), explains who is responsible, and gives a step-by-step plan with documents to keep ready and links to the official pages its facts came from.

### Actions it takes
| Situation | What Haq does |
| --- | --- |
| Street light, garbage, water, drain, road, power | Writes a complaint letter to the local body (your language + English), adds a photo and GPS location, shares it (WhatsApp, SMS, email), calls the verified city helpline (Chennai 1913, Bengaluru 1533, Delhi 155305, Mumbai 1916, Hyderabad GHMC), electricity 1912, reminds you in 7 days |
| Danger (fallen live wire, fire, accident) | Tells you to keep away and call **112** first |
| Theft, lost phone, harassment, threat, missing person | Writes a **police complaint** by voice, asks for your location, reads it back, sends it on your "yes": copies it and opens the official police page (Delhi Police), or prints it for any police station (Zero FIR); nearest police station on a map |
| Online fraud | "Call **1930** now", the National Cyber Crime Reporting Portal, then the police complaint |
| Stuck pension, scholarship, ration card, certificate | RTI application or a letter to the District Collector, in the office's language with an English copy; tracks the 30-day reply date and drafts the first appeal if no reply comes |
| A scheme you don't understand (PM-KISAN, KVP, NSAP pensions, NSP, MGNREGA, PM-JAY, NFSA) | Explains it from official facts, for your situation |
| Any paper form | Reads a photo of it, explains every box in your language, fills it box by box by voice, prints what to write |
| "Where is the corporation office near me?" | Asks for your location and opens a map of the nearest municipal office, police station, post office, Common Service Centre, electricity office, ration shop, taluk office or government hospital around you, with addresses and directions (Haq never states an address itself) |
| Any other question (science, maths, history, farming, health basics, studies) | Answers it directly in your language, like a knowledgeable friend; says plainly that it cannot see today's news, weather or prices; never gives a phone number or website it has not verified |

### Trust and safety
- **No invented facts.** Amounts, helplines, websites, deadlines and rules come only from a file of official facts (pib.gov.in, myscheme.gov.in, pmkisan.gov.in, chennaicorporation.gov.in, mcdonline.nic.in, …), each with its source link and the date it was read. Every reply is checked: a sentence with a number or website not in those facts is removed before Haq says it.
- **No model-written legal text.** Every letter, complaint and application is a fixed template; the blanks are filled with the person's own words.
- **Haq never acts behind your back.** Calls and official pages open only from your tap; the police complaint is sent only after you hear it read back and say yes. Haq says plainly what it cannot do (for example, file with the police by itself).
- **Every printout** says: "Prepared with Haq. This is a draft to check and sign, not legal advice."
- **Privacy.** Cases are stored only on the phone. No login, no account. Speech goes to the speech service only while listening; a form photo goes to Gemini only to read it, and is not kept.

---

## 3. How it is built (technical)

### Architecture
```
Phone browser (Next.js app, React 19)                         Server (Next.js route handlers, Node 26, Docker)
┌───────────────────────────────────────────┐                 ┌──────────────────────────────────────────────┐
│ Voice loop: listen → think → speak         │   /api/stt  ──▶ │ Speech-to-text chain: Wispr → Sarvam → Gemini │
│  (barge-in monitor, silence detection)     │   /api/tts  ──▶ │ Voice chain: ElevenLabs → Sarvam Bulbul       │
│ Language detection (script, romanized,     │                 │                                              │
│  greetings, switches mid-conversation)     │ /api/advise ──▶ │ Advisor (Gemini): ask / plan / act / answer   │
│ Advisor: plan, actions, complaint, police  │                 │   facts: data/schemes.json + data/legal.json  │
│ Interview engine (pure state machine)      │                 │   guard: verifyReply (numbers, sites, actions)│
│ Fixed templates → documents (6 languages)  │ /api/form   ──▶ │ Form reader (Gemini vision)                   │
│ Dexie / IndexedDB: cases on the phone      │ /api/converse ▶ │ Side questions during the interview           │
│ Geolocation, camera, share sheet, tel:     │                 │ /api/providers: which keys are set            │
└───────────────────────────────────────────┘                 └──────────────────────────────────────────────┘
```

### Stack
Next.js 16.4.6 (App Router, standalone output), React 19.3.1, TypeScript 7 strict (no `any`), Tailwind CSS 4, zod 4 (every model reply and request validated), Dexie 4 (IndexedDB), Vitest 5, Playwright 1.65 (360 px phone viewport), Docker (`docker compose up --build` from a clean clone serves http://localhost:3000). Fonts: Noto Sans/Serif for Tamil, Devanagari, Telugu, Kannada, Malayalam; Figtree; EB Garamond.

### AI layers (each optional; the app works with none)
| Layer | Providers, in order | Without keys |
| --- | --- | --- |
| Listening | Wispr Flow → Sarvam (saaras) → Gemini | Browser speech recognition |
| Speaking | ElevenLabs → Sarvam Bulbul | Device voices |
| Brain (advisor, side questions, forms) | Gemini (lite models first: gemini-3.5-flash-lite → gemini-flash-lite-latest → gemini-3.1-flash-lite; per-model timeout, total budget, busy/429 → next) | Keyword rules; straight to RTI/letter |
| One-field understanding | Anthropic → Gemini → OpenAI | Keyword rules |

Measured with real keys: advisor replies 0.9–2.0 s; Sarvam speech-to-text about 0.5 s; form reading 2–3 s per page.

### The advisor protocol
The model replies with exactly one JSON object, validated with zod:
`ask` (one question) · `plan` (say, steps, documents, fact ids, actions, complaint, police) · `answer` · `act` (do one action, including the office finders) · `write` (RTI/letter) · `general` (any other question) · `end`.
`verifyReply` then: keeps only facts relevant to what is discussed; removes any sentence whose numbers or websites are not in the cited facts, the RTI facts, the person's words or what Haq already said; resolves action ids to verified calls/pages only for the person's own city; strips step numbering; in a general answer, removes any sentence with an unverified website or a phone number next to a contact word. Unclear replies are never spoken. A plain "yes" right after an offer does the offered action without another model call.

### Data
- `data/schemes.json`: 19 entries, 40 facts, 19 verified actions (calls and official pages), each fact with `sourceUrl`, `dateRead`, `quote`. Tests check every number in a fact appears in its quote and every source is .gov.in / .nic.in.
- `data/legal.json`: 19 RTI facts (time limits, fees, appeal) with law, section, source, date read; legal sentences in documents are gated on them.
- `data/templates/{en,ta,hi,te,kn,ml}.json`: every screen string and document template (RTI, appeal, letter, civic complaint, police complaint).
- `data/lexicon.json`: keyword rules in six languages, including romanized Hindi/Tamil/Telugu.

### Quality
- 599 unit tests (Vitest) and 31 end-to-end tests (Playwright): documents, deadlines, language detection, every provider route with mocked services, the guard, civic and police flows, the office finder, general answers, location and share, voice mode with a fake microphone. Tests run silently (speech synthesis stubbed, audio muted).
- Real-key tests on record: Gemini advisor (Kisan, pension, street light, fallen wire, Delhi garbage, phone theft, UPI fraud, "corporation office எங்க இருக்கு?", general questions in Chennai Tamil), Sarvam speech and voice, Gemini form reading.

### Deployment
`docker compose up --build` → http://localhost:3000. Keys go in a local `.env` (never committed; `.env.example` lists them). Nothing else to install.

---

## 4. Honest limits (today)
- **Direct filing**: no police department or city offers a public API for apps, so Haq copies the complaint and opens the official page (or prints it); it never claims to have filed.
- **Coverage**: verified city channels for Chennai, Bengaluru, Delhi, Mumbai, Hyderabad; police portals for Delhi and the national cyber portal. Elsewhere Haq guides to the local body or any police station (Zero FIR).
- **Language review**: all non-English text was machine-written and needs native-speaker review.
- **Checks**: the guard catches numbers and websites, not every claim; plans say "check at the office".
- **Not yet tested** with a real microphone on a phone, on photos of real paper forms, or with Google Search grounding (unavailable on a free Gemini key).
