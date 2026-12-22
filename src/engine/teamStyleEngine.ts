/**
 * v12.60.0 team style (세부 전술): five style axes on top of the five team tactics.
 *
 * The contract:
 * - A tactic has a natural preset on every axis (`TACTIC_STYLE_PRESETS`). The user stores offsets on
 *   top of it (`TeamStyleTweaks`), so choosing a tactic snaps every axis to that tactic's default and a
 *   tweak keeps the team's accent across a half-time / one-match tactic switch.
 * - Only the *shift* from the preset reaches the engines. A side on its preset plays exactly as before
 *   (old saves, the season balance and every earlier measurement are untouched).
 * - No rating bonus and no "fit score". In the 2D match a shift moves doctrine numbers that decide what
 *   a side values (EPV), where it stands and how hard it runs; the players' own attributes decide whether
 *   it works (a slow back line behind a high line gets run in behind, a clumsy side that keeps it short
 *   under a press loses it, a high press burns the legs). The season engine, which has no pitch, reads the
 *   same football from the squad's attributes as small, continuous trade-offs that are zero on the preset.
 */
import type { AiManagerProfile } from '../types/game';
import type { LiveFocusId, TacticId } from '../types/league';
import type { Player } from '../types/player';
import {
  TEAM_STYLE_ALL_AXES,
  TEAM_STYLE_AXES,
  TEAM_STYLE_DETAIL_AXES,
  TEAM_STYLE_DETAIL_MAX_LEVEL,
  TEAM_STYLE_DETAIL_MIN_LEVEL,
  TEAM_STYLE_MAX_LEVEL,
  TEAM_STYLE_MIN_LEVEL,
  type TeamStyleAxisId,
  type TeamStyleLevels,
  type TeamStyleTweaks,
} from '../types/tactics';
import { getPlayerAttributes } from './attributeEngine';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 1. Presets, tweaks and levels
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The natural style of each tactic (what the tactic already plays like before v12.60). v12.78 detail
 * orders: the counter-press window the tactic already has (gegenpressing 3.0s +1, counter 0.9s -1) and
 * the corner routines it already leans to (possession short -1, counter into the box +1).
 */
export const TACTIC_STYLE_PRESETS: Readonly<Record<TacticId, Readonly<TeamStyleLevels>>> = {
  possession: { passing: -2, width: 0, tempo: -1, block: 1, freedom: 0, transition: 0, finishing: 0, setPiece: -1 },
  gegenpressing: { passing: 1, width: -1, tempo: 2, block: 2, freedom: 0, transition: 1, finishing: 0, setPiece: 0 },
  counter: { passing: 2, width: -1, tempo: 1, block: -2, freedom: -1, transition: -1, finishing: 0, setPiece: 1 },
  wingplay: { passing: 0, width: 2, tempo: 0, block: 0, freedom: 0, transition: 0, finishing: 0, setPiece: 0 },
  balanced: { passing: 0, width: 0, tempo: 0, block: 0, freedom: 0, transition: 0, finishing: 0, setPiece: 0 },
};

const DETAIL_AXIS_SET: ReadonlySet<TeamStyleAxisId> = new Set(TEAM_STYLE_DETAIL_AXES);

/** v12.78 the level range of an axis (shape -2..+2, detail -1..+1). */
export function teamStyleAxisRange(axis: TeamStyleAxisId): { min: number; max: number } {
  return DETAIL_AXIS_SET.has(axis)
    ? { min: TEAM_STYLE_DETAIL_MIN_LEVEL, max: TEAM_STYLE_DETAIL_MAX_LEVEL }
    : { min: TEAM_STYLE_MIN_LEVEL, max: TEAM_STYLE_MAX_LEVEL };
}

/** Largest stored offset (a -2 preset can be pushed all the way to +2). */
export const TEAM_STYLE_MAX_TWEAK = TEAM_STYLE_MAX_LEVEL - TEAM_STYLE_MIN_LEVEL;

/** Clamps a level into the axis range (shape axes when no axis is given). */
export function clampTeamStyleLevel(v: number, axis?: TeamStyleAxisId): number {
  if (!Number.isFinite(v)) return 0;
  const r = axis ? teamStyleAxisRange(axis) : { min: TEAM_STYLE_MIN_LEVEL, max: TEAM_STYLE_MAX_LEVEL };
  return clamp(Math.round(v), r.min, r.max);
}

function zeroLevels(): TeamStyleLevels {
  return { passing: 0, width: 0, tempo: 0, block: 0, freedom: 0, transition: 0, finishing: 0, setPiece: 0 };
}

/** Save-safe tweaks: integer offsets in range, zero axes dropped (missing / broken input -> `{}`). */
export function sanitizeTeamStyleTweaks(raw: unknown): TeamStyleTweaks {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: TeamStyleTweaks = {};
  for (const axis of TEAM_STYLE_ALL_AXES) {
    const v = src[axis];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const range = teamStyleAxisRange(axis);
    const maxTweak = range.max - range.min;
    const r = clamp(Math.round(v), -maxTweak, maxTweak);
    if (r !== 0) out[axis] = r;
  }
  return out;
}

export function isNeutralTeamStyle(tweaks: TeamStyleTweaks | null | undefined): boolean {
  if (!tweaks) return true;
  for (const axis of TEAM_STYLE_ALL_AXES) {
    if ((tweaks[axis] ?? 0) !== 0) return false;
  }
  return true;
}

