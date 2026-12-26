/** v14.0.1 paints the players' sprite frames off the main thread, so the match never waits for them. */
import { createPitchSpriteBakeDesk, measureHeroCellBox } from './pitchSpriteBakeJobs';
import { resizeHeroCell } from './pitchSpriteCellPack';
import type { PitchSpriteBakedCell, PitchSpriteBakeReplyMessage, PitchSpriteBakeRequestMessage } from './pitchSpriteBakeJobs';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<PitchSpriteBakeRequestMessage>) => void) | null;
  postMessage: (msg: PitchSpriteBakeReplyMessage, transfer?: Transferable[]) => void;
};
const desk = createPitchSpriteBakeDesk();
/** v15.1 cells whose picture is made, painted into again */
const spare: ArrayBuffer[] = [];
let makesPictures = typeof createImageBitmap === 'function' && typeof ImageData === 'function';

/**
 * v15.1 a finished picture per cell: the match only draws it, where it used to copy every cell into a canvas.
 * It holds the painted part of the right-facing figure (a sixth of the two-row cell) at the size the match draws
 * it; the left-facing one is its mirror.
 */
async function toPictures(cells: readonly PitchSpriteBakedCell[], cell: number, scale: number): Promise<PitchSpriteBakedCell[]> {
  return Promise.all(
    cells.map(async (c) => {
      const box = c.words && measureHeroCellBox(c.words, cell);
      if (!c.words || !box) return { ...c, words: null };
      if (scale === 1) {
        const sheet = new ImageData(new Uint8ClampedArray(c.words.buffer), cell, cell * 2);
        return { strip: c.strip, slot: c.slot, words: null, bitmap: await createImageBitmap(sheet, box.x, box.y, box.w, box.h), box, scale };
      }
      const x = Math.floor(box.x * scale);
      const y = Math.floor(box.y * scale);
      const cut = { x, y, w: Math.ceil((box.x + box.w) * scale) - x, h: Math.ceil((box.y + box.h) * scale) - y };
      const bitmap = await createImageBitmap(new ImageData(resizeHeroCell(c.words, cell, scale, cut), cut.w, cut.h));
      return { strip: c.strip, slot: c.slot, words: null, bitmap, box: cut, scale };
    }),
  );
}

function reply(cells: readonly PitchSpriteBakedCell[], ms: number): void {
  const transfer: Transferable[] = [];
  for (const c of cells) {
    if (c.bitmap) transfer.push(c.bitmap);
    else if (c.words) transfer.push(c.words.buffer);
  }
  scope.postMessage({ t: 'baked', ms, cells }, transfer);
}

scope.onmessage = (e) => {
  const msg = e.data;
  const t0 = performance.now();
  const cells = desk(msg.t === 'bake' && makesPictures ? { ...msg, spare: spare.splice(0, msg.jobs.length) } : msg);
  if (!cells || msg.t !== 'bake') return;
  const ms = performance.now() - t0;
  if (!makesPictures) {
    reply(cells, ms);
    return;
  }
  toPictures(cells, msg.cell, msg.scale ?? 1).then(
    (made) => {
      for (const c of cells) if (c.words) spare.push(c.words.buffer);
      reply(made, ms);
    },
    () => {
      // no pictures from this browser after all: the plain pixels, from here on
      makesPictures = false;
      reply(cells, ms);
    },
  );
};
scope.postMessage({ t: 'ready' });
