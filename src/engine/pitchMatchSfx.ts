/**
 * v12.57 the match broadcast's sound: plays the synthesised takes of `pitchMatchSfxSynth` from the
 * event feed, with a crowd bed under it that follows the excitement of the match.
 *
 * Ear care: every sound is short, varies a little in pitch and never repeats the last take; each kind
 * has a cool-down, at most a few voices sound at once (the oldest gives way), a soft limiter sits on
 * the master; at 2x the small sounds thin out and at 4x only the big moments are heard.
 *
 * Safe everywhere: with no Web Audio (a test, an old browser) every call is a no-op. Render-only -
 * nothing here reads or writes the match RNG.
 */
import { CROWD_BED_B_SECONDS, CROWD_BED_RATE, PITCH_SFX_IDS, PITCH_SFX_RECIPES, renderCrowdBed, renderSfxTake, sfxRecipeDuration } from './pitchMatchSfxSynth';
import type { PitchSfxId } from './pitchMatchSfxSynth';
import { openPitchSfxRenderPort } from './pitchSfxRenderPort';
import type { OpenPitchSfxRenderPort, PitchSfxRenderPort, PitchSfxRenderReply, PitchSfxRenderRequest } from './pitchSfxRenderPort';
import type { PitchFeedEvent } from './pitchMatchEventFeed';
import type { CrowdReaction } from './pitchCrowdDirector';
import type { PitchContactCue } from './pitchContactSound';

export const PITCH_SFX_TAKES = 4;
export const PITCH_SFX_MAX_VOICES = 6;
export const PITCH_SFX_SAMPLE_RATE = 32000;
/** v14.0.1 sounds out at the worker at a time (few: one that is needed now never waits behind a long queue). */
const SFX_WORKER_MAX_OUT = 2;
/** v14.0.1 a sound that was not ready when its moment came may still be heard this much later (ms). */
const SFX_LATE_PLAY_MS = 350;
const MUTE_STORAGE_KEY = 'rtt.matchSfx.muted';

/** Minimum gap between two sounds of one kind (s). */
export const PITCH_SFX_COOLDOWN: Record<PitchSfxId, number> = {
  touch: 0.05,
  keeper_touch: 0.08,
  pass: 0.045,
  pass_long: 0.08,
  shot: 0.1,
  shot_power: 0.1,
  header: 0.1,
  woodwork: 0.25,
  save: 0.15,
  catch: 0.15,
  block: 0.12,
  net: 0.4,
  goal_roar: 2.5,
  crowd_oh: 1.4,
  crowd_rise: 3,
  whistle_short: 0.5,
  whistle_foul: 0.5,
  whistle_long: 1.5,
  whistle_final: 2,
  take_on: 0.12,
  chain_beat: 0.08,
  tackle: 0.1,
  bounce: 0.12,
  away_roar: 2.5,
  relief: 1.2,
  boo: 1.5,
  cheer_small: 0.8,
  applause: 1.2,
  derision: 4,
  awakening: 2,
  enc_lift: 0.3,
  enc_demand: 0.3,
  enc_calm: 0.3,
  enc_player: 0.25,
  kick_curl: 0.1,
  kick_volley: 0.1,
  kick_toe: 0.1,
  kick_chip: 0.1,
  kick_heel: 0.1,
  header_power: 0.12,
  trap_chest: 0.1,
  trap_sole: 0.1,
  shoulder_bump: 0.35,
  slide_skid: 0.35,
  poke_win: 0.15,
  turf_land: 0.3,
  gk_fingertip: 0.2,
  gk_punch: 0.2,
  gk_smother: 0.2,
  glove_clap: 0.8,
  post_thud: 0.25,
  crossbar_ring: 0.25,
  net_slap: 0.4,
  whistle_offside: 0.5,
  whistle_penalty: 1.5,
  card_show: 1,
  crowd_groan: 1.6,
  save_roar: 2,
  late_drum: 6,
};

