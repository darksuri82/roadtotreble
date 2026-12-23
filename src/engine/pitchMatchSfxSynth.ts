/**
 * v12.57 the match sounds, synthesised - no audio files. Each sound is a short recipe of layers
 * (a transient click, a body thump, a noisy tail ...) rendered once into a sample buffer, in four
 * slightly different takes so a pass never sounds like the last one.
 *
 * The layer model follows the plinkfx recipe format (MIT / CC0 sound definitions, see
 * `.agent/skills/plinkfx/SOURCE.md`): an oscillator or a noise colour, a pitch glide, an
 * attack / hold / decay envelope, a swept filter, drive and gain. It is rendered here in plain
 * TypeScript so it runs the same in a browser and in a unit test, and needs no runtime library.
 *
 * Nothing here touches the match: it is pure sample maths on its own small seeded generator.
 */

export type SfxWave = 'sine' | 'triangle' | 'square' | 'saw' | 'noise' | 'pink' | 'brown';

export interface SfxLayer {
  wave: SfxWave;
  /** start pitch (Hz), oscillators only */
  freq?: number;
  /** glide target (Hz) */
  to?: number;
  /** glide time (s), default the whole layer */
  glide?: number;
  /** glide shape: > 1 most of the change at the start (a thump), < 1 a slow start (default 1) */
  curve?: number;
  /** attack, hold, decay (s) */
  a: number;
  h?: number;
  d: number;
  /** decay shape: positive `(1 - t)^shape` (1 linear, 2 natural, 3-4 snappy); negative an exponential
   * drop with a long natural tail, like a real impact (-5 .. -7 hits and knocks, -3 .. -4 swishes) */
  shape?: number;
  gain: number;
  /** start offset (s) */
  at?: number;
  /** low-pass cut-off sweep (Hz) */
  lp?: number;
  lpTo?: number;
  /** high-pass cut-off (Hz) */
  hp?: number;
  /** band-pass centre sweep (Hz) and its Q */
  bp?: number;
  bpTo?: number;
  q?: number;
  /** vibrato / trill: rate (Hz) and depth (fraction of the pitch) */
  vibRate?: number;
  vibDepth?: number;
  /** tremolo (amplitude wobble): rate (Hz) and depth 0..1 */
  tremRate?: number;
  tremDepth?: number;
  /** soft clipping amount (0 none) */
  drive?: number;
}

export interface SfxRecipe {
  layers: readonly SfxLayer[];
  /** random spread of every pitch between takes (fraction) */
  varyF?: number;
  /** random spread of every layer's gain between takes (fraction) */
  varyG?: number;
  /** random spread of the timings between takes (fraction) */
  varyT?: number;
  /** normalised peak of the rendered take */
  peak?: number;
  /** render rate (Hz) when the sound has no high end to keep (the crowd) - cheaper to render */
  rate?: number;
}

