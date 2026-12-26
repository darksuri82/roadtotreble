/**
 * v15.0 the pictures of a hit: solid whole-pixel shapes (never dotted outlines) in the same pixel size as
 * the figures they come off. Pure drawing: the effect pool decides what is on screen, and for how long.
 * `t` runs 0 (the contact) .. 1 (gone); `dot` is one art pixel in canvas px.
 */
export type ImpactArtCtx = Pick<CanvasRenderingContext2D, 'fillRect' | 'fillStyle' | 'globalAlpha'>;

export interface ImpactTone {
  readonly mid: string;
  readonly edge: string;
}
export type ImpactToneId = 'strike' | 'acrobatic' | 'header' | 'save' | 'tackle' | 'metal' | 'net' | 'touch';

/** White-hot in the middle, the colour of what was hit at the rim. */
export const IMPACT_TONES: Readonly<Record<ImpactToneId, ImpactTone>> = {
  strike: { mid: '#ffdf70', edge: '#f2792b' },
  acrobatic: { mid: '#ffd15c', edge: '#e0432f' },
  header: { mid: '#d8ecff', edge: '#6da6e4' },
  save: { mid: '#a9e4ff', edge: '#2d86d9' },
  tackle: { mid: '#f7d694', edge: '#a9682f' },
  metal: { mid: '#fff0b8', edge: '#c9a24a' },
  net: { mid: '#fff2c2', edge: '#f5b72e' },
  touch: { mid: '#f5f9ff', edge: '#9db8d8' },
};
const TONE_BY_MID: ReadonlyMap<string, ImpactTone> = new Map(Object.values(IMPACT_TONES).map((tone) => [tone.mid, tone]));
export function resolveImpactTone(color: string): ImpactTone {
  return TONE_BY_MID.get(color) ?? { mid: color, edge: color };
}

const STAR_SPIKES = 10;
const STAR_SQUASH = 0.86;

