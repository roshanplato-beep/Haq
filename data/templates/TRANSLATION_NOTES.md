# Translation notes: hi, ta, te, kn, ml templates

**Who translated:** an AI model produced these translations (machine-assisted). No native speaker wrote or checked them.

**Every file needs review by a native speaker before release.** For the `rti`, `appeal` and `office` sections, the reviewer should know how RTI applications are written in that state. These sections go to government offices and carry legal references.

What was checked by script: same keys and key order as `en.json`, 12 months, the same `{{placeholders}}` in each string, the same `\n` line breaks, every section number kept with Western digits, NFC, and no typographic quotes. The script did not check grammar, register or legal wording.

Choices made in all five files:
- The Act name in `rti.heading` and `appeal.heading` (ta, te, kn, ml) is followed by "(Right to Information Act, 2005)" in brackets. Hindi uses the official name alone.
- In UI strings the brand is written in the local script (हक़, ஹக், హక్, ಹಕ್, ഹഖ്). The printed disclaimer adds "(Haq)".
- Placeholders are kept apart from case endings where possible, for example "{{dueDate}} தேதிக்குள்" rather than "{{dueDate}}-க்குள்". Check how this reads once real values are filled in.
- `ui.yes`/`ui.no` are generic button words. `askBpl` ends with the same words so the spoken question matches the buttons.

## Hindi (hi)
- `office.districtCollector`: "जिलाधिकारी (जिला कलेक्टर) कार्यालय". UP and Bihar say जिलाधिकारी or समाहरणालय. Confirm the usage for each state.
- First Appellate Authority: "प्रथम अपीलीय अधिकारी". The alternative is "प्रथम अपील प्राधिकारी".
- Disability pension: "दिव्यांग पेंशन". Older forms use "विकलांग पेंशन".
- Citizen's charter: "नागरिक अधिकार पत्र". Some offices use "नागरिक चार्टर".
- The app voice avoids gendered verbs ("सुनाते हैं", "समझ में नहीं आया"). Check that this sounds natural.
- `ui.myCases`: "मेरे मामले". मामला can sound like a court case.

## Tamil (ta)
- PIO: "பொது தகவல் அலுவலர்", as given. Some TN government documents spell it "பொதுத் தகவல் அலுவலர்".
- FAA: "முதல் மேல்முறையீட்டு அலுவலர்". Some documents use "மேல்முறையீட்டு அதிகாரி".
- Ration card: "குடும்ப அட்டை" (the TN official term). Many people say "ரேஷன் கார்டு".
- Widow pension: TN's scheme name is "ஆதரவற்ற விதவை ஓய்வூதியம்". The plain form is used here.
- "case" is rendered as "விண்ணப்பம்" (application), because வழக்கு means a lawsuit.
- Delhi: "டெல்லி". The formal spelling is "தில்லி".

## Telugu (te)
- PIO: "పౌర సమాచార అధికారి". FAA: "మొదటి అప్పీలు అధికారి". AP/TG documents also use "అప్పిలేట్ అధికారి".
- Section: "సెక్షన్". "విభాగం" is an alternative.
- Citizen's charter: "పౌర సేవల పట్టిక (సిటిజన్స్ చార్టర్)". Confirm.
- Disability pension: "దివ్యాంగుల పింఛను". Older forms use "వికలాంగుల పింఛను".
- `ui.no` is "కాదు". For a "do you have" question, people answer "లేదు". Consider which fits the buttons.
- `feeBpl` says "My family is below the poverty line" to avoid gendered verb forms.

## Kannada (kn)
- Act: "ಮಾಹಿತಿ ಹಕ್ಕು ಅಧಿನಿಯಮ, 2005". "ಕಾಯ್ದೆ" is also common.
- Section: "ಪ್ರಕರಣ" (Karnataka legislative usage). Some forms use "ಸೆಕ್ಷನ್" or "ಕಲಂ".
- FAA: "ಪ್ರಥಮ ಮೇಲ್ಮನವಿ ಪ್ರಾಧಿಕಾರಿ". Confirm the official Karnataka term.
- Pension names: Karnataka's official schemes are "ವೃದ್ಧಾಪ್ಯ ವೇತನ", "ವಿಧವಾ ವೇತನ" and "ಅಂಗವಿಕಲರ ಮಾಸಾಶನ". The generic "ಪಿಂಚಣಿ" is used here.
- Citizen's charter: "ನಾಗರಿಕ ಸನ್ನದು". Village: "ಊರು" in the UI. "ಗ್ರಾಮ" is the formal word.

## Malayalam (ml)
- PIO: "പബ്ലിക് ഇൻഫർമേഷൻ ഓഫീസർ" replaces the suggested "പൊതു വിവരാവകാശ ഓഫീസർ", because the transliterated form is what Kerala uses. Kerala offices also say "സ്റ്റേറ്റ് പബ്ലിക് ഇൻഫർമേഷൻ ഓഫീസർ". Confirm.
- FAA: "ഒന്നാം അപ്പീൽ അധികാരി". Kerala commonly says "അപ്പലേറ്റ് അതോറിറ്റി".
- Act: "വിവരാവകാശ നിയമം, 2005". Section: "വകുപ്പ്".
- Residence certificate: "താമസ സർട്ടിഫിക്കറ്റ്". Kerala village offices may use "റസിഡൻസ് സർട്ടിഫിക്കറ്റ്".
- Citizen's charter: "പൗരാവകാശ രേഖ". Disability pension: "ഭിന്നശേഷി പെൻഷൻ".

## Letter and voice-first prompts (added 2026-11-30)
Machine translations of `letter`, `letterInstructions`, the new `ui` prompts, `office.collector`, `schemes.other_scheme` and `categories.other_scheme`. Native-speaker review needed.
- All: `schemes.other_scheme` drops the English article ("government scheme"), since it is used inside sentences. The letter signature has no "Place" line, matching English.
- All: `ui` and `letterInstructions` use the everyday word for "letter"; `letter.heading` uses the formal "request" word noted below.
- Hindi (hi): `letter.applied` is passive ("मेरे ... द्वारा ... आवेदन प्रस्तुत किया गया था") to avoid gendered verbs. "Request": "अनुरोध". `ui.speakingIn` uses "हम ... करेंगे" to avoid gender. "Pending": "लंबित".
- Tamil (ta): "Request" in heading/subject: "கோரிக்கை". "Pending": "நிலுவையில் உள்ள". "In writing": "எழுத்துமூலம்". Officer in `ui`: "அலுவலர்".
- Telugu (te): "Request": "విన్నపం"; "వినతి" is an alternative. `letter.to` adds "గారికి" after {{officer}}, as in `rti.to`. Letter in `ui`: "ఉత్తరం" (formal "లేఖ" not used). "Pending": "పెండింగ్‌లో".
- Kannada (kn): `office.collector` is "ಜಿಲ್ಲಾಧಿಕಾರಿಗಳು" (honorific plural). "Request": "ಮನವಿ". "Decide": "ತೀರ್ಮಾನ ಕೈಗೊಳ್ಳು"; "ನಿರ್ಧಾರ" is an alternative.
- Malayalam (ml): "Pending": "തീർപ്പാകാത്ത". "In writing": "രേഖാമൂലം". "Give the document": "ഹാജരാക്കാൻ". Officer in `ui`: "ഉദ്യോഗസ്ഥൻ".

## Short screen labels (added 2026-11-30)

ui.freeHelp, ui.typeInstead, ui.docApplication, ui.docLetter and ui.englishCopy were machine-translated into all five languages and need native-speaker review.
