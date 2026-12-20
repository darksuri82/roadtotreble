/**
 * v12.84 the touchline orders on the pitch: a short coloured pulse under the men the order reached
 * (the whole side for 격려 / 투지 요구 / 침착 유지, one man for a personal word) and its own short
 * sound. Render-only: nothing here reads or writes the match, its random stream or its clock - the
 * effect runs on real time, so it plays the same at 1x / 2x / 4x and while the match is paused.
 */
import type { LiveEncouragementKind } from '../types/league';
import type { PitchSfxId } from './pitchMatchSfxSynth';

export type PitchEncourageKind = LiveEncouragementKind;

/** One tap on the touchline, as the broadcast hands it to the pitch. */
export interface PitchEncourageCue {
  /** grows by one per tap, so the same order twice is two pulses */
  seq: number;
  kind: PitchEncourageKind;
  isHome: boolean;
  /** the man picked out (personal word only) */
  playerId?: string;
  /** the chip's short label (the order's name, or the man's name for a personal word) */
  label: string;
  /** performance.now() of the tap: a cue older than ENCOURAGE_CUE_FRESH_MS is not played late */
  at: number;
}

export const ENCOURAGE_CUE_FRESH_MS = 900;
/** how long the whole pulse lasts (s): a side's wave, a man's focus ring */
export const ENCOURAGE_TEAM_FX_SEC = 0.95;
export const ENCOURAGE_PLAYER_FX_SEC = 1.15;
/** the side's pulse travels from the back to the front: each line starts this much later (s) */
export const ENCOURAGE_LINE_STAGGER_SEC = 0.07;
/** one ring's own life (s) and the gap to the second, softer ring */
export const ENCOURAGE_RING_SEC = 0.56;
export const ENCOURAGE_RING_GAP_SEC = 0.17;

export interface EncourageFxPalette {
  /** the ring itself */
  ring: string;
  /** the thin inner echo */
  core: string;
  /** the label chip's accent */
  chip: string;
}

/** flat, calm tones (no glow): warm emerald / gold, amber / red, sky blue; the personal word gold */
export const ENCOURAGE_FX_PALETTE: Readonly<Record<PitchEncourageKind, EncourageFxPalette>> = {
  lift: { ring: '#6ee7b7', core: '#fcd34d', chip: '#34d399' },
  demand: { ring: '#f59e0b', core: '#ef4444', chip: '#f59e0b' },
  calm: { ring: '#38bdf8', core: '#bae6fd', chip: '#38bdf8' },
  player: { ring: '#fcd34d', core: '#34d399', chip: '#fcd34d' },
};

export const ENCOURAGE_SFX: Readonly<Record<PitchEncourageKind, PitchSfxId>> = {
  lift: 'enc_lift',
  demand: 'enc_demand',
  calm: 'enc_calm',
  player: 'enc_player',
};

export function resolveEncourageFxDuration(kind: PitchEncourageKind): number {
  return kind === 'player' ? ENCOURAGE_PLAYER_FX_SEC : ENCOURAGE_TEAM_FX_SEC;
}

/** Whether a cue handed over at `cueAt` is still worth playing at `now` (both performance.now() ms). */
export function isEncourageCueFresh(cueAt: number, now: number): boolean {
  return now >= cueAt && now - cueAt <= ENCOURAGE_CUE_FRESH_MS;
}

/**
 * How far up the pitch a man stands, 0 (own goal line) .. 1 (theirs), for the side's travelling wave.
 * `x` is the pitch fraction (0 home goal, 1 away goal).
 */
export function resolveEncourageDepth(x: number, isHome: boolean): number {
  const v = isHome ? x : 1 - x;
  return Math.max(0, Math.min(1, v));
}

export interface EncourageRing {
  /** radius as a share of the man's foot ring */
  radiusMul: number;
  /** 0..1 */
  alpha: number;
  /** stroke width in screen units of one pixel scale */
  width: number;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * The rings under one man `age` seconds into the pulse, `delay` seconds after the pulse began for him
 * (the side's wave reaches the front men a little later). Two rings: a firm one and a softer echo;
 * each grows out from the foot and fades as it grows. A personal word gets a third, slower ring.
 */
export function resolveEncourageRings(age: number, delay: number, kind: PitchEncourageKind): EncourageRing[] {
  const out: EncourageRing[] = [];
  const count = kind === 'player' ? 3 : 2;
  const life = kind === 'player' ? ENCOURAGE_RING_SEC * 1.15 : ENCOURAGE_RING_SEC;
  for (let i = 0; i < count; i += 1) {
    const t = (age - delay - i * ENCOURAGE_RING_GAP_SEC) / life;
    if (t <= 0 || t >= 1) continue;
    const grow = easeOutCubic(t);
    // held bright for most of its life, then gone quickly (a pulse read on green turf, not a shimmer)
    const fade = 1 - t * t * t;
    out.push({
      // starts just outside the man's own foot disc, so the colour is never hidden under it
      radiusMul: 1 + grow * (kind === 'player' ? 1.4 : 1.1),
      alpha: Math.min(1, t * 6) * fade * (i === 0 ? 1 : 0.6),
      width: i === 0 ? 2.5 : 1.25,
    });
  }
  return out;
}

/** The label chip's opacity: in quickly, held, out before the pulse ends. */
export function resolveEncourageChipAlpha(age: number, kind: PitchEncourageKind): number {
  const dur = resolveEncourageFxDuration(kind);
  if (age <= 0 || age >= dur) return 0;
  const inT = Math.min(1, age / 0.12);
  const outT = Math.min(1, (dur - age) / 0.25);
  return Math.max(0, Math.min(inT, outT));
}

/** A personal word's small up-chevron over the man: it rises a few pixels and fades (0..1 progress). */
export function resolveEncourageChevron(age: number): { rise: number; alpha: number } | null {
  const t = age / ENCOURAGE_PLAYER_FX_SEC;
  if (t <= 0 || t >= 1) return null;
  return { rise: easeOutCubic(Math.min(1, t * 1.6)), alpha: Math.min(1, t * 8) * (t < 0.7 ? 1 : (1 - t) / 0.3) };
}