/** 0..1, the same for the same spike of the same burst. */
function spikeNoise(seed: number, k: number): number {
  const v = Math.sin((seed * 12.9898 + k * 78.233) * 43.17) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * The burst at the contact: a white star that snaps open, then empties from the middle until only the tips
 * of its rays are left flying outward. The rays are longest the way the ball went.
 */
export function drawHitStar(
  ctx: ImpactArtCtx,
  cx: number,
  cy: number,
  radius: number,
  dot: number,
  t: number,
  angle: number,
  seed: number,
  tone: ImpactTone,
): void {
  if (t >= 1) return;
  const open = t < 0.22 ? 0.86 + (0.2 * t) / 0.22 : 1.06 + 0.12 * ((t - 0.22) / 0.78);
  const hole = t < 0.3 ? 0 : Math.pow((t - 0.3) / 0.7, 0.72) * 1.12;
  const n = Math.max(3, Math.round((radius * 1.35) / dot));
  const R = radius / dot;
  const step = Math.PI / STAR_SPIKES;
  const tips: number[] = [];
  for (let k = 0; k < STAR_SPIKES; k += 1) {
    const along = Math.abs(Math.cos((k * Math.PI * 2) / STAR_SPIKES));
    tips.push(R * open * (k % 2 === 0 ? 0.92 : 0.6) * (0.82 + 0.3 * along + 0.22 * spikeNoise(seed, k)));
  }
  const valley = R * open * 0.36;
  const rows = Math.ceil(n * STAR_SQUASH);
  let run = -1;
  let runAt = 0;
  const flush = (gx: number, gy: number) => {
    if (run >= 0) {
      ctx.fillStyle = run === 0 ? '#ffffff' : run === 1 ? tone.mid : tone.edge;
      ctx.fillRect(cx + runAt * dot, cy + gy * dot, (gx - runAt) * dot, dot);
    }
    run = -1;
  };
  for (let gy = -rows; gy <= rows; gy += 1) {
    const y = gy / STAR_SQUASH;
    for (let gx = -n; gx <= n; gx += 1) {
      const r = Math.sqrt(gx * gx + y * y);
      let tint = -1;
      if (r <= R * 1.4) {
        const turn = (Math.atan2(y, gx) - angle) / (step * 2);
        const near = Math.round(turn);
        const off = Math.abs(turn - near) * 2;
        const tip = tips[((near % STAR_SPIKES) + STAR_SPIKES) % STAR_SPIKES];
        const edge = (tip * valley) / (valley + (tip - valley) * off);
        if (r <= edge && r >= hole * tip) {
          const depth = r / edge;
          tint = t < 0.16 ? (depth > 0.86 ? 1 : 0) : depth > 0.8 ? 2 : depth > (t < 0.4 ? 0.56 : 0.3) ? 1 : 0;
        }
      }
      if (tint !== run) {
        flush(gx, gy);
        run = tint;
        runAt = gx;
      }
    }
    flush(n + 1, gy);
  }
}

/** The thump running out over the turf: a solid flat ring that thins and breaks up as it goes. */
export function drawGroundRing(
  ctx: ImpactArtCtx,
  cx: number,
  cy: number,
  radius: number,
  dot: number,
  t: number,
  color: string,
): void {
  if (t >= 1) return;
  const R = (radius / dot) * (0.38 + 0.92 * Math.sqrt(t));
  const thick = Math.max(1, (radius / dot) * 0.3 * (1 - t));
  const inner = Math.max(0, R - thick);
  const squash = 0.46;
  const rows = Math.ceil(R * squash);
  ctx.fillStyle = color;
  for (let gy = -rows; gy <= rows; gy += 1) {
    const y = gy / squash;
    const out = Math.sqrt(Math.max(0, R * R - y * y));
    if (out <= 0) continue;
    const inn = Math.sqrt(Math.max(0, inner * inner - y * y));
    const a = Math.round(inn);
    const b = Math.round(out);
    if (t > 0.55 && ((gy * 7) & 3) === 0) continue;
    if (inn <= 0) {
      ctx.fillRect(cx - b * dot, cy + gy * dot, (b * 2 + 1) * dot, dot);
    } else {
      const w = Math.max(1, b - a + 1) * dot;
      ctx.fillRect(cx - b * dot, cy + gy * dot, w, dot);
      ctx.fillRect(cx + a * dot, cy + gy * dot, w, dot);
    }
  }
}

/** A round puff in three tones: lit from above, a shaded foot, eaten away from below as it goes. */
export function drawPuff(
  ctx: ImpactArtCtx,
  cx: number,
  cy: number,
  radius: number,
  dot: number,
  t: number,
  light: string,
  mid: string,
  shade: string,
): void {
  if (t >= 1) return;
  const R = Math.max(1, (radius / dot) * (0.62 + 0.55 * Math.sqrt(t)) * (t > 0.7 ? 1 - (t - 0.7) * 1.4 : 1));
  const bite = t < 0.35 ? 0 : (t - 0.35) * 1.5;
  const rows = Math.round(R);
  for (let gy = -rows; gy <= rows; gy += 1) {
    const half = Math.sqrt(Math.max(0, (R + 0.4) * (R + 0.4) - gy * gy));
    const w = Math.floor(half);
    let x0 = -w;
    let x1 = w;
    if (bite > 0) {
      // the hollow comes in from the lower right
      const by = gy - R * 0.5;
      const cut = Math.sqrt(Math.max(0, R * R * bite * bite - by * by));
      if (cut > 0) x1 = Math.min(x1, Math.round(R * 0.45 - cut));
      if (x1 < x0) continue;
      x0 = -w;
    }
    ctx.fillStyle = gy < -R * 0.3 ? light : gy > R * 0.42 ? shade : mid;
    ctx.fillRect(cx + x0 * dot, cy + gy * dot, (x1 - x0 + 1) * dot, dot);
  }
}

/** A streak of light: `width` dots across at the head (x, y), a hair at its tail `len` px behind it. */
export function drawTaperStreak(
  ctx: ImpactArtCtx,
  x: number,
  y: number,
  angle: number,
  len: number,
  width: number,
  dot: number,
): void {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const n = Math.max(1, Math.round((len / dot) * Math.max(Math.abs(ca), Math.abs(sa))));
  for (let k = 0; k <= n; k += 1) {
    const f = k / n;
    const w = Math.max(1, Math.round(width * (1 - f)));
    const off = Math.floor(w / 2) * dot;
    const gx = Math.round((x - ca * len * f) / dot) * dot - off;
    const gy = Math.round((y - sa * len * f) / dot) * dot - off;
    ctx.fillRect(gx, gy, w * dot, w * dot);
  }
}

/**
 * The air the boot cuts: a solid thin crescent ahead of it, sharp at both tips. The swing itself is drawn on
 * the body's own frames; this stays low, at the height of the boot.
 */
export function drawSwingCrescent(
  ctx: ImpactArtCtx,
  cx: number,
  cy: number,
  radius: number,
  dot: number,
  t: number,
  angle: number,
  span: number,
  color: string,
): void {
  if (t >= 1) return;
  const fat = Math.max(1, (radius / dot) * 0.26 * (1 - t));
  const n = Math.max(6, Math.round(((radius / dot) * span) * 1.15));
  const squash = 0.72;
  // the tail of the swing lets go first
  const from = Math.min(0.85, t * 0.9);
  for (let k = Math.floor(from * n); k <= n; k += 1) {
    const f = k / n;
    const a = angle - span / 2 + span * f;
    const w = Math.sin(Math.PI * Math.min(1, Math.max(0, (f - from) / Math.max(0.05, 1 - from)))) * fat;
    const ca = Math.cos(a);
    const sa = Math.sin(a) * squash;
    if (sa < -0.3) continue;
    for (let b = 0; b <= w; b += 1) {
      const r = radius - b * dot;
      ctx.fillStyle = b > w * 0.55 ? color : '#ffffff';
      ctx.fillRect(Math.round((cx + ca * r) / dot) * dot, Math.round((cy + sa * r) / dot) * dot, dot, dot);
    }
  }
}

/** A clod turning over in the air: torn earth, a lit edge, grass still on it. */
export function drawClod(ctx: ImpactArtCtx, cx: number, cy: number, size: number, dot: number, age: number): void {
  const d = Math.max(1, Math.round(size / dot)) * dot;
  const flat = Math.floor(age * 13) % 2 === 0;
  const w = flat ? d * 2 : d;
  const h = flat ? d : d * 2;
  ctx.fillStyle = '#4b351d';
  ctx.fillRect(cx - dot, cy - dot, w + dot * 2, h + dot * 2);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(cx, cy, w, h);
  ctx.fillStyle = flat ? '#8fd070' : '#a98351';
  ctx.fillRect(cx, cy - dot, w, dot);
}
