/** v14.0.1 synthesises the match sounds off the main thread (a roar takes tens of ms: that was a visible hitch). */
import { CROWD_BED_B_SECONDS, CROWD_BED_RATE, PITCH_SFX_RECIPES, renderCrowdBed, renderSfxTake } from './pitchMatchSfxSynth';
import type { PitchSfxRenderReply, PitchSfxRenderRequest } from './pitchSfxRenderPort';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<PitchSfxRenderRequest>) => void) | null;
  postMessage: (msg: PitchSfxRenderReply, transfer: Transferable[]) => void;
};

scope.onmessage = (e) => {
  const req = e.data;
  const data =
    req.id === 'bed_a'
      ? renderCrowdBed(CROWD_BED_RATE)
      : req.id === 'bed_b'
        ? renderCrowdBed(CROWD_BED_RATE, CROWD_BED_B_SECONDS, 'b')
        : renderSfxTake(PITCH_SFX_RECIPES[req.id], req.id, req.take, req.rate);
  scope.postMessage({ id: req.id, take: req.take, data }, [data.buffer as ArrayBuffer]);
};
