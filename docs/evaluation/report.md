## Laptop checks only (Gemini off)

| Dataset | Real / fake | Fakes caught ("Fishy") | Fakes flagged ("Fishy" or "Suspect") | Real wrongly "Fishy" | Real wrongly flagged | AUC |
|---|---|---|---|---|---|---|
| synthbuster (pictures) | 200 / 260 | 16% (41/260; 95% CI 12–21%) | 17% (45/260; 95% CI 13–22%) | 0% (1/200; 95% CI 0–3%) | 0% (1/200; 95% CI 0–3%) | 0.58 |
| synthbuster-nano (pictures) | 50 / 50 | 16% (8/50; 95% CI 8–29%) | 18% (9/50; 95% CI 10–31%) | 0% (0/50; 95% CI 0–7%) | 0% (0/50; 95% CI 0–7%) | 0.59 |
| whatsapp-jpeg (pictures) | 200 / 260 | 0% (0/260; 95% CI 0–1%) | 0% (0/260; 95% CI 0–1%) | 0% (1/200; 95% CI 0–3%) | 1% (2/200; 95% CI 0–4%) | 0.49 |
| unidata-pairs (videos) | 5 / 5 | 0% (0/5; 95% CI 0–43%) | 0% (0/5; 95% CI 0–43%) | 0% (0/5; 95% CI 0–43%) | 0% (0/5; 95% CI 0–43%) | 0.50 |
| asvspoof (voices) | 100 / 100 | 0% (0/100; 95% CI 0–4%) | 1% (1/100; 95% CI 0–5%) | 0% (0/100; 95% CI 0–4%) | 0% (0/100; 95% CI 0–4%) | 0.51 |
| df24 (voices) | 100 / 100 | 0% (0/100; 95% CI 0–4%) | 50% (50/100; 95% CI 40–60%) | 0% (0/100; 95% CI 0–4%) | 52% (52/100; 95% CI 42–62%) | 0.55 |

**synthbuster: fakes flagged by source** ("Fishy" or "Suspect")

| Source | Flagged |
|---|---|
| FLUX.1-dev | 0% (0/20; 95% CI 0–16%) |
| FLUX.1-schnell | 0% (0/20; 95% CI 0–16%) |
| SD3-medium | 0% (0/20; 95% CI 0–16%) |
| dalle2 | 100% (20/20; 95% CI 84–100%) |
| dalle3 | 10% (2/20; 95% CI 3–30%) |
| firefly | 100% (20/20; 95% CI 84–100%) |
| glide | 0% (0/20; 95% CI 0–16%) |
| imagen3 | 5% (1/20; 95% CI 1–24%) |
| midjourney-v5 | 5% (1/20; 95% CI 1–24%) |
| stable-diffusion-1-3 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-1-4 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-2 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-xl | 5% (1/20; 95% CI 1–24%) |

**synthbuster: how often each sign fired**

| Sign | On real files | On fakes | Measured likelihood ratio |
|---|---|---|---|
| grid | 0/200 | 4/260 | 6.9 |

**synthbuster-nano: fakes flagged by source** ("Fishy" or "Suspect")

| Source | Flagged |
|---|---|
| FLUX.1-dev | 0% (0/4; 95% CI 0–49%) |
| FLUX.1-schnell | 0% (0/4; 95% CI 0–49%) |
| SD3-medium | 0% (0/4; 95% CI 0–49%) |
| dalle2 | 100% (4/4; 95% CI 51–100%) |
| dalle3 | 0% (0/4; 95% CI 0–49%) |
| firefly | 100% (4/4; 95% CI 51–100%) |
| glide | 0% (0/4; 95% CI 0–49%) |
| imagen3 | 25% (1/4; 95% CI 5–70%) |
| midjourney-v5 | 0% (0/4; 95% CI 0–49%) |
| stable-diffusion-1-3 | 0% (0/4; 95% CI 0–49%) |
| stable-diffusion-1-4 | 0% (0/4; 95% CI 0–49%) |
| stable-diffusion-2 | 0% (0/3; 95% CI 0–56%) |
| stable-diffusion-xl | 0% (0/3; 95% CI 0–56%) |