/** The levels a side actually plays with: its tactic's preset plus its offsets, clamped. */
export function resolveTeamStyleLevels(
  tactic: TacticId,
  tweaks?: TeamStyleTweaks | null,
): TeamStyleLevels {
  const preset = TACTIC_STYLE_PRESETS[tactic] ?? TACTIC_STYLE_PRESETS.balanced;
  const out = { ...preset };
  if (!tweaks) return out;
  for (const axis of TEAM_STYLE_ALL_AXES) {
    out[axis] = clampTeamStyleLevel(preset[axis] + (tweaks[axis] ?? 0), axis);
  }
  return out;
}

/** Level shift from the tactic's preset (-4..+4 per axis). All zero on the preset. */
export function resolveTeamStyleShift(
  tactic: TacticId,
  tweaks?: TeamStyleTweaks | null,
): TeamStyleLevels {
  const preset = TACTIC_STYLE_PRESETS[tactic] ?? TACTIC_STYLE_PRESETS.balanced;
  const levels = resolveTeamStyleLevels(tactic, tweaks);
  const out = zeroLevels();
  for (const axis of TEAM_STYLE_ALL_AXES) out[axis] = levels[axis] - preset[axis];
  return out;
}

export function isZeroStyleShift(shift: TeamStyleLevels | null | undefined): boolean {
  if (!shift) return true;
  for (const axis of TEAM_STYLE_ALL_AXES) if ((shift[axis] ?? 0) !== 0) return false;
  return true;
}

/** Offsets after the user picks an absolute level on one axis (the other axes keep theirs). */
export function setTeamStyleAxisLevel(
  tactic: TacticId,
  tweaks: TeamStyleTweaks | null | undefined,
  axis: TeamStyleAxisId,
  level: number,
): TeamStyleTweaks {
  const preset = TACTIC_STYLE_PRESETS[tactic] ?? TACTIC_STYLE_PRESETS.balanced;
  const next: TeamStyleTweaks = { ...sanitizeTeamStyleTweaks(tweaks) };
  const offset = clampTeamStyleLevel(level, axis) - preset[axis];
  if (offset === 0) delete next[axis];
  else next[axis] = offset;
  return next;
}

