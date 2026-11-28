# FISHY evaluation on public datasets

Runs FISHY's own checks (the same functions the extension calls) over labelled real and fake files
from public benchmarks, and reports how many fakes it catches and how many real files it wrongly
flags. Results are in the main README ("How well it works").

## Datasets

| Set | What | Sample used | Licence / access |
|---|---|---|---|
| [Synthbuster+](https://huggingface.co/datasets/marco-willi/synthbuster-plus) (test split) | Real photos from RAW camera files (RAISE-1k) and AI pictures from 13 generators: DALL·E 2/3, Midjourney v5, Firefly, Imagen 3, GLIDE, Stable Diffusion 1.3/1.4/2/XL/3, FLUX.1 dev/schnell | all 200 real, 20 per generator | Research use; images are not redistributed here |
| [ASVspoof 2019 LA](https://huggingface.co/datasets/SpeechAntiSpoofingBenchmarks/ASVspoof2019_LA) (eval) | The standard voice-spoofing benchmark: real speech and 13 TTS / voice-conversion attacks (A07–A19); 2–5 s utterances | 100 real, 100 spoofed spread over the attacks | ASVspoof licence (research) |
| [Deepfake-Eval-2024](https://huggingface.co/datasets/xxuan-speech/Deepfake-Eval-2024-audio) (test) | In-the-wild audio deepfakes collected from social media in 2024, labelled by TrueMedia.org | 100 real, 100 fake recordings (seed 7) | MIT |

No video benchmark is included: the standard ones (FaceForensics++, Celeb-DF, Deepfake-Eval-2024
video) need a signed request form.

## Run it

```sh
export FISHY_EVAL_DATA=/path/to/fishy-eval-data     # outside the repo; a few GB
pip install pyarrow numpy scikit-learn
# pictures: download the 9 Synthbuster+ test shards (~4 GB) into $FISHY_EVAL_DATA/sb/test-0000N.parquet, then
python scripts/eval/extract_pictures.py 20
# voices (downloads only what it samples)
python scripts/eval/get_voice.py 100

# the runner page, and headless Chrome
FISHY_EVAL_DATA=$FISHY_EVAL_DATA npx vite --config extension/eval/vite.config.ts --port 4324
chrome --headless=new --remote-debugging-port=9350 --user-data-dir=/tmp/fishy-eval about:blank

# laptop checks on every file; GEMINI_PER_CLASS=n also asks Gemini (throttled) about n real and n
# fake files per dataset, which needs extension/.env.local (Firebase config and an App Check debug token)
GEMINI_PER_CLASS=50 node scripts/eval/drive.mjs $FISHY_EVAL_DATA pictures results-pictures.json
GEMINI_PER_CLASS=30 node scripts/eval/drive.mjs $FISHY_EVAL_DATA voice results-voice.json
python scripts/eval/report.py results-*.json --md report.md --model learned.json
```

`report.py` prints the tables, with 95% Wilson intervals, and fits the learned weights (logistic
regression, 5-fold stratified cross-validation, and train-on-one-dataset/test-on-the-other).