/** Base level of each kind (before the master). */
const LEVEL: Record<PitchSfxId, number> = {
  touch: 0.4,
  keeper_touch: 0.45,
  pass: 0.5,
  pass_long: 0.55,
  shot: 0.75,
  shot_power: 0.85,
  header: 0.65,
  woodwork: 0.75,
  save: 0.7,
  catch: 0.62,
  block: 0.6,
  net: 0.6,
  goal_roar: 0.85,
  crowd_oh: 0.55,
  crowd_rise: 0.42,
  // v12.71 the whistle sits under the goal roar (it was the loudest sound of the match)
  whistle_short: 0.26,
  whistle_foul: 0.3,
  whistle_long: 0.36,
  whistle_final: 0.44,
  take_on: 0.42,
  chain_beat: 0.32,
  tackle: 0.45,
  bounce: 0.28,
  away_roar: 0.55,
  relief: 0.5,
  boo: 0.5,
  cheer_small: 0.5,
  applause: 0.42,
  derision: 0.22,
  awakening: 0.7,
  // v12.84 the touchline orders sit just under the crowd's cheer (an answer to the tap, not a moment)
  enc_lift: 0.46,
  enc_demand: 0.5,
  enc_calm: 0.44,
  enc_player: 0.42,
  kick_curl: 0.68,
  kick_volley: 0.84,
  kick_toe: 0.62,
  kick_chip: 0.6,
  kick_heel: 0.55,
  header_power: 0.74,
  trap_chest: 0.44,
  trap_sole: 0.4,
  shoulder_bump: 0.42,
  slide_skid: 0.4,
  poke_win: 0.48,
  turf_land: 0.42,
  gk_fingertip: 0.72,
  gk_punch: 0.72,
  gk_smother: 0.66,
  glove_clap: 0.34,
  post_thud: 0.78,
  crossbar_ring: 0.74,
  net_slap: 0.72,
  whistle_offside: 0.28,
  whistle_penalty: 0.38,
  card_show: 0.3,
  crowd_groan: 0.52,
  save_roar: 0.6,
  late_drum: 0.34,
};

/** The small, frequent sounds: halved at 2x, dropped at 4x. */
const LIGHT: ReadonlySet<PitchSfxId> = new Set<PitchSfxId>([
  'touch',
  'keeper_touch',
  'pass',
  'bounce',
  'tackle',
  'chain_beat',
  'take_on',
  'trap_chest',
  'trap_sole',
  'shoulder_bump',
  'slide_skid',
  'poke_win',
  'turf_land',
  'glove_clap',
  'card_show',
]);
/** v12.71 also gone at 4x: the long balls, the blocks and the foul whistle (kick-off / half / full time / PK stay). */
const FAST_SKIP: ReadonlySet<PitchSfxId> = new Set<PitchSfxId>(['pass_long', 'block', 'whistle_foul', 'whistle_offside', 'kick_chip', 'kick_heel', 'late_drum']);

/**
 * v13.0 sounds of one family share a gap as well (s): two men colliding on the ball is one thud, not four, and
 * the stands answer a moment once.
 */
type SfxFamily = 'boot' | 'body' | 'glove' | 'stand';
const FAMILY: Partial<Record<PitchSfxId, SfxFamily>> = {
  touch: 'boot',
  pass: 'boot',
  pass_long: 'boot',
  kick_curl: 'boot',
  kick_volley: 'boot',
  kick_toe: 'boot',
  kick_chip: 'boot',
  kick_heel: 'boot',
  trap_chest: 'boot',
  trap_sole: 'boot',
  tackle: 'body',
  poke_win: 'body',
  shoulder_bump: 'body',
  slide_skid: 'body',
  turf_land: 'body',
  save: 'glove',
  catch: 'glove',
  gk_fingertip: 'glove',
  gk_punch: 'glove',
  gk_smother: 'glove',
  crowd_oh: 'stand',
  crowd_groan: 'stand',
};
export const PITCH_SFX_FAMILY_GAP: Record<SfxFamily, number> = { boot: 0.04, body: 0.09, glove: 0.12, stand: 0.6 };
/** v13.0 while a big moment sounds, the small ones step back (s, level). */
const DUCK_SEC = 0.45;
const DUCK_LEVEL = 0.5;

/** The big moments: they may take a voice from anything lighter. */
const PRIORITY: Partial<Record<PitchSfxId, number>> = {
  goal_roar: 5,
  net: 4,
  whistle_final: 4,
  whistle_long: 4,
  woodwork: 4,
  shot_power: 3,
  save: 3,
  shot: 2,
  whistle_foul: 2,
  whistle_short: 2,
  crowd_oh: 2,
  away_roar: 4,
  awakening: 5,
  boo: 2,
  relief: 2,
  cheer_small: 2,
  // v12.84 the manager's own tap is always heard (it takes a voice from the boots and the ball)
  enc_lift: 3,
  enc_demand: 3,
  enc_calm: 3,
  enc_player: 3,
  kick_curl: 2,
  kick_volley: 3,
  kick_toe: 2,
  kick_chip: 2,
  kick_heel: 2,
  header_power: 3,
  gk_fingertip: 3,
  gk_punch: 3,
  gk_smother: 3,
  post_thud: 4,
  crossbar_ring: 4,
  net_slap: 4,
  whistle_offside: 2,
  whistle_penalty: 4,
  crowd_groan: 2,
  save_roar: 3,
};