/** Shift signature: the five shape axes, then `|` and the detail orders only when one of them moved. */
export function teamStyleSignature(tactic: TacticId, tweaks?: TeamStyleTweaks | null): string {
  const s = resolveTeamStyleShift(tactic, tweaks);
  const shape = TEAM_STYLE_AXES.map((a) => s[a]).join(',');
  const detail = TEAM_STYLE_DETAIL_AXES.map((a) => s[a]);
  return detail.some((v) => v !== 0) ? `${shape}|${detail.join(',')}` : shape;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 2. 2D doctrine: what a shift and a live focus move
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Additive doctrine deltas (the doctrine builder clamps the result in its usual ranges). */
export interface StyleDoctrineDelta {
  passLengthBias: number;
  buildUpPatience: number;
  tempo: number;
  thirdManFreq: number;
  gkBuildupSupport: number;
  counterSprintUrgency: number;
  attackWidthScale: number;
  flankBias: number;
  centralBias: number;
  defensiveLineOffset: number;
  pressTriggerRadius: number;
  /** added to `pressersCount` before it is rounded into 1..3 */
  pressers: number;
  positionSwitching: number;
  lineDiscipline: number;
}

function zeroDelta(): StyleDoctrineDelta {
  return {
    passLengthBias: 0,
    buildUpPatience: 0,
    tempo: 0,
    thirdManFreq: 0,
    gkBuildupSupport: 0,
    counterSprintUrgency: 0,
    attackWidthScale: 0,
    flankBias: 0,
    centralBias: 0,
    defensiveLineOffset: 0,
    pressTriggerRadius: 0,
    pressers: 0,
    positionSwitching: 0,
    lineDiscipline: 0,
  };
}

/** Per-level doctrine weights of a style shift (one notch = one unit). */
export const STYLE_DOCTRINE_PER_LEVEL = {
  passing: { passLengthBias: 0.36, buildUpPatience: -0.05, thirdManFreq: -0.035, gkBuildupSupport: -0.07, counterSprintUrgency: 0.03 },
  width: { attackWidthScale: 0.065, flankBias: 0.15, centralBias: -0.08 },
  tempo: { tempo: 0.1, buildUpPatience: -0.09, counterSprintUrgency: 0.05 },
  block: { defensiveLineOffset: 0.028, pressTriggerRadius: 0.028, pressers: 0.45 },
  freedom: { positionSwitching: 0.09, lineDiscipline: -0.05 },
} as const;

export function resolveTeamStyleDoctrineDelta(shift: TeamStyleLevels): StyleDoctrineDelta {
  const d = zeroDelta();
  const w = STYLE_DOCTRINE_PER_LEVEL;
  d.passLengthBias += w.passing.passLengthBias * shift.passing;
  d.buildUpPatience += w.passing.buildUpPatience * shift.passing + w.tempo.buildUpPatience * shift.tempo;
  d.thirdManFreq += w.passing.thirdManFreq * shift.passing;
  d.gkBuildupSupport += w.passing.gkBuildupSupport * shift.passing;
  d.counterSprintUrgency +=
    w.passing.counterSprintUrgency * shift.passing + w.tempo.counterSprintUrgency * shift.tempo;
  d.attackWidthScale += w.width.attackWidthScale * shift.width;
  d.flankBias += w.width.flankBias * shift.width;
  d.centralBias += w.width.centralBias * shift.width;
  d.tempo += w.tempo.tempo * shift.tempo;
  d.defensiveLineOffset += w.block.defensiveLineOffset * shift.block;
  d.pressTriggerRadius += w.block.pressTriggerRadius * shift.block;
  d.pressers += w.block.pressers * shift.block;
  d.positionSwitching += w.freedom.positionSwitching * shift.freedom;
  d.lineDiscipline += w.freedom.lineDiscipline * shift.freedom;
  return d;
}

/** Doctrine deltas of a live focus (applied on top of the style, under the same clamps). */
export function resolveLiveFocusDoctrineDelta(focus: LiveFocusId | null | undefined): StyleDoctrineDelta {
  const d = zeroDelta();
  switch (focus) {
    case 'hold':
      d.tempo -= 0.16;
      d.buildUpPatience += 0.22;
      d.passLengthBias -= 0.3;
      d.counterSprintUrgency -= 0.14;
      d.thirdManFreq += 0.06;
      d.defensiveLineOffset -= 0.012;
      break;
    case 'flank_top':
    case 'flank_bottom':
      d.flankBias += 0.18;
      d.centralBias -= 0.08;
      d.attackWidthScale += 0.03;
      break;
    case 'behind':
      d.passLengthBias += 0.36;
      d.counterSprintUrgency += 0.16;
      d.tempo += 0.08;
      d.buildUpPatience -= 0.16;
      break;
    case 'press':
      d.defensiveLineOffset += 0.05;
      d.pressTriggerRadius += 0.07;
      d.pressers += 1.2;
      d.counterSprintUrgency += 0.1;
      d.tempo += 0.04;
      break;
    default:
      break;
  }
  return d;
}

/** -1 (top of the broadcast screen, pitch y -> 0) .. +1 (bottom): where a flank focus overloads. */
export function resolveLiveFocusSideBias(focus: LiveFocusId | null | undefined): number {
  return focus === 'flank_top' ? -1 : focus === 'flank_bottom' ? 1 : 0;
}

/** 0..1 appetite for balls in behind the back line (live `behind` focus). */
export function resolveLiveFocusBehind(focus: LiveFocusId | null | undefined): number {
  return focus === 'behind' ? 1 : 0;
}

/**
 * Block-depth lift (own-depth units, + = higher) from the line / press shift and a live `press` or
 * `hold` focus. The team block envelope adds it to every line, so the whole block really moves.
 */
export function resolveStyleLineLift(
  shift: TeamStyleLevels | null | undefined,
  focus: LiveFocusId | null | undefined,
  inPossession: boolean,
): number {
  const block = shift?.block ?? 0;
  const focusLift = focus === 'press' ? (inPossession ? 0.025 : 0.045) : focus === 'hold' ? -0.012 : 0;
  return clamp(block * (inPossession ? 0.014 : 0.021) + focusLift, -0.11, 0.11);
}

/** Engagement (press) line lift from the line / press shift and a live `press` focus. */
export function resolveStyleEngagementLift(
  shift: TeamStyleLevels | null | undefined,
  focus: LiveFocusId | null | undefined,
): number {
  const block = shift?.block ?? 0;
  return clamp(block * 0.038 + (focus === 'press' ? 0.08 : focus === 'hold' ? -0.03 : 0), -0.18, 0.18);
}

/**
 * -1 (disciplined) .. +1 (free): the freedom shift as the decision engine reads it (more take-ons,
 * carries and flair, less fear of losing it). Zero on the preset.
 */
export function resolveStyleFreedom(shift: TeamStyleLevels): number {
  return clamp(shift.freedom * 0.35, -1, 1);
}

/**
 * Turnover-cost appetite shift (added to the EPV `C_turn` appetite): free sides fear losing it less, a
 * live `hold` focus fears it more, `behind` accepts the long ball's lower completion.
 */
export function resolveStyleRiskShift(shift: TeamStyleLevels, focus: LiveFocusId | null | undefined): number {
  const focusShift = focus === 'hold' ? 0.22 : focus === 'behind' ? -0.12 : 0;
  return clamp(-0.12 * resolveStyleFreedom(shift) * 2 + focusShift, -0.45, 0.45);
}

/** Stamina drain multiplier of a style shift (fast tempo and a high block cost legs; sitting saves them). */
export function resolveTeamStyleStaminaMult(shift: TeamStyleLevels): number {
  return clamp(
    1 +
      0.03 * shift.tempo +
      0.04 * shift.block +
      0.012 * shift.freedom +
      STYLE_TRANSITION_STAMINA_PER_LEVEL * (shift.transition ?? 0),
    0.8,
    1.3,
  );
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// v12.78 detail orders in the 2D match (transition / finishing / set pieces)
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Counter-press window seconds per transition level (+ hunts it back longer, - drops at once). */
export const STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL = 0.75;
/** Stamina drain per transition level (the sprint back at the ball costs legs, regrouping saves them). */
export const STYLE_TRANSITION_STAMINA_PER_LEVEL = 0.025;
/** Perceived shot value per finishing level from outside the box (+ shoots early, - works it in). */
export const STYLE_FINISHING_RANGE_LEAN = 0.2;
/**
 * Softmax score per finishing level on a shot that is on from outside the box (the decision's own
 * scale: a decisive strike in the box is worth 0.24): without it the order only nudges an option the
 * carrier rarely takes.
 */
export const STYLE_FINISHING_RANGE_SCORE = 0.1;
/** Chance to look across for the extra pass in the box, per finishing level (- looks more). */
export const STYLE_FINISHING_EXTRA_PASS_LOOK = 0.18;
/** xG edge the man across needs over the shot, per finishing level (+ needs a bigger one). */
export const STYLE_FINISHING_EXTRA_PASS_EDGE = 0.25;
/** The same inside the box (a smaller nudge: in there everyone shoots). */
export const STYLE_FINISHING_BOX_LEAN = 0.04;

/** Counter-press window after a turnover: the tactic's own window moved by the transition order. */
export function resolveStyleCounterPressWindowSec(baseSec: number, shift: TeamStyleLevels | null | undefined): number {
  const t = shift?.transition ?? 0;
  if (t === 0) return baseSec;
  // v12.79 regroup at once: no counter-press window at all (everyone drops into shape)
  if (t < 0) return 0;
  return clamp(baseSec + STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL * t, 0.4, 3.6);
}

/**
 * Multiplier on the shot's perceived value from the finishing order: an early-shooting side lets fly
 * from range, a side that works it in passes up the long shot for one more pass. 1 on the preset.
 */
export function resolveStyleFinishingShotLean(
  shift: TeamStyleLevels | null | undefined,
  outsideBox: boolean,
): number {
  const f = shift?.finishing ?? 0;
  if (f === 0) return 1;
  return clamp(1 + f * (outsideBox ? STYLE_FINISHING_RANGE_LEAN : STYLE_FINISHING_BOX_LEAN), 0.6, 1.4);
}

/** The style drain multiplier straight from a tactic and its stored offsets. */
export function resolveTeamStyleStaminaMultFor(
  tactic: TacticId,
  tweaks: TeamStyleTweaks | null | undefined,
): number {
  return resolveTeamStyleStaminaMult(resolveTeamStyleShift(tactic, tweaks));
}

/** Stamina drain multiplier of a live focus. */
export function resolveLiveFocusStaminaMult(focus: LiveFocusId | null | undefined): number {
  switch (focus) {
    case 'press':
      return 1.18;
    case 'behind':
      return 1.05;
    case 'hold':
      return 0.9;
    default:
      return 1;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 3. Squad reads (shared by the AI style, the season engine and the UI hint)
// ─────────────────────────────────────────────────────────────────────────────────────────────

export interface SquadStyleRead {
  /** back line speed (DF pac) */
  backPace: number;
  /** front line speed (FW pac) */
  frontPace: number;
  /** passing of the build-up players (DF + MF pas) */
  buildPas: number;
  /** outfield football IQ */
  iq: number;
  /** dribbling of the creators (MF + FW dri) */
  creatorDri: number;
  /** crossing of the wide men and full-backs */
  wideCro: number;
  /** aerial threat of the forwards */
  boxAer: number;
  /** outfield stamina */
  stamina: number;
  /** pressing engine of the front six (stamina, pac, def) */
  pressEngine: number;
  /** v12.78 shooting of the front six (an early-shot order pays with it); absent = the centre */
  frontSho?: number;
}

/** Centre / spread of the normalised read (`n = (v - 76) / 12`, clamped to -1..1). */
export const SQUAD_READ_CENTER = 76;
export const SQUAD_READ_SPREAD = 12;

export function normSquadRead(v: number): number {
  return clamp((v - SQUAD_READ_CENTER) / SQUAD_READ_SPREAD, -1, 1);
}

function avg(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

const WIDE_SUBS = new Set(['LB', 'RB', 'LWB', 'RWB', 'LW', 'RW', 'LM', 'RM']);

export function readSquadForStyle(starters: readonly (Player | null | undefined)[]): SquadStyleRead {
  const df: ReturnType<typeof getPlayerAttributes>[] = [];
  const mf: ReturnType<typeof getPlayerAttributes>[] = [];
  const fw: ReturnType<typeof getPlayerAttributes>[] = [];
  const wide: number[] = [];
  const stamina: number[] = [];
  for (const p of starters) {
    if (!p || p.position === 'GK') continue;
    const a = getPlayerAttributes(p);
    if (p.position === 'DF') df.push(a);
    else if (p.position === 'MF') mf.push(a);
    else fw.push(a);
    const sub = p.mainPositions?.[0];
    if (sub && WIDE_SUBS.has(sub)) wide.push(a.cro);
    stamina.push(typeof p.stamina === 'number' ? p.stamina : 82);
  }
  const outfield = [...df, ...mf, ...fw];
  const frontSix = [...mf, ...fw];
  const fwAer = fw.map((a) => a.aer).sort((x, y) => y - x).slice(0, 2);
  const frontStamina: number[] = [];
  for (const p of starters) {
    if (p && (p.position === 'MF' || p.position === 'FW')) {
      frontStamina.push(typeof p.stamina === 'number' ? p.stamina : 82);
    }
  }
  const frontStaAvg = avg(frontStamina, 80);
  return {
    backPace: avg(df.map((a) => a.pac), 76),
    frontPace: avg(fw.map((a) => a.pac), 78),
    buildPas: avg([...df, ...mf].map((a) => a.pas), 76),
    iq: avg(outfield.map((a) => a.iq), 76),
    creatorDri: avg(frontSix.map((a) => a.dri), 76),
    wideCro: avg(wide.length > 0 ? wide : outfield.map((a) => a.cro), 72),
    boxAer: avg(fwAer, 70),
    stamina: avg(stamina, 80),
    pressEngine: avg(
      frontSix.map((a) => a.pac * 0.4 + a.def * 0.2 + frontStaAvg * 0.4),
      76,
    ),
    frontSho: avg(frontSix.map((a) => a.sho), 74),
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 4. Opponent styles: every club speaks its tactic with its own accent
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** Small deterministic string hash (no RNG: the same club always plays the same accent). */
function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const AI_STYLE_CACHE = new Map<string, TeamStyleTweaks>();
const AI_STYLE_CACHE_MAX = 400;

/**
 * A club's accent: half-way toward the manager's second preferred tactic (where it differs most), and
 * a lean from the squad (fast forwards go in behind, crossers go wide, a tired squad slows it down, a
 * quick back line steps up, gifted dribblers get licence). The trait itself is already in the doctrine,
 * so it is not counted again here. Offsets are small (-2..+2) and rounded to whole notches. The same
 * inputs always give the same (cached, frozen) object, so the 2D view can hot-sync on it.
 */
export function buildAiTeamStyleTweaks(params: {
  clubId: string;
  tactic: TacticId;
  manager?: Pick<AiManagerProfile, 'preferredTactics' | 'traitId' | 'ovr'> | null;
  roster?: readonly (Player | null | undefined)[];
}): TeamStyleTweaks {
  const { clubId, tactic, manager, roster } = params;
  const key = [
    clubId,
    tactic,
    manager?.traitId ?? '',
    manager?.ovr ?? '',
    (manager?.preferredTactics ?? []).join('/'),
    (roster ?? []).map((p) => (p ? `${p.id}:${p.ovr}` : '-')).join(','),
  ].join('|');
  const cached = AI_STYLE_CACHE.get(key);
  if (cached) return cached;
  const built = Object.freeze(computeAiTeamStyleTweaks(clubId, tactic, manager, roster));
  if (AI_STYLE_CACHE.size >= AI_STYLE_CACHE_MAX) AI_STYLE_CACHE.clear();
  AI_STYLE_CACHE.set(key, built);
  return built;
}

function computeAiTeamStyleTweaks(
  clubId: string,
  tactic: TacticId,
  manager: Pick<AiManagerProfile, 'preferredTactics' | 'traitId' | 'ovr'> | null | undefined,
  roster: readonly (Player | null | undefined)[] | undefined,
): TeamStyleTweaks {
  const preset = TACTIC_STYLE_PRESETS[tactic] ?? TACTIC_STYLE_PRESETS.balanced;
  const raw: Record<TeamStyleAxisId, number> = zeroLevels();

  // ① the manager's second preferred tactic pulls the accent half-way on its two most different axes
  const second = manager?.preferredTactics?.find((t) => t !== tactic);
  if (second) {
    const other = TACTIC_STYLE_PRESETS[second];
    const diffs = TEAM_STYLE_AXES.map((axis) => ({ axis, d: other[axis] - preset[axis] }))
      .filter((x) => x.d !== 0)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
      .slice(0, 2);
    for (const { axis, d } of diffs) raw[axis] += d * 0.5;
  }

  // ② the squad
  if (roster && roster.some(Boolean)) {
    const r = readSquadForStyle(roster);
    raw.passing += normSquadRead(r.frontPace) * 0.6 - normSquadRead(r.buildPas) * 0.35;
    raw.width += normSquadRead(r.wideCro) * 0.55 + normSquadRead(r.boxAer) * 0.25 - normSquadRead(r.creatorDri) * 0.2;
    raw.tempo += normSquadRead(r.stamina) * 0.5 + normSquadRead(r.iq) * 0.15;
    raw.block += normSquadRead(r.backPace) * 0.55 + normSquadRead(r.pressEngine) * 0.3;
    raw.freedom += normSquadRead(r.creatorDri) * 0.55 + normSquadRead(r.iq) * 0.2;
  }

  // ③ a manager's own small signature (the same every match), stronger for elite coaches
  const h = hashString(`${clubId}|${manager?.traitId ?? ''}`);
  const ovrScale = clamp(((manager?.ovr ?? 80) - 70) / 22, 0.3, 1);
  const signatureAxis = TEAM_STYLE_AXES[h % TEAM_STYLE_AXES.length];
  raw[signatureAxis] += ((h >>> 8) % 2 === 0 ? 0.55 : -0.55) * ovrScale;

  const out: TeamStyleTweaks = {};
  for (const axis of TEAM_STYLE_AXES) {
    const target = clampTeamStyleLevel(preset[axis] + raw[axis]);
    const offset = target - preset[axis];
    if (offset !== 0) out[axis] = clamp(offset, -2, 2);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 5. Season engine: the same football as small, continuous trade-offs (zero on the preset)
// ─────────────────────────────────────────────────────────────────────────────────────────────

export interface TeamStyleMatchImpact {
  attDelta: number;
  midDelta: number;
  defDelta: number;
  xgBonus: number;
  oppXgPenalty: number;
  possessionBonus: number;
}

export const ZERO_STYLE_IMPACT: Readonly<TeamStyleMatchImpact> = {
  attDelta: 0,
  midDelta: 0,
  defDelta: 0,
  xgBonus: 0,
  oppXgPenalty: 0,
  possessionBonus: 0,
};

/**
 * One side's style shift read against its own squad and the opponent's style.
 * - passing: direct balls into quick forwards (and behind a high line) find their man; a short game
 *   needs passers, and without them it is pressed into mistakes.
 * - width: wide play pays with crossers and a header; narrow play pays with dribblers and passers.
 * - tempo: a quicker game is a more open one (both ways); high-IQ sides gain from it, others lose it.
 * - block: a high block wins it back higher but leaves the space behind (a slow back line pays for it,
 *   more so against a direct, quick opponent); a deep block is safe at the back and wins less.
 * - freedom: licence pays with gifted players (and costs those without), costs a little shape.
 * Late legs are not counted here: the human side's stamina model carries the tempo / block cost.
 */
export function evaluateTeamStyleMatchImpact(params: {
  shift: TeamStyleLevels;
  squad: SquadStyleRead;
  oppLevels: TeamStyleLevels;
  oppSquad: SquadStyleRead;
}): TeamStyleMatchImpact {
  const { shift, squad, oppLevels, oppSquad } = params;
  if (isZeroStyleShift(shift)) return { ...ZERO_STYLE_IMPACT };
  const n = normSquadRead;
  const dp = shift.passing;
  const dw = shift.width;
  const dt = shift.tempo;
  const db = shift.block;
  const df = shift.freedom;

  let att = 0;
  let mid = 0;
  let def = 0;
  let xg = 0;
  let oppXg = 0;
  let poss = 0;

  // passing
  poss -= 1.1 * dp;
  const direct = Math.max(0, dp);
  const shortP = Math.max(0, -dp);
  xg += 0.014 * direct * n(squad.frontPace) + 0.006 * direct * (oppLevels.block / 2);
  xg += 0.012 * shortP * n(squad.buildPas);
  oppXg += 0.012 * shortP * Math.min(0, n(squad.buildPas)) * (1 + Math.max(0, oppLevels.block) / 2);

  // width
  const wider = Math.max(0, dw);
  const narrower = Math.max(0, -dw);
  xg += 0.012 * wider * (n(squad.wideCro) * 0.6 + n(squad.boxAer) * 0.4);
  xg += 0.01 * narrower * (n(squad.creatorDri) * 0.5 + n(squad.buildPas) * 0.5);
  oppXg -= 0.004 * wider;

  // tempo
  poss -= 0.6 * dt;
  xg += 0.02 * dt + 0.01 * dt * n(squad.iq);
  oppXg -= 0.018 * dt;

  // block
  poss += 0.5 * db;
  mid += 0.22 * db * (0.5 + n(squad.pressEngine) * 0.5);
  xg += 0.012 * db;
  def -= 0.28 * db * (0.4 - n(squad.backPace) * 0.6);
  oppXg -= 0.012 * Math.max(0, db) * Math.max(0, n(oppSquad.frontPace) + oppLevels.passing * 0.25);

  // freedom
  xg += 0.01 * df * (n(squad.creatorDri) * 0.5 + n(squad.iq) * 0.3 + n(squad.buildPas) * 0.2);
  att += 0.14 * df * (n(squad.creatorDri) * 0.6 + n(squad.iq) * 0.4);
  def -= 0.08 * df;

  // v12.78 transition: counter-pressing wins it back before they can break (a press engine needed),
  // but a bypassed counter-press leaves the shape open; regrouping is safe and wins less up the pitch
  const dtr = shift.transition ?? 0;
  const cpress = Math.max(0, dtr);
  const regroup = Math.max(0, -dtr);
  mid += 0.16 * cpress * (0.5 + n(squad.pressEngine) * 0.5);
  xg += 0.008 * cpress;
  oppXg += 0.008 * cpress * (0.5 + n(squad.pressEngine) * 0.5);
  def -= 0.14 * cpress * (0.5 - n(squad.backPace) * 0.4);
  def += 0.14 * regroup;
  xg -= 0.008 * regroup;
  mid -= 0.1 * regroup;

  // finishing: shooting early trades chance quality for volume (good shooters gain, poor ones waste it)
  // and is caught less on the break; working it in needs creators and gives more turnovers in the last third
  const dfi = shift.finishing ?? 0;
  const early = Math.max(0, dfi);
  const workIn = Math.max(0, -dfi);
  xg += 0.012 * early * n(squad.frontSho ?? SQUAD_READ_CENTER) - 0.004 * early;
  oppXg += 0.005 * early;
  poss -= 0.6 * early;
  xg += 0.012 * workIn * (n(squad.creatorDri) * 0.5 + n(squad.iq) * 0.5);
  oppXg -= 0.006 * workIn;
  poss += 0.8 * workIn;

  // set pieces: a box contest pays with headers (centre-backs up leave less cover); short routines
  // need passers
  const dsp = shift.setPiece ?? 0;
  const boxBall = Math.max(0, dsp);
  const shortSp = Math.max(0, -dsp);
  xg += 0.012 * boxBall * n(squad.boxAer) + 0.003 * boxBall;
  oppXg -= 0.003 * boxBall;
  xg += 0.008 * shortSp * n(squad.buildPas);

  const r2 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    attDelta: r2(clamp(att, -1.2, 1.2)),
    midDelta: r2(clamp(mid, -1.2, 1.2)),
    defDelta: r2(clamp(def, -1.2, 1.2)),
    xgBonus: r2(clamp(xg, -0.12, 0.12)),
    oppXgPenalty: r2(clamp(oppXg, -0.12, 0.12)),
    possessionBonus: r2(clamp(poss, -5, 5)),
  };
}

/** Season-engine effect of a live focus (the 2D match plays it out; quick sims read it like this). */
export function evaluateLiveFocusMatchImpact(focus: LiveFocusId | null | undefined): TeamStyleMatchImpact {
  switch (focus) {
    case 'hold':
      return { attDelta: -0.5, midDelta: 0.4, defDelta: 0.3, xgBonus: -0.06, oppXgPenalty: 0.04, possessionBonus: 3.5 };
    case 'flank_top':
    case 'flank_bottom':
      return { attDelta: 0.25, midDelta: 0, defDelta: -0.15, xgBonus: 0.02, oppXgPenalty: -0.01, possessionBonus: 0 };
    case 'behind':
      return { attDelta: 0.4, midDelta: -0.3, defDelta: -0.1, xgBonus: 0.04, oppXgPenalty: -0.02, possessionBonus: -2.5 };
    case 'press':
      return { attDelta: 0.2, midDelta: 0.5, defDelta: -0.45, xgBonus: 0.04, oppXgPenalty: -0.04, possessionBonus: 1.5 };
    default:
      return { ...ZERO_STYLE_IMPACT };
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 6. UI words: the colour a combination makes, its strengths and its risks (no grades, no score)
// ─────────────────────────────────────────────────────────────────────────────────────────────

export interface TeamStyleAxisMeta {
  id: TeamStyleAxisId;
  name: string;
  /** label of the -2 end */
  low: string;
  /** label of the +2 end */
  high: string;
  /** one label per level, low to high (five shape levels -2..+2, three detail levels -1..+1) */
  levels: readonly string[];
}

export const TEAM_STYLE_AXIS_META: Readonly<Record<TeamStyleAxisId, TeamStyleAxisMeta>> = {
  passing: {
    id: 'passing',
    name: '패스',
    low: '짧게',
    high: '길게',
    levels: ['짧은 연계', '짧게', '혼합', '전진 패스', '다이렉트'],
  },
  width: {
    id: 'width',
    name: '공격 폭',
    low: '좁게',
    high: '넓게',
    levels: ['중앙 밀집', '좁게', '보통', '넓게', '터치라인'],
  },
  tempo: {
    id: 'tempo',
    name: '템포',
    low: '느리게',
    high: '빠르게',
    levels: ['인내', '느리게', '보통', '빠르게', '쉼 없이'],
  },
  block: {
    id: 'block',
    name: '라인·압박',
    low: '내려서기',
    high: '올라서기',
    levels: ['로우 블록', '내려서기', '미드 블록', '올라서기', '하이 프레스'],
  },
  freedom: {
    id: 'freedom',
    name: '자유도',
    low: '규율',
    high: '자유',
    levels: ['철저한 규율', '규율', '보통', '자유', '즉흥'],
  },
  transition: {
    id: 'transition',
    name: '볼 잃은 뒤',
    low: '재정비',
    high: '역압박',
    levels: ['재정비', '균형', '역압박'],
  },
  finishing: {
    id: 'finishing',
    name: '마무리',
    low: '만들어 넣기',
    high: '과감한 슈팅',
    levels: ['만들어 넣기', '균형', '과감한 슈팅'],
  },
  setPiece: {
    id: 'setPiece',
    name: '코너킥',
    low: '숏 코너',
    high: '박스 경합',
    levels: ['숏 코너', '혼합', '박스 경합'],
  },
};

export function teamStyleLevelLabel(axis: TeamStyleAxisId, level: number): string {
  return TEAM_STYLE_AXIS_META[axis].levels[clampTeamStyleLevel(level, axis) - teamStyleAxisRange(axis).min] ?? '';
}

/** Short colour name from the three most defining axes (e.g. "좁고 느린 짧은 연계"). */
export function describeTeamStyleColour(levels: TeamStyleLevels): string {
  const parts: string[] = [];
  // another describing word follows ("좁고 빠른 …"), or the name itself does ("좁은 전진 패스")
  const joins = levels.tempo !== 0 || levels.passing <= -1;
  if (levels.width !== 0) {
    const word = levels.width < 0 ? (joins ? '좁고' : '좁은') : joins ? '넓고' : '넓은';
    parts.push(Math.abs(levels.width) >= 2 ? word : `조금 ${word}`);
  }
  if (levels.tempo <= -1) parts.push('느린');
  else if (levels.tempo >= 1) parts.push('빠른');
  const core =
    levels.passing <= -1
      ? '짧은 연계'
      : levels.passing >= 2
        ? '다이렉트 축구'
        : levels.passing >= 1
          ? '전진 패스'
          : '혼합 전개';
  const tail =
    levels.block >= 2 ? ' · 하이 프레스' : levels.block <= -2 ? ' · 로우 블록' : '';
  const free = levels.freedom >= 2 ? ' · 즉흥' : levels.freedom <= -2 ? ' · 규율' : '';
  return `${parts.join(' ')}${parts.length ? ' ' : ''}${core}${tail}${free}`.trim();
}

export interface TeamStyleTraits {
  strengths: string[];
  risks: string[];
}

/** What a combination is good at and what it gives away (plain football, by level). */
export function describeTeamStyleTraits(levels: TeamStyleLevels): TeamStyleTraits {
  const strengths: string[] = [];
  const risks: string[] = [];
  if (levels.passing <= -1) {
    strengths.push('짧은 패스로 점유 유지');
    risks.push('압박 속 실수가 곧 위기');
  } else if (levels.passing >= 1) {
    strengths.push('한두 번에 수비 뒤 공략');
    risks.push('긴 패스는 자주 끊김');
  }
  if (levels.width >= 1) {
    strengths.push('측면 크로스 기회 증가');
    risks.push('중앙이 얇아 역습 통로');
  } else if (levels.width <= -1) {
    strengths.push('중앙 숫자 우위 연계');
    risks.push('측면 공간 활용이 적음');
  }
  if (levels.tempo >= 1) {
    strengths.push('수비 정비 전 침투');
    risks.push('체력 소모 · 열린 경기');
  } else if (levels.tempo <= -1) {
    strengths.push('빈틈이 날 때까지 순환');
    risks.push('밀집 수비엔 슈팅 감소');
  }
  if (levels.block >= 1) {
    strengths.push('높은 위치에서 탈취');
    risks.push('라인 뒤 공간 노출');
  } else if (levels.block <= -1) {
    strengths.push('뒷공간 차단 · 역습');
    risks.push('점유 · 슈팅을 더 내줌');
  }
  if (levels.freedom >= 1) {
    strengths.push('1대1 · 즉흥 플레이 증가');
    risks.push('대형 이탈 · 기량 의존');
  } else if (levels.freedom <= -1) {
    strengths.push('대형이 단단함');
    risks.push('막히면 돌파구가 적음');
  }
  if (strengths.length === 0) {
    strengths.push('치우침 없는 균형');
    risks.push('뚜렷한 무기 없음');
  }
  // v12.78 detail orders (after the shape axes: they only fill a free slot)
  if ((levels.transition ?? 0) >= 1) {
    strengths.push('잃은 공을 곧바로 되찾음');
    risks.push('역압박이 뚫리면 공간 노출');
  } else if ((levels.transition ?? 0) <= -1) {
    strengths.push('잃자마자 수비 대형 복귀');
    risks.push('높은 위치 탈취가 적음');
  }
  if ((levels.finishing ?? 0) >= 1) {
    strengths.push('중거리 슈팅 시도 증가');
    risks.push('낮은 확률의 슈팅도 늘어남');
  } else if ((levels.finishing ?? 0) <= -1) {
    strengths.push('박스 안 좋은 기회 위주');
    risks.push('마지막 패스에서 자주 끊김');
  }
  return { strengths: strengths.slice(0, 3), risks: risks.slice(0, 3) };
}

export interface TeamStyleSquadStrain {
  axis: TeamStyleAxisId;
  text: string;
  /** 0..1 how far past a sensible combination it is (only > 0 entries are returned) */
  severity: number;
}

/**
 * Only the genuinely unreasonable combinations for this squad (a slow back line under a full high
 * line, a press the legs cannot carry, a short / free game without the feet for it). Continuous
 * severity; the UI shows at most one line, and only above `STYLE_STRAIN_SHOW`.
 */
export const STYLE_STRAIN_SHOW = 0.35;

export function evaluateTeamStyleSquadStrain(
  levels: TeamStyleLevels,
  starters: readonly (Player | null | undefined)[],
): TeamStyleSquadStrain[] {
  if (!starters.some(Boolean)) return [];
  const r = readSquadForStyle(starters);
  const out: TeamStyleSquadStrain[] = [];
  const highLine = clamp((levels.block - 0.5) / 1.5, 0, 1);
  const slowBack = clamp((74 - r.backPace) / 10, 0, 1);
  if (highLine * slowBack > 0) {
    out.push({
      axis: 'block',
      severity: highLine * slowBack,
      text: '수비진 속도에 비해 라인이 높음 · 뒷공간 주의',
    });
  }
  const intensity = clamp((levels.block + levels.tempo - 1.5) / 2.5, 0, 1);
  const tiredLegs = clamp((80 - r.stamina) / 10, 0, 1);
  if (intensity * tiredLegs > 0) {
    out.push({
      axis: 'tempo',
      severity: intensity * tiredLegs,
      text: '스쿼드 체력에 비해 압박·템포가 높음 · 후반 방전 주의',
    });
  }
  const shortFree = clamp((-levels.passing + Math.max(0, levels.freedom) - 1.5) / 2, 0, 1);
  const clumsy = clamp((76 - (r.buildPas * 0.6 + r.iq * 0.4)) / 10, 0, 1);
  if (shortFree * clumsy > 0) {
    out.push({
      axis: 'passing',
      severity: shortFree * clumsy,
      text: '패스·판단력에 비해 빌드업이 까다로움 · 턴오버 주의',
    });
  }
  const wideNoCross = clamp((levels.width - 1) / 1, 0, 1) * clamp((70 - r.wideCro) / 10, 0, 1);
  if (wideNoCross > 0) {
    out.push({
      axis: 'width',
      severity: wideNoCross,
      text: '측면 크로스 자원이 부족함',
    });
  }
  return out.sort((a, b) => b.severity - a.severity);
}
