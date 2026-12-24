/** v14.0.1 the main thread's line to the sprite bake workers (null where there are no workers). */
import type { PitchSpriteBakedCell, PitchSpriteBakeReplyMessage, PitchSpriteBakeRequestMessage } from './pitchSpriteBakeJobs';

export interface PitchSpriteBakePortHandlers {
  /** a painter is up (again for each further one) */
  onReady: () => void;
  /** a message's cells, and how long the worker painted them (ms) */
  onBaked: (cells: readonly PitchSpriteBakedCell[], ms: number) => void;
  /** a worker could not load or broke: the caller paints for itself from here on */
  onFail: () => void;
}

export interface PitchSpriteBakePort {
  /** how many painters are at work */
  readonly painters: number;
  post: (msg: PitchSpriteBakeRequestMessage, transfer?: Transferable[]) => void;
  close: () => void;
}

export type OpenPitchSpriteBakePort = (handlers: PitchSpriteBakePortHandlers) => PitchSpriteBakePort | null;

interface Painter {
  readonly worker: Worker;
  ready: boolean;
  failed: boolean;
  /** bake messages it has not answered yet */
  out: number;
}

/** Cores a device needs before a second painter helps more than it takes from the match itself. */
const SECOND_PAINTER_CORES = 6;

function hirePainters(): Painter[] {
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 1) : 1;
  return Array.from({ length: cores >= SECOND_PAINTER_CORES ? 2 : 1 }, () => {
    const worker = new Worker(new URL('./pitchSpriteBake.worker.ts', import.meta.url), { type: 'module' });
    const painter: Painter = { worker, ready: false, failed: false, out: 0 };
    worker.onmessage = () => {
      painter.ready = true;
    };
    worker.onerror = () => {
      painter.failed = true;
    };
    return painter;
  });
}

function dismissPainters(painters: readonly Painter[]): void {
  for (const { worker } of painters) {
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }
}

let waiting: Painter[] | null = null;

/** Loads the painters ahead of the first match, so they are at work from the kick-off. */
export function warmPitchSpriteBakeWorkers(): void {
  if (waiting || typeof Worker === 'undefined') return;
  try {
    waiting = hirePainters();
  } catch {
    waiting = null;
  }
}

export const openPitchSpriteBakePort: OpenPitchSpriteBakePort = (handlers) => {
  if (typeof Worker === 'undefined') return null;
  let painters: Painter[];
  try {
    painters = waiting ?? hirePainters();
  } catch {
    return null;
  }
  waiting = null;
  const close = () => dismissPainters(painters);
  if (painters.some((p) => p.failed)) {
    close();
    return null;
  }
  const fail = () => {
    close();
    handlers.onFail();
  };
  for (const p of painters) {
    p.worker.onmessage = (e: MessageEvent<PitchSpriteBakeReplyMessage>) => {
      if (e.data.t === 'ready') {
        p.ready = true;
        handlers.onReady();
        return;
      }
      p.out -= 1;
      handlers.onBaked(e.data.cells, e.data.ms);
    };
    p.worker.onerror = fail;
    p.worker.onmessageerror = fail;
  }
  // painters that were ready before the match opened say so once the caller holds its port
  if (painters.some((p) => p.ready)) queueMicrotask(handlers.onReady);
  return {
    get painters() {
      return painters.filter((p) => p.ready).length;
    },
    post: (msg, transfer = []) => {
      if (msg.t !== 'bake') {
        for (const p of painters) p.worker.postMessage(msg);
        return;
      }
      let pick = painters[0];
      for (const p of painters) if (p.ready && (!pick.ready || p.out < pick.out)) pick = p;
      pick.out += 1;
      pick.worker.postMessage(msg, transfer);
    },
    close,
  };
};
