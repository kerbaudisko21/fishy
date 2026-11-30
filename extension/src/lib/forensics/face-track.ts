import type { FaceLandmarker } from '@mediapipe/tasks-vision';
// The model's runtime ships inside the extension (MV3 forbids code from elsewhere): Vite copies
// these two files from the npm package into the build, so they always match the library's version.
import wasmLoaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

/*
 * Finds the face in each frame of a video check, on the laptop: MediaPipe Face Landmarker
 * (Apache-2.0), 478 points per face. The model, face_landmarker.task (float16, version 1, 3.76 MB,
 * sha256 64184e22…bc9ff), is bundled in public/mediapipe/; it was downloaded once from
 * storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/.
 * Loaded only when a video check runs, then kept for the next one. CPU is enough for ~50 small frames.
 * Nothing leaves the laptop: the landmarks become the numbers in face-math.ts.
 */

const MODEL_PATH = '/mediapipe/face_landmarker.task';

let loading: Promise<FaceLandmarker> | null = null;
/** detectForVideo needs timestamps that only go up, across every check the panel runs. */
let lastTs = 0;

export function loadFaceModel(): Promise<FaceLandmarker> {
  loading ??= (async () => {
    const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
    return FaceLandmarker.createFromOptions(
      { wasmLoaderPath: new URL(wasmLoaderUrl, location.href).href, wasmBinaryPath: new URL(wasmBinaryUrl, location.href).href },
      {
        baseOptions: { modelAssetPath: new URL(MODEL_PATH, location.href).href, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      },
    );
  })();
  // A failed load can be tried again on the next check.
  loading.catch(() => (loading = null));
  return loading;
}

/**
 * The landmarks of the (largest) face in each frame, as flat [x, y, …] in pixels of the frame,
 * or null where there is no face. `times`: when each frame was taken, in ms from the first.
 */
export async function trackFaces(images: ImageData[], times: number[]): Promise<Array<Float32Array | null>> {
  const model = await loadFaceModel();
  const base = Math.max(lastTs + 1000, performance.now());
  const out: Array<Float32Array | null> = [];
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const ts = Math.max(lastTs + 1, base + (times[i] ?? i * 125));
    lastTs = ts;
    const r = model.detectForVideo(img, ts);
    const face = r.faceLandmarks[0];
    if (!face?.length) {
      out.push(null);
      continue;
    }
    const pts = new Float32Array(face.length * 2);
    face.forEach((p, k) => {
      pts[2 * k] = p.x * img.width;
      pts[2 * k + 1] = p.y * img.height;
    });
    out.push(pts);
  }
  return out;
}