/** Small seeded generator (mulberry32) for the noise and the take variations. */
export function sfxRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** RBJ biquad, coefficients refreshed every block while a cut-off sweeps. */
class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private readonly kind: 'lp' | 'hp' | 'bp';
  private readonly sr: number;

  constructor(kind: 'lp' | 'hp' | 'bp', sr: number) {
    this.kind = kind;
    this.sr = sr;
  }

  set(freq: number, q: number): void {
    const f = Math.min(Math.max(freq, 20), this.sr * 0.45);
    const w = (2 * Math.PI * f) / this.sr;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * Math.max(q, 0.1));
    const a0 = 1 + alpha;
    let b0: number;
    let b1: number;
    let b2: number;
    if (this.kind === 'lp') {
      b0 = (1 - cos) / 2;
      b1 = 1 - cos;
      b2 = (1 - cos) / 2;
    } else if (this.kind === 'hp') {
      b0 = (1 + cos) / 2;
      b1 = -(1 + cos);
      b2 = (1 + cos) / 2;
    } else {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

const BLOCK = 32;

export function sfxRecipeDuration(recipe: SfxRecipe): number {
  let end = 0;
  for (const l of recipe.layers) end = Math.max(end, (l.at ?? 0) + l.a + (l.h ?? 0) + l.d);
  return end;
}

/**
 * Renders one take of a recipe. Same recipe + id + take + sample rate always gives the same samples.
 */
export function renderSfxTake(recipe: SfxRecipe, id: string, take: number, sampleRate: number): Float32Array {
  const rng = sfxRng(hashId(id) ^ Math.imul(take + 1, 0x9e3779b1));
  const spread = (frac: number | undefined) => 1 + (rng() * 2 - 1) * (frac ?? 0);
  const fMul = spread(recipe.varyF);
  const tMul = spread(recipe.varyT);
  const total = sfxRecipeDuration(recipe) * Math.max(1, tMul) + 0.02;
  const n = Math.max(1, Math.ceil(total * sampleRate));
  const out = new Float32Array(n);

  for (const layer of recipe.layers) {
    const gMul = spread(recipe.varyG);
    const at = (layer.at ?? 0) * tMul;
    const a = Math.max(0.0005, layer.a * tMul);
    const h = (layer.h ?? 0) * tMul;
    const d = Math.max(0.001, layer.d * tMul);
    const len = a + h + d;
    const start = Math.floor(at * sampleRate);
    const count = Math.min(n - start, Math.ceil(len * sampleRate));
    if (count <= 0) continue;
    const f0 = (layer.freq ?? 440) * fMul;
    const f1 = (layer.to ?? layer.freq ?? 440) * fMul;
    const glide = Math.max(0.001, (layer.glide ?? len) * tMul);
    const shape = layer.shape ?? 1;
    const expS = shape < 0 ? -shape : 0;
    const expFloor = expS > 0 ? Math.exp(-expS) : 0;
    const curve = layer.curve ?? 1;
    const lp = layer.lp !== undefined ? new Biquad('lp', sampleRate) : null;
    const hp = layer.hp !== undefined ? new Biquad('hp', sampleRate) : null;
    const bp = layer.bp !== undefined ? new Biquad('bp', sampleRate) : null;
    if (hp) hp.set(layer.hp! * fMul, 0.707);
    const vibPhase0 = rng() * Math.PI * 2;
    const tremPhase0 = rng() * Math.PI * 2;
    let phase = rng();
    // pink (Paul Kellet's economy filter) and brown noise state
    let p0 = 0;
    let p1 = 0;
    let p2 = 0;
    let brown = 0;
    for (let i = 0; i < count; i += 1) {
      const t = i / sampleRate;
      if (i % BLOCK === 0) {
        const k = Math.min(1, t / len);
        if (lp) lp.set(((layer.lp ?? 8000) + ((layer.lpTo ?? layer.lp ?? 8000) - (layer.lp ?? 8000)) * k) * fMul, 0.707);
        if (bp) bp.set(((layer.bp ?? 1000) + ((layer.bpTo ?? layer.bp ?? 1000) - (layer.bp ?? 1000)) * k) * fMul, layer.q ?? 1.2);
      }
      // envelope
      let env: number;
      if (t < a) env = t / a;
      else if (t < a + h) env = 1;
      else {
        const k = Math.min(1, (t - a - h) / d);
        env = expS > 0 ? (Math.exp(-expS * k) - expFloor) / (1 - expFloor) : Math.pow(1 - k, shape);
      }
      if (layer.tremRate) env *= 1 - (layer.tremDepth ?? 0.5) * (0.5 + 0.5 * Math.sin(tremPhase0 + 2 * Math.PI * layer.tremRate * t));
      // source
      let s: number;
      if (layer.wave === 'noise' || layer.wave === 'pink' || layer.wave === 'brown') {
        const w = rng() * 2 - 1;
        if (layer.wave === 'noise') s = w;
        else if (layer.wave === 'pink') {
          p0 = 0.99765 * p0 + w * 0.099046;
          p1 = 0.963 * p1 + w * 0.2965164;
          p2 = 0.57 * p2 + w * 1.0526913;
          s = (p0 + p1 + p2 + w * 0.1848) * 0.22;
        } else {
          brown = (brown + w * 0.02) / 1.02;
          s = brown * 3.5;
        }
      } else {
        const u = Math.min(1, t / glide);
        const g = curve === 1 ? u : 1 - Math.pow(1 - u, curve);
        // exponential glide sounds natural for a thump falling in pitch
        let f = f0 * Math.pow(f1 / f0, g);
        if (layer.vibRate) f *= 1 + (layer.vibDepth ?? 0.01) * Math.sin(vibPhase0 + 2 * Math.PI * layer.vibRate * t);
        phase += f / sampleRate;
        phase -= Math.floor(phase);
        if (layer.wave === 'sine') s = Math.sin(2 * Math.PI * phase);
        else if (layer.wave === 'triangle') s = 1 - 4 * Math.abs(phase - 0.5);
        else if (layer.wave === 'square') s = phase < 0.5 ? 0.8 : -0.8;
        else s = (2 * phase - 1) * 0.8;
      }
      if (hp) s = hp.run(s);
      if (lp) s = lp.run(s);
      if (bp) s = bp.run(s);
      if (layer.drive) s = Math.tanh(s * (1 + layer.drive)) / Math.tanh(1 + layer.drive);
      out[start + i] += s * env * layer.gain * gMul;
    }
  }

  // peak-normalise, then a short fade at both ends so nothing clicks
  let peak = 0;
  for (let i = 0; i < n; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  const target = recipe.peak ?? 0.8;
  const norm = peak > 1e-6 ? target / peak : 0;
  const fadeIn = Math.min(n, Math.floor(sampleRate * 0.0015));
  const fadeOut = Math.min(n, Math.floor(sampleRate * 0.008));
  for (let i = 0; i < n; i += 1) {
    let v = out[i] * norm;
    if (i < fadeIn) v *= i / fadeIn;
    const fromEnd = n - 1 - i;
    if (fromEnd < fadeOut) v *= fromEnd / fadeOut;
    out[i] = v;
  }
  return out;
}

/** A loopable crowd murmur: rendered long, then cross-faded into itself so the loop has no seam. */
export function renderCrowdBed(sampleRate: number, seconds = 4, variant: 'a' | 'b' = 'a'): Float32Array {
  const fade = Math.floor(sampleRate * 0.5);
  const len = Math.floor(sampleRate * seconds);
  const raw = variant === 'b'
    ? renderSfxTake(CROWD_BED_B_RECIPE, 'crowd_bed_b', 0, sampleRate)
    : renderSfxTake(CROWD_BED_RECIPE, 'crowd_bed', 0, sampleRate);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    let v = raw[i + fade] ?? 0;
    if (i < fade) {
      const k = i / fade;
      v = v * k + (raw[i + fade + len] ?? 0) * (1 - k);
    }
    out[i] = v;
  }
  return out;
}

// ============================================================================
// the recipes (all subtle: the broadcast is long, the ear must not tire)
// ============================================================================

export type PitchSfxId =
  | 'touch'
  | 'keeper_touch'
  | 'pass'
  | 'pass_long'
  | 'shot'
  | 'shot_power'
  | 'header'
  | 'woodwork'
  | 'save'
  | 'catch'
  | 'block'
  | 'net'
  | 'goal_roar'
  | 'crowd_oh'
  | 'crowd_rise'
  | 'whistle_short'
  | 'whistle_foul'
  | 'whistle_long'
  | 'whistle_final'
  | 'take_on'
  | 'chain_beat'
  | 'tackle'
  | 'bounce'
  | 'away_roar'
  | 'relief'
  | 'boo'
  | 'cheer_small'
  | 'applause'
  | 'derision'
  | 'awakening'
  | 'enc_lift'
  | 'enc_demand'
  | 'enc_calm'
  | 'enc_player'
  | 'kick_curl'
  | 'kick_volley'
  | 'kick_toe'
  | 'kick_chip'
  | 'kick_heel'
  | 'header_power'
  | 'trap_chest'
  | 'trap_sole'
  | 'shoulder_bump'
  | 'slide_skid'
  | 'poke_win'
  | 'turf_land'
  | 'gk_fingertip'
  | 'gk_punch'
  | 'gk_smother'
  | 'glove_clap'
  | 'post_thud'
  | 'crossbar_ring'
  | 'net_slap'
  | 'whistle_offside'
  | 'whistle_penalty'
  | 'card_show'
  | 'crowd_groan'
  | 'save_roar'
  | 'late_drum';

export const PITCH_SFX_IDS: readonly PitchSfxId[] = [
  'touch',
  'keeper_touch',
  'pass',
  'pass_long',
  'shot',
  'shot_power',
  'header',
  'woodwork',
  'save',
  'catch',
  'block',
  'net',
  'goal_roar',
  'crowd_oh',
  'crowd_rise',
  'whistle_short',
  'whistle_foul',
  'whistle_long',
  'whistle_final',
  'take_on',
  'chain_beat',
  'tackle',
  'bounce',
  'away_roar',
  'relief',
  'boo',
  'cheer_small',
  'applause',
  'derision',
  'awakening',
  'enc_lift',
  'enc_demand',
  'enc_calm',
  'enc_player',
  'kick_curl',
  'kick_volley',
  'kick_toe',
  'kick_chip',
  'kick_heel',
  'header_power',
  'trap_chest',
  'trap_sole',
  'shoulder_bump',
  'slide_skid',
  'poke_win',
  'turf_land',
  'gk_fingertip',
  'gk_punch',
  'gk_smother',
  'glove_clap',
  'post_thud',
  'crossbar_ring',
  'net_slap',
  'whistle_offside',
  'whistle_penalty',
  'card_show',
  'crowd_groan',
  'save_roar',
  'late_drum',
];

/** A pea whistle: a ~3 kHz tone trilled by the pea (fast pitch and level wobble) plus breath. */
function whistleBlast(at: number, hold: number, gain = 1): SfxLayer[] {
  return [
    { wave: 'sine', freq: 2380, to: 2960, curve: 2, a: 0.004, d: 0.028, shape: 1.4, gain: 0.3 * gain, at },
    { wave: 'sine', freq: 2950, to: 3050, a: 0.012, h: hold, d: 0.05, shape: 1.5, gain: 0.55 * gain, at, vibRate: 31, vibDepth: 0.035, tremRate: 31, tremDepth: 0.45 },
    { wave: 'sine', freq: 5900, to: 6100, a: 0.012, h: hold, d: 0.04, shape: 1.5, gain: 0.08 * gain, at, vibRate: 31, vibDepth: 0.035 },
    { wave: 'noise', a: 0.01, h: hold, d: 0.05, gain: 0.16 * gain, at, bp: 3000, q: 3, tremRate: 31, tremDepth: 0.5 },
  ];
}

export const PITCH_SFX_RECIPES: Record<PitchSfxId, SfxRecipe> = {
  // "톡": a light inside-foot touch - a soft leather knock
  touch: {
    layers: [
      { wave: 'sine', freq: 240, to: 115, curve: 2, a: 0.001, d: 0.07, shape: -5, gain: 0.75 },
      { wave: 'pink', lp: 1100, lpTo: 400, a: 0.001, d: 0.04, shape: -6, gain: 0.45 },
      { wave: 'noise', a: 0.0008, d: 0.008, shape: -6, gain: 0.22, bp: 1600, q: 1.4 },
    ],
    varyF: 0.08,
    varyG: 0.15,
    varyT: 0.1,
    peak: 0.5,
  },
  keeper_touch: {
    layers: [
      { wave: 'sine', freq: 170, to: 90, a: 0.002, d: 0.07, shape: -5, gain: 0.6 },
      { wave: 'noise', a: 0.001, d: 0.03, shape: -5, gain: 0.5, bp: 900, q: 1 },
    ],
    varyF: 0.06,
    varyG: 0.12,
    peak: 0.5,
  },
  // "톡/툭": a firm pass - click, thump, a hint of grass
  pass: {
    layers: [
      { wave: 'noise', a: 0.0008, d: 0.012, shape: -5, gain: 0.45, hp: 1700, drive: 0.6 },
      { wave: 'sine', freq: 180, to: 70, curve: 2, a: 0.001, d: 0.12, shape: -4, gain: 0.9, drive: 0.6 },
      { wave: 'pink', lp: 1300, lpTo: 320, a: 0.001, d: 0.08, shape: -4, gain: 0.55, drive: 0.8 },
    ],
    varyF: 0.09,
    varyG: 0.15,
    varyT: 0.1,
    peak: 0.62,
  },
  // "뻥": a driven long ball - deeper, a little air after it
  pass_long: {
    layers: [
      { wave: 'noise', a: 0.0008, d: 0.016, shape: -5, gain: 0.55, hp: 1500, drive: 0.8 },
      { wave: 'sine', freq: 150, to: 52, curve: 2, a: 0.001, d: 0.17, shape: -4, gain: 1, drive: 1 },
      { wave: 'pink', lp: 1100, lpTo: 260, a: 0.001, d: 0.12, shape: -4, gain: 0.7, drive: 1.2 },
      { wave: 'noise', a: 0.03, d: 0.22, shape: -3, gain: 0.08, bp: 1100, bpTo: 500, q: 0.9, at: 0.01 },
    ],
    varyF: 0.08,
    varyG: 0.12,
    peak: 0.68,
  },
  shot: {
    layers: [
      { wave: 'noise', hp: 1600, a: 0.001, d: 0.02, shape: -5, gain: 0.8, drive: 1 },
      { wave: 'triangle', freq: 420, to: 170, curve: 2.4, a: 0.0008, d: 0.035, shape: -5, gain: 0.35 },
      { wave: 'sine', freq: 140, to: 48, curve: 2, a: 0.001, d: 0.2, shape: -4, gain: 1, drive: 1.2 },
      { wave: 'pink', lp: 1100, lpTo: 250, a: 0.001, d: 0.16, shape: -4, gain: 0.9, drive: 1.6 },
      { wave: 'brown', lp: 280, a: 0.002, d: 0.22, shape: -4, gain: 0.45 },
    ],
    varyF: 0.07,
    varyG: 0.1,
    peak: 0.78,
  },
  // "빵!": the laces cannon - a dry crack, the ball's skin, a chest thump, the air it takes with it
  shot_power: {
    layers: [
      { wave: 'noise', a: 0.0006, d: 0.018, shape: -5, gain: 0.95, bp: 2600, q: 0.8, drive: 1.4 },
      { wave: 'triangle', freq: 520, to: 150, curve: 2.6, a: 0.0006, d: 0.045, shape: -5, gain: 0.5, drive: 1 },
      { wave: 'sine', freq: 128, to: 42, curve: 2.4, a: 0.001, d: 0.27, shape: -4, gain: 1.05, drive: 1.6 },
      { wave: 'pink', lp: 1000, lpTo: 220, a: 0.001, d: 0.18, shape: -4, gain: 0.9, drive: 1.8 },
      { wave: 'brown', lp: 260, a: 0.002, d: 0.26, shape: -4, gain: 0.55 },
      { wave: 'noise', a: 0.03, d: 0.3, shape: -3, gain: 0.14, bp: 1800, bpTo: 420, q: 0.8, at: 0.012 },
    ],
    varyF: 0.06,
    varyG: 0.1,
    peak: 0.9,
  },
  header: {
    layers: [
      { wave: 'sine', freq: 210, to: 95, curve: 1.8, a: 0.002, d: 0.09, shape: -5, gain: 0.9 },
      { wave: 'triangle', freq: 610, to: 380, curve: 2, a: 0.001, d: 0.024, shape: -5, gain: 0.2 },
      { wave: 'noise', a: 0.001, d: 0.03, shape: -4, gain: 0.4, lp: 1200 },
    ],
    varyF: 0.08,
    varyG: 0.12,
    peak: 0.7,
  },
  // "쾅-팅": an aluminium post - inharmonic tube modes ringing out, high ones die first
  woodwork: {
    layers: [
      { wave: 'noise', a: 0.0005, d: 0.02, shape: 2, gain: 0.7, hp: 1200, drive: 0.6 },
      { wave: 'sine', freq: 520, a: 0.001, d: 1.1, shape: 2.6, gain: 0.6 },
      { wave: 'sine', freq: 1436, a: 0.001, d: 0.75, shape: 2.8, gain: 0.42 },
      { wave: 'sine', freq: 2690, a: 0.001, d: 0.45, shape: 3, gain: 0.26 },
      { wave: 'sine', freq: 4310, a: 0.001, d: 0.25, shape: 3, gain: 0.14 },
      { wave: 'sine', freq: 120, to: 60, a: 0.002, d: 0.12, shape: 2, gain: 0.6 },
    ],
    varyF: 0.04,
    varyG: 0.1,
    peak: 0.8,
  },
  // the glove: a slap, a parried thud
  save: {
    layers: [
      { wave: 'noise', a: 0.0008, d: 0.04, shape: -5, gain: 1.15, bp: 1400, q: 0.9 },
      { wave: 'sine', freq: 160, to: 75, a: 0.002, d: 0.09, shape: -5, gain: 0.55 },
      { wave: 'triangle', freq: 350, to: 220, curve: 1.8, a: 0.001, d: 0.03, shape: -5, gain: 0.25 },
    ],
    varyF: 0.07,
    varyG: 0.1,
    peak: 0.72,
  },
  catch: {
    layers: [
      { wave: 'noise', a: 0.0008, d: 0.03, shape: -5, gain: 0.62, bp: 1150, q: 0.9 },
      // the second glove, a hair later
      { wave: 'noise', a: 0.0008, d: 0.03, shape: -5, gain: 0.42, bp: 860, q: 1, at: 0.016 },
      { wave: 'sine', freq: 130, to: 70, a: 0.003, d: 0.12, shape: -4, gain: 0.8, lp: 600 },
    ],
    varyF: 0.06,
    varyG: 0.1,
    peak: 0.66,
  },
  block: {
    layers: [
      { wave: 'sine', freq: 115, to: 52, a: 0.002, d: 0.1, shape: -5, gain: 0.9 },
      { wave: 'noise', a: 0.001, d: 0.04, shape: -5, gain: 0.4, lp: 700 },
    ],
    varyF: 0.08,
    varyG: 0.1,
    peak: 0.7,
  },
  // the net: a swish and a rustle as the mesh takes the ball
  net: {
    layers: [
      { wave: 'noise', bp: 2800, bpTo: 900, q: 0.7, a: 0.015, d: 0.32, shape: -3, gain: 0.8 },
      { wave: 'pink', hp: 3500, a: 0.03, d: 0.22, shape: -3, gain: 0.3 },
      { wave: 'sine', freq: 200, to: 80, at: 0.04, a: 0.001, d: 0.08, shape: -4, gain: 0.25 },
      { wave: 'noise', a: 0.05, d: 0.3, shape: -3, gain: 0.18, bp: 1400, q: 1.1, tremRate: 18, tremDepth: 0.4 },
      // the mesh running back and settling
      { wave: 'noise', a: 0.08, d: 0.34, shape: -3, gain: 0.12, bp: 2100, bpTo: 1200, q: 1.4, tremRate: 27, tremDepth: 0.7, at: 0.14 },
    ],
    varyF: 0.08,
    varyG: 0.1,
    peak: 0.55,
  },
  // the roar: vowel-shaped crowd noise swelling up, held, then breaking into applause
  goal_roar: {
    layers: [
      // the first shout, before the whole ground is in it
      { wave: 'pink', a: 0.07, h: 0.12, d: 0.5, shape: 1.6, gain: 0.38, bp: 740, bpTo: 980, q: 1.8 },
      { wave: 'pink', a: 0.28, h: 1.1, d: 1.5, shape: 1.4, gain: 0.7, bp: 520, bpTo: 600, q: 1.4, tremRate: 2.3, tremDepth: 0.18 },
      { wave: 'pink', a: 0.24, h: 1.0, d: 1.4, shape: 1.4, gain: 0.5, bp: 950, bpTo: 1050, q: 1.6, tremRate: 3.1, tremDepth: 0.2 },
      { wave: 'pink', a: 0.3, h: 0.9, d: 1.3, shape: 1.5, gain: 0.3, bp: 1700, q: 1.8, tremRate: 4.2, tremDepth: 0.25 },
      { wave: 'brown', a: 0.22, h: 1.2, d: 1.6, shape: 1.3, gain: 0.5, lp: 400 },
      { wave: 'noise', a: 0.4, h: 0.8, d: 1.2, shape: 1.5, gain: 0.2, bp: 2600, q: 0.9, tremRate: 13, tremDepth: 0.6, at: 0.6 },
    ],
    varyF: 0.05,
    varyG: 0.08,
    varyT: 0.06,
    peak: 0.62,
    rate: 16000,
  },
  // "우~": the crowd catching its breath (a save, the post, a miss)
  crowd_oh: {
    layers: [
      { wave: 'pink', a: 0.18, h: 0.25, d: 0.8, shape: 1.5, gain: 0.7, bp: 420, bpTo: 330, q: 1.6 },
      { wave: 'pink', a: 0.18, h: 0.2, d: 0.7, shape: 1.6, gain: 0.4, bp: 800, bpTo: 650, q: 1.8 },
      { wave: 'brown', a: 0.15, h: 0.3, d: 0.8, shape: 1.4, gain: 0.35, lp: 350 },
    ],
    varyF: 0.06,
    varyG: 0.1,
    varyT: 0.08,
    peak: 0.45,
    rate: 16000,
  },
  // the murmur rising as a chance opens up
  crowd_rise: {
    layers: [
      { wave: 'pink', a: 0.6, h: 0.1, d: 0.5, shape: 1.5, gain: 0.6, bp: 480, bpTo: 700, q: 1.4 },
      { wave: 'brown', a: 0.6, d: 0.5, shape: 1.4, gain: 0.35, lp: 420 },
    ],
    varyF: 0.05,
    varyG: 0.1,
    peak: 0.32,
    rate: 16000,
  },
  whistle_short: { layers: whistleBlast(0, 0.12), varyF: 0.015, varyG: 0.05, peak: 0.42 },
  // the foul: a sharp, slightly longer blast
  whistle_foul: { layers: whistleBlast(0, 0.26), varyF: 0.015, varyG: 0.05, peak: 0.46 },
  // the end of a half: two blasts
  whistle_long: { layers: [...whistleBlast(0, 0.16), ...whistleBlast(0.3, 0.6)], varyF: 0.012, peak: 0.48 },
  // full time: short, short, long
  whistle_final: {
    layers: [...whistleBlast(0, 0.14), ...whistleBlast(0.28, 0.14), ...whistleBlast(0.56, 0.85)],
    varyF: 0.012,
    peak: 0.5,
  },
  // "슉": a beat - air whipping past, a scuff of studs
  take_on: {
    layers: [
      { wave: 'noise', a: 0.03, d: 0.13, shape: 1.6, gain: 0.5, bp: 900, bpTo: 2600, q: 1.6 },
      { wave: 'noise', a: 0.001, d: 0.02, shape: 2, gain: 0.25, bp: 600, q: 1, at: 0.02 },
    ],
    varyF: 0.1,
    varyG: 0.12,
    varyT: 0.1,
    peak: 0.4,
  },
  // the chain: a soft wooden tick, played higher for each man beaten
  chain_beat: {
    layers: [
      { wave: 'triangle', freq: 660, to: 640, a: 0.002, d: 0.16, shape: 2.6, gain: 0.7 },
      { wave: 'sine', freq: 1980, a: 0.001, d: 0.05, shape: 3, gain: 0.15 },
      { wave: 'noise', a: 0.0008, d: 0.006, shape: 2, gain: 0.2, hp: 2500 },
    ],
    varyF: 0.01,
    varyG: 0.08,
    peak: 0.32,
  },
  // a tackle / the ball taken: a scuff and a knock
  tackle: {
    layers: [
      { wave: 'noise', a: 0.004, d: 0.075, shape: -4, gain: 0.75, bp: 800, bpTo: 480, q: 0.8 },
      { wave: 'sine', freq: 140, to: 70, a: 0.002, d: 0.07, shape: -5, gain: 0.55 },
      { wave: 'triangle', freq: 300, to: 180, curve: 2, a: 0.001, d: 0.03, shape: -5, gain: 0.25 },
    ],
    varyF: 0.1,
    varyG: 0.15,
    peak: 0.45,
  },
  bounce: {
    layers: [
      { wave: 'sine', freq: 175, to: 80, curve: 2, a: 0.001, d: 0.06, shape: -5, gain: 0.9 },
      { wave: 'noise', bp: 1400, q: 1.2, a: 0.001, d: 0.018, shape: -6, gain: 0.3 },
    ],
    varyF: 0.1,
    varyG: 0.2,
    peak: 0.28,
  },
  // v12.71 the away end celebrating in its corner: the same vowels, thinner and further off
  away_roar: {
    layers: [
      { wave: 'pink', a: 0.26, h: 0.9, d: 1.3, shape: 1.5, gain: 0.6, bp: 680, bpTo: 760, q: 1.8, tremRate: 2.7, tremDepth: 0.2 },
      { wave: 'pink', a: 0.22, h: 0.8, d: 1.2, shape: 1.5, gain: 0.4, bp: 1250, q: 2, tremRate: 3.6, tremDepth: 0.22 },
      { wave: 'noise', a: 0.4, h: 0.5, d: 1, shape: 1.6, gain: 0.12, bp: 2400, q: 1, tremRate: 12, tremDepth: 0.6, at: 0.5 },
    ],
    varyF: 0.05,
    varyG: 0.1,
    varyT: 0.08,
    peak: 0.42,
    rate: 16000,
  },
  // v12.71 "후우~": the home end breathing out after the visitors missed
  relief: {
    layers: [
      { wave: 'noise', a: 0.08, h: 0.12, d: 0.95, shape: 1.7, gain: 0.55, bp: 950, bpTo: 380, q: 0.9 },
      { wave: 'pink', a: 0.1, h: 0.15, d: 0.85, shape: 1.6, gain: 0.45, bp: 520, bpTo: 320, q: 1.5 },
      { wave: 'brown', a: 0.1, h: 0.1, d: 0.7, shape: 1.5, gain: 0.25, lp: 300 },
    ],
    varyF: 0.06,
    varyG: 0.1,
    varyT: 0.1,
    peak: 0.4,
    rate: 16000,
  },
  // v12.71 "우우우~": the home end booing (a card against its side, a goal in a derby, defeat)
  boo: {
    layers: [
      { wave: 'pink', a: 0.24, h: 0.85, d: 0.8, shape: 1.5, gain: 0.7, bp: 330, bpTo: 300, q: 2.2, tremRate: 4.6, tremDepth: 0.26 },
      { wave: 'pink', a: 0.26, h: 0.8, d: 0.75, shape: 1.5, gain: 0.4, bp: 660, bpTo: 600, q: 2, tremRate: 5.3, tremDepth: 0.24 },
      { wave: 'brown', a: 0.2, h: 0.9, d: 0.8, shape: 1.4, gain: 0.4, lp: 320 },
    ],
    varyF: 0.05,
    varyG: 0.1,
    varyT: 0.08,
    peak: 0.42,
    rate: 16000,
  },
  // v12.71 "와!": a short bright cheer (the keeper's save, a card for the other side)
  cheer_small: {
    layers: [
      { wave: 'pink', a: 0.07, h: 0.3, d: 0.65, shape: 1.6, gain: 0.65, bp: 720, bpTo: 860, q: 1.6, tremRate: 3.2, tremDepth: 0.15 },
      { wave: 'pink', a: 0.06, h: 0.25, d: 0.6, shape: 1.7, gain: 0.38, bp: 1350, q: 1.9 },
      { wave: 'noise', a: 0.12, h: 0.3, d: 0.5, shape: 1.6, gain: 0.14, bp: 2500, q: 1, tremRate: 14, tremDepth: 0.65, at: 0.1 },
    ],
    varyF: 0.06,
    varyG: 0.12,
    varyT: 0.08,
    peak: 0.4,
    rate: 16000,
  },
  // v12.71 hand claps across the stands: bright noise broken up by two uneven clapping rates
  applause: {
    layers: [
      { wave: 'noise', a: 0.15, h: 1.1, d: 0.9, shape: 1.5, gain: 0.5, bp: 2100, q: 0.9, tremRate: 13.3, tremDepth: 0.7 },
      { wave: 'noise', a: 0.18, h: 1.0, d: 0.9, shape: 1.5, gain: 0.4, bp: 1500, q: 1, tremRate: 9.1, tremDepth: 0.6 },
      { wave: 'noise', a: 0.2, h: 0.9, d: 0.8, shape: 1.5, gain: 0.25, bp: 3200, q: 1.2, tremRate: 17.7, tremDepth: 0.7 },
    ],
    varyF: 0.05,
    varyG: 0.1,
    varyT: 0.1,
    peak: 0.36,
    rate: 16000,
  },
  // v12.71 finger whistles from the stands: the home end asking the referee to end it
  derision: {
    layers: [
      { wave: 'sine', freq: 2550, to: 3100, a: 0.04, h: 0.22, d: 0.12, shape: 1.6, gain: 0.45, vibRate: 7, vibDepth: 0.01 },
      { wave: 'sine', freq: 3050, to: 2600, a: 0.05, h: 0.3, d: 0.15, shape: 1.6, gain: 0.35, at: 0.28 },
      { wave: 'sine', freq: 2800, a: 0.06, h: 0.55, d: 0.2, shape: 1.6, gain: 0.3, at: 0.55, vibRate: 6, vibDepth: 0.02 },
      { wave: 'pink', a: 0.2, h: 0.9, d: 0.5, shape: 1.5, gain: 0.3, bp: 520, q: 1.4, tremRate: 2.1, tremDepth: 0.2 },
    ],
    varyF: 0.04,
    varyG: 0.12,
    varyT: 0.1,
    peak: 0.34,
    rate: 16000,
  },
  // v12.71 an awakening: a low swell, a struck chord and a high shimmer as the light comes on
  awakening: {
    layers: [
      { wave: 'saw', freq: 110, to: 220, curve: 0.6, a: 0.55, h: 0.1, d: 0.35, shape: 2, gain: 0.32, lp: 400, lpTo: 2400 },
      { wave: 'noise', a: 0.5, d: 0.25, shape: 2, gain: 0.18, bp: 600, bpTo: 3200, q: 1.2 },
      { wave: 'sine', freq: 220, a: 0.004, h: 0.1, d: 1.6, shape: -3, gain: 0.55, at: 0.62 },
      { wave: 'triangle', freq: 330, a: 0.004, h: 0.1, d: 1.5, shape: -3, gain: 0.35, at: 0.62 },
      { wave: 'triangle', freq: 440, a: 0.004, h: 0.08, d: 1.4, shape: -3, gain: 0.3, at: 0.62 },
      { wave: 'sine', freq: 55, to: 41, a: 0.004, d: 0.6, shape: -4, gain: 0.6, at: 0.6, drive: 1 },
      { wave: 'sine', freq: 1760, a: 0.01, h: 0.2, d: 0.9, shape: 2.4, gain: 0.08, at: 0.7, tremRate: 11, tremDepth: 0.5 },
      { wave: 'sine', freq: 2637, a: 0.01, h: 0.15, d: 0.8, shape: 2.6, gain: 0.05, at: 0.82, tremRate: 13, tremDepth: 0.5 },
    ],
    varyF: 0.01,
    varyG: 0.06,
    peak: 0.6,
    rate: 32000,
  },
  // v12.84 the touchline orders: each a short, soft cue that answers the tap (never a whistle - the
  // referee owns that). 격려: a warm rising third with a ripple of claps from the bench.
  enc_lift: {
    layers: [
      { wave: 'triangle', freq: 523, a: 0.004, h: 0.05, d: 0.42, shape: -3.5, gain: 0.5, lp: 3200 },
      { wave: 'triangle', freq: 659, a: 0.004, h: 0.06, d: 0.5, shape: -3.5, gain: 0.46, at: 0.075, lp: 3200 },
      { wave: 'sine', freq: 1318, a: 0.004, h: 0.03, d: 0.32, shape: 2.6, gain: 0.07, at: 0.08 },
      { wave: 'noise', a: 0.02, h: 0.16, d: 0.22, shape: 1.6, gain: 0.2, bp: 2000, q: 1, tremRate: 12.5, tremDepth: 0.7, at: 0.05 },
    ],
    varyF: 0.012,
    varyG: 0.08,
    varyT: 0.06,
    peak: 0.5,
  },
  // v12.84 투지 요구: a low punch and two firm brass stabs (a "come on!" from the touchline)
  enc_demand: {
    layers: [
      { wave: 'sine', freq: 96, to: 52, curve: 2, a: 0.003, d: 0.24, shape: -5, gain: 0.62, drive: 0.6 },
      { wave: 'saw', freq: 196, a: 0.006, h: 0.05, d: 0.16, shape: 2.4, gain: 0.3, lp: 900, lpTo: 1700 },
      { wave: 'saw', freq: 262, a: 0.006, h: 0.07, d: 0.2, shape: 2.4, gain: 0.32, at: 0.1, lp: 1000, lpTo: 2000 },
      { wave: 'noise', a: 0.002, d: 0.06, shape: -6, gain: 0.18, bp: 1500, q: 1.3, at: 0.1 },
    ],
    varyF: 0.015,
    varyG: 0.08,
    varyT: 0.05,
    peak: 0.52,
  },
  // v12.84 침착 유지: a quiet falling chime over a soft low pad (settle, breathe)
  enc_calm: {
    layers: [
      { wave: 'sine', freq: 880, a: 0.006, h: 0.04, d: 0.55, shape: -3, gain: 0.42 },
      { wave: 'sine', freq: 659, a: 0.006, h: 0.05, d: 0.7, shape: -3, gain: 0.4, at: 0.13 },
      { wave: 'triangle', freq: 330, a: 0.12, h: 0.15, d: 0.5, shape: 2, gain: 0.2, lp: 900 },
      { wave: 'pink', a: 0.1, h: 0.1, d: 0.4, shape: 2, gain: 0.06, lp: 1200 },
    ],
    varyF: 0.01,
    varyG: 0.06,
    varyT: 0.05,
    peak: 0.44,
  },
  // v12.84 one man picked out: a single crisp ping and one clap, small and close
  enc_player: {
    layers: [
      { wave: 'sine', freq: 1046, a: 0.003, h: 0.02, d: 0.34, shape: -3.5, gain: 0.48 },
      { wave: 'triangle', freq: 1568, a: 0.003, h: 0.02, d: 0.24, shape: -3.5, gain: 0.16, at: 0.045 },
      { wave: 'noise', a: 0.002, d: 0.07, shape: -6, gain: 0.26, bp: 1800, q: 1.2 },
    ],
    varyF: 0.012,
    varyG: 0.08,
    peak: 0.44,
  },
  // ---- v13.0 what the boot, the body, the glove and the frame really met ------------------------------
  // the inside / outside of the boot wrapped round the ball: a softer knock, then the ball cutting the air
  kick_curl: {
    layers: [
      { wave: 'noise', a: 0.0012, d: 0.02, shape: -5, gain: 0.55, bp: 1450, q: 1 },
      { wave: 'sine', freq: 230, to: 92, curve: 1.6, a: 0.0015, d: 0.1, shape: -4, gain: 0.7, drive: 0.4 },
      { wave: 'pink', lp: 1500, lpTo: 420, a: 0.001, d: 0.07, shape: -4, gain: 0.55, drive: 0.6 },
      // the ball turning through the air: a band of wind that climbs as it bends
      { wave: 'noise', a: 0.05, h: 0.05, d: 0.32, shape: -2, gain: 0.42, bp: 620, bpTo: 2100, q: 2.4, at: 0.015, tremRate: 17, tremDepth: 0.45 },
    ],
    varyF: 0.07,
    varyG: 0.12,
    varyT: 0.08,
    peak: 0.74,
  },
  // met in the air: all crack and skin, hardly any ground in it
  kick_volley: {
    layers: [
      { wave: 'noise', a: 0.0005, d: 0.014, shape: -5, gain: 1.4, bp: 3400, q: 0.7, drive: 1.6 },
      { wave: 'triangle', freq: 760, to: 300, curve: 2.4, a: 0.0006, d: 0.06, shape: -4, gain: 1, drive: 1.2 },
      { wave: 'sine', freq: 168, to: 70, curve: 2.4, a: 0.001, d: 0.12, shape: -5, gain: 0.6, drive: 1 },
      { wave: 'noise', a: 0.015, d: 0.2, shape: -4, gain: 0.2, bp: 2600, bpTo: 900, q: 0.9, at: 0.008 },
    ],
    varyF: 0.07,
    varyG: 0.1,
    peak: 0.86,
  },
  // the toe: a short, hard, wooden poke
  kick_toe: {
    layers: [
      { wave: 'triangle', freq: 560, to: 330, curve: 1.8, a: 0.0008, d: 0.045, shape: -5, gain: 1 },
      { wave: 'sine', freq: 185, to: 105, curve: 2, a: 0.001, d: 0.045, shape: -5, gain: 0.4 },
      { wave: 'noise', a: 0.0006, d: 0.008, shape: -6, gain: 0.5, bp: 2400, q: 1.4 },
    ],
    varyF: 0.09,
    varyG: 0.12,
    peak: 0.62,
  },
  // scooped / dinked: the boot brushes the grass under it, then a small soft lift
  kick_chip: {
    layers: [
      { wave: 'noise', a: 0.015, d: 0.075, shape: -3, gain: 0.95, bp: 1700, bpTo: 3000, q: 0.9 },
      { wave: 'sine', freq: 250, to: 150, curve: 1.6, a: 0.002, d: 0.07, shape: -5, gain: 0.55, at: 0.024 },
      { wave: 'pink', lp: 1200, lpTo: 500, a: 0.002, d: 0.05, shape: -5, gain: 0.35, at: 0.024 },
    ],
    varyF: 0.08,
    varyG: 0.14,
    varyT: 0.1,
    peak: 0.52,
  },
  // the heel: dull and short
  kick_heel: {
    layers: [
      { wave: 'sine', freq: 145, to: 78, curve: 1.8, a: 0.0015, d: 0.075, shape: -5, gain: 0.95, drive: 0.5 },
      { wave: 'pink', lp: 700, lpTo: 260, a: 0.001, d: 0.045, shape: -5, gain: 0.5 },
      { wave: 'noise', a: 0.0008, d: 0.006, shape: -6, gain: 0.2, bp: 1300, q: 1.2 },
    ],
    varyF: 0.08,
    varyG: 0.14,
    peak: 0.55,
  },
  // the forehead right through it, the neck behind it
  header_power: {
    layers: [
      { wave: 'triangle', freq: 470, to: 250, curve: 2, a: 0.0008, d: 0.06, shape: -4, gain: 0.95, drive: 0.6 },
      { wave: 'sine', freq: 190, to: 74, curve: 2, a: 0.0015, d: 0.12, shape: -4, gain: 0.75, drive: 0.8 },
      { wave: 'noise', a: 0.001, d: 0.022, shape: -5, gain: 0.5, bp: 1200, q: 0.8 },
    ],
    varyF: 0.07,
    varyG: 0.1,
    peak: 0.78,
  },
  // chest / thigh / shoulder: the shirt and the man under it, no leather click
  trap_chest: {
    layers: [
      { wave: 'sine', freq: 118, to: 66, curve: 1.6, a: 0.003, d: 0.1, shape: -4, gain: 0.8 },
      { wave: 'pink', lp: 520, lpTo: 220, a: 0.002, d: 0.08, shape: -4, gain: 0.5 },
      // the shirt
      { wave: 'noise', a: 0.006, d: 0.075, shape: -3, gain: 0.34, bp: 2300, bpTo: 1700, q: 0.8, at: 0.006 },
    ],
    varyF: 0.08,
    varyG: 0.14,
    peak: 0.54,
  },
  // the sole killing it dead: studs, a squeak of rubber on the skin, the grass
  trap_sole: {
    layers: [
      { wave: 'sine', freq: 215, to: 130, curve: 2, a: 0.001, d: 0.035, shape: -5, gain: 0.45 },
      { wave: 'noise', a: 0.005, d: 0.09, shape: -3, gain: 0.7, bp: 1150, bpTo: 720, q: 1.5 },
      { wave: 'triangle', freq: 900, to: 1240, a: 0.006, d: 0.036, shape: 2, gain: 0.16, at: 0.01 },
    ],
    varyF: 0.09,
    varyG: 0.15,
    peak: 0.46,
  },
  // two men into each other: ribs, then the shirts
  shoulder_bump: {
    layers: [
      { wave: 'sine', freq: 96, to: 48, curve: 1.8, a: 0.003, d: 0.13, shape: -4, gain: 1, drive: 0.8 },
      { wave: 'brown', lp: 420, a: 0.002, d: 0.09, shape: -4, gain: 0.7 },
      { wave: 'noise', a: 0.012, d: 0.09, shape: -3, gain: 0.16, bp: 1900, bpTo: 1300, q: 0.8, at: 0.015 },
    ],
    varyF: 0.09,
    varyG: 0.14,
    peak: 0.6,
  },
  // the slide: a long tearing of wet grass that runs out
  slide_skid: {
    layers: [
      { wave: 'noise', a: 0.03, h: 0.08, d: 0.34, shape: -3, gain: 0.6, bp: 1250, bpTo: 480, q: 0.8, tremRate: 34, tremDepth: 0.4 },
      { wave: 'pink', a: 0.02, h: 0.06, d: 0.26, shape: -3, gain: 0.45, lp: 900, lpTo: 300 },
      { wave: 'sine', freq: 88, to: 50, a: 0.004, d: 0.1, shape: -4, gain: 0.5 },
    ],
    varyF: 0.09,
    varyG: 0.14,
    varyT: 0.12,
    peak: 0.5,
  },
  // the standing foot in: a clean toe on the ball, no slide in it
  poke_win: {
    layers: [
      { wave: 'triangle', freq: 420, to: 215, curve: 2, a: 0.0008, d: 0.055, shape: -4, gain: 0.95 },
      { wave: 'sine', freq: 150, to: 82, a: 0.0015, d: 0.06, shape: -5, gain: 0.45 },
      { wave: 'noise', a: 0.003, d: 0.05, shape: -4, gain: 0.5, bp: 900, bpTo: 600, q: 1, at: 0.012 },
    ],
    varyF: 0.09,
    varyG: 0.14,
    peak: 0.52,
  },
  // a body coming down on the turf
  turf_land: {
    layers: [
      { wave: 'sine', freq: 82, to: 40, curve: 1.8, a: 0.003, d: 0.15, shape: -4, gain: 1, drive: 0.6 },
      { wave: 'brown', lp: 360, a: 0.003, d: 0.12, shape: -4, gain: 0.7 },
      { wave: 'noise', a: 0.01, d: 0.12, shape: -3, gain: 0.2, bp: 1100, bpTo: 600, q: 0.8, at: 0.01 },
    ],
    varyF: 0.08,
    varyG: 0.14,
    peak: 0.56,
  },
  // the very ends of the fingers: hardly there, and it changes everything
  gk_fingertip: {
    layers: [
      { wave: 'noise', a: 0.0006, d: 0.016, shape: -5, gain: 0.8, bp: 2300, q: 1.1 },
      { wave: 'triangle', freq: 460, to: 300, curve: 1.6, a: 0.001, d: 0.04, shape: -5, gain: 0.35 },
      { wave: 'noise', a: 0.02, d: 0.14, shape: -3, gain: 0.12, bp: 1500, bpTo: 2600, q: 1.4, at: 0.01 },
    ],
    varyF: 0.08,
    varyG: 0.12,
    peak: 0.6,
  },
  // both fists: two knocks almost on top of each other
  gk_punch: {
    layers: [
      { wave: 'noise', a: 0.0008, d: 0.026, shape: -5, gain: 0.95, bp: 1550, q: 0.9, drive: 0.6 },
      { wave: 'sine', freq: 168, to: 64, curve: 2.2, a: 0.001, d: 0.12, shape: -4, gain: 0.8, drive: 1 },
      { wave: 'triangle', freq: 330, to: 170, curve: 2, a: 0.001, d: 0.05, shape: -4, gain: 0.6 },
      { wave: 'noise', a: 0.0008, d: 0.024, shape: -5, gain: 0.7, bp: 1180, q: 1, at: 0.026 },
      { wave: 'triangle', freq: 300, to: 160, curve: 2, a: 0.001, d: 0.05, shape: -4, gain: 0.45, at: 0.026 },
    ],
    varyF: 0.07,
    varyG: 0.1,
    peak: 0.76,
  },
  // the ball into his body from close in: smothered
  gk_smother: {
    layers: [
      { wave: 'sine', freq: 124, to: 50, curve: 1.8, a: 0.002, d: 0.15, shape: -4, gain: 1, drive: 0.8 },
      { wave: 'pink', lp: 620, lpTo: 240, a: 0.002, d: 0.11, shape: -4, gain: 0.6 },
      { wave: 'noise', a: 0.0012, d: 0.03, shape: -5, gain: 0.55, bp: 1150, q: 1 },
      { wave: 'noise', a: 0.02, d: 0.13, shape: -3, gain: 0.2, bp: 1900, bpTo: 1000, q: 0.8, at: 0.02 },
    ],
    varyF: 0.08,
    varyG: 0.12,
    peak: 0.7,
  },
  // gloves smacked together (he is awake back there)
  glove_clap: {
    layers: [
      { wave: 'noise', a: 0.0008, d: 0.03, shape: -5, gain: 0.7, bp: 1250, q: 1 },
      { wave: 'sine', freq: 210, to: 130, a: 0.001, d: 0.035, shape: -5, gain: 0.35 },
      { wave: 'noise', a: 0.0008, d: 0.03, shape: -5, gain: 0.6, bp: 1350, q: 1, at: 0.24 },
      { wave: 'sine', freq: 215, to: 130, a: 0.001, d: 0.035, shape: -5, gain: 0.3, at: 0.24 },
    ],
    varyF: 0.07,
    varyG: 0.14,
    varyT: 0.12,
    peak: 0.42,
  },
  // the upright: a deep clunk through the ground, a short ring
  post_thud: {
    layers: [
      { wave: 'noise', a: 0.0005, d: 0.016, shape: -5, gain: 0.7, bp: 1500, q: 0.8, drive: 0.8 },
      { wave: 'sine', freq: 146, to: 66, curve: 2, a: 0.001, d: 0.18, shape: -4, gain: 0.95, drive: 0.8 },
      { wave: 'sine', freq: 412, a: 0.001, d: 0.7, shape: 2.8, gain: 0.5 },
      { wave: 'sine', freq: 1138, a: 0.001, d: 0.4, shape: 3, gain: 0.3 },
      { wave: 'sine', freq: 2210, a: 0.001, d: 0.2, shape: 3.2, gain: 0.14 },
    ],
    varyF: 0.04,
    varyG: 0.1,
    peak: 0.8,
  },
  // the bar: long, bright and rattling, the tube free to sing between its two ends
  crossbar_ring: {
    layers: [
      { wave: 'noise', a: 0.0005, d: 0.014, shape: -5, gain: 0.65, hp: 1500, drive: 0.6 },
      { wave: 'sine', freq: 118, to: 70, a: 0.002, d: 0.1, shape: -4, gain: 0.45 },
      { wave: 'sine', freq: 586, a: 0.001, d: 1.35, shape: 2.6, gain: 0.5, vibRate: 5.5, vibDepth: 0.003 },
      { wave: 'sine', freq: 1615, a: 0.001, d: 1.0, shape: 2.8, gain: 0.42, tremRate: 9, tremDepth: 0.35 },
      { wave: 'sine', freq: 3166, a: 0.001, d: 0.6, shape: 3, gain: 0.24 },
      { wave: 'sine', freq: 5230, a: 0.001, d: 0.3, shape: 3, gain: 0.12 },
    ],
    varyF: 0.035,
    varyG: 0.1,
    peak: 0.78,
  },
  // hit hard into the net: the cords snap tight, then the whole back of it runs
  net_slap: {
    layers: [
      { wave: 'noise', a: 0.002, d: 0.05, shape: -5, gain: 0.95, bp: 1900, bpTo: 1000, q: 0.8, drive: 0.8 },
      { wave: 'sine', freq: 170, to: 62, curve: 1.8, a: 0.002, d: 0.13, shape: -4, gain: 0.6 },
      { wave: 'noise', a: 0.03, d: 0.42, shape: -3, gain: 0.55, bp: 2900, bpTo: 900, q: 0.7, at: 0.015 },
      { wave: 'noise', a: 0.06, d: 0.42, shape: -3, gain: 0.26, bp: 1700, q: 1.2, tremRate: 23, tremDepth: 0.65, at: 0.08 },
    ],
    varyF: 0.07,
    varyG: 0.1,
    peak: 0.7,
  },
  // the flag is up: two quick, lighter pips
  whistle_offside: { layers: [...whistleBlast(0, 0.07, 0.9), ...whistleBlast(0.15, 0.15)], varyF: 0.015, varyG: 0.05, varyT: 0.06, peak: 0.42 },
  // the spot: one long, insistent blast that hardens at the end
  whistle_penalty: { layers: [...whistleBlast(0, 0.5, 0.85), ...whistleBlast(0.5, 0.3)], varyF: 0.012, varyG: 0.05, peak: 0.5 },
  // a card out of the pocket: a flick of plastic and cloth
  card_show: {
    layers: [
      { wave: 'noise', a: 0.02, d: 0.05, shape: -3, gain: 0.35, bp: 1500, bpTo: 2800, q: 1 },
      { wave: 'noise', a: 0.0006, d: 0.012, shape: -6, gain: 0.8, bp: 3000, q: 1.2, at: 0.075 },
      { wave: 'triangle', freq: 940, to: 620, a: 0.0008, d: 0.03, shape: -5, gain: 0.25, at: 0.075 },
    ],
    varyF: 0.06,
    varyG: 0.12,
    peak: 0.38,
  },
  // "아아...": the whole home end dropping its shoulders
  crowd_groan: {
    layers: [
      { wave: 'pink', a: 0.14, h: 0.3, d: 1.15, shape: 1.5, gain: 0.7, bp: 560, bpTo: 300, q: 1.9, tremRate: 2.2, tremDepth: 0.14 },
      { wave: 'pink', a: 0.16, h: 0.24, d: 1.0, shape: 1.6, gain: 0.42, bp: 1080, bpTo: 620, q: 2 },
      { wave: 'brown', a: 0.14, h: 0.3, d: 1.0, shape: 1.4, gain: 0.4, lp: 320 },
    ],
    varyF: 0.06,
    varyG: 0.1,
    varyT: 0.1,
    peak: 0.44,
    rate: 16000,
  },
  // the big save: a gasp that turns into a cheer
  save_roar: {
    layers: [
      { wave: 'noise', a: 0.05, d: 0.2, shape: 1.6, gain: 0.3, bp: 1500, bpTo: 900, q: 1 },
      { wave: 'pink', a: 0.2, h: 0.5, d: 1.0, shape: 1.5, gain: 0.7, bp: 600, bpTo: 720, q: 1.5, tremRate: 2.9, tremDepth: 0.16, at: 0.1 },
      { wave: 'pink', a: 0.18, h: 0.45, d: 0.9, shape: 1.6, gain: 0.42, bp: 1180, bpTo: 1300, q: 1.8, tremRate: 3.7, tremDepth: 0.2, at: 0.12 },
      { wave: 'noise', a: 0.3, h: 0.5, d: 0.8, shape: 1.6, gain: 0.18, bp: 2300, q: 1, tremRate: 12.6, tremDepth: 0.68, at: 0.45 },
    ],
    varyF: 0.05,
    varyG: 0.1,
    varyT: 0.08,
    peak: 0.52,
    rate: 16000,
  },
  // the last ten minutes: a drum somewhere in the stand and the hands that follow it (boom - boom - clap clap)
  late_drum: {
    layers: [
      ...[0, 0.46, 1.4, 1.86].map((at): SfxLayer => ({ wave: 'sine', freq: 92, to: 54, curve: 1.8, a: 0.004, d: 0.2, shape: -4, gain: 0.8, at, drive: 0.6 })),
      ...[0.92, 1.15, 2.32, 2.55].map((at): SfxLayer => ({ wave: 'noise', a: 0.004, d: 0.08, shape: -4, gain: 0.4, bp: 1700, q: 0.9, at })),
      { wave: 'pink', a: 0.3, h: 1.8, d: 0.6, shape: 1.5, gain: 0.2, bp: 640, q: 1.3, tremRate: 2.2, tremDepth: 0.4 },
    ],
    varyF: 0.04,
    varyG: 0.1,
    varyT: 0.03,
    peak: 0.4,
    rate: 16000,
  },
};

/**
 * v12.71 a second murmur loop of another length (the two never line up for minutes), with more voice
 * in it - chatter around 1.4 kHz over the low rumble - so the stands sound like people, not wind.
 */
const CROWD_BED_B_RECIPE: SfxRecipe = {
  layers: [
    { wave: 'pink', a: 0.01, h: 6.9, d: 0.01, gain: 0.45, bp: 620, q: 1.1, tremRate: 0.29, tremDepth: 0.25 },
    { wave: 'pink', a: 0.01, h: 6.9, d: 0.01, gain: 0.32, bp: 1400, q: 1.5, tremRate: 0.71, tremDepth: 0.35 },
    { wave: 'noise', a: 0.01, h: 6.9, d: 0.01, gain: 0.1, bp: 2600, q: 1.3, tremRate: 1.13, tremDepth: 0.4 },
    { wave: 'brown', a: 0.01, h: 6.9, d: 0.01, gain: 0.22, lp: 260 },
  ],
  peak: 0.4,
  rate: 16000,
};

const CROWD_BED_RECIPE: SfxRecipe = {
  layers: [
    { wave: 'pink', a: 0.01, h: 5, d: 0.01, gain: 0.6, bp: 460, q: 0.9, tremRate: 0.37, tremDepth: 0.22 },
    { wave: 'pink', a: 0.01, h: 5, d: 0.01, gain: 0.35, bp: 1050, q: 1.2, tremRate: 0.53, tremDepth: 0.3 },
    { wave: 'brown', a: 0.01, h: 5, d: 0.01, gain: 0.4, lp: 300 },
  ],
  peak: 0.4,
  rate: 16000,
};

export const CROWD_BED_RATE = 16000;
/** v12.71 the second loop's length: 4 s and 5.7 s line up only every 228 s */
export const CROWD_BED_B_SECONDS = 5.7;
