/**
 * v14.0.1 the figure painter's job sheet: what the pitch asks the bake worker for and what comes back.
 * The worker runs the very same painter and packer as the main thread, so a cell is byte for byte the same
 * wherever it was made. No DOM here (it runs inside the worker and in the tests).
 */
import { renderSdCharacterFrame } from './pitchSdSpriteRig';
import type { SdCharacterSpec, SdPose } from './pitchSdSpriteRig';
import { packGridCell } from './pitchSpriteCellPack';

export interface PitchSpriteBakeJob {
  /** the strip it belongs to (its spec was sent once, before its first job) */
  readonly strip: number;
  /** the caller's own cell number, sent back untouched */
  readonly slot: number;
  readonly pose: SdPose;
}

export type PitchSpriteBakeRequestMessage =
  | { readonly t: 'strip'; readonly strip: number; readonly spec: SdCharacterSpec }
  | { readonly t: 'drop'; readonly strip: number }
  | { readonly t: 'bake'; readonly cellW: number; readonly cellH: number; readonly jobs: readonly PitchSpriteBakeJob[]; /** used-up cells to paint into again */ readonly spare: readonly ArrayBuffer[] };

export interface PitchSpriteBakedCell {
  readonly strip: number;
  readonly slot: number;
  /** cellW x cellH * 2 RGBA words (right-facing over left-facing); null = the main thread has to paint it */
  readonly words: Uint32Array<ArrayBuffer> | null;
}

export type PitchSpriteBakeReplyMessage =
  | { readonly t: 'ready' }
  | { readonly t: 'baked'; readonly ms: number; readonly cells: readonly PitchSpriteBakedCell[] };

/** The worker's side: keeps the specs it was given and answers every bake message with its cells. */
export function createPitchSpriteBakeDesk(): (msg: PitchSpriteBakeRequestMessage) => PitchSpriteBakedCell[] | null {
  const specs = new Map<number, SdCharacterSpec>();
  return (msg) => {
    if (msg.t === 'strip') {
      specs.set(msg.strip, msg.spec);
      return null;
    }
    if (msg.t === 'drop') {
      specs.delete(msg.strip);
      return null;
    }
    const length = msg.cellW * msg.cellH * 2;
    return msg.jobs.map((job, i) => {
      const spec = specs.get(job.strip);
      if (!spec) return { strip: job.strip, slot: job.slot, words: null };
      const spare = msg.spare[i];
      const words = spare?.byteLength === length * 4 ? new Uint32Array(spare).fill(0) : new Uint32Array(length);
      const unknown = packGridCell(renderSdCharacterFrame(spec, job.pose).grid, words, msg.cellW, msg.cellH);
      return { strip: job.strip, slot: job.slot, words: unknown ? null : words };
    });
  };
}
