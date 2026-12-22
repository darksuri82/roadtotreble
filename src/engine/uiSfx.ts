/**
 * v12.91 the menu's sound: nine very short tones for taps, tabs, windows and rewards, made with Web Audio
 * (no files). All of them come from one soft C-major pentatonic family so they read as one instrument.
 *
 * - Nothing sounds, and no AudioContext exists, before the player's first tap or key (autoplay rules).
 * - One delegated click listener gives every button, tab and link its sound; `data-sfx="coin"` picks another
 *   kind, `data-sfx="none"` silences a control, `data-sfx-scope="off"` silences everything inside.
 * - The match pitch and the clubhouse have their own players (`pitchMatchSfx`, `clubhouseSfx`): taps made
 *   inside those screens stay silent here.
 * - Without Web Audio (a test, an old browser) every call is a no-op, and nothing here ever throws.
 */

export type UiSfxKind =
  | 'tap'
  | 'tab'
  | 'open'
  | 'close'
  | 'confirm'
  | 'coin'
  | 'message'
  | 'error'
  | 'reveal';

export interface UiSfxTone {
  /** start (ms) */
  at: number;
  /** length (ms) */
  dur: number;
  freq: number;
  /** glide to this pitch by the end */
  to?: number;
  wave: 'sine' | 'triangle';
  gain: number;
}

export interface UiSfxRecipe {
  tones: readonly UiSfxTone[];
  /** a filtered breath of noise at the front (the "click" of the tone) */
  noise?: { dur: number; gain: number; freq: number };
}

export const UI_SFX_STORAGE_KEY = 'rtt.uiSfx.muted';
/** The loudest any single tone may be (the match master sits around 0.3 ~ 0.5). */
export const UI_SFX_MAX_GAIN = 0.05;
/** The same sound again inside this gap is dropped (a double tap, a list that fires twice). */
export const UI_SFX_REPEAT_GAP_MS = 60;
/** A sound asked for by name this soon after the automatic tap takes its place. */
const TAKE_OVER_MS = 140;
const IDLE_SUSPEND_MS = 12000;

const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;
const G4 = 392;
const A4 = 440;
const E4 = 329.63;

export const UI_SFX_RECIPES: Record<UiSfxKind, UiSfxRecipe> = {
  tap: {
    tones: [{ at: 0, dur: 32, freq: C5, to: A4, wave: 'sine', gain: 0.03 }],
    noise: { dur: 8, gain: 0.012, freq: 2400 },
  },
  tab: {
    tones: [{ at: 0, dur: 40, freq: E5, to: D5, wave: 'sine', gain: 0.028 }],
    noise: { dur: 8, gain: 0.01, freq: 3000 },
  },
  open: {
    tones: [
      { at: 0, dur: 50, freq: C5, wave: 'sine', gain: 0.026 },
      { at: 34, dur: 72, freq: G5, wave: 'sine', gain: 0.026 },
    ],
  },
  close: {
    tones: [
      { at: 0, dur: 44, freq: G5, wave: 'sine', gain: 0.022 },
      { at: 30, dur: 62, freq: C5, wave: 'sine', gain: 0.024 },
    ],
  },
  confirm: {
    tones: [
      { at: 0, dur: 56, freq: G5, wave: 'triangle', gain: 0.03 },
      { at: 44, dur: 100, freq: C6, wave: 'triangle', gain: 0.032 },
    ],
    noise: { dur: 8, gain: 0.01, freq: 2400 },
  },
  coin: {
    tones: [
      { at: 0, dur: 42, freq: A5, wave: 'triangle', gain: 0.026 },
      { at: 36, dur: 112, freq: C6 * 1.25, wave: 'triangle', gain: 0.026 },
    ],
  },
  message: {
    tones: [
      { at: 0, dur: 60, freq: E5, wave: 'sine', gain: 0.034 },
      { at: 66, dur: 88, freq: A5, wave: 'sine', gain: 0.03 },
    ],
  },
  error: {
    tones: [
      { at: 0, dur: 62, freq: G4, wave: 'triangle', gain: 0.036 },
      { at: 56, dur: 92, freq: E4, wave: 'triangle', gain: 0.036 },
    ],
  },
  reveal: {
    tones: [
      { at: 0, dur: 56, freq: C5, wave: 'triangle', gain: 0.024 },
      { at: 32, dur: 60, freq: E5, wave: 'triangle', gain: 0.026 },
      { at: 64, dur: 94, freq: G5, wave: 'triangle', gain: 0.03 },
    ],
  },
};

