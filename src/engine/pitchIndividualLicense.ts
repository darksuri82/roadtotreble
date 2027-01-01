/**
 * v12.76 the individual licence: how far one player is let off the team's script to take his man on.
 *
 * One continuous curve, no gates and no attribute buffs - it only weighs how often he chooses to go
 * himself; whether he gets past is still his dribbling against the marker. It reads
 *  - his own game: dribbling plus the style, the role and the focal job he was given (the take-on tendency),
 *  - where he plays: a winger has the touchline to go at his man, a centre-back has the goal behind him,
 *  - what his side plays: a possession side goes round a man with the pass, a counter side runs at him,
 *    a wing-play side lets its wide men go 1v1,
 *  - how much freedom the manager gives (the absolute freedom level): the default keeps it the team's
 *    game, the step to the top of the scale lets the improvisers loose.
 * Even the best dribbler stays inside the plan at the default freedom (a soft cap, no runaway ace).
 */
import type { PlayerAttributes, PlaystyleId, SubPosition } from '../types/player';
import type { FocalPointMode, PlayerRoleId, TeamStyleLevels } from '../types/tactics';
import type { TacticId } from '../types/league';
import { TACTIC_STYLE_PRESETS } from './teamStyleEngine';
import { LIVE_CONFIDENCE_TAKE_ON_LEAN } from './pitchLiveConfidence';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/** The profile fields the licence reads (a structural subset of `PlayerAgentProfile`). */
export interface LicenseProfile {
  attrs: Pick<PlayerAttributes, 'dri'>;
  playstyles: readonly PlaystyleId[];
  subPosition: SubPosition;
  assignedRole?: PlayerRoleId | null;
  focalMode?: FocalPointMode | null;
  isFocalPoint: boolean;
  dribbleBias: number;
  /** v12.79 his live confidence (-1..1) */
  liveConfidence?: number;
}

/** The doctrine fields the licence reads. */
export interface LicenseDoctrine {
  tactic: TacticId;
  styleShift?: TeamStyleLevels;
}

/** How readily this player takes his marker on 1v1 (dribbling, style, role, focal job; 0..2.2). */
export function resolveCarrierTakeOnTendency(p: LicenseProfile): number {
  let t = Math.max(0, (p.attrs.dri - 68) / 27) * 0.75 + p.dribbleBias * 0.4;
  if (
    p.assignedRole === 'inside_forward' ||
    p.assignedRole === 'touchline_winger' ||
    p.assignedRole === 'free_roam_10'
  ) {
    t += 0.4;
  }
  if (p.playstyles.includes('inverted_winger') || p.playstyles.includes('classic_winger')) t += 0.3;
  if (p.isFocalPoint && p.focalMode === 'iso_crack') t += 0.45;
  if (p.assignedRole === 'regista' || p.assignedRole === 'ball_winner_anchor') t -= 0.45;
  if (p.assignedRole === 'target_man' || p.subPosition === 'CB') t -= 0.35;
  // v12.79 confidence: a player on a high goes at his man a little more readily
  t += (p.liveConfidence ?? 0) * LIVE_CONFIDENCE_TAKE_ON_LEAN;
  return clamp(t, 0, 2.2);
}

/** 0..1 how much his own game is going at people (a smooth read of the take-on tendency). */
export function resolveTakeOnStyleFit(p: LicenseProfile): number {
  return sigmoid((resolveCarrierTakeOnTendency(p) - 0.85) / 0.3);
}

/** 0..1 the room his position gives for taking a man on (the touchline ahead vs the goal behind). */
export function resolvePositionImproviseRoom(sub: SubPosition): number {
  switch (sub) {
    case 'LW':
    case 'RW':
      return 1;
    case 'CAM':
      return 0.9;
    case 'LM':
    case 'RM':
      return 0.88;
    case 'ST':
      return 0.82;
    case 'CM':
      return 0.62;
    case 'LWB':
    case 'RWB':
      return 0.58;
    case 'LB':
    case 'RB':
      return 0.48;
    case 'CDM':
      return 0.4;
    case 'CB':
      return 0.22;
    default:
      return 0;
  }
}

