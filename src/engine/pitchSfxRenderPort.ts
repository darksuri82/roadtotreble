/** v14.0.1 the main thread's line to the sound worker (null where there are no workers). */
import type { PitchSfxId } from './pitchMatchSfxSynth';

/** A take of a match sound, or one of the two crowd beds. */
export interface PitchSfxRenderRequest {
  readonly id: PitchSfxId | 'bed_a' | 'bed_b';
  readonly take: number;
  readonly rate: number;
}

export interface PitchSfxRenderReply {
  readonly id: PitchSfxRenderRequest['id'];
  readonly take: number;
  readonly data: Float32Array;
}

export interface PitchSfxRenderPort {
  post: (req: PitchSfxRenderRequest) => void;
  close: () => void;
}

export type OpenPitchSfxRenderPort = (onReply: (reply: PitchSfxRenderReply) => void, onFail: () => void) => PitchSfxRenderPort | null;

export const openPitchSfxRenderPort: OpenPitchSfxRenderPort = (onReply, onFail) => {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = new Worker(new URL('./pitchSfxRender.worker.ts', import.meta.url), { type: 'module' });
    const close = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
    };
    const fail = () => {
      close();
      onFail();
    };
    worker.onmessage = (e: MessageEvent<PitchSfxRenderReply>) => onReply(e.data);
    worker.onerror = fail;
    worker.onmessageerror = fail;
    return { post: (req) => worker.postMessage(req), close };
  } catch {
    return null;
  }
};