/** Length of one sound, first sample to last (ms). */
export function uiSfxDurationMs(kind: UiSfxKind): number {
  const { tones, noise } = UI_SFX_RECIPES[kind];
  return Math.max(noise?.dur ?? 0, ...tones.map((t) => t.at + t.dur));
}

function isUiSfxKind(v: string | null): v is UiSfxKind {
  return v !== null && Object.prototype.hasOwnProperty.call(UI_SFX_RECIPES, v);
}

// ── mute (kept in the browser) ───────────────────────────────────────────────

function readStoredMute(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(UI_SFX_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let muted = readStoredMute();
const listeners = new Set<() => void>();

export function isUiSfxMuted(): boolean {
  return muted;
}

export function setUiSfxMuted(next: boolean): void {
  if (next === muted) return;
  muted = next;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(UI_SFX_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // no storage (private mode): the switch still holds until the page closes
  }
  if (next) {
    cutVoice(0);
    suspendContext();
  } else if (gestureSeen) {
    openContext();
  }
  for (const fn of listeners) fn();
}

/** For `useSyncExternalStore`: called whenever the mute switch moves. */
export function subscribeUiSfx(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

// ── playing ──────────────────────────────────────────────────────────────────

type AudioContextCtor = new () => AudioContext;

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let gestureSeen = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let voice: { out: GainNode; kind: UiSfxKind; auto: boolean; startedAt: number } | null = null;

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const isPageHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** Creates or wakes the audio. Only ever called from inside a tap or key press. */
function openContext(): AudioContext | null {
  if (typeof window === 'undefined' || isPageHidden()) return null;
  try {
    if (!ctx) {
      const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function suspendContext(): void {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = null;
  try {
    if (ctx?.state === 'running') void ctx.suspend().catch(() => undefined);
  } catch {
    // already closed
  }
}

/** Fades the sound now playing out over a few milliseconds. */
function cutVoice(at: number): void {
  if (!voice) return;
  try {
    voice.out.gain.setTargetAtTime(0, at, 0.006);
  } catch {
    // already gone
  }
  voice = null;
}

function getNoise(c: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * 0.03), c.sampleRate);
  const data = buf.getChannelData(0);
  // a fixed noise pattern: no random stream of the game is touched
  let s = 0x2f6e2b1;
  for (let i = 0; i < data.length; i += 1) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    data[i] = s / 2147483648;
  }
  noiseBuffer = buf;
  return buf;
}

function render(c: AudioContext, kind: UiSfxKind, auto: boolean): void {
  const { tones, noise } = UI_SFX_RECIPES[kind];
  const t0 = c.currentTime + 0.002;
  cutVoice(c.currentTime);
  const out = c.createGain();
  out.gain.value = 1;
  out.connect(c.destination);
  let last: AudioScheduledSourceNode | null = null;
  let lastEnd = 0;
  for (const tone of tones) {
    const start = t0 + tone.at / 1000;
    const end = start + tone.dur / 1000;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = tone.wave;
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.to !== undefined) osc.frequency.exponentialRampToValueAtTime(tone.to, end);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(Math.min(UI_SFX_MAX_GAIN, tone.gain), start + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(g);
    g.connect(out);
    osc.start(start);
    osc.stop(end + 0.005);
    if (end > lastEnd) {
      lastEnd = end;
      last = osc;
    }
  }
  if (noise) {
    const src = c.createBufferSource();
    src.buffer = getNoise(c);
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = noise.freq;
    band.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(Math.min(UI_SFX_MAX_GAIN, noise.gain), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + noise.dur / 1000);
    src.connect(band);
    band.connect(g);
    g.connect(out);
    src.start(t0);
    src.stop(t0 + noise.dur / 1000 + 0.002);
  }
  const mine = { out, kind, auto, startedAt: nowMs() };
  voice = mine;
  if (last) {
    last.onended = () => {
      if (voice === mine) voice = null;
      try {
        out.disconnect();
      } catch {
        // already disconnected
      }
    };
  }
}

function start(kind: UiSfxKind, auto: boolean): void {
  const c = ctx;
  if (muted || !c || isPageHidden()) return;
  try {
    if (voice) {
      const age = nowMs() - voice.startedAt;
      if (voice.kind === kind && age < UI_SFX_REPEAT_GAP_MS) return;
      // the automatic tap never cuts a sound that was asked for by name
      if (auto && !voice.auto && age < TAKE_OVER_MS) return;
    }
    if (c.state === 'running') {
      render(c, kind, auto);
    } else {
      // asleep: wake it, and play only if that was quick enough to still belong to the tap
      const asked = nowMs();
      void c
        .resume()
        .then(() => {
          if (!muted && !isPageHidden() && c.state === 'running' && nowMs() - asked < 250) render(c, kind, auto);
        })
        .catch(() => undefined);
    }
    if (idleTimer !== null) clearTimeout(idleTimer);
    idleTimer = setTimeout(suspendContext, IDLE_SUSPEND_MS);
  } catch {
    // an audio error never reaches the screen
  }
}

/** Plays one sound now. Silent while muted, hidden, or before the player's first tap. */
export function playUiSfx(kind: UiSfxKind): void {
  start(kind, false);
}

// ── the one click listener ───────────────────────────────────────────────────

const CONTROL_SELECTOR = 'button, a[href], [role="tab"], [role="button"], summary';

/** A canvas that is a screen of its own (the pitch, the clubhouse), not a portrait or the title's mini game. */
function isStageCanvas(c: HTMLCanvasElement): boolean {
  if (c.classList.contains('pixel-crisp')) return false;
  const r = c.getBoundingClientRect();
  return r.width >= 200 && r.height >= 100;
}

/** True inside a screen that has a player of its own (the 2D match, the clubhouse, the training drill). */
function isOwnSoundStage(el: Element): boolean {
  if (el.closest('[data-sfx-scope="off"]')) return true;
  const stages = Array.from(document.querySelectorAll('canvas')).filter(isStageCanvas);
  return stages.some((c) => {
    const frame = c.closest('.modal-backdrop');
    // in a window (the match, a drill): everything in that window; on the page: the page, not windows over it
    if (frame) return frame.contains(el);
    return !el.closest('.modal-backdrop') && el.closest('main')?.contains(c) === true;
  });
}

/** Which sound a click on `target` makes, or null for none. */
export function resolveClickSfx(target: Element | null): UiSfxKind | null {
  const el = target?.closest(CONTROL_SELECTOR) ?? null;
  if (!el) return null;
  if ((el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true') return null;
  const marked = el.closest('[data-sfx]')?.getAttribute('data-sfx') ?? null;
  if (marked === 'none') return null;
  if (isOwnSoundStage(el)) return null;
  if (isUiSfxKind(marked)) return marked;
  if (el.getAttribute('role') === 'tab') return 'tab';
  if (el.hasAttribute('data-modal-close') || (el.getAttribute('aria-label') ?? '').endsWith('닫기')) return 'close';
  return 'tap';
}

let uninstall: (() => void) | null = null;

/** Starts the delegated listener (once for the whole app). Returns the way to take it down. */
export function installUiSfx(): () => void {
  if (uninstall) return uninstall;
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return () => {};
  // capture: the control is read before the click changes it, and a stopped event still sounds
  const onClick = (e: Event) => {
    try {
      if (e.isTrusted) {
        gestureSeen = true;
        if (!muted) openContext();
      }
      if (muted || !ctx) return;
      const kind = resolveClickSfx(e.target instanceof Element ? e.target : null);
      if (kind) start(kind, true);
    } catch {
      // never in the way of the click itself
    }
  };
  const onVisibility = () => {
    if (isPageHidden()) suspendContext();
  };
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVisibility);
  uninstall = () => {
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('visibilitychange', onVisibility);
    suspendContext();
    uninstall = null;
  };
  return uninstall;
}
