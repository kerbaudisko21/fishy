# The calculation behind every check

This page is for anyone who wants to check FISHY's numbers: what each check measures, the exact
computation and thresholds, how a finding turns into a score, and where each weight comes from.
Every claim points at the code (paths are relative to `extension/src/lib/` unless written in full;
line numbers are for version 1.3.0 of this branch).

**Where a weight comes from** is marked in every table:

- **measured**: from FISHY's own evaluation on public benchmarks ([evaluation/report.md](evaluation/report.md), `scripts/eval`);
- **lit.**: from a published rate (the paper or report is named);
- **estimate**: set by hand, usually below what the literature suggests, because the check is known to raise false alarms. Most weights are estimates, and the card says so.

Contents: [1. Score fusion](#1-score-fusion) · [2. Pictures: the file's own marks](#2-pictures-the-files-own-marks) ·
[3. Pictures: pixels and structure](#3-pictures-pixels-and-structure) · [4. QR codes and QRIS](#4-qr-codes-and-qris) ·
[5. PDF documents](#5-pdf-documents) · [6. Voice](#6-voice) · [7. Video calls](#7-video-calls) ·
[8. Watch mode (SPRT)](#8-watch-mode-sprt) · [9. Websites](#9-websites) · [10. Gemini's role](#10-geminis-role) ·
[11. Messages and the rules engine](#11-messages-and-the-rules-engine) · [12. What leaves the device](#12-what-leaves-the-device) ·
[13. Known limits](#13-known-limits)

---

## 1. Score fusion

`media-score.ts` turns every finding on a picture, document, voice, video or website card into one
0–100 score, by evidence fusion with likelihood ratios (LRs), the way forensic science weighs
evidence. The model never produces the number.

$$
\operatorname{logit}(p) = \ln\frac{\pi}{1-\pi} \;+\; \sum_{k=0}^{K-1} 0.8^{k}\,\ln \mathrm{LR}^{\uparrow}_{(k)} \;+\; \sum_{j} \ln \mathrm{LR}^{\downarrow}_{j},
\qquad \text{score} = \operatorname{clamp}_{[1,99]}\big(\operatorname{round}(100\,p)\big)
$$

| Part | Value | Code |
|---|---|---|
| Prior π: how often a file a person doubts enough to check is fake | 0.15 (logit −1.735), **estimate** | `PRIOR`, media-score.ts:43 |
| Supporting signs (LR ≥ 1) | sorted strongest first, the k-th (0-based) multiplied by 0.8^k, so correlated signs never stack to "twice one sign" | `DAMPING`, :45; :174–177 |
| Opposing signs (LR < 1, e.g. "Gemini saw no clear signs") | counted in full, no damping | :175, :178 |
| A sign with LR exactly 1 | shown in Details, not scored (measured to be as common in real files as in fakes) | :160 |
| A hint id without a weight | fallback LR 3 (strength 2) or 1.5 (strength 1); no shipped hint uses it | :158 |
| Bands | ≥ 60 **Fishy**, ≥ 25 **Suspect**, else **Looks OK** | :181, `STAMP` :204 |
| Nothing found and Gemini still reading | no score ("pending") | :165–171 |

Factors that are not forensic hints are added in `scoreMedia` directly: the file's AI label
(×60, or ×10 for "part made by AI"), an AI tool named in the file (×30), an editor named in the
file (×2), and Gemini's reading (section 10).

**Worked example.** A JPEG whose camera preview doesn't match (thumbnail, ×8), that Gemini reads as
"likely AI" with two signs (picture: 5 × 1.3 = ×6.5), and that names a photo editor (×2):

| Step | Term | Running logit |
|---|---|---|
| Prior | ln(0.15/0.85) = −1.735 | −1.735 |
| k = 0, ×8 | 1.000 · ln 8 = 2.079 | 0.344 |
| k = 1, ×6.5 | 0.800 · ln 6.5 = 1.497 | 1.842 |
| k = 2, ×2 | 0.640 · ln 2 = 0.444 | 2.286 |
| | p = 1 / (1 + e^−2.286) = 0.908 | **91 → Fishy** |

Without damping the same three signs would give logit 3.10, p = 0.957. Two design checks follow
from the same formula (and are tested in `media-score.test.ts`):

- Gemini alone on a picture is capped at ×8: logit 0.345, **59 → Suspect**. "Fishy" needs a second sign.
- All five face-over-time signs together (×1.8, 1.6, 1.5, 1.3, 1.3): logit −0.270, **43 → Suspect**. None of them can make a clean result Fishy.

The message verdict (Fishy / Clear) is a separate, rule-based decision: section 11.

---

## 2. Pictures: the file's own marks

`checks/media.ts`, `scanPicture` (:96). The bytes are decoded as Latin-1 text (first and last 4 MB of
large files, :74) and searched for markers. On the device; nothing is uploaded.

| Check | What it measures, and why it means a fake | Computation | LR (source) |
|---|---|---|---|
| **AI label** (Content Credentials / IPTC) | The IPTC *digital source type* is the standard label for AI-made media; C2PA Content Credentials can carry it in a signed manifest. | `compositeWithTrainedAlgorithmicMedia` → "part made by AI", else `trainedAlgorithmicMedia` / `algorithmicMedia` → "made by AI" (:99–103). Credentials present = `/c2pa\|jumb.{0,40}c2pa\|contentauth/i` (:98). FISHY sees the manifest but **does not verify its signature**, and says so on the card. | ×60 made by AI, ×10 part made by AI (media-score.ts:134), **estimate** ("near-proof"). Also an `alwaysFishy` signal in the rules engine. |
| **AI tool** | Generators write their name into the creator field or PNG text chunks. | Creator = first of `xmp:CreatorTool`, `CreatorTool`, `tiff:Software`, `Software` (:107). AI if the creator matches a generator name, **or** the Stable Diffusion web UI "parameters…Steps:…Sampler:" chunk is present (:105), **or** an unambiguous generator name appears anywhere (names that are also company names, e.g. *openai*, *gemini*, only count in the creator field, `creatorOnly` :44–56). | ×30 (media-score.ts:135), **estimate**. `alwaysFishy` in the rules engine. |
| **Edited with** | A photo editor named in the file. Normal for photos, not for a receipt or an ID. | Same as above against an editor list (:59–71, :113). | ×2 (media-score.ts:162), **estimate**. In the eval the learned weight was slightly *negative* (report.md, "Learned weights (pictures)"), so it stays weak. |
| No marks | Chat apps and screenshots strip all of the above, so absence is shown as "no marks", never "authentic". | — | not scored |

---

## 3. Pictures: pixels and structure

`forensics/picture.ts`, `analysePicture` (:49), on the device in an `OffscreenCanvas`. Pictures over
16 MP are scaled (:59–62); the checks that need the original grid (re-save, JPEG grid) only run
on unscaled pictures.

| Check | What and why | Exact computation and threshold | Hint → LR (source) |
|---|---|---|---|
| **JPEG quantization tables / re-saved** (`forensics/jpeg.ts`) | Cameras use their own tables; most software uses the IJG Annex K table scaled by quality (Kornblum 2008; Kee, Johnson & Farid 2011: no editor table matched any of 9,163 camera configurations). A file that names a camera but has a software table was saved again after the camera. | Read DQT table 0 (jpeg.ts:87–98). IJG table at quality q: scale s = ⌊5000/q⌋ for q < 50, else 200 − 2q; entry = clamp₁²⁵⁵(⌊(v·s + 50)/100⌋) (jpeg.ts:30–37). Fit q = argmin of the mean absolute error over 64 entries; **standard if MAE < 0.5** (jpeg.ts:107–111). Hint if a camera make/model is recorded *and* the table is standard (picture.ts:69). | `resaved` ×2, **lit.** cut down: phones and chat apps also use scaled IJG tables. |
| **EXIF thumbnail mismatch** | The camera writes a small preview when it takes the photo; editors often leave it untouched (Kee & Farid, SPIE 2010). | Thumbnail = IFD1 tags 0x0201/0x0202 (jpeg.ts:51–75). Main picture drawn at the thumbnail's size; diff = mean over pixels of \|grey_thumb − grey_main\| with grey = (R+G+B)/3; aspect = \|w_t/h_t − W/H\| / (W/H) (picture.ts:32–47). **Hint if diff > 18/255 or aspect > 0.05** (picture.ts:80). | `thumbnail` ×8, strength 2, **estimate** (no published tamper TPR/FPR). See [limits](#13-known-limits) on EXIF orientation. |
| **Grid pattern / FFT** (non-JPEG only) | Latent-diffusion generators upsample by 4 or 8, leaving periodic peaks in the noise residual (Corvi et al. 2023). JPEG's 8×8 blocks make the same peaks, so JPEGs are skipped. | Central 256×256 crop, residual r = g − mean₃ₓ₃(g) (picture-math.ts:192–200); 2-D FFT (rows, then columns; radix-2 `fft` in voice-math.ts:67). At the six frequencies (u,v) ∈ {(32,0),(64,0),(0,32),(0,64),(32,32),(64,64)} (period 8 and 4 px), peak = max of \|F\| at (u,v),(u+1,v),(u,v+1); ratio = peak / median of the ring 3–6 bins away (Chebyshev). **A frequency counts if ratio > 8; hint if ≥ 2 of 6 count** (picture-math.ts:220–231, picture.ts:122). | `grid` ×5, strength 2, **measured then rounded up**: the eval measured ×3.9 (report.md); the code keeps 5. Absence counts as nothing (compression erases it). |
| **Double JPEG** (`forensics/jpeggrid.ts`) | Saved twice at different steps, the first rounding leaves only some multiples reachable: a comb in the coefficient histograms (Lukáš & Fridrich 2003; Popescu & Farid 2004). | Two views (jpegDouble, :451): (a) **comb fit**: 8×8 DCT of 7 low AC coefficients per unclipped block (:294–326); histogram of \|round(c/q₂)\| for k = 1…48; for every candidate first step q₁ the model "bin k holds n(k) = #{m : round(m·q₁/q₂) = k} first-save values under a log-linear envelope" (:345–388), χ² misfit vs the "saved once" model. Double if gain/χ²_null ≥ 0.6, gain ≥ 120 and ≥ 2 coefficients each gain ≥ 40 (:478). (b) **DC lattice**: block averages (DC = sum/8 − 1024, :131) must sit on a coarser step q₁ > q₂: score = mean over distinct values of cos(2π·k·q₂/q₁) ≥ 0.5 (:503–524). | `double_jpeg` ×1.5, strength 1, **lit. cut down**: Barni 2017 lab accuracy is high, but innocent re-saves (chat apps, email) are everywhere. |
| **Cropped re-save / JPEG grid** (`jpeggrid.ts`) | Crop a JPEG and save it again: the old block grid stays, now off (0,0) ("non-aligned double JPEG": Luo, Huang & Qiu 2007; Bianchi & Piva 2012). | For each of the 63 shifted 8×8 grids, how strongly block averages sit on multiples of any step q ≥ 3 that doesn't divide the file's own DC step: s = max_q mean cos(2π·DC/q) (:137, :209–227). Shifted if best s ≥ 0.17 **and** s − median(all shifts) ≥ 5·SE with SE = 1/√(2n), n ≥ 200 blocks (:228–231). Checked on the top-left 2048×2048 so the grid stays put (picture.ts:135–141). | `cropped_resaved` ×1.5, strength 1, **measured in Chrome** (2 of 48 clean pictures flagged, about half of re-saved ones caught) and kept low because cropping and re-saving is common and innocent. |
| **Copy-move** (`forensics/copymove.ts`) | A digit, stamp or signature cloned within the same picture (block matching, Fridrich, Soukal & Lukáš 2003). | On a ≤ 1 MP copy (picture.ts:154): 16×16 blocks at every pixel, skipped if σ < 6 (:58, :168–180); 10 low 2-D DCT coefficients per block, lexicographic sort, compare 16 neighbours, feature tolerance 12, then mean \|ΔL\| ≤ 3 (:62–66). Reject blocks that match themselves shifted 4 px (lines, edges), shifts < 32 px, and shifts mostly backed by "repeating" blocks (> 30%). Report a shift only with ≥ 60 pairs, ≥ 40 filled 2×2 cells spanning ≥ 16 px, fill ≥ 65% (:71–80). | `copy_move` ×3, strength 1, **estimate**; measured in Chrome: no false alarms on clean receipts, about half of cloned amounts caught, but a logo printed twice is a real copy too. |
| **Perceptual hash / reported before** (`forensics/phash.ts`) | A fingerprint that survives resizing and re-saving, to recognise a picture other users reported. | Area-average to 32×32 grey, 2-D DCT-II, keep the 8×8 lowest frequencies minus DC (63 values), bit = coefficient > median (Zauner 2010) (phash.ts:90–124). Same picture if Hamming distance ≤ 8 (:24). Looked up by four 16-bit bands, then full distance (:151). | `reported` ×5 (one report: **lit.**, only 12–40% of user reports turn out malicious), `reported_many` ×20 for ≥ 3 reports (**estimate**) (useMediaChecks.ts:85). |
| ELA heat map, grain | Re-save error and noise level per block. | picture-math.ts:224, :243. | **Shown, not scored**: on test pictures with text they flagged clean pictures as often as forged ones. |

---

## 4. QR codes and QRIS

`forensics/qr.ts`. The first QR code in a picture or a PDF's first page is read with jsQR on the
device (≤ 1600 px, :133–146).

| Check | What and why | Computation | LR (source) |
|---|---|---|---|
| **QRIS / EMVCo checksum** | An EMV payment code ends with tag 63, a CRC over everything before it. A code edited by hand (to swap the payee) fails it; genuine sticker-swap scams use valid codes, so a bad CRC is rare but strong. | Parse TLV: 2-digit tag, 2-digit length, value (:41–52). CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection, no final XOR, over the payload **including** "6304" (:31–38, :67–68). Verified: `crc16("123456789") = 29B1`, the standard check value. | `qr_checksum` ×10, **estimate**. |
| **Merchant-name look-alike** | A payee name one or two letters off a known supplier (the EU *Verification of Payee* idea: match / close match / no match). | Normalise: lower-case, drop punctuation and company forms (PT, CV, Tbk, Ltd…) (:151–158). Exact → match; Levenshtein ≤ 2 with both names ≥ 5 characters → close (:160–185). | `qr_name_close` ×5, **estimate**. |
| **Link in a QR code** | A link gets the website checks of section 9 on its address (no page is opened). | `siteLab` on the URL (:93); every address hint except `not_https` (a poster linking to http is normal) and `young_months` makes one `qr_risky` hint (:96–98). Web Risk listing adds `unsafe` (×60). | `qr_risky` ×6, **lit.** (APWG Q4 2025: 655,673 malicious QR codes in one quarter). |
| **Redirectors and shorteners** | QR redirect services hide where a code really goes. | Host equals or ends with one of 12 services (scan.page, bit.ly, s.id, …) (:102). | `qr_redirect` ×3, **estimate** after APWG Q4 2025. |
| **Crypto payment** (1.4.4) | bitcoin:/ethereum:/tron:… links, or a bare BTC (bc1…, 1…, 3…), ETH (0x + 40 hex) or TRON (T + 33) address. | `qr_crypto` ×4, **estimate** (crypto can't be reversed; FTC lists it among top scam payment methods) |
| **Text message** (1.4.4) | sms:/smsto:/mms: with a number and optional text. | `qr_sms` ×2, **estimate** (premium-SMS and code-confirmation tricks) |
| **Open Wi-Fi** (1.4.4) | WIFI: with no password (T:nopass or none); a password-protected network is only described. | `qr_wifi` ×1.5, **estimate** (evil-twin hotspots) |
| **Script or app command** (1.4.4) | javascript:, data:, intent:, market:, itms-services:, file:, vbscript:. | `qr_script` ×6, **estimate** |
| Phone call | tel: — described (which number), not scored | — |

---

## 5. PDF documents

`checks/pdf.ts` and `checks/pdf-traces.ts`, on the device with pdf.js (no eval, no XFA).

| Check | Computation | Scored? |
|---|---|---|
| **Edit traces** | `ModDate − CreationDate > 1 h` (pdf-traces.ts:26), or Producer/Creator matches an online editor list (iLovePDF, Smallpdf, Sejda, …, :13). | **Shown on the card, not scored**: these rows carry no LR. |
| QR code on page 1 | Section 4. | yes |
| Gemini's look at page 1 | The page drawn as PNG (≤ 1400 px). | yes, `likely_edited` ×2–4 (section 10) |

---

## 6. Voice

`forensics/voice-math.ts`, on the device, on 16 kHz mono samples (`ai/files.ts:28`), first 60 s.
Frames of 512 samples (32 ms), no overlap; frame level = 20·log₁₀(RMS) dBFS (:64).

| Measurement | Computation | Hint rule (voiceHints, :231) | LR |
|---|---|---|---|
| Speech frames | level > max(−55 dBFS, P95(levels) − 30 dB) (:135) | no hints if speech < 15% or clip < 3 s | — |
| **Pitch range** | Autocorrelation per speech frame, lags for 70–400 Hz, r = Σx[i]x[i+L] / Σx², voiced if r > 0.5 (:98–116). Range = 12·log₂(P90/P10) semitones over ≥ 20 voiced frames (:140). | `flat_pitch` if < 2.5 semitones | ×1, **measured** (fired on 1% of real and 1% of fake clips): shown, not scored |
| Pauses | Runs of non-speech ≥ 150 ms between speech (:144–153) | — | — |
| **Noise floor / empty silence** | Median pause level; share of pause frames < −80 dBFS (:155–156). A room always has some noise; digitally empty pauses suggest generated or cut audio. | `empty_silence` if ≥ 2 pauses and > 60% of pause frames are empty | ×4; **measured** ×8 (11% of fakes, 0 of 200 real), kept at 4: few cases, and call apps' noise filters do this. **Not counted on live calls** (labs.ts:21) |
| **Background jump** | Per-pause median level; max − min in dB (:157–158). Joined recordings change the background. | `background_jump` if ≥ 15 dB, ≥ 2 pauses, pauses not mostly empty | ×2, **measured** ×1.9 (24% of fakes, 12% of real) |
| **Breaths** | In the last 0.6 s of each pause: ≥ 2 frames > pause P30 + 6 dB, > −70 dBFS, zero-crossing rate > 0.2 and spectral flatness > 0.2 (noise-like air) (:180–188). Many cloned voices never breathe (Layton et al. 2024). | `no_breaths` if 0 breaths in ≥ 6 s of speech | ×1, **measured** ×0.9 (no breath was heard in 49% of *real* clips): shown, not scored. Not counted on live calls |
| **Pause variation** | Coefficient of variation σ/μ of pause lengths, ≥ 4 pauses (:161). Some TTS voices pause with metronome regularity. | `even_pauses` if CV < 0.12 | ×1.5, **measured** |
| Flatness, energy > 4 kHz | Geometric/arithmetic mean of the Hann-windowed power spectrum; high-band bin = 4000·512/rate (:193) | reported to Gemini only | — |
| **Pitch wobble (jitter)** (1.4.4) | `voiceQuality`: frames of 32 ms, hop 16 ms; voiced if the normalised autocorrelation r = Σx[i]x[i+L] / √(Σx[i]²·Σx[i+L]²) peaks above 0.5 at a lag for 70–400 Hz. Jitter = mean \|T₍ᵢ₎ − T₍ᵢ₋₁₎\| over neighbouring voiced frames ÷ mean T (T = pitch period), ≥ 20 pairs. Natural voices wobble a little from moment to moment; many generated voices are smoother. | `smooth_pitch` if jitter < 7% (files only) | ×1.8, **measured**: 31% of real-world fakes vs 16% of real clips (DF24, ×1.9); ASVspoof ×2.7. AUC of "smoother = fake" 0.68 / 0.65 on the two sets |
| **Breathiness (HNR)** (1.4.4) | Harmonics-to-noise ratio per voiced frame, 10·log₁₀(r / (1 − r)) with r clipped to [0.01, 0.999]; the median over ≥ 20 voiced frames. A voice with almost no breath noise is unusually clean. | `clean_voice` if HNR > 11 dB (files only) | ×1.8, **measured**: 9% of real-world fakes vs 4% of real (DF24, ×2.0); ASVspoof ×5.2. AUC of "cleaner = fake" 0.58 / 0.72 |
| Shimmer | The same relative change, for frame loudness (RMS) | not scored: it pointed opposite ways on the two datasets (AUC 0.62 / 0.45) | — |

The voice weights were re-measured in 1.3.0 on 400 labelled clips (ASVspoof 2019 LA and
Deepfake-Eval-2024, add-one smoothed, 2-fold: tested on clips they weren't measured on). Result:
false alarms on real voices fell from 26% to 4% (laptop) and from 27% to 15% (with Gemini), at the
cost of fewer fakes flagged. Voice results are hints.

1.4.4 added jitter and HNR. On the same 400 clips the laptop's voice score went from AUC 0.53–0.57
to **0.67** on Deepfake-Eval-2024 (37% of fakes flagged, 12% of real) and from 0.51 to **0.73** on
ASVspoof (16% / 2%). The thresholds were chosen on these clips, so treat this as optimistic; the
evidence is that both signs point the same way on two independent datasets. Not counted on live
calls, where a call app's own audio processing hasn't been measured.

---

## 7. Video calls

### Motion (`forensics/video-math.ts`)

Grey thumbnails about every 450 ms (labs.ts:99). d_i = mean |frame_i − frame_{i+1}| (0–255).

| Hint | Rule | LR |
|---|---|---|
| `frozen` | ≥ 2 diffs and every d < 0.6 (:19, :30): a still picture played as a camera, or a frozen connection | ×4, **estimate** |
| `jump` | ≥ 3 diffs, max d > 14 and > 6 × max(1, median d) (:36) | ×2, **estimate** |

### The face over time (`forensics/face-math.ts`, `face-track.ts`)

MediaPipe Face Landmarker (478 points, bundled, CPU, on the device) on a 10 s clip at 8 fps
(frameMs = 125). Landmarks in pixels. Nothing is judged unless the face is found in ≥ 70% of frames
(`FACE_LIMITS`, :400); jitter and edges need an eye distance ≥ 18 px. During the hand check
(`challenge`), lost, shaking or jumping faces are expected and not counted.

| Sign | Computation | Threshold | LR (source) |
|---|---|---|---|
| **Blinks** (EAR) | Soukupová & Čech 2016: EAR = (\|p₂−p₆\| + \|p₃−p₅\|) / (2\|p₁−p₄\|), eyes [33,160,158,133,153,144] and [362,385,387,263,373,380] (:52–53, :73). Baseline = median mean-EAR. A blink: closed < 0.75·baseline, open ≥ 0.85·baseline before and after, ≤ 500 ms (:130–164). | `no_blink` if 0 blinks in ≥ 5 s (:465) | ×1.3, **estimate**: people blink 8–21/min (Bentivoglio 1997), P(none in 6 s \| real) ≈ 0.2–0.35 with fast blinks missed at 8 fps; newer swaps blink |
| **Landmark jitter** | 30 head-rigid points (outline, nose, eye corners). One round of generalised Procrustes: align each frame to frame 1 by the least-squares similarity (closed form: a = Σ(xu+yv), b = Σ(xv−yu), [c,s] = [a,b]/Σ(x²+y²); :176–204), average, re-align to the mean. Jitter_t = RMS over points of the second difference r(t+1) − 2r(t) + r(t−1), divided by the eye distance (:214–241). | `landmark_jitter` if median > 0.05 (ten times the 0.5% measured on a real portrait drifting in headless Chrome) | ×1.6, **estimate** after Sun et al. 2021 (LRNet) |
| **Face-edge flicker** | Grey 3×3 samples on the face oval scaled 0.85 (inside) and 1.15 (outside) about its centroid, following the face. Per frame: mean \|Δ − median Δ\| (the uniform exposure change removed) (:255–278). Ratio = median inside / max(1, median outside) (:308). | `edge_flicker` if ratio ≥ 1.6 and inside ≥ 3 grey levels | ×1.8, **estimate** after Li et al. 2020 (Face X-ray) |
| **Face jump** | Box step = max(centre move / face width, \|ln(width ratio)\|) (:336–339). | `face_jump` if max step > 0.33 and median < 0.06, ≥ 6 steps (:347) | ×1.5, **estimate** |
| **Face lost** | Frames without a face between the first and last frame with one. | `face_lost` if ≥ 2 (:452) | ×1.3, **estimate** |
| **Mouth–voice sync** | Mouth opening = inner-lip gap / mouth width (13–14 over 61–291). Pearson r between opening at t+lag and voice loudness at t, lag within ±500 ms, best kept (:359–382). Checked against the whole-screen version (`lipsync.ts`: 8×6 grid of cells, motion energy per cell, best cell and lag ≤ 5 frames, :55–95): if the face is out of step but something else on screen moves with the voice, another person is speaking → unclear (:389–392). | out of step if best r < 0.12 (r < 0.15 whole-screen); lagging if r ≥ 0.3 and \|lag\| ≥ 300 ms | `lipsync` ×2.5, **lit.**: LipForensics-style detectors reach AUC 0.53–0.87 across datasets, i.e. LR+ ≈ 1.5–3. A good match never counts as proof |

The frames Gemini sees are the oddest ones (`frameAnomalies`, :536) plus the first and last, and
Gemini is told which frames were flagged and why.

---

## 8. Watch mode (SPRT)

`forensics/sprt.ts`, driven from `sidepanel/analysis/useCallChecks.ts:184–212`. Each round grabs
3 frames, measures motion, and asks Gemini for a quick look (Nano every 20 s when ready, the cloud
every 45 s). Wald's sequential probability ratio test:

$$
S_n = \sum_{i=1}^{n} \operatorname{clip}\big(\ln \mathrm{LR}_i,\,-1.2,\,+2.3\big),\quad
A = \ln\frac{1-\beta}{\alpha} = \ln\frac{0.95}{0.01} = 4.554,\quad
B = \ln\frac{\beta}{1-\alpha} = \ln\frac{0.05}{0.99} = -2.986
$$

| Part | Value | Code |
|---|---|---|
| α (false alarms accepted), β (fakes missed) | 0.01, 0.05 | sprt.ts:13–16 |
| Per-round LR | geminiLR(reading) × (×4 if frozen), 1 without either (useCallChecks.ts:194) | |
| Step cap | +2.3 / −1.2, so one odd round can't raise the alarm: it takes at least two (2 × 2.3 = 4.6 ≥ 4.554) | sprt.ts:18–19, :31–36 |
| S ≥ A | alarm: stop, show a card, and ask the cloud for a second opinion on the same frames | |
| S ≤ B | "looks real so far": reset and keep watching (a face can be swapped in later) | useCallChecks.ts:209–211 |

Example: Gemini says "no clear signs" every round (×0.7, ln = −0.357): 9 rounds to reach B. A frozen
picture with no Gemini (×4, ln = 1.386): 4 rounds to the alarm.

---

## 9. Websites

`checks/site.ts` (`siteLab`, :87) and `checks/domain.ts`. The address and page structure are read in
the page by `readPage` (:33); only the address goes to the cloud lookups.

| Check | Computation | LR (source) |
|---|---|---|
| **Google Web Risk** | Cloud Function lookup of the address (:99–103). "Not listed" is shown but proves little. | `unsafe` ×60, **estimate** (no published FP rate); `alwaysFishy` |
| **Look-alike of a supplier** | registrable(d): last 2 labels, or 3 for a small list of two-part suffixes (co.id, co.uk, …) (domain.ts:1–18); core = registrable without suffix and punctuation. Match if: same core on a different domain (hyphen added / different ending); or equal after folding look-alike characters rn→m, vv→w, 0→o, 1/l/\|→l, 5→s (:29–31, :72); or Levenshtein(core, supplier core) ≤ 2 with both ≥ 5 characters (:33–45, :73). | `lookalike` ×15, **estimate** |
| **Brand near-copy** (1.4.4) | `checks/brands.ts`: 28 brands, the most impersonated in Check Point's 2026 reports plus Indonesia's banks, e-wallets and services, each with its own domains. The address's name (core) is a near-copy of a brand's: equal after folding look-alike characters, or edit distance 1 for names ≥ 6 letters, or one letter doubled. A brand's exact name on another ending (google.de) counts as the brand's own. | `brand_lookalike` ×5, **measured** (0.3% of 2,300 phishing vs 0.1% of 1,993 legitimate addresses; rare, kept modest) |
| **Brand name inside another address** (1.4.4) | The brand's word as a whole part of the address (split on dots and dashes), or a long word (≥ 6) at the start or end of a part, on a registrable domain that isn't the brand's, its service domains, or a brand top-level domain (cloud.microsoft). Combosquatting (Kintis et al., CCS 2017). | `brand_in_host` ×6, **measured** ×13.5 (3.7% of phishing vs 0.3% of legitimate addresses) |
| **Look-alike letters spelling a brand** (1.4.4) | xn-- labels decoded (RFC 3492 punycode), then Cyrillic/Greek/accented look-alikes folded to Latin (a subset of Unicode UTS #39 confusables) and compared with each brand's name. | `brand_homograph` ×20, **estimate** (ShamFinder, IMC 2019: >1,500 homographs of the top 1,000 brand domains) |
| **Punycode** | host has a label starting `xn--` that doesn't spell a known brand. | `punycode` ×1.2, **lit.** (Interisle 2025: IDNs are only 0.17% of phishing domains) |
| **Bare IP** | dotted quad or IPv6, not private (:120). | `ip_host` ×8, **measured** ×61 (1.5% of phishing, 0 of 1,993 legitimate; inflated, the legitimate sample is home pages) |
| **No https while asking for secrets** | password, card or OTP/PIN fields on an http page (:124). | `not_https` ×4, **lit.** (phishing 5–18% without https vs 1–5% of browsing: LR+ ≈ 2–10) |
| **Form posts elsewhere** | a form's action host has another registrable domain, on a page that asks for secrets (:130–134). | `form_elsewhere` ×6, **estimate** |
| **Exfiltration code** | page scripts (first 20,000 characters each) mention `api.telegram.org/bot`, Discord or Slack webhooks, webhook.site (:55–59). | `exfil` ×10, **estimate** (KnowBe4, SonicWall, Cyble on phishing kits) |
| **Brand mismatch** | a supplier's name (≥ 4 chars) in the title on an address that isn't theirs and isn't already a look-alike (:153–157). | `brand_mismatch` ×5, **estimate** (Phishpedia-style) |
| **TLD risk** | 9 worst TLDs (.top, .bond, …) / 13 risky ones (.xyz, .shop, …) (:65–66, :135–142). | `risky_tld_high` ×8 (Interisle 2025: .top ~13×, .bond ~42× their share, capped), `risky_tld` ×3 (new gTLDs: 11% of registrations, 51% of phishing, LR ≈ 4.6), **lit.** |
| **Free hosting** | 19 free-hosting suffixes, only with a password, card or code field (:68, :143–147). | `free_host` ×3, **lit.** (Interisle 2025: 10 providers carry 89% of subdomain phishing) |
| **Long host** | ≥ 5 labels or ≥ 3 hyphens (:159). | `long_host` ×4, **measured** ×33 (5.8% vs 0.2%; inflated for the same reason) |
| **Domain age** | RDAP via a Cloud Function. < 30 days → `young`; < 180 days → `young_months` (:164–172). | `young` ×12, **lit.** (Interisle: 57% of phishing domains used within 14 days of registration, ~2% of domains are that new); `young_months` ×2, **estimate** |

Gemini also looks at a screenshot of the tab with these measurements (never the page's text):
`likely_scam` maps to `likely_ai` (×3–6), `suspicious` to `likely_edited` (×2–4) (ai/prompts.ts:258).

---

## 10. Gemini's role

Gemini never produces the score. Its JSON reading (assessment, signs with optional boxes,
confidence) becomes **one** factor through `geminiLR` (media-score.ts:105–122); its 2nd and 3rd
signs are shown but not counted again (:153–154). A reading of "no clear signs" that still lists a
sign is downgraded to "unclear" (ai/prompts.ts:197).

| Kind / reading | LR (n = number of signs) | Source |
|---|---|---|
| Picture, `likely_ai` | min(8, 5·1.3^(n−1)) | **measured** on Synthbuster+ (150 readings): 31 of 75 fakes, 0 of 75 real (LR+ ≥ 5 at the 95% bound; ×8.0 on all files) |
| Picture, `no_clear_signs` | 0.6 | **measured** ×0.6 |
| Voice, `likely_ai` | min(3, 2·1.2^(n−1)) | **measured** ×2.2 (60 clips) |
| Voice, `no_clear_signs` / other | 0.8 / 1 | **measured** ×0.8 |
| Hand check (`challenge`), `likely_ai` or `likely_edited` | 12 | **lit.**: GOTCHA (Mittal et al. 2024), hand occlusion degraded live deepfakes most; set at 12 not 30 because newer tools occlude better |
| Other kinds, `likely_ai` | min(6, 3·1.3^(n−1)) | **lit.**: Jia et al. 2024, TPR 0.45–0.61 at TNR 0.833 → LR+ ≈ 3 |
| Other kinds, `likely_edited` | min(4, 2·1.3^(n−1)) | **estimate** (weaker than AI detection) |
| `unclear` | 1 + 0.3·n | **estimate** |
| Other kinds, `no_clear_signs` | 0.7 | **lit.** LR− ≈ 0.6, kept conservative |

**Hybrid escalation** (`ai/escalate.ts`, `secondOpinionReason`, :35). Gemini Nano on the device takes
the first look (`PREFER_ON_DEVICE`); the same request goes to the cloud model only when:

1. Nano answered `unclear`; or
2. Nano saw no clear signs but the device's own checks found a hint; or
3. Nano's confidence was `low` (unless Nano is *trusted*); or
4. Nano said likely AI/edited with ≤ 1 sign and not high confidence (unless *trusted*); or
5. Nano is *doubtful* and its confidence wasn't high.

**Trust** (`ai/stats.ts`, `trustFor`, :89): each time the cloud gives a second opinion, FISHY records
whether it agreed with Nano (both positive or both not, :71). rate = (agreed + 1)/(n + 2) (Laplace).
After n ≥ 8 second opinions, rate ≥ 0.9 → *trusted*, rate < 0.6 → *doubtful* (escalate.ts:24–26).
Only counts are stored, on the device.

---

## 11. Messages and the rules engine

**Tactics** (`ai/tactics.ts`). Gemini tags five pressure tactics (urgency, secrecy, authority, skips
the process, new payment details), with quotes. Raw text goes only to Gemini Nano on the device; the
cloud model gets a redacted copy (links, emails, phone-like numbers and any run of 6+ digits replaced, `redact.ts`). A fixed
keyword list (`ai/keywords.ts`, English and Indonesian) always runs too, and its hits for tactics
the model missed are added, so a message that talks the model out of seeing pressure still trips
it (:97).

**Known scams** (`checks/known.ts`). Accounts, phone numbers and link domains in the message are
matched on the device against the known-scam list (accounts by their last 4 digits when the list
holds a masked value, phones and registrable domains exactly).

**Rules engine** (`rules/engine.ts`, `decide`, :194; rules from Remote Config `scam_rules`, the
built-in copy matches `remoteconfig.template.json`, version 17):

$$
\text{score} = \sum_{\text{distinct kinds } k} w_k \cdot \max(1, \text{strength}_k), \qquad
\text{Fishy} \iff \text{score} \ge 3 \;\lor\; \text{any always-fishy kind}
$$

| Signal | Weight | From |
|---|---|---|
| known scam account / domain, unsafe link, AI label, AI tool, face broke up behind a hand | always Fishy | |
| pressure tactics | 1 × number of distinct tactics (3 tactics = Fishy alone) | tactics |
| Gemini's picture / voice / video / document / site signs | 1 × strength (3 for likely AI/edited, so Fishy alone; 1 for "something odd") | media-signals.ts |
| look-alike site, QR risky, reported before | 3 | |
| tamper trace (thumbnail/grid/resaved: one strength-2 or two hints), frozen video, site risk | 2 (× strength) | |
| young domain, voice measurements, lip-sync off, edited with | 1 | |

The media card's score (section 1) and the message verdict are computed separately; the media
findings reach the verdict as these signals (`media-signals.ts`). Scam *patterns* (e.g. "Deepfake on
a video call, with pressure") are named from the set of signals present, most specific first.

---

## 12. What leaves the device

| Check | On the device | Leaves the device |
|---|---|---|
| Picture marks, pixel checks, QR decoding, PDF metadata | everything | nothing |
| Reported before | the perceptual hash | the 64-bit hash and its four 16-bit bands (Firestore lookup) |
| Gemini on a picture / page / frames | Nano's first look | the picture (≤ 1536 px) and the measurement paragraph, only when escalated (or Nano isn't available) |
| Voice | all measurements | the clip as 16 kHz WAV (≤ 60 s) and the measurements: Firebase AI Logic can't send audio to Nano yet |
| Video | motion, MediaPipe landmarks, all face math | one frame sheet, only when escalated |
| Website, QR links | address and page checks | the address (origin + path, no query) to Web Risk and RDAP; a screenshot when Gemini's cloud model is used, never the page text |
| Message | Nano reads the raw text | a redacted copy, only when Nano isn't available |

---

## 13. Known limits

Found while writing this page (see also the audit list in the pull request):

- **EXIF orientation and the thumbnail check.** `createImageBitmap` applies the EXIF orientation
  by default, but the embedded thumbnail has no orientation of its own. A portrait phone photo
  stored landscape with Orientation 6 or 8 may therefore show an aspect mismatch (> 0.05) and raise
  `thumbnail` (×8) on an untouched photo. Not changed here: it needs checking in Chrome on real phone
  photos.
- **Punycode imitations of a supplier** aren't decoded, so the look-alike check compares the
  `xn--…` form and misses them; they count only ×1.2 (`punycode`). Look-alike folding covers a few
  ASCII swaps, not Unicode confusables.
- **Registrable domain** uses a short list of two-part suffixes, not the Public Suffix List: on
  e.g. `.com.br` every site has the registrable domain `com.br`.
- **Watch mode's "1% false-alarm rate"** holds for the SPRT only if each round's LR is a true
  likelihood ratio and rounds are independent; the LRs are estimates, steps are capped, and the test
  restarts after each "real" decision, so over a long call the real rate is higher.
- **Pitch** is autocorrelation normalised by the whole frame's energy, which lowers r at long lags;
  very low voices (< ~90 Hz) are under-detected. `flat_pitch` isn't scored, so the effect is small.
- **Not measured:** video calls (no labelled live deepfake calls; thresholds are literature-based),
  Gemini Nano itself (the eval used the cloud model), and the website checks.
