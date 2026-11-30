# FISHY user test (15 minutes per person, 3–5 people)

A small test to learn whether FISHY helps people tell real from fake, and to collect honest quotes
for the Devpost page. Use it as it is, or shorten it.

## What you need

- A laptop with Chrome and the FISHY extension (demo zip from `npm run package`, or a local build),
  and an Android phone with the Try page installed (fishy-check.web.app → Install) if you test sharing.
- **8 test items** in a folder, numbered 1–8, mixed so nobody can guess from the order:
  - 2 real photos and 2 AI pictures (for example from `scripts/eval`: two `pictures/real/*` and two
    `pictures/fake/*` from different generators; Synthbuster+ is for research use, so show them,
    don't publish them);
  - 1 real voice clip and 1 cloned voice clip (`voice/df24/real/*`, `voice/df24/fake/*`; 10–30 s);
  - 1 real website and 1 look-alike login page (open a real bank's site, and a harmless look-alike
    you make locally, for example a copy of a login page saved to a file — never a live phishing site);
- A copy of the answer sheet below for each person, and the answer key for yourself.

## Steps

1. **Consent (1 min).** "This tests the tool, not you. I'll write down what you say, without your
   name. You can stop any time. Is that OK?" Note their age range and how often they get scam messages.
2. **Without FISHY (5 min).** Show items 1–8 one by one. For each: *Real or fake?* and *How sure,
   1–5?* Don't help. Note the time taken.
3. **With FISHY (6 min).** Same items, in a new order. They use FISHY themselves: drop the file,
   right-click, or share from the phone. Say nothing unless they're stuck for 30 s (note where).
   For each: *Real or fake?*, *How sure, 1–5?*, and *Did FISHY's reason make sense?* (yes / partly / no).
4. **Three questions (3 min).**
   - "What did FISHY tell you that you wouldn't have noticed yourself?"
   - "Was anything confusing or worrying?"
   - "Would you use it, or send its video to someone? When?"
   Write down their words exactly; these are the quotes.

## Answer sheet

| Item | Without FISHY: real/fake | Sure (1–5) | With FISHY: real/fake | Sure (1–5) | Reason made sense? |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |
| 6 | | | | | |
| 7 | | | | | |
| 8 | | | | | |

## What to report (for Devpost)

- Correct answers without and with FISHY, per person and in total ("23/40 → 34/40").
- How many people FISHY changed from wrong to right, and from right to wrong (report both).
- How often FISHY's reason made sense.
- 2–3 quotes, word for word, with a short description of the person ("a parent, gets 3–4 scam
  messages a week"). No names.
- What confused people, and what you changed because of it.

Be honest about the size: "a 5-person test" is not a study, and judges trust a small honest test
more than a big claim.
