/* The messages between the floating window's Gemini Nano stand-in and the offscreen page. */

export const NANO_REQUEST = 'fishy_offscreen_nano';

export type WireContent = { type: 'text'; value: string } | { type: string; image: { b64: string; mime: string } };
export interface WireMessage {
  role: string;
  content: string | WireContent[];
}

export type NanoJob =
  | { op: 'availability'; options?: unknown }
  | { op: 'prompt'; options?: unknown; input: string | WireMessage[]; promptOptions?: unknown };

declare const LanguageModel:
  | {
      availability(o?: unknown): Promise<string>;
      create(o?: unknown): Promise<{ prompt(input: unknown, opts?: unknown): Promise<string>; destroy(): void }>;
    }
  | undefined;

/** Runs a job with Chrome's own Gemini Nano (in the offscreen page). */
export async function runNanoJob(job: NanoJob): Promise<unknown> {
  if (typeof LanguageModel === 'undefined') return job.op === 'availability' ? 'unavailable' : Promise.reject(new Error('Gemini Nano isn’t available.'));
  if (job.op === 'availability') return LanguageModel.availability(job.options);
  const input =
    typeof job.input === 'string'
      ? job.input
      : await Promise.all(
          job.input.map(async (m) => ({
            role: m.role,
            content:
              typeof m.content === 'string'
                ? m.content
                : await Promise.all(
                    m.content.map(async (c) => {
                      if (!('image' in c)) return c;
                      const bytes = Uint8Array.from(atob(c.image.b64), (ch) => ch.charCodeAt(0));
                      return { type: c.type, value: await createImageBitmap(new Blob([bytes], { type: c.image.mime })) };
                    }),
                  ),
          })),
        );
  const session = await LanguageModel.create(job.options);
  try {
    return await session.prompt(input, job.promptOptions);
  } finally {
    session.destroy();
  }
}
