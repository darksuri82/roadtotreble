/** v14.0.1 paints the players' sprite frames off the main thread, so the match never waits for them. */
import { createPitchSpriteBakeDesk } from './pitchSpriteBakeJobs';
import type { PitchSpriteBakeReplyMessage, PitchSpriteBakeRequestMessage } from './pitchSpriteBakeJobs';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<PitchSpriteBakeRequestMessage>) => void) | null;
  postMessage: (msg: PitchSpriteBakeReplyMessage, transfer?: Transferable[]) => void;
};
const desk = createPitchSpriteBakeDesk();

scope.onmessage = (e) => {
  const t0 = performance.now();
  const cells = desk(e.data);
  if (!cells) return;
  const transfer: Transferable[] = [];
  for (const c of cells) if (c.words) transfer.push(c.words.buffer);
  scope.postMessage({ t: 'baked', ms: performance.now() - t0, cells }, transfer);
};
scope.postMessage({ t: 'ready' });