**synthbuster-nano: how often each sign fired**

| Sign | On real files | On fakes | Measured likelihood ratio |
|---|---|---|---|
| grid | 0/50 | 1/50 | 3.0 |

**whatsapp-jpeg: fakes flagged by source** ("Fishy" or "Suspect")

| Source | Flagged |
|---|---|
| FLUX.1-dev | 0% (0/20; 95% CI 0–16%) |
| FLUX.1-schnell | 0% (0/20; 95% CI 0–16%) |
| SD3-medium | 0% (0/20; 95% CI 0–16%) |
| dalle2 | 0% (0/20; 95% CI 0–16%) |
| dalle3 | 0% (0/20; 95% CI 0–16%) |
| firefly | 0% (0/20; 95% CI 0–16%) |
| glide | 0% (0/20; 95% CI 0–16%) |
| imagen3 | 0% (0/20; 95% CI 0–16%) |
| midjourney-v5 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-1-3 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-1-4 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-2 | 0% (0/20; 95% CI 0–16%) |
| stable-diffusion-xl | 0% (0/20; 95% CI 0–16%) |

**unidata-pairs: how often each sign fired**

| Sign | On real files | On fakes | Measured likelihood ratio |
|---|---|---|---|
| no_blink | 3/5 | 3/5 | 1.0 |

**asvspoof: fakes flagged by source** ("Fishy" or "Suspect")

| Source | Flagged |
|---|---|
| A07 | 0% (0/8; 95% CI 0–32%) |
| A08 | 0% (0/8; 95% CI 0–32%) |
| A09 | 0% (0/8; 95% CI 0–32%) |
| A10 | 0% (0/8; 95% CI 0–32%) |
| A11 | 0% (0/8; 95% CI 0–32%) |
| A12 | 0% (0/8; 95% CI 0–32%) |
| A13 | 0% (0/8; 95% CI 0–32%) |
| A14 | 0% (0/8; 95% CI 0–32%) |
| A15 | 0% (0/8; 95% CI 0–32%) |
| A16 | 12% (1/8; 95% CI 2–47%) |
| A17 | 0% (0/8; 95% CI 0–32%) |
| A18 | 0% (0/7; 95% CI 0–35%) |
| A19 | 0% (0/5; 95% CI 0–43%) |

**asvspoof: how often each sign fired**

| Sign | On real files | On fakes | Measured likelihood ratio |
|---|---|---|---|
| flat_pitch | 1/100 | 1/100 | 1.0 |
| no_breaths | 0/100 | 1/100 | 3.0 |

**df24: how often each sign fired**

| Sign | On real files | On fakes | Measured likelihood ratio |
|---|---|---|---|
| background_jump | 12/100 | 24/100 | 2.0 |
| empty_silence | 0/100 | 11/100 | 23.0 |
| even_pauses | 1/100 | 2/100 | 1.7 |
| flat_pitch | 1/100 | 1/100 | 1.0 |
| no_breaths | 49/100 | 45/100 | 0.9 |

## With Gemini (the hybrid FISHY users get)