function isWideSub(sub: SubPosition): boolean {
  return sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM' || sub === 'LWB' || sub === 'RWB' || sub === 'LB' || sub === 'RB';
}

/** How much his side's game asks a man to go himself (possession goes round him with the pass). */
export function resolveTacticImproviseFit(tactic: TacticId, sub: SubPosition): number {
  const wide = isWideSub(sub);
  switch (tactic) {
    case 'possession':
      return wide ? 0.9 : 0.84;
    case 'gegenpressing':
      return 0.95;
    case 'counter':
      return 1.05;
    case 'wingplay':
      return wide ? 1.08 : 0.88;
    default:
      return 1;
  }
}

/** The absolute freedom level the side plays at (-2 disciplined .. +2 free): preset + the manager's shift. */
export function resolveAbsoluteFreedomLevel(doctrine: LicenseDoctrine): number {
  const preset = TACTIC_STYLE_PRESETS[doctrine.tactic] ?? TACTIC_STYLE_PRESETS.balanced;
  return clamp(preset.freedom + (doctrine.styleShift?.freedom ?? 0), -2, 2);
}

/**
 * How much the freedom level lets the side's men off the plan (1 at level 0): a gentle slope through the
 * disciplined half (-2 ~0.64, -1 ~0.80) and +1 (~1.41), a sharp rise on the last step (+2 ~2.67).
 */
export function resolveFreedomImproviseGain(level: number): number {
  const surge = (l: number) => 1.35 * sigmoid((l - 1.55) / 0.28);
  return Math.exp(0.22 * level) + surge(level) - surge(0);
}

/** The least weight a licence can give a choice (never an exact veto: a team player can still go). */
export const INDIVIDUAL_LICENSE_CHOICE_FLOOR = 0.02;

/** Soft ceiling of the licence: the best dribbler at full freedom tops out here, never a runaway. */
export const INDIVIDUAL_LICENSE_SOFT_CAP = 1.75;

/**
 * 0..~1.3 the licence that weighs how often he takes his man on (multiplies the will / the choice weight).
 * Default freedom: an elite winger ~0.82, a playmaking 10 ~0.7, an elite box-to-box ~0.3, a plain
 * central midfielder ~0.18, a centre-back ~0.05; the top freedom level lifts these ~1.7-2.6x, softly capped
 * (the elite winger ~1.43).
 */
export function resolveIndividualLicense(p: LicenseProfile, doctrine: LicenseDoctrine): number {
  const fit = resolveTakeOnStyleFit(p);
  const room = resolvePositionImproviseRoom(p.subPosition);
  const team = resolveTacticImproviseFit(doctrine.tactic, p.subPosition);
  const raw =
    room * (0.18 + 0.82 * fit) * team * resolveFreedomImproviseGain(resolveAbsoluteFreedomLevel(doctrine));
  const r = raw / INDIVIDUAL_LICENSE_SOFT_CAP;
  return raw / Math.sqrt(1 + r * r);
}

/** v15.5 the most a lone marker in the last 45 m pulls a top dribbler into taking him on (choice odds x3.3). */
export const LONE_MARKER_PULL_MAX = 1.2;
/** v15.5 that pull: nothing for a man who is no dribbler, with cover behind the marker or in his own half. */
export function resolveLoneMarkerPull(p: { dri: number; license: number; depth: number; cover: boolean }): number {
  if (p.cover) return 0;
  const skill = clamp((p.dri - 77) / 12, 0, 1);
  const upfield = clamp((p.depth - 0.52) / 0.14, 0, 1);
  return LONE_MARKER_PULL_MAX * skill * upfield * clamp(p.license, 0, 1);
}

/**
 * 0..1 the share of his take-ons he dresses up with a trick (the rest are an honest cut past the man):
 * the flair of his own game, a little more at a free side.
 */
export function resolveTrickFlairShare(p: LicenseProfile, doctrine: LicenseDoctrine): number {
  const fit = resolveTakeOnStyleFit(p);
  const gain = Math.sqrt(resolveFreedomImproviseGain(resolveAbsoluteFreedomLevel(doctrine)));
  return clamp((0.3 + 0.7 * fit) * gain, 0, 1.25);
}
