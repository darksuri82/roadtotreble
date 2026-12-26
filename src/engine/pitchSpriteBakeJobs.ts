/**
 * v14.0.1 the figure painter's job sheet: what the pitch asks the bake worker for and what comes back.
 * The worker runs the very same painter and packer as the main thread, so a cell is byte for byte the same
 * wherever it was made. No DOM here (it runs inside the worker and in the tests).
 */
import { renderHeroFrame } from './pitchHeroSpriteRig';
import type { SdCharacterSpec, SdPose } from './pitchSdSpriteRig';
import { packHeroCell } from './pitchSpriteCellPack';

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
  | { readonly t: 'bake'; /** art pixels a side */ readonly cell: number; /** v15.1 screen pixels per art pixel the pictures are made for (1 = the art itself) */ readonly scale?: number; readonly jobs: readonly PitchSpriteBakeJob[]; /** used-up cells to paint into again */ readonly spare: readonly ArrayBuffer[] };

export interface PitchSpriteBakedCell {
  readonly strip: number;
  readonly slot: number;
  /** cell x cell * 2 RGBA words (right-facing over left-facing); null = the main thread has to paint it */
  readonly words: Uint32Array<ArrayBuffer> | null;
  /** v15.1 instead of the words, where the worker can make one: a finished picture of the right-facing figure alone */
  readonly bitmap?: ImageBitmap;
  /** v15.1 what part of the cell (resized to `scale`) that picture is */
  readonly box?: PitchSpriteCellBox;
  readonly scale?: number;
}

/** v15.1 the painted part of a cell (pixels of the right-facing figure). */
export interface PitchSpriteCellBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** v15.1 the smallest box round the right-facing figure of a packed cell (null = nothing is painted). */
export function measureHeroCellBox(words: Uint32Array, cell: number): PitchSpriteCellBox | null {
  let x0 = cell;
  let x1 = -1;
  let y0 = -1;
  let y1 = -1;
  for (let y = 0; y < cell; y += 1) {
    const row = y * cell;
    let x = 0;
    while (x < cell && words[row + x] === 0) x += 1;
    if (x === cell) continue;
    if (y0 < 0) y0 = y;
    y1 = y;
    if (x < x0) x0 = x;
    let r = cell - 1;
    while (r > x1 && words[row + r] === 0) r -= 1;
    if (r > x1) x1 = r;
  }
  return y0 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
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
    const length = msg.cell * msg.cell * 2;
    return msg.jobs.map((job, i) => {
      const spec = specs.get(job.strip);
      if (!spec) return { strip: job.strip, slot: job.slot, words: null };
      const spare = msg.spare[i];
      const words = spare?.byteLength === length * 4 ? new Uint32Array(spare).fill(0) : new Uint32Array(length);
      packHeroCell(renderHeroFrame(spec, job.pose).pixels, words, msg.cell);
      return { strip: job.strip, slot: job.slot, words };
    });
  };
}