export interface PitchSfxPlayOptions {
  /** extra level multiplier */
  gain?: number;
  /** pitch shift in semitones (on top of the take's own small variation) */
  semitones?: number;
  /** stereo position -1..1 */
  pan?: number;
  /** v12.71 fade out and stop after this many seconds (fast-forward keeps the crowd short) */
  maxDur?: number;
  /** v13.0 a small moment whatever its sound (a curled pass, not a curled shot): thinned at 2x, gone at 4x */
  light?: boolean;
}

/**
 * What one feed event sounds like on the pitch (pure, so it can be tested without audio): the ball, the
 * boots, the gloves, the net and the referee. The crowd's answer comes from `pitchCrowdDirector`.
 */
export function mapPitchFeedEventToSfx(e: PitchFeedEvent): { id: PitchSfxId; opts: PitchSfxPlayOptions }[] {
  const pan = 'x' in e ? Math.max(-0.55, Math.min(0.55, (e.x - 0.5) * 1.1)) : 0;
  // v13.0 the near touchline is closer to the microphone than the far one
  const near = 'y' in e ? 0.88 + 0.24 * Math.max(0, Math.min(1, e.y)) : 1;
  switch (e.kind) {
    case 'pass':
      // v13.0 what the ball really met (the curl, the volley, the heel ...) has its own sound
      if (e.tone) return [{ id: e.tone, opts: { pan, gain: (e.zip ? 1.1 : 1) * (e.toneGain ?? 1) * near, light: true } }];
      return [{ id: e.flight === 'ground_pass' ? 'pass' : 'pass_long', opts: { pan, gain: e.zip ? 1.1 : 1, semitones: e.flight === 'ground_pass' ? Math.min(2, e.speed * 2) : 0 } }];
    case 'touch':
      return [{ id: e.tone ?? (e.keeper ? 'keeper_touch' : 'touch'), opts: { pan, gain: near } }];
    case 'steal':
      return [{ id: e.tone ?? 'tackle', opts: { pan, gain: near } }];
    case 'shot':
      return [{ id: e.tone ?? (e.header ? 'header' : e.power ? 'shot_power' : 'shot'), opts: { pan } }];
    case 'goal':
      return [{ id: e.tone ?? 'net', opts: { pan } }];
    case 'save':
      return [{ id: e.tone ?? (e.caught ? 'catch' : 'save'), opts: { pan } }];
    case 'woodwork':
      return [{ id: e.tone ?? 'woodwork', opts: { pan } }];
    case 'block':
      return [{ id: 'block', opts: { pan } }];
    case 'whistle':
      // v12.71 a goal kick, a throw-in or a corner is not whistled
      if (e.call === 'restart') return [];
      if (e.tone) return [{ id: e.tone, opts: {} }];
      return [
        {
          id:
            e.call === 'final'
              ? 'whistle_final'
              : e.call === 'half' || e.call === 'penalty'
                ? 'whistle_long'
                : e.call === 'foul' || e.call === 'offside'
                  ? 'whistle_foul'
                  : 'whistle_short',
          opts: {},
        },
      ];
    case 'take_on': {
      const step = Math.max(0, Math.min(4, e.chain - 1));
      // the chain climbs a pentatonic step for each man beaten
      const scale = [0, 3, 5, 7, 10];
      const out: { id: PitchSfxId; opts: PitchSfxPlayOptions }[] = [{ id: 'take_on', opts: { pan } }];
      if (e.chain >= 2) out.push({ id: 'chain_beat', opts: { pan, semitones: scale[step] } });
      return out;
    }
    case 'bounce':
      return [{ id: 'bounce', opts: { pan, gain: near } }];
    case 'card':
      return e.tone ? [{ id: e.tone, opts: {} }] : [];
    default:
      return [];
  }
}

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  id: PitchSfxId;
  priority: number;
  startedAt: number;
}

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function readStoredMute(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export class PitchMatchSfxPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdSrc: AudioBufferSourceNode | null = null;
  private crowdSrcB: AudioBufferSourceNode | null = null;
  private bedTimer: ReturnType<typeof setTimeout> | null = null;
  private hidden = false;
  private lifecycleBound = false;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly lastTake = new Map<PitchSfxId, number>();
  private readonly lastAt = new Map<PitchSfxId, number>();
  private readonly familyAt = new Map<SfxFamily, number>();
  private duckUntil = 0;
  private readonly takeCounter = new Map<PitchSfxId, number>();
  private voices: Voice[] = [];
  private muted = readStoredMute();
  private speed = 1;
  private excitement = 0;
  private active = false;
  private unlockBound = false;
  private warmTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  /** v14.0.1 the sound worker while there is something to render (null: rendered here, as before). */
  private port: PitchSfxRenderPort | null = null;
  private portQueue: PitchSfxRenderRequest[] = [];
  private portOut: PitchSfxRenderRequest[] = [];
  private bedWaiting: { id: PitchSfxRenderRequest['id']; onData: (data: Float32Array) => void } | null = null;
  private readonly latePlays = new Map<PitchSfxId, { opts: PitchSfxPlayOptions; at: number }>();
  private readonly openPort: OpenPitchSfxRenderPort;

  constructor(openPort: OpenPitchSfxRenderPort = openPitchSfxRenderPort) {
    this.openPort = openPort;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // storage may be unavailable (private mode) - the toggle still works for this session
    }
    if (muted) this.stopAll();
    this.applyCrowdLevel(0.1);
    if (!muted && this.active) void this.ensureContext();
  }

  /** The match screen is showing (true) or has gone away (false). */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (active) {
      this.bindUnlock();
      this.bindLifecycle();
      if (!this.muted) void this.ensureContext();
      this.applyCrowdLevel(0.8);
    } else {
      // the last whistle rings out; the crowd fades and the context sleeps a little later
      this.applyCrowdLevel(0.5);
      if (typeof setTimeout !== 'undefined') {
        this.idleTimer = setTimeout(() => {
          this.idleTimer = null;
          if (!this.active && this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
        }, 4000);
      }
    }
  }

  setSpeed(mult: number): void {
    this.speed = Number.isFinite(mult) && mult > 0 ? mult : 1;
  }

  /**
   * The match screen is on its way (before kick-off): listen for the first tap so the audio can start
   * inside that gesture (iOS only lets sound start from a tap / click / key), and for the tab hiding.
   */
  prepare(): void {
    this.bindUnlock();
    this.bindLifecycle();
  }

  /** 0..1 - the crowd bed follows it (smoothly). v12.71: the crowd director's bed level. */
  setExcitement(level: number): void {
    const v = Math.max(0, Math.min(1, level));
    if (Math.abs(v - this.excitement) < 0.02) return;
    this.excitement = v;
    this.applyCrowdLevel(0.6);
  }

  /** v12.71 the crowd director's bed level 0..1. */
  setCrowdBed(level: number): void {
    this.setExcitement(level);
  }

  playEvents(events: readonly PitchFeedEvent[]): void {
    if (this.muted || !this.active || events.length === 0) return;
    for (const e of events) for (const s of mapPitchFeedEventToSfx(e)) this.play(s.id, s.opts);
  }

  /** v13.0 bodies on the pitch the feed does not report (a slide, a shoulder, a fall, the gloves). */
  playContacts(cues: readonly PitchContactCue[]): void {
    if (this.muted || !this.active || cues.length === 0) return;
    for (const c of cues) this.play(c.id, { pan: c.pan, gain: c.gain });
  }

  /** v12.71 the crowd director's reactions (already fitted to the playback speed). */
  playCrowd(reactions: readonly CrowdReaction[]): void {
    if (this.muted || !this.active || reactions.length === 0) return;
    for (const r of reactions) this.play(r.id, { gain: r.gain, pan: r.pan, semitones: r.semitones, maxDur: r.maxDur });
  }

  /**
   * v12.71 a sound for a moment off the pitch (the awakening): played even when no match is on, if the
   * sound is on and the audio has been started by an earlier tap. Never throws, never queues for later.
   */
  playStinger(id: PitchSfxId, opts: PitchSfxPlayOptions = {}): void {
    if (this.muted || this.hidden) return;
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (ctx.state === 'running') {
      this.playNow(ctx, id, opts);
      this.scheduleIdleSuspend();
      return;
    }
    const asked = typeof performance !== 'undefined' ? performance.now() : 0;
    void ctx
      .resume()
      .then(() => {
        const late = typeof performance !== 'undefined' ? performance.now() - asked : 0;
        if (late < 400 && this.ctx === ctx && ctx.state === 'running' && !this.muted) {
          this.playNow(ctx, id, opts);
          this.scheduleIdleSuspend();
        }
      })
      .catch(() => undefined);
  }

  play(id: PitchSfxId, opts: PitchSfxPlayOptions = {}): void {
    if (this.muted || !this.active) return;
    if (this.speed >= 3.5 && (opts.light || LIGHT.has(id) || FAST_SKIP.has(id))) return;
    const ctx = this.ctx;
    if (!ctx || !this.master) {
      void this.ensureContext();
      return;
    }
    if (ctx.state !== 'running') {
      // a sound that cannot be heard now is dropped, not queued up for later
      if (!this.hidden) void ctx.resume().catch(() => undefined);
      return;
    }
    this.playNow(ctx, id, opts);
  }

  private playNow(ctx: AudioContext, id: PitchSfxId, opts: PitchSfxPlayOptions): void {
    if (!this.master) return;
    const now = ctx.currentTime;
    const light = opts.light === true || LIGHT.has(id);
    const cool = PITCH_SFX_COOLDOWN[id] * (this.speed >= 1.5 && light ? 2 : 1);
    const last = this.lastAt.get(id);
    if (last !== undefined && now - last < cool) return;
    const priority = opts.light ? 1 : (PRIORITY[id] ?? 1);
    const family = FAMILY[id];
    const familyLast = family === undefined ? undefined : this.familyAt.get(family);
    if (family !== undefined && familyLast !== undefined && now - familyLast < PITCH_SFX_FAMILY_GAP[family]) return;
    this.voices = this.voices.filter((v) => v.startedAt + (v.src.buffer?.duration ?? 0) > now);
    if (this.voices.length >= PITCH_SFX_MAX_VOICES) {
      // the oldest of the lowest priority gives way; a light sound never steals
      let victim = -1;
      for (let i = 0; i < this.voices.length; i += 1) {
        const v = this.voices[i];
        if (v.priority > priority || (v.priority === priority && priority <= 1)) continue;
        if (victim < 0 || v.priority < this.voices[victim].priority || (v.priority === this.voices[victim].priority && v.startedAt < this.voices[victim].startedAt)) victim = i;
      }
      if (victim < 0) return;
      this.releaseVoice(this.voices[victim], now);
      this.voices.splice(victim, 1);
    }
    const take = this.nextTake(id);
    const buffer = this.getBuffer(ctx, id, take);
    if (!buffer) {
      if (this.port) this.latePlays.set(id, { opts, at: performance.now() });
      return;
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const semis = (opts.semitones ?? 0) + (this.hashJitter(id, take) - 0.5) * 0.6;
      src.playbackRate.value = Math.pow(2, semis / 12);
      const gain = ctx.createGain();
      const lightCut = this.speed >= 1.5 && light ? 0.6 : 1;
      const duck = light && now < this.duckUntil ? DUCK_LEVEL : 1;
      gain.gain.value = LEVEL[id] * (opts.gain ?? 1) * lightCut * duck;
      if (priority >= 4) this.duckUntil = now + DUCK_SEC;
      src.connect(gain);
      let tail: AudioNode = gain;
      if (opts.pan && typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, opts.pan));
        gain.connect(p);
        tail = p;
      }
      tail.connect(this.master);
      src.start(now);
      if (opts.maxDur !== undefined && opts.maxDur > 0 && opts.maxDur < buffer.duration) {
        // fast-forward: the crowd's tail is cut short with a soft fade
        const end = now + opts.maxDur;
        gain.gain.setTargetAtTime(0, Math.max(now, end - 0.25), 0.08);
        src.stop(end + 0.1);
      }
      this.lastAt.set(id, now);
      if (family !== undefined) this.familyAt.set(family, now);
      const voice: Voice = { src, gain, id, priority, startedAt: now };
      this.voices.push(voice);
      src.onended = () => {
        this.voices = this.voices.filter((v) => v !== voice);
        try {
          src.disconnect();
          gain.disconnect();
          if (tail !== gain) tail.disconnect();
        } catch {
          // already disconnected
        }
      };
    } catch {
      // an audio graph error never reaches the match
    }
  }

  /** Releases the audio context (the match screen unmounted). */
  dispose(): void {
    this.stopAll();
    try {
      this.crowdSrc?.stop();
    } catch {
      // not started
    }
    try {
      this.crowdSrcB?.stop();
    } catch {
      // not started
    }
    this.crowdSrc = null;
    this.crowdSrcB = null;
    this.crowdGain = null;
    this.master = null;
    if (this.bedTimer !== null) clearTimeout(this.bedTimer);
    this.bedTimer = null;
    this.buffers.clear();
    if (this.warmTimer !== null) clearTimeout(this.warmTimer);
    this.warmTimer = null;
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    this.closePort();
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  /** A small, even spread in 0..1 per play (golden-ratio sequence, no RNG). */
  private hashJitter(id: PitchSfxId, take: number): number {
    const n = (this.takeCounter.get(id) ?? 0) + take * 0.37 + id.length * 0.11;
    return (n * 0.6180339887) % 1;
  }

  /** Cycles the takes so the same one never plays twice in a row. */
  private nextTake(id: PitchSfxId): number {
    const count = (this.takeCounter.get(id) ?? 0) + 1;
    this.takeCounter.set(id, count);
    const last = this.lastTake.get(id) ?? -1;
    let take = (count * 3 + (count >> 2)) % PITCH_SFX_TAKES;
    if (take === last) take = (take + 1) % PITCH_SFX_TAKES;
    this.lastTake.set(id, take);
    return take;
  }

  private renderBuffer(ctx: AudioContext, id: PitchSfxId, take: number): AudioBuffer | null {
    const key = `${id}#${take}`;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    try {
      const recipe = PITCH_SFX_RECIPES[id];
      const rate = recipe.rate ?? PITCH_SFX_SAMPLE_RATE;
      return this.keepTake(ctx, key, renderSfxTake(recipe, id, take, rate), rate);
    } catch {
      return null;
    }
  }

  private keepTake(ctx: AudioContext, key: string, data: Float32Array, rate: number): AudioBuffer {
    const buf = ctx.createBuffer(1, data.length, rate);
    buf.getChannelData(0).set(data);
    this.buffers.set(key, buf);
    return buf;
  }

  /** A take not rendered yet: borrow one of the same kind that is ready (the warm-up fills the rest). */
  private getBuffer(ctx: AudioContext, id: PitchSfxId, take: number): AudioBuffer | null {
    const ready = this.buffers.get(`${id}#${take}`);
    if (ready) return ready;
    // a short sound renders in a few milliseconds: make the take asked for (never repeat the last)
    if (sfxRecipeDuration(PITCH_SFX_RECIPES[id]) <= 0.6) return this.renderBuffer(ctx, id, take);
    for (let k = 1; k < PITCH_SFX_TAKES; k += 1) {
      const other = this.buffers.get(`${id}#${(take + k) % PITCH_SFX_TAKES}`);
      if (other) return other;
    }
    if (this.port) {
      // v14.0.1 a long one is never rendered in the middle of play: it jumps the worker's queue instead
      this.askPort({ id, take, rate: PITCH_SFX_RECIPES[id].rate ?? PITCH_SFX_SAMPLE_RATE }, true);
      return null;
    }
    return this.renderBuffer(ctx, id, take);
  }

  // --- v14.0.1 the sound worker ---

  private openWorker(ctx: AudioContext): void {
    this.port = this.openPort(
      (reply) => this.takeReply(ctx, reply),
      () => this.dropToMainThread(ctx),
    );
  }

  private closePort(): void {
    this.port?.close();
    this.port = null;
    this.portQueue = [];
    this.portOut = [];
    this.bedWaiting = null;
    this.latePlays.clear();
  }

  private askPort(req: PitchSfxRenderRequest, first: boolean): void {
    const same = (r: PitchSfxRenderRequest) => r.id === req.id && r.take === req.take;
    if (this.portOut.some(same)) return;
    this.portQueue = this.portQueue.filter((r) => !same(r));
    if (first) this.portQueue.unshift(req);
    else this.portQueue.push(req);
    this.pumpPort();
  }

  private pumpPort(): void {
    while (this.port && this.portOut.length < SFX_WORKER_MAX_OUT && this.portQueue.length > 0) {
      const req = this.portQueue.shift()!;
      if (this.buffers.has(`${req.id}#${req.take}`)) continue;
      this.portOut.push(req);
      this.port.post(req);
    }
  }

  private takeReply(ctx: AudioContext, reply: PitchSfxRenderReply): void {
    if (this.ctx !== ctx) return;
    const at = this.portOut.findIndex((r) => r.id === reply.id && r.take === reply.take);
    const req = at >= 0 ? this.portOut.splice(at, 1)[0] : null;
    if (reply.id === 'bed_a' || reply.id === 'bed_b') {
      const bed = this.bedWaiting;
      if (bed && bed.id === reply.id) {
        this.bedWaiting = null;
        bed.onData(reply.data);
      }
    } else if (req) {
      const key = `${reply.id}#${reply.take}`;
      if (!this.buffers.has(key)) this.keepTake(ctx, key, reply.data, req.rate);
      const late = this.latePlays.get(reply.id);
      if (late) {
        this.latePlays.delete(reply.id);
        if (performance.now() - late.at < SFX_LATE_PLAY_MS && !this.muted && !this.hidden && ctx.state === 'running') {
          this.playNow(ctx, reply.id, late.opts);
        }
      }
    }
    this.pumpPort();
    // every sound is made (and the second bed is in): the worker is not needed any more
    if (this.portQueue.length === 0 && this.portOut.length === 0 && this.crowdSrcB) this.closePort();
  }

  /** The worker broke: whatever it still owed is rendered here, a little at a time, as before. */
  private dropToMainThread(ctx: AudioContext): void {
    const left = [...this.portOut, ...this.portQueue];
    const bed = this.bedWaiting;
    this.port = null;
    this.portQueue = [];
    this.portOut = [];
    this.bedWaiting = null;
    this.latePlays.clear();
    if (this.ctx !== ctx) return;
    if (bed) bed.onData(this.renderBedHere(bed.id));
    const takes: [PitchSfxId, number][] = [];
    for (const r of left) if (r.id !== 'bed_a' && r.id !== 'bed_b') takes.push([r.id, r.take]);
    this.warmHere(ctx, takes);
  }

  private renderBedHere(id: PitchSfxRenderRequest['id']): Float32Array {
    return id === 'bed_b' ? renderCrowdBed(CROWD_BED_RATE, CROWD_BED_B_SECONDS, 'b') : renderCrowdBed(CROWD_BED_RATE);
  }

  /** The samples of a crowd bed: from the worker when it is up, else rendered here at once. */
  private withBed(id: 'bed_a' | 'bed_b', onData: (data: Float32Array) => void): void {
    if (this.port) {
      this.bedWaiting = { id, onData };
      this.askPort({ id, take: 0, rate: CROWD_BED_RATE }, true);
      return;
    }
    onData(this.renderBedHere(id));
  }

  /** Renders every take a few at a time in idle moments after the context starts (no frame hitch). */
  private scheduleWarmup(ctx: AudioContext): void {
    if (this.warmTimer !== null || typeof setTimeout === 'undefined') return;
    const queue: [PitchSfxId, number][] = [];
    const first: PitchSfxId[] = ['whistle_short', 'pass', 'touch', 'shot', 'shot_power', 'goal_roar', 'net', 'save', 'woodwork', 'crowd_oh'];
    for (const id of first) queue.push([id, 0]);
    for (let take = 0; take < PITCH_SFX_TAKES; take += 1) for (const id of PITCH_SFX_IDS) if (take > 0 || !first.includes(id)) queue.push([id, take]);
    if (this.port) {
      for (const [id, take] of queue) this.portQueue.push({ id, take, rate: PITCH_SFX_RECIPES[id].rate ?? PITCH_SFX_SAMPLE_RATE });
      this.pumpPort();
      return;
    }
    this.warmHere(ctx, queue);
  }

  private warmHere(ctx: AudioContext, queue: [PitchSfxId, number][]): void {
    if (this.warmTimer !== null || typeof setTimeout === 'undefined') return;
    const step = () => {
      this.warmTimer = null;
      if (this.ctx !== ctx) return;
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      while (queue.length > 0) {
        const [id, take] = queue.shift()!;
        this.renderBuffer(ctx, id, take);
        if (typeof performance === 'undefined' || performance.now() - t0 > 6) break;
      }
      if (queue.length > 0) this.warmTimer = setTimeout(step, 30);
    };
    this.warmTimer = setTimeout(step, 60);
  }

  private releaseVoice(v: Voice, now: number): void {
    try {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0, now, 0.015);
      v.src.stop(now + 0.06);
    } catch {
      // already stopped
    }
  }

  private stopAll(): void {
    const ctx = this.ctx;
    for (const v of this.voices) {
      if (ctx) this.releaseVoice(v, ctx.currentTime);
    }
    this.voices = [];
  }

  /**
   * v12.71 the first tap / click / key starts the audio inside the gesture (iOS: a touch's pointerdown is
   * not a user activation - touchend / click are), plays one silent sample to wake the output, and stops
   * listening once the audio runs.
   */
  private bindUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => {
      if (this.muted) return;
      void this.ensureContext();
      const ctx = this.ctx;
      if (!ctx) return;
      try {
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // a fake / closed context
      }
      if (!this.active) this.scheduleIdleSuspend();
      if (ctx.state === 'running') {
        for (const ev of events) window.removeEventListener(ev, unlock, true);
        this.unlockBound = false;
      }
    };
    for (const ev of events) window.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  /** v12.71 a hidden tab / a page being left sleeps the audio; it wakes only for a match that is still on. */
  private bindLifecycle(): void {
    if (this.lifecycleBound || typeof document === 'undefined' || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    const onVisibility = () => this.setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', () => this.setHidden(true));
    window.addEventListener('pageshow', () => this.setHidden(document.visibilityState === 'hidden'));
  }

  /** v12.71 the tab hid (true) or came back (false). */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    const ctx = this.ctx;
    if (!ctx) return;
    if (hidden) {
      if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    } else if (this.active && !this.muted && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  private scheduleIdleSuspend(): void {
    if (typeof setTimeout === 'undefined' || this.active) return;
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.active && this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
    }, 6000);
  }

  private async ensureContext(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => undefined);
      return;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 8;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      // v13.0 a second, hard stage: whatever still gets through never reaches full scale
      const ceiling = ctx.createDynamicsCompressor();
      ceiling.threshold.value = -4;
      ceiling.knee.value = 0;
      ceiling.ratio.value = 20;
      ceiling.attack.value = 0.001;
      ceiling.release.value = 0.09;
      limiter.connect(ceiling);
      ceiling.connect(ctx.destination);
      const master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(limiter);
      this.ctx = ctx;
      this.master = master;
      this.openWorker(ctx);
      // v12.71 resume first (inside the tap that may have called this), render the crowd a moment later
      const resumed = ctx.state === 'suspended' && !this.hidden ? ctx.resume().catch(() => undefined) : null;
      if (typeof setTimeout !== 'undefined') {
        this.bedTimer = setTimeout(() => {
          this.bedTimer = null;
          if (this.ctx === ctx && this.master === master) this.startCrowdBed(ctx, master);
        }, 0);
      } else {
        this.startCrowdBed(ctx, master);
      }
      this.scheduleWarmup(ctx);
      if (resumed) await resumed;
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  private startCrowdBed(ctx: AudioContext, master: GainNode): void {
    this.withBed('bed_a', (data) => {
      if (this.ctx !== ctx) return;
      try {
        const g = ctx.createGain();
        g.gain.value = 0;
        g.connect(master);
        this.crowdSrc = this.loopBed(ctx, data, g);
        this.crowdGain = g;
        this.applyCrowdLevel(1.2);
        // v12.71 the second loop (another length, more voices) joins a little later, off the first frame
        if (typeof setTimeout !== 'undefined') {
          this.bedTimer = setTimeout(() => {
            this.bedTimer = null;
            if (this.ctx !== ctx || this.crowdGain !== g) return;
            this.withBed('bed_b', (dataB) => {
              if (this.ctx !== ctx || this.crowdGain !== g) return;
              try {
                const gB = ctx.createGain();
                gB.gain.value = 0.75;
                gB.connect(g);
                this.crowdSrcB = this.loopBed(ctx, dataB, gB);
              } catch {
                this.crowdSrcB = null;
              }
            });
          }, 900);
        }
      } catch {
        this.crowdSrc = null;
        this.crowdGain = null;
      }
    });
  }

  private loopBed(ctx: AudioContext, data: Float32Array, out: GainNode): AudioBufferSourceNode {
    const buf = ctx.createBuffer(1, data.length, CROWD_BED_RATE);
    buf.getChannelData(0).set(data);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(out);
    src.start();
    return src;
  }

  private applyCrowdLevel(timeConstant: number): void {
    const ctx = this.ctx;
    const g = this.crowdGain;
    if (!ctx || !g) return;
    const target = this.muted || !this.active ? 0 : 0.06 + this.excitement * 0.32;
    try {
      g.gain.setTargetAtTime(target, ctx.currentTime, timeConstant);
    } catch {
      // ignore
    }
  }
}

/** One player for the whole app (the match screen is the only place it sounds). */
export const pitchMatchSfx = new PitchMatchSfxPlayer();
