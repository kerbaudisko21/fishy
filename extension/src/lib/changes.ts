// What changed in each version, newest first. Shown in Settings → About ("What's new") and kept
// in step with CHANGELOG.md. Add an entry with every version bump.

export interface Change {
  version: string;
  date: string;
  items: string[];
}

export const CHANGES: Change[] = [
  {
    version: '1.4.7',
    date: '1 Dec 2026',
    items: [
      'Gemini Nano works in the floating window on sites that block it in frames (Gmail, for one): FISHY runs Nano from its hidden page instead, still on this laptop. Before, the badge said “Cloud only” there even with Nano ready',
    ],
  },
  {
    version: '1.4.6',
    date: '1 Dec 2026',
    items: [
      'You keep hearing the call while FISHY checks it from the floating window: the recording now runs in a hidden FISHY page outside the tab, because Chrome mutes everything a tab plays while it is being captured, including FISHY’s own playback',
      'Longer looks: the voice check listens for 20 seconds (was 10) and the video check watches 10 seconds (was 6), about 80 frames, so blinks, face shake and the voice have more to go on',
    ],
  },
  {
    version: '1.4.5',
    date: '1 Dec 2026',
    items: [
      'Messages: what a scam text asks for (a code or password, a prize, a delivery or toll fee, gift cards or crypto, an account threat, a text to a short number) and every link in it (brand impersonation, risky endings, short links), read on the device. On 5,574 labelled texts: 50% of spam caught with 0.1% of legitimate texts flagged (the pressure reading alone: 11.5% / 4%)',
      'The web page is five square tiles (picture, video, voice note, message, website link); tap one and only that check shows. New: check a website link on the phone',
      'Gemini Nano: the badge tells text-only Nano apart, becomes a “Get Gemini Nano” button when Chrome can download it, and opens a step-by-step guide when Nano isn’t available',
      'Pins land where Gemini means: pictures are sent to Gemini as you see them (phone rotation applied), so the boxes on portrait photos line up',
      '“Watch over me” on the home: warnings on risky websites as you browse, on this laptop; “Watch this call” says what it does',
      'No “Ready” badge on the home',
    ],
  },
  {
    version: '1.4.4',
    date: '1 Dec 2026',
    items: [
      'Voice: two measurements from speech science, pitch jitter and harmonics-to-noise ratio. Generated voices are smoother and cleaner on both test datasets; with them FISHY (with Gemini) flags 43% of real-world cloned voices with 7% of real voices flagged, up from 23% / 15%',
      'Websites: the most impersonated brands (Check Point 2026) and Indonesia’s banks and e-wallets are built in. FISHY catches near-copies of their addresses, their name inside someone else’s address, and look-alike letters from other alphabets (xn-- decoded). Measured on 2,300 live phishing vs 1,993 popular addresses: address checks alone flag 19% of phishing and 1.4% of legitimate sites (was 15% / 3.4%), and the address signs’ weights now come from that test',
      'QR codes: FISHY now says what any code makes a phone do, and flags crypto payments, text messages, open Wi-Fi networks and script commands',
      'More two-part country endings (.com.br, .co.in, .com.tr…) are recognised, so sites there aren’t grouped together',
    ],
  },
  {
    version: '1.4.3',
    date: '1 Dec 2026',
    items: [
      'General advice everywhere: no more “Leave the call”, “hang up” or “call them back on a number you already have”. Every result and scam type says to check with the person or company another way you trust, which fits calls, messages, pictures and websites alike (guarded by a test)',
      'The design notes no longer describe the old payment-approval concept (call track, approval page, PIN, “Hold the payment”)',
    ],
  },
  {
    version: '1.4.2',
    date: '1 Dec 2026',
    items: [
      'Video check judges the face, not the page: the frames Gemini sees are cropped to the face, and Gemini is told to ignore titles, captions and comments and never to use who someone is or looks like (it had recognised a famous deepfake from the YouTube title)',
      'The score shows where it sits: a three-part scale under every result, Looks OK 0–24 · Suspect 25–59 · Fishy 60–100, and “How is this scored?” explains the bands',
      'General, not about payments: a picture of a person with signs of AI or editing is now “AI-made or edited picture” (or “Edited picture”), with advice that fits any picture, instead of “Doctored picture or payment screenshot” and “check your own bank account”',
      '“Deepfake video” gives advice for a live call and for a recorded video; a few other lines no longer assume money (“call before money moves”, “not for a receipt or proof of payment”)',
      'Guard tests: no scam type talks about banks or payments except a payment QR code; a clean picture gets no scam type',
      'Video check: FISHY says it’s stepping out of the picture for 6 seconds before its window hides, and the window always comes back by itself (after 20 s at most) even if a capture hangs',
    ],
  },
  {
    version: '1.4.1',
    date: '1 Dec 2026',
    items: [
      'A voice result never reads as safe: instead of a green “No clear signs”, FISHY says it can’t prove a voice is real and to call them back on a number you already have (a good clone passes the checks, as measured)',
      'Results lead with the verdict and one reason; the evidence is folded under “See the evidence”, and the weights (×3, ÷2) show only when you open “How is this scored?”',
      'The web page’s How it works and Get FISHY are ruled rows, like a checklist in a case file',
      'Tried and not shipped: a longer voice prompt listing what cloned voices give away. On the same 60 real-world clips it caught the same 14 of 30 fakes but flagged 7 of 30 real voices instead of 3',
    ],
  },
  {
    version: '1.4.0',
    date: '1 Dec 2026',
    items: [
      'Gemini Nano measured on the device: the same 100 benchmark pictures run in Chrome with Nano. Nano alone caught 8% of AI pictures; asking the cloud when unsure (46 of 100) brought FISHY to 40%. Nano’s answers now count for what they were measured to be worth, not as much as the cloud model’s',
      'Face-swapped videos measured: 5 consumer face swaps, each against its real original. The face-over-time signs read the same on both (the swaps keep the original’s blinks and movement); Gemini caught 1 of 5 with no false alarm. “No blink” is now shown but not scored',
      'The calculation behind every check, its threshold, its weight and where the weight comes from: docs/checks.md',
      'Fixed: a portrait or upside-down phone photo could fail against its own camera preview (the preview is stored unrotated); the preview is now compared at every rotation',
      'Fixed: a QR code linking to a site a few months old counted as a risky QR code; a picture reported by 3 or more people didn’t raise the “reported before” red flag; one JPEG table was scaled differently from libjpeg',
      'The web page, redesigned: a navbar, one band per job (check, how it works, get FISHY), and the result right under the check',
    ],
  },
  {
    version: '1.3.0',
    date: '29 Nov 2026',
    items: [
      'Share to FISHY on Android: the Try page installs as an app, and a picture, video, voice note or message shared from WhatsApp opens already being checked. It now checks videos and voice notes too (iPhone: choose the file in the installed page)',
      'Deeper video check: 6 s at 8 frames a second, with MediaPipe’s face model on the laptop tracking blinks, jitter in the face’s shape, flicker at the face’s edge, jumps, lost tracking and whether the mouth moves with the voice. Gemini gets the oddest frames, told why each was picked',
      'Measured, not guessed: FISHY’s checks were run on 860 labelled files from three public benchmarks (Synthbuster+, ASVspoof 2019, Deepfake-Eval-2024). Pictures: 52% of AI pictures flagged, 0 of 50 real photos; after a WhatsApp-style re-save Gemini still catches 44%. Results and how to rerun them are in the README and docs/evaluation',
      'Weights from the measurements: “no breath heard” and “flat pitch” no longer count (as common in real voices), digital silence counts more, and Gemini’s answer counts as measured (more for pictures, less for voices). False alarms on real voices fell from 27% to 15%',
      'Fixed: voice files decoded later in a long session could fail (an audio device was opened for each file and never closed)',
      'Cleaned up: the old payment-approval code is gone (approvers, PINs, payment requests, invoice account comparison, the Meet and Gmail flow), the analysis is split into one hook per kind of check, and the panel’s styles are merged into one sheet with no visible change',
      'A 15-minute user-test kit in docs/user-test.md',
    ],
  },
  {
    version: '1.2.0',
    date: '29 Nov 2026',
    items: [
      'A replay of what’s fishy: after a video call check, the frames play back and stop on each frame Gemini pointed at, zooming into the area, dimming the rest and saying what is wrong underneath; frozen frames get a caption too. It plays once by itself when the check finishes',
      'Pictures, PDF pages and website screenshots get the same walkthrough (“Show me what’s fishy”), and you can tap any numbered box to zoom into it',
      'Save video: records the walkthrough as a short MP4 (WebM where MP4 isn’t available), with the verdict on top and the advice at the end, to send to someone who wouldn’t open FISHY. It is made on the laptop; nothing is uploaded',
    ],
  },
  {
    version: '1.1.0',
    date: '29 Nov 2026',
    items: [
      'A louder look: a deeper manila, a stronger signal red and a highlighter yellow for what to read first (the tab bar, the READY tag, the sentence that says why something is fishy)',
      'New fonts: Big Shoulders for headings (drawn from Chicago street signage) and its stencil cut for the wordmark, in place of Archivo',
      'FISHY’s own icons: square ends and sharp corners, drawn for FISHY instead of a stock icon set (a face in a viewfinder, sound bars, a browser window, a ruled speech card)',
      'A new logo for what FISHY does now: a magnifying glass whose handle bends into a fish hook, on the red evidence tag',
      'The rubber stamp on results is now a strip of evidence tape across the corner (FISHY / SUSPECT / LOOKS OK)',
      'The advice under results is general, not about payments: “Signs, not proof. Before you reply, click, sign in or pay, check with them another way.” The “Already paid?” fold is gone',
      'The floating window has an ink title bar with the logo, a heavier frame, and minimises to a small red tag you click to bring it back (a check keeps running meanwhile); the panel no longer repeats the logo inside it',
      'The Try page (the phone version) matches the new look and asks for a message, not a payment request',
    ],
  },
  {
    version: '1.0.0',
    date: '29 Nov 2026',
    items: [
      'A new look, the evidence tag: manila paper, black ink and one evidence red; condensed heavy Archivo for headings, labels and the stamp; square-ish paper tags instead of soft rounded cards',
      'A new logo: a red evidence tag with a fish hook bent into a question mark',
      'The home is just what FISHY can check: drop a picture, PDF or voice note, then four tiles (Face on a call, Voice on a call, This website, A message) and the watch switch. No numbered steps',
      'Fixed: “Directory: Missing or insufficient permissions”. The database rules are published to the project the extension uses, and the supplier list now loads quietly in the background (every check works without it)',
      'The calling, approval, incident and alert functions are removed from the backend and the live project; only the website check’s two lookups remain',
    ],
  },
  {
    version: '0.9.0',
    date: '29 Nov 2026',
    items: [
      'FISHY is now about checking, not payments: the payment card, calling a person with a PIN, “Hold the payment”, the incident report and the Meet and Gmail page scripts are gone (two fewer Chrome permissions)',
      'Gemini points at what looks wrong: numbered boxes on the picture, the website screenshot or the video frame, with the same numbers on the reasons',
      'The video check takes 9 frames over about 4 seconds (12 for the hand check) instead of 5',
      '“Why this is risky” is gone from results (each card already says why); Gemini is told never to name or guess a specific AI model',
      'Shorter advice under results: “Signs, not proof. Before money moves, call them back on the number you have.”, and a short “Already paid?”',
      'PDF checks no longer compare bank accounts; the scam guide and scam names no longer mention executives or suppliers’ accounts',
      'README rewritten for what FISHY is now',
    ],
  },
  {
    version: '0.8.1',
    date: '29 Nov 2026',
    items: [
      'Simpler home: about half the words; the three buttons say just “Deepfake?”, “Cloned?”, “Scam site?”; the shortcut tips moved to Settings',
      'The Directory tab is now “Scams”: a picture guide to the six scams FISHY spots (deepfake boss on a call, cloned voice, fake website, QR code scam, doctored invoice, fake payment proof), each with its signs, which check to use and what to do; a scam your checks matched is marked',
      'No “Call … on record” bar when nobody is on record',
    ],
  },
  {
    version: '0.8.0',
    date: '29 Nov 2026',
    items: [
      'Use FISHY without opening it first: keyboard shortcuts Alt+Shift+F (open FISHY), Alt+Shift+W (check this website), Alt+Shift+V (check the face on this call), Alt+Shift+A (check the voice); change them at chrome://extensions/shortcuts',
      'Right-click anything to check it: a picture, a video (its face), a link (checked by its address, without opening it), selected text (pressure in a message) or the page itself',
      'Warn me about risky websites (off until you switch it on in Settings): each site you open is checked on this laptop, nothing is sent; the FISHY icon shows “!” or “?”, and a clearly risky site gets a banner with “See why” and “Not now”',
      'Settings → Without opening FISHY lists your shortcuts and the switch for automatic warnings',
    ],
  },
  {
    version: '0.7.1',
    date: '29 Nov 2026',
    items: [
      'Fixed: the home screen now follows the strongest check, so it never says “not enough to call it fake” above a red score',
      'Fixed: “Don’t pay until them confirms” now reads “until the real person confirms” (the 0.6.0 fix had not landed)',
      '“Looks like” is one heading with a small coral mark; watch mode is a switch instead of a dashed box that looked like a drop zone',
      '“Fishy because…” keeps to the core of each reason; “How is this scored?” opens the explanation only when asked',
      'Frames that didn’t change are greyed out in the filmstrip; drawn chevrons between the steps of how a check ran; What’s new in Settings is folded',
      'Accessibility: the watch switch’s track now meets the 3:1 contrast rule for controls; themed scrollbar and caret',
    ],
  },
  {
    version: '0.7.0',
    date: '29 Nov 2026',
    items: [
      'Score by evidence fusion: odds × each sign’s likelihood ratio, shown on every reason (“×8”, “÷1.4”), with the weights grounded in published figures (Jia 2024, GOTCHA, Interisle 2025, APWG, Layton 2024) and the rest marked as estimates',
      'Gemini Nano status in the header: Nano + cloud, cloud only, Nano getting ready, offline, or laptop checks only',
      'Self-tuning escalation: FISHY counts how often the cloud agrees with Gemini Nano and asks it less, or more, accordingly; Settings → How the AI ran shows the share answered on this laptop, times, agreement and cloud calls saved',
      'Right-click any picture → “Check this picture with FISHY” (web pages, Gmail, WhatsApp Web), with Google Lens and TinEye for a reverse search',
      'QR codes in pictures and PDFs: where the link goes (address checks, redirectors), and QRIS payment codes: who they pay, the amount, a checksum check and a name check against suppliers on record',
      'Watch mode: checks the call’s face every 20 s on this laptop and raises the alarm only when the evidence adds up (Wald’s sequential test, 1% false alarms), then the cloud double-checks',
      'Lip-sync check: 5 s of the call; does anything on screen move with the voice?',
      'New picture checks: copy-move (two identical areas, outlined), and JPEG saved twice or cropped and re-saved; each tested in Chrome and counted only as weak signs',
      'Reported before: a picture’s fingerprint (never the picture) can be reported as a scam, and later checks show “reported by N users”',
      'Website check: the most abused endings, free hosting asking for passwords, pages sending to chat bots, a supplier’s name on someone else’s address; private network addresses no longer count',
      'Advice from the FBI, CISA, FinCEN, Hong Kong Police and Bank Indonesia on the cards: the code word, “signs, not proof”, the SHA-256 fingerprint of each file, and where to report if money already moved',
    ],
  },
  {
    version: '0.6.1',
    date: '28 Nov 2026',
    items: [
      'Security review (OWASP Top 10 and the LLM Top 10): a website’s title is quoted to Gemini cleaned and labelled, never as instructions; oversized pictures (decompression bombs) and hours-long recordings are refused before they are decoded; Remote Config and model answers are checked field by field',
      'A damaged picture, an empty file or an SVG drawing now says so plainly instead of showing an empty result',
      'Long file names and addresses take two lines at most (the full name on hover)',
      '22 new edge-case tests: random and truncated files, silence, broken samples, black video, hostile page titles, broken model answers and broken Remote Config',
    ],
  },
  {
    version: '0.6.0',
    date: '28 Nov 2026',
    items: [
      'Fourth check: the website in this tab. The laptop reads the address and the page (look-alike letters, a copy of a supplier’s address, a bare number, secrets asked without https or sent to another site, risky endings); the cloud is asked only the address’s age and whether Google lists it as unsafe; Gemini looks at a screenshot, on the laptop first',
      'New scam types: Fake website copying a supplier, Phishing or fake website',
      'FISHY always starts empty: the demo case no longer opens by itself, and the demo buttons are gone',
      'Fixed: “Don’t pay until them confirms” now reads “until the real person confirms” when no one is on record yet',
    ],
  },
  {
    version: '0.5.0',
    date: '28 Nov 2026',
    items: [
      'Home says what to do at a glance: 1 something you were sent, 2 the call you are in (the face, the voice), 3 then call the real person',
      'Hybrid by design: Gemini Nano takes the first look on the laptop; FISHY asks the cloud model for a second opinion only when Nano can’t tell, isn’t sure, finds one sign, or disagrees with the laptop’s own checks. The card shows the path it took',
      'The video check watches 3 seconds (5 frames) instead of one: it spots a frozen picture (a still photo played as a camera) and Gemini compares the frames side by side',
      'New hand check for a video call: ask the caller to pass a hand across their face; a live face swap often breaks up behind the hand',
      'Voice measurements on the laptop before Gemini listens: pitch movement (with a chart), room sound between words, background jumps between pauses, breaths and pause rhythm',
      'Picture checks on the laptop: the camera’s stored preview against the picture, camera files re-saved by software (JPEG tables), and the grid pattern AI generators leave; a re-save heat map to look at yourself',
      'What the laptop measured goes to Gemini with the file, so its reading is grounded in numbers',
      '“Looks like”: what kind of scam the checks point to (deepfake executive on a video call, cloned voice, real-time face swap, fake camera feed, doctored picture or payment screenshot, forged document…), with what to do',
      'Fixed: Remote Config’s scam rules now add to the built-in rules instead of replacing them, so an older config can’t switch the media checks off',
      'The test-data switch in development builds stays hidden unless ?data= is in the address',
      'When the Firebase AI Logic API is off in the project, the card says which API to turn on',
      'Gemini Nano is told to answer in English, as Chrome asks, so it can check the answer’s quality and safety',
    ],
  },
  {
    version: '0.4.0',
    date: '23 Nov 2026',
    items: [
      'New Scanner layout: one big drop zone, three big buttons (Video, Voice, Message), and a list of your checks with their scores',
      'Every result says why in one sentence (“Fishy because…”), with a score ring that fills and counts up',
      'An ink stamp on each result: FISHY, SUSPECT or LOOKS OK',
      'A line sweeps over the picture while Gemini looks; Why and Details fold open and shut',
      'Drop a file anywhere on FISHY to check it',
      'Fixed: the call stays audible while the voice is recorded in the floating window',
      'Gemini errors now say what to do (for example: switch on AI Logic in the Firebase console)',
    ],
  },
  {
    version: '0.3.2',
    date: '23 Nov 2026',
    items: [
      'FISHY opens as a floating window on top of the page: drag it, minimise it, click the icon again to close it',
      'The page is no longer squeezed by a side panel (the side panel is still in Chrome’s side panel menu)',
      'While checking the video call, FISHY steps out of the picture so the frame shows only the call',
      'The step track is gone: each screen says what was found and what to do next',
    ],
  },
  {
    version: '0.3.1',
    date: '23 Nov 2026',
    items: [
      'A FISHY score out of 100 and a "Why" list for every picture, document, voice and video check',
      'Fixed: a clean file no longer shows "Take a closer look" when Gemini lists "no signs" as a sign',
      'Fixed: the voice check sends WAV, which Gemini accepts (Chrome records WebM)',
      'The step track now matches How it works: Check, See the signs, Call',
      'Clear messages when Gemini isn’t connected or Chrome needs the FISHY icon clicked on the call’s tab',
    ],
  },
  {
    version: '0.3.0',
    date: '23 Nov 2026',
    items: [
      'Check a picture, a document, a voice or the video call for signs of AI or tampering',
      'Hard evidence from the file itself: Content Credentials, AI labels, AI tools, photo editors',
      'Security fixes: PIN guessing, forged email headers, prompt injection, pdf.js and gRPC CVEs',
      'New font: Atkinson Hyperlegible Next',
    ],
  },
  {
    version: '0.2.0',
    date: '23 Nov 2026',
    items: [
      'Gemini explains the red flags, escalation after 10 minutes, the incident report',
      'Try FISHY in a browser, and the demo build of the extension',
    ],
  },
];