The same subset scored three ways: the laptop checks alone, Gemini alone ("likely AI" or "likely edited" counts as caught), and both together (FISHY's score).

| Dataset | Real / fake | Laptop only: fakes flagged / real flagged | Gemini alone: fakes caught / real flagged | FISHY (both): fakes caught ("Fishy") | FISHY: fakes flagged ("Fishy" or "Suspect") | FISHY: real wrongly flagged | AUC laptop → FISHY | Gemini errors |
|---|---|---|---|---|---|---|---|---|
| synthbuster (pictures) | 50 / 50 | 18% (9/50; 95% CI 10–31%) / 0% (0/50; 95% CI 0–7%) | 40% (20/50; 95% CI 28–54%) / 0% (0/50; 95% CI 0–7%) | 16% (8/50; 95% CI 8–29%) | 52% (26/50; 95% CI 39–65%) | 0% (0/50; 95% CI 0–7%) | 0.59 → 0.77 | 0 |

**synthbuster, with Gemini: fakes flagged by source**

| Source | Flagged by FISHY |
|---|---|
| FLUX.1-dev | 0% (0/4; 95% CI 0–49%) |
| FLUX.1-schnell | 25% (1/4; 95% CI 5–70%) |
| SD3-medium | 0% (0/4; 95% CI 0–49%) |
| dalle2 | 100% (4/4; 95% CI 51–100%) |
| dalle3 | 100% (4/4; 95% CI 51–100%) |
| firefly | 100% (4/4; 95% CI 51–100%) |
| glide | 75% (3/4; 95% CI 30–95%) |
| imagen3 | 25% (1/4; 95% CI 5–70%) |
| midjourney-v5 | 25% (1/4; 95% CI 5–70%) |
| stable-diffusion-1-3 | 75% (3/4; 95% CI 30–95%) |
| stable-diffusion-1-4 | 50% (2/4; 95% CI 15–85%) |
| stable-diffusion-2 | 67% (2/3; 95% CI 21–94%) |
| stable-diffusion-xl | 33% (1/3; 95% CI 6–79%) |

| synthbuster-nano (pictures) | 50 / 50 | 18% (9/50; 95% CI 10–31%) / 0% (0/50; 95% CI 0–7%) | 24% (12/50; 95% CI 14–37%) / 4% (2/50; 95% CI 1–13%) | 16% (8/50; 95% CI 8–29%) | 40% (20/50; 95% CI 28–54%) | 4% (2/50; 95% CI 1–13%) | 0.59 → 0.69 | 0 |

**synthbuster-nano, with Gemini: fakes flagged by source**

| Source | Flagged by FISHY |
|---|---|
| FLUX.1-dev | 0% (0/4; 95% CI 0–49%) |
| FLUX.1-schnell | 0% (0/4; 95% CI 0–49%) |
| SD3-medium | 0% (0/4; 95% CI 0–49%) |
| dalle2 | 100% (4/4; 95% CI 51–100%) |
| dalle3 | 75% (3/4; 95% CI 30–95%) |
| firefly | 100% (4/4; 95% CI 51–100%) |
| glide | 75% (3/4; 95% CI 30–95%) |
| imagen3 | 25% (1/4; 95% CI 5–70%) |
| midjourney-v5 | 0% (0/4; 95% CI 0–49%) |
| stable-diffusion-1-3 | 25% (1/4; 95% CI 5–70%) |
| stable-diffusion-1-4 | 50% (2/4; 95% CI 15–85%) |
| stable-diffusion-2 | 67% (2/3; 95% CI 21–94%) |
| stable-diffusion-xl | 0% (0/3; 95% CI 0–56%) |

| whatsapp-jpeg (pictures) | 25 / 25 | 0% (0/25; 95% CI 0–13%) / 0% (0/25; 95% CI 0–13%) | 44% (11/25; 95% CI 27–63%) / 0% (0/25; 95% CI 0–13%) | 0% (0/25; 95% CI 0–13%) | 44% (11/25; 95% CI 27–63%) | 0% (0/25; 95% CI 0–13%) | 0.50 → 0.72 | 0 |

**whatsapp-jpeg, with Gemini: fakes flagged by source**

| Source | Flagged by FISHY |
|---|---|
| FLUX.1-dev | 0% (0/2; 95% CI 0–66%) |
| FLUX.1-schnell | 50% (1/2; 95% CI 9–91%) |
| SD3-medium | 50% (1/2; 95% CI 9–91%) |
| dalle2 | 0% (0/2; 95% CI 0–66%) |
| dalle3 | 100% (2/2; 95% CI 34–100%) |
| firefly | 100% (2/2; 95% CI 34–100%) |
| glide | 0% (0/2; 95% CI 0–66%) |
| imagen3 | 0% (0/2; 95% CI 0–66%) |
| midjourney-v5 | 100% (2/2; 95% CI 34–100%) |
| stable-diffusion-1-3 | 50% (1/2; 95% CI 9–91%) |
| stable-diffusion-1-4 | 50% (1/2; 95% CI 9–91%) |
| stable-diffusion-2 | 50% (1/2; 95% CI 9–91%) |
| stable-diffusion-xl | 0% (0/1; 95% CI 0–79%) |

| unidata-pairs (videos) | 5 / 5 | 0% (0/5; 95% CI 0–43%) / 0% (0/5; 95% CI 0–43%) | 20% (1/5; 95% CI 4–62%) / 0% (0/5; 95% CI 0–43%) | 0% (0/5; 95% CI 0–43%) | 20% (1/5; 95% CI 4–62%) | 0% (0/5; 95% CI 0–43%) | 0.50 → 0.56 | 0 |
| asvspoof (voices) | 30 / 30 | 0% (0/30; 95% CI 0–11%) / 0% (0/30; 95% CI 0–11%) | 27% (8/30; 95% CI 14–44%) / 27% (8/30; 95% CI 14–44%) | 0% (0/30; 95% CI 0–11%) | 27% (8/30; 95% CI 14–44%) | 27% (8/30; 95% CI 14–44%) | 0.50 → 0.52 | 0 |

**asvspoof, with Gemini: fakes flagged by source**

| Source | Flagged by FISHY |
|---|---|
| A07 | 33% (1/3; 95% CI 6–79%) |
| A08 | 0% (0/3; 95% CI 0–56%) |
| A09 | 0% (0/3; 95% CI 0–56%) |
| A10 | 33% (1/3; 95% CI 6–79%) |
| A11 | 0% (0/2; 95% CI 0–66%) |
| A12 | 50% (1/2; 95% CI 9–91%) |
| A13 | 50% (1/2; 95% CI 9–91%) |
| A14 | 50% (1/2; 95% CI 9–91%) |
| A15 | 0% (0/2; 95% CI 0–66%) |
| A16 | 50% (1/2; 95% CI 9–91%) |
| A17 | 50% (1/2; 95% CI 9–91%) |
| A18 | 0% (0/2; 95% CI 0–66%) |
| A19 | 50% (1/2; 95% CI 9–91%) |

| df24 (voices) | 30 / 30 | 30% (9/30; 95% CI 17–48%) / 53% (16/30; 95% CI 36–70%) | 47% (14/30; 95% CI 30–64%) / 10% (3/30; 95% CI 3–26%) | 7% (2/30; 95% CI 2–21%) | 50% (15/30; 95% CI 33–67%) | 27% (8/30; 95% CI 14–44%) | 0.43 → 0.58 | 0 |

## Gemini Nano on the device

Run in Chrome with Gemini Nano available, through Firebase AI Logic's hybrid mode (`PREFER_ON_DEVICE`). Nano reads every picture first; the cloud is asked for a second opinion only when Nano is unsure or the laptop's checks disagree with it.

| Dataset | Real / fake | Nano alone: fakes caught / real flagged | Answered on the device alone | Cloud second opinion asked | Hybrid (final answer): fakes caught / real flagged | FISHY (both): fakes flagged / real flagged |
|---|---|---|---|---|---|---|
| synthbuster-nano (pictures) | 50 / 50 | 8% (4/50; 95% CI 3–19%) / 4% (2/50; 95% CI 1–13%) | 54 of 100 | 46 of 100 | 24% (12/50; 95% CI 14–37%) / 4% (2/50; 95% CI 1–13%) | 40% (20/50; 95% CI 28–54%) / 4% (2/50; 95% CI 1–13%) |

## Calibrating the picture weights


### Calibrated weights, tested on files they were not measured on (2-fold)

| Scored with | AUC hand-set → measured | Hand-set: fakes flagged / real flagged | Measured: fakes flagged / real flagged |
|---|---|---|---|
| Laptop signs | 0.50 → **0.50** | 1% (5/570; 95% CI 0–2%) / 0% (0/450; 95% CI 0–1%) | 1% (5/570; 95% CI 0–2%) / 0% (0/450; 95% CI 0–1%) |
| Laptop signs + Gemini | 0.68 → **0.67** | 36% (45/125; 95% CI 28–45%) / 2% (2/125; 95% CI 0–6%) | 35% (44/125; 95% CI 27–44%) / 1% (1/125; 95% CI 0–4%) |

Weights measured on all files (FISHY ships these rounded, and more conservative where the sample is small; the exact values are in extension/src/lib/media-score.ts): grid ×4.7; Gemini: likely_ai ×8.0, likely_edited ×0.5, no_clear_signs ×0.7, unclear ×3.0

## Calibrating the voice weights


### Calibrated weights, tested on files they were not measured on (2-fold)

| Scored with | AUC hand-set → measured | Hand-set: fakes flagged / real flagged | Measured: fakes flagged / real flagged |
|---|---|---|---|
| Laptop signs | 0.56 → **0.56** | 18% (35/200; 95% CI 13–23%) / 6% (12/200; 95% CI 3–10%) | 12% (23/200; 95% CI 8–17%) / 4% (9/200; 95% CI 2–8%) |
| Laptop signs + Gemini | 0.59 → **0.63** | 37% (22/60; 95% CI 26–49%) / 20% (12/60; 95% CI 12–32%) | 20% (12/60; 95% CI 12–32%) / 10% (6/60; 95% CI 5–20%) |

Weights measured on all files (FISHY ships these rounded, and more conservative where the sample is small; the exact values are in extension/src/lib/media-score.ts): background_jump ×1.9, empty_silence ×8.0, even_pauses ×1.5, flat_pitch ×1.0, no_breaths ×0.9; Gemini: likely_ai ×2.2, likely_edited ×0.7, no_clear_signs ×0.8, unclear ×0.7

### Learned weights (pictures): 5-fold cross-validation

- Hand-set weights AUC: 0.54; learned weights AUC: **0.53** (1020 files)
- At ≤5% false alarms on real files, the learned weights catch 9% (54/570; 95% CI 7–12%) of fakes
- Trained on synthbuster, tested on synthbuster-nano: AUC 0.59
- Trained on synthbuster, tested on whatsapp-jpeg: AUC 0.50
- Trained on synthbuster-nano, tested on synthbuster: AUC 0.58
- Trained on synthbuster-nano, tested on whatsapp-jpeg: AUC 0.50
- Trained on whatsapp-jpeg, tested on synthbuster: AUC 0.42
- Trained on whatsapp-jpeg, tested on synthbuster-nano: AUC 0.42

| Feature | Weight (log-odds per standard deviation) |
|---|---|
| aiTool | +0.50 |
| aiLabel | +0.46 |
| grid | +0.33 |
| editedWith | -0.15 |

### Learned weights (voices): 5-fold cross-validation

- Hand-set weights AUC: 0.53; learned weights AUC: **0.76** (400 files)
- At ≤5% false alarms on real files, the learned weights catch 36% (72/200; 95% CI 30–43%) of fakes
- Trained on asvspoof, tested on df24: AUC 0.64
- Trained on df24, tested on asvspoof: AUC 0.55

| Feature | Weight (log-odds per standard deviation) |
|---|---|
| speech | +1.26 |
| breathsPerMin_missing | +0.61 |
| noiseFloor | -0.57 |
| pitchRange | -0.44 |
| flatness | -0.42 |
| noiseFloor_missing | +0.41 |
| emptySilence | +0.40 |
| highBand | +0.31 |
| backgroundJump | +0.30 |
| pauseVariation | -0.28 |
| pauseVariation_missing | -0.18 |
| breathsPerMin | -0.18 |
