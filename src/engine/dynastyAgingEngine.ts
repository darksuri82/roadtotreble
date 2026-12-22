import type {
  AiOffseasonTransferLog,
  DynastySeasonNumber,
  FormerUserPlayerRecord,
  OffseasonAgingReport,
  PlayerOffseasonChange,
  RivalBetrayalTransferEvent,
} from '../types/dynasty';
import type {
  AwakeningPremonitionRecord,
  OtherLeagueSeasonState,
  SeasonStoryCrisisLog,
} from '../types/game';
import type {
  Club,
  LeagueId,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { Player, PlayerAttributes, Position } from '../types/player';
import { appendFormerClubOnTransfer } from '../data/formerClubs';
import { getPlayerAttributes } from './attributeEngine';
import { stripAwakeningForOtherClub } from './awakeningEngine';
import { appendPlayerGrowthLog, buildPlayerGrowthDiffEntry } from './growthLogEngine';
import { ACTIVE_PLAYERS, pickReplacementForAiClub } from './dataLoader';
import { reoptimizeAiClubRoster } from './lineupOptimizer';
import { computePlayerMarketValueM } from './transferEngine';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * v12.72 the age to show on screen: the player's recorded age, or null when the data has none (the
 * story-era squads carry no birth dates). Never show the 25 / 27 stand-in that `getPlayerAge` uses for
 * its curves.
 */
export function formatKnownPlayerAge(player: Pick<Player, 'age'>): string | null {
  if (typeof player.age !== 'number' || !Number.isFinite(player.age)) return null;
  return `${clamp(Math.round(player.age), 16, 45)}세`;
}

export function getPlayerAge(player: Pick<Player, 'age' | 'ovr' | 'position'>): number {
  if (typeof player.age === 'number' && Number.isFinite(player.age)) {
    return clamp(Math.round(player.age), 16, 45);
  }
  return player.position === 'GK' ? 27 : 25;
}

/**
 * Returns the permanent Awakening OVR bonus carried by a player (0 if unawakened).
 * v12.15.1: Awakening is a true limit-break (한계 돌파) and is EXCLUDED from consuming
 * the player's natural `potentialCap` headroom.
 */
export function getPlayerAwakeningOvrBonus(
  player: Pick<Player, 'awakening'> | null | undefined,
): number {
  const gain = player?.awakening?.ovrGain;
  return typeof gain === 'number' && Number.isFinite(gain) && gain > 0
    ? Math.round(gain)
    : 0;
}

/**
 * Natural potential ceiling BEFORE permanent Awakening breakthrough bonus.
 */
export function getPlayerBasePotentialCap(
  player: Pick<Player, 'age' | 'ovr' | 'potentialCap' | 'awakening'>,
): number {
  const awkBonus = getPlayerAwakeningOvrBonus(player);
  const nonAwakeningOvr = Math.max(50, player.ovr - awkBonus);
  if (typeof player.potentialCap === 'number' && Number.isFinite(player.potentialCap)) {
    return clamp(Math.round(player.potentialCap), nonAwakeningOvr, 95);
  }
  const age = typeof player.age === 'number' ? player.age : 25;
  if (age <= 19) return Math.min(92, nonAwakeningOvr + 9);
  if (age <= 21) return Math.min(91, nonAwakeningOvr + 7);
  if (age <= 23) return Math.min(90, nonAwakeningOvr + 4);
  if (age <= 26) return Math.min(91, nonAwakeningOvr + 2);
  return nonAwakeningOvr;
}

/**
 * Effective OVR ceiling for natural/match/offseason growth.
 * v12.15.1: Permanent Awakening (`awakening.ovrGain`) is excluded from `potentialCap`
 * consumption — an awakened player retains their full natural growth headroom PLUS
 * their awakening bonus (up to absolute OVR ceiling 99).
 */
export function getPlayerPotentialCap(
  player: Pick<Player, 'age' | 'ovr' | 'potentialCap' | 'awakening'>,
): number {
  const awkBonus = getPlayerAwakeningOvrBonus(player);
  const baseCap = getPlayerBasePotentialCap(player);
  return clamp(baseCap + awkBonus, player.ovr, awkBonus > 0 ? 99 : 95);
}

/**
 * Returns true if a veteran player is locked from transfer because they are scheduled to retire.
 */
export function isPlayerRetiringLocked(
  player: Pick<Player, 'age' | 'position' | 'isLegend' | 'isRetiringThisSeason'>,
): boolean {
  if (player.isLegend) return false;
  if (player.isRetiringThisSeason) return true;
  const age = typeof player.age === 'number' ? player.age : 25;
  const effAge = player.position === 'GK' ? age - 2 : age;
  return effAge >= 37;
}

type SeasonPerformanceTier = 'elite' | 'strong' | 'average' | 'poor' | 'benched';

function classifySeasonPerformance(
  stats: PlayerSeasonStats | undefined,
  position: Position,
): { tier: SeasonPerformanceTier; avgRating: number; appearances: number } {
  if (!stats || stats.appearances < 5) {
    return {
      tier: 'benched',
      avgRating: stats?.avgRating ?? 0,
      appearances: stats?.appearances ?? 0,
    };
  }
  const app = stats.appearances;
  const rating = stats.avgRating || 6.8;
  const ga = stats.goals + stats.assists;
  const cs = stats.cleanSheets;

  const isElite =
    (app >= 14 && rating >= 7.45) ||
    (position === 'FW' && ga >= 22) ||
    (position === 'MF' && ga >= 18 && rating >= 7.2) ||
    ((position === 'GK' || position === 'DF') && cs >= 15 && rating >= 7.2);

  if (isElite) {
    return { tier: 'elite', avgRating: rating, appearances: app };
  }
  if (app >= 10 && rating >= 7.12) {
    return { tier: 'strong', avgRating: rating, appearances: app };
  }
  if (rating < 6.55) {
    return { tier: 'poor', avgRating: rating, appearances: app };
  }
  return { tier: 'average', avgRating: rating, appearances: app };
}

/**
 * v12.91 What a homegrown youth's season really looked like: starts and substitute games are told apart,
 * so 29 games off the bench never read as a first-team starter. Text only; the growth itself is unchanged.
 */
export function homegrownGrowthReason(apps: number, starts: number, ovrDelta: number): string {
  const role =
    starts >= 12 && starts * 2 >= apps
      ? '1군 주전으로 뛰며'
      : starts > 0 && starts * 3 >= apps && apps >= 6
        ? '선발과 교체를 오가며'
        : apps >= 6
          ? '교체로 꾸준히 뛰며'
          : apps > 0
            ? '1군 훈련을 함께하고 몇 경기 뛰며'
            : '1군 훈련을 함께하며';
  if (ovrDelta <= 0) return '성골 유스 · 이미 잠재력까지 다 자람';
  return `성골 유스 · ${role} ${ovrDelta >= 5 ? '크게 ' : ''}성장 (+${ovrDelta} OVR)`;
}

function isLongLivedProfile(player: Player): boolean {
  if (player.position === 'GK') return true;
  if (
    player.mainPositions.includes('CB') ||
    player.mainPositions.includes('CDM')
  ) {
    return true;
  }
  if (
    player.playstyles.includes('deep_playmaker') ||
    player.playstyles.includes('poacher') ||
    player.playstyles.includes('complete_forward') ||
    player.playstyles.includes('playmaker_10')
  ) {
    return true;
  }
  return false;
}

/**
 * v12.40.0: 노화·성장 시 IQ(판단·침착) 변화 — 31세 이상은 피지컬이 떨어져도 유지/소폭 상승(경험),
 * 24세 이하는 OVR 성장의 0.8배 + 성숙 +1, 그 사이는 OVR 변화의 0.5배(하락은 0.3배만).
 */
export function resolveAgingIqDelta(newAge: number, ovrDelta: number): number {
  if (newAge >= 31) return newAge <= 34 ? 1 : 0;
  if (newAge <= 24) return Math.max(0, Math.round(ovrDelta * 0.8)) + 1;
  return ovrDelta >= 0 ? Math.round(ovrDelta * 0.5) : Math.round(ovrDelta * 0.3);
}

/**
 * v12.53.0: the season's body delta (`phyDelta`) splits into speed (PAC) and physical (PHY).
 * Growth: a teenager fills out physically a step faster. Decline: pace goes first, strength holds into the
 * early thirties and fades more slowly after.
 */
export function splitAgingBodyDelta(newAge: number, bodyDelta: number): { pacDelta: number; phyDelta: number } {
  if (bodyDelta >= 0) {
    return { pacDelta: bodyDelta, phyDelta: bodyDelta + (newAge <= 21 && bodyDelta > 0 ? 1 : 0) };
  }
  const holdFactor = newAge <= 31 ? 0.4 : newAge <= 34 ? 0.6 : 0.8;
  return { pacDelta: bodyDelta, phyDelta: Math.trunc(bodyDelta * holdFactor) };
}

/**
 * Pure helper that applies OVR, stamina, and physical/sub-attribute deltas to a cloned Player instance.
 */
export function applyOffseasonDeltaToPlayer(params: {
  player: Player;
  newAge: number;
  ovrDelta: number;
  staminaDelta: number;
  phyDelta: number;
  markRetiringNextSeason?: boolean;
}): Player {
  const {
    player,
    newAge,
    ovrDelta,
    staminaDelta,
    phyDelta,
    markRetiringNextSeason = false,
  } = params;

  const awkBonus = getPlayerAwakeningOvrBonus(player);
  const maxOvrClamp = awkBonus > 0 ? 99 : 95;
  const maxLineClamp = awkBonus > 0 ? 99 : 97;
  const newOvr = clamp(Math.round(player.ovr + ovrDelta), 58, maxOvrClamp);
  const actualOvrDelta = newOvr - player.ovr;
  const newStamina = clamp(Math.round(player.stamina + staminaDelta), 55, 99);

  const baseAttrs = getPlayerAttributes(player);
  const scaleAttr = (val: number, weight: number) =>
    clamp(Math.round(val + actualOvrDelta * weight), 40, 99);
  const body = splitAgingBodyDelta(newAge, phyDelta);

  const nextAttrs: PlayerAttributes = {
    sho: scaleAttr(baseAttrs.sho, player.position === 'FW' ? 1.15 : player.position === 'MF' ? 0.9 : 0.6),
    pas: scaleAttr(baseAttrs.pas, player.position === 'MF' ? 1.15 : 0.85),
    cro: scaleAttr(baseAttrs.cro, 0.85),
    dri: scaleAttr(baseAttrs.dri, player.position === 'FW' || player.position === 'MF' ? 1.05 : 0.7),
    aer: scaleAttr(baseAttrs.aer, player.position === 'DF' || player.position === 'FW' ? 0.9 : 0.6),
    def: scaleAttr(baseAttrs.def, player.position === 'DF' ? 1.15 : player.position === 'MF' ? 0.9 : 0.5),
    pac: clamp(Math.round(baseAttrs.pac + body.pacDelta), 40, 99),
    phy: clamp(Math.round(baseAttrs.phy + body.phyDelta), 40, 99),
    iq: clamp(baseAttrs.iq + resolveAgingIqDelta(newAge, actualOvrDelta), 40, awkBonus > 0 || player.isLegend ? 99 : 97),
    ...(baseAttrs.gk
      ? {
          gk: {
            div: scaleAttr(baseAttrs.gk.div, 1.05),
            han: scaleAttr(baseAttrs.gk.han, 1.0),
            ref: scaleAttr(baseAttrs.gk.ref, 1.05),
            kic: scaleAttr(baseAttrs.gk.kic, 0.85),
            pos: scaleAttr(baseAttrs.gk.pos, 1.0),
          },
        }
      : {}),
  };

  const attDelta =
    player.position === 'FW'
      ? actualOvrDelta
      : player.position === 'MF'
        ? Math.round(actualOvrDelta * 0.85)
        : Math.round(actualOvrDelta * 0.5);
  const midDelta =
    player.position === 'MF'
      ? actualOvrDelta
      : Math.round(actualOvrDelta * 0.75);
  const defDelta =
    player.position === 'DF' || player.position === 'GK'
      ? actualOvrDelta
      : player.position === 'MF'
        ? Math.round(actualOvrDelta * 0.8)
        : Math.round(actualOvrDelta * 0.45);

  return {
    ...player,
    age: newAge,
    ovr: newOvr,
    att: clamp(player.att + attDelta, 30, maxLineClamp),
    mid: clamp(player.mid + midDelta, 35, maxLineClamp),
    def: clamp(player.def + defDelta, 30, maxLineClamp),
    stamina: newStamina,
    attrs: nextAttrs,
    isRetiringThisSeason: markRetiringNextSeason ? true : undefined,
  };
}

/** v12.80.0: the guaranteed ⚡꿈틀 step-up (+2~+3) ends at 29 (new age); from 30 it becomes a roll */
export const PREMONITION_STEP_UP_VETERAN_NEW_AGE = 30;

/**
 * v12.81.0 — a veteran's ⚡꿈틀 is a chance, not a guarantee: by new age the odds of +2 / +1 / holding his OVR.
 * What is left over (30~31 none · 32~34 25% · 35+ 45%) is the normal age curve, which still reads last season's form.
 */
export const PREMONITION_VETERAN_STEP_UP_ODDS: ReadonlyArray<{
  maxNewAge: number;
  plusTwo: number;
  plusOne: number;
  hold: number;
}> = [
  { maxNewAge: 31, plusTwo: 0.15, plusOne: 0.6, hold: 0.25 },
  { maxNewAge: 34, plusTwo: 0, plusOne: 0.3, hold: 0.45 },
  { maxNewAge: 99, plusTwo: 0, plusOne: 0.12, hold: 0.43 },
];
/** v12.81.0: a veteran who reached ⚡꿈틀 retires half as often (stacks with the form modifier) */
export const PREMONITION_RETIRE_RELIEF = 0.5;

export function rollPremonitionVeteranStepUp(newAge: number, rng: () => number): 2 | 1 | 0 | null {
  const odds =
    PREMONITION_VETERAN_STEP_UP_ODDS.find((o) => newAge <= o.maxNewAge) ??
    PREMONITION_VETERAN_STEP_UP_ODDS[PREMONITION_VETERAN_STEP_UP_ODDS.length - 1];
  const r = rng();
  if (r < odds.plusTwo) return 2;
  if (r < odds.plusTwo + odds.plusOne) return 1;
  if (r < odds.plusTwo + odds.plusOne + odds.hold) return 0;
  return null;
}

/**
 * Evaluates a single active player's offseason aging, performance-driven growth/defense,
 * guaranteed premonition step-up, and retirement check.
 * Era Classics (`isLegend === true`) never age or retire (handled via contract renewal).
 */
export function evaluatePlayerOffseasonEvolution(params: {
  player: Player;
  clubId: string;
  clubName: string;
  seasonStats?: PlayerSeasonStats;
  hadPremonitionUnawakened?: boolean;
  /** Phase 2: True when player was actively trained in Focused Development during the season */
  wasFocusedInTraining?: boolean;
  hadSevereInjury?: boolean;
  /** Upper bound on a single offseason's OVR growth (other clubs: natural growth only) */
  maxGrowthDelta?: number;
  rng?: () => number;
}): {
  updatedPlayer: Player | null; // null if retired
  change: PlayerOffseasonChange;
} {
  const {
    player,
    clubId,
    clubName,
    seasonStats,
    hadPremonitionUnawakened = false,
    wasFocusedInTraining = false,
    hadSevereInjury = false,
    maxGrowthDelta,
    rng = Math.random,
  } = params;

  const oldAge = getPlayerAge(player);
  const oldOvr = player.ovr;
  const oldStamina = player.stamina;

  if (player.isLegend) {
    return {
      updatedPlayer: { ...player },
      change: {
        playerId: player.id,
        playerName: player.name,
        clubId,
        clubName,
        position: player.position,
        oldAge,
        newAge: oldAge,
        oldOvr,
        newOvr: oldOvr,
        ovrDelta: 0,
        oldStamina,
        newStamina: oldStamina,
        retired: false,
        reason: '시대별 클래식 · 나이 들지 않음',
      },
    };
  }

  const newAge = oldAge + 1;
  const potCap = getPlayerPotentialCap(player);
  const headroom = Math.max(0, potCap - oldOvr);
  const perf = classifySeasonPerformance(seasonStats, player.position);
  const longLived = isLongLivedProfile(player);
  const isWorldclass = oldOvr >= 87;

  // 0) Phase 2: Homegrown Youth 1st-Team 3-Season Rapid Growth Curve (S1->S2, S2->S3)
  //    - Starter / active performer + Training Ground: +5..+8 OVR
  //    - Rotation / substitute appearances: +3..+5 OVR
  //    - 1st-team bench reserve: +2..+3 OVR
  if (
    clubId === 'user-club' &&
    (player.isHomegrownYouth || player.isYouthAcademy) &&
    newAge <= 23
  ) {
    const apps = seasonStats?.appearances ?? 0;
    const starts = seasonStats?.starts ?? 0;
    const avgRating = seasonStats?.avgRating ?? 0;
    const trained = wasFocusedInTraining || hadPremonitionUnawakened;
    const isStarterAndTrained =
      ((starts >= 12 || apps >= 16 || (apps >= 10 && avgRating >= 7.05)) &&
        trained) ||
      (apps >= 20 && avgRating >= 7.2);
    const isRotation =
      !isStarterAndTrained &&
      (apps >= 6 || (trained && apps >= 3));

    const inSeasonGain = player.youthInSeasonOvrGain ?? 0;
    let rawGain: number;
    if (isStarterAndTrained) {
      if (inSeasonGain >= 3) {
        // Already grew +3..+5 in-season via real match exp -> strong +4..+6 offseason leap
        rawGain = hadPremonitionUnawakened
          ? 5 + Math.floor(rng() * 2) // +5..+6
          : 4 + Math.floor(rng() * 3); // +4..+6
      } else {
        rawGain = hadPremonitionUnawakened
          ? 6 + Math.floor(rng() * 3) // +6..+8
          : 5 + Math.floor(rng() * 4); // +5..+8
      }
    } else if (isRotation) {
      rawGain = 3 + Math.floor(rng() * 3); // +3..+5
    } else {
      rawGain = 2 + Math.floor(rng() * 2); // +2..+3
    }

    // v12.15.1: Respect true potentialCap (up to 95 Yamal tier) AND exclude Awakening gain (limit-break up to 99)
    const ceiling = potCap;
    const cappedDelta = Math.max(
      Math.min(2, Math.max(0, ceiling - oldOvr)),
      Math.min(rawGain, Math.max(0, ceiling - oldOvr)),
    );
    const updatedBase = applyOffseasonDeltaToPlayer({
      player,
      newAge,
      ovrDelta: cappedDelta,
      staminaDelta: isStarterAndTrained ? 3 : 2,
      phyDelta: Math.max(2, cappedDelta),
    });
    const updated: Player = {
      ...updatedBase,
      youthInSeasonOvrGain: 0,
    };
    const actualDelta = updated.ovr - oldOvr;
    return {
      updatedPlayer: updated,
      change: {
        playerId: player.id,
        playerName: player.name,
        clubId,
        clubName,
        position: player.position,
        oldAge,
        newAge,
        oldOvr,
        newOvr: updated.ovr,
        ovrDelta: actualDelta,
        oldStamina,
        newStamina: updated.stamina,
        retired: false,
        fromPremonition: hadPremonitionUnawakened || undefined,
        reason: homegrownGrowthReason(apps, starts, actualDelta),
      },
    };
  }

  // 1) Guaranteed Premonition Step-Up (+2..+3) for focused players who reached ⚡꿈틀 but did not awaken
  //    (new age 29 or younger; a veteran's ⚡꿈틀 rolls after the retirement check, below)
  const premonitionVeteran =
    hadPremonitionUnawakened &&
    !player.awakening &&
    newAge >= PREMONITION_STEP_UP_VETERAN_NEW_AGE;
  if (
    hadPremonitionUnawakened &&
    !player.awakening &&
    newAge < PREMONITION_STEP_UP_VETERAN_NEW_AGE
  ) {
    const stepUp =
      oldOvr <= 79
        ? rng() < 0.65
          ? 3
          : 2
        : oldOvr <= 84
          ? rng() < 0.45
            ? 3
            : 2
          : 2;
    const cappedDelta = Math.min(stepUp, Math.max(2, 93 - oldOvr));
    const updated = applyOffseasonDeltaToPlayer({
      player,
      newAge,
      ovrDelta: cappedDelta,
      staminaDelta: newAge <= 26 ? 2 : 0,
      phyDelta: Math.max(1, cappedDelta),
    });
    return {
      updatedPlayer: updated,
      change: {
        playerId: player.id,
        playerName: player.name,
        clubId,
        clubName,
        position: player.position,
        oldAge,
        newAge,
        oldOvr,
        newOvr: updated.ovr,
        ovrDelta: updated.ovr - oldOvr,
        oldStamina,
        newStamina: updated.stamina,
        retired: false,
        fromPremonition: true,
        reason: `지난 시즌 ⚡꿈틀 훈련 효과 (+${updated.ovr - oldOvr})`,
      },
    };
  }

  // 2) Retirement roll (strongly modified by prior-season performance!)
  const effAge = player.position === 'GK' ? newAge - 2 : newAge;
  let retireProb = 0;
  if (effAge === 35) retireProb = 0.12;
  else if (effAge === 36) retireProb = 0.30;
  else if (effAge === 37) retireProb = 0.55;
  else if (effAge === 38) retireProb = 0.78;
  else if (effAge >= 39) retireProb = 0.92;

  if (retireProb > 0) {
    if (perf.tier === 'elite') retireProb *= 0.4; // Great form keeps veterans playing!
    else if (perf.tier === 'strong') retireProb *= 0.65;
    else if (perf.tier === 'poor' || perf.tier === 'benched') retireProb = Math.min(0.97, retireProb + 0.25);
    if (hadSevereInjury) retireProb = Math.min(0.98, retireProb + 0.20);
    if (premonitionVeteran) retireProb *= PREMONITION_RETIRE_RELIEF;
    if (player.isRetiringThisSeason) retireProb = 1.0;

    if (rng() < retireProb) {
      return {
        updatedPlayer: null,
        change: {
          playerId: player.id,
          playerName: player.name,
          clubId,
          clubName,
          position: player.position,
          oldAge,
          newAge,
          oldOvr,
          newOvr: oldOvr,
          ovrDelta: 0,
          oldStamina,
          newStamina: oldStamina,
          retired: true,
          reason:
            perf.tier === 'elite' || perf.tier === 'strong'
              ? '현역 은퇴 · 마지막 시즌까지 활약'
              : '현역 은퇴',
        },
      };
    }
  }

  // 2b) v12.81.0 Veteran ⚡꿈틀: a roll for +2 / +1 / holding his OVR; otherwise the normal age curve below
  if (premonitionVeteran) {
    const stepUp = rollPremonitionVeteranStepUp(newAge, rng);
    if (stepUp !== null) {
      const delta = stepUp > 0 ? Math.min(stepUp, Math.max(1, 93 - oldOvr)) : 0;
      const nextEffAgeP = player.position === 'GK' ? newAge - 2 : newAge;
      const updated = applyOffseasonDeltaToPlayer({
        player,
        newAge,
        ovrDelta: delta,
        staminaDelta: delta > 0 ? 0 : -1,
        phyDelta: delta > 0 ? 1 : 0,
        markRetiringNextSeason: nextEffAgeP >= 39,
      });
      return {
        updatedPlayer: updated,
        change: {
          playerId: player.id,
          playerName: player.name,
          clubId,
          clubName,
          position: player.position,
          oldAge,
          newAge,
          oldOvr,
          newOvr: updated.ovr,
          ovrDelta: updated.ovr - oldOvr,
          oldStamina,
          newStamina: updated.stamina,
          retired: false,
          fromPremonition: true,
          lateBloom: updated.ovr > oldOvr ? true : undefined,
          reason:
            updated.ovr > oldOvr
              ? newAge >= 32
                ? `늦게 핀 꽃 · 지난 시즌 ⚡꿈틀 훈련 효과 (+${updated.ovr - oldOvr})`
                : `지난 시즌 ⚡꿈틀 훈련 효과 (+${updated.ovr - oldOvr})`
              : '지난 시즌 ⚡꿈틀 훈련 덕에 기량 유지',
        },
      };
    }
  }

  // 3) Age-Curve Growth / Performance-Driven Decline
  let ovrDelta = 0;
  let lateBloom = false;
  let staminaDelta = 0;
  let phyDelta = 0;
  let reason = '기량 유지';

  if (newAge <= 21) {
    // Youth high-growth window (17..21) — heavily amplified by actual playing time & form
    if (perf.tier === 'elite') {
      const raw = newAge <= 19 ? 4 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 3); // +4..+6 or +3..+5
      ovrDelta = Math.min(Math.max(2, headroom + 1), raw);
      staminaDelta = 2 + Math.floor(rng() * 2);
      phyDelta = ovrDelta;
      reason = `평점 ${perf.avgRating.toFixed(2)}, 어린 나이에 주전급 활약으로 크게 성장`;
    } else if (perf.tier === 'strong') {
      const raw = newAge <= 19 ? 3 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 2); // +3..+4 or +2..+3
      ovrDelta = Math.min(Math.max(1, headroom), raw);
      staminaDelta = 2;
      phyDelta = ovrDelta;
      reason = `평점 ${perf.avgRating.toFixed(2)}, 꾸준히 뛰며 성장`;
    } else if (perf.tier === 'average') {
      const raw = 1 + (headroom >= 5 && rng() < 0.65 ? 1 : 0) + (newAge <= 19 && headroom >= 7 && rng() < 0.4 ? 1 : 0);
      ovrDelta = Math.min(headroom, raw);
      staminaDelta = 1;
      phyDelta = Math.max(1, ovrDelta);
      reason = ovrDelta >= 2 ? '나이에 맞는 성장' : ovrDelta > 0 ? '조금 성장' : '기량 유지';
    } else {
      // benched or poor: still tiny chance +1 if very young with huge headroom, otherwise stalled
      ovrDelta = headroom >= 6 && perf.tier === 'benched' && rng() < 0.45 ? 1 : 0;
      staminaDelta = 0;
      phyDelta = ovrDelta;
      reason = perf.tier === 'poor' ? '지난 시즌 부진으로 성장 정체' : '출전이 적어 성장이 더딤';
    }
  } else if (newAge <= 25) {
    // Developing window (22..25)
    if (perf.tier === 'elite') {
      const raw = 2 + (headroom >= 4 && rng() < 0.55 ? 1 : 0);
      ovrDelta = Math.min(Math.max(1, headroom + 1), raw);
      staminaDelta = 1;
      phyDelta = ovrDelta;
      reason = `평점 ${perf.avgRating.toFixed(2)}, 한 단계 올라선 시즌`;
    } else if (perf.tier === 'strong') {
      ovrDelta = headroom > 0 ? Math.min(headroom, 1 + (headroom >= 4 && rng() < 0.35 ? 1 : 0)) : rng() < 0.35 ? 1 : 0;
      staminaDelta = 1;
      phyDelta = ovrDelta;
      reason = ovrDelta > 0 ? '꾸준히 활약하며 성장' : '기량 유지';
    } else if (perf.tier === 'average') {
      ovrDelta = headroom >= 3 && rng() < 0.45 ? 1 : 0;
      phyDelta = ovrDelta;
      reason = ovrDelta > 0 ? '조금 성장' : '기량 유지';
    } else if (perf.tier === 'poor') {
      ovrDelta = rng() < 0.55 ? -1 : 0;
      phyDelta = ovrDelta;
      reason = ovrDelta < 0 ? '지난 시즌 부진으로 하락' : '성장 정체';
    } else {
      ovrDelta = 0;
      reason = '출전이 적어 제자리';
    }
  } else if (newAge <= 29) {
    // Prime window (26..29)
    if (perf.tier === 'elite' && oldOvr <= 91 && rng() < 0.65) {
      ovrDelta = 1;
      phyDelta = 1;
      reason = `평점 ${perf.avgRating.toFixed(2)}, 전성기에 한 번 더 성장`;
    } else if (perf.tier === 'poor' && rng() < 0.6) {
      ovrDelta = -1;
      staminaDelta = -1;
      phyDelta = -1;
      reason = `평점 ${perf.avgRating.toFixed(2)}, 지난 시즌 부진으로 하락`;
    } else if (hadSevereInjury && rng() < 0.55) {
      ovrDelta = -1;
      staminaDelta = -2;
      phyDelta = -2;
      reason = '장기 부상 여파로 하락';
    } else {
      ovrDelta = 0;
      reason = '전성기 나이 · 기량 유지';
    }
  } else if (newAge <= 31) {
    // Veteran Defense Zone (30..31): high form defends decline completely!
    const defendProfile = isWorldclass || longLived;
    if (perf.tier === 'elite') {
      ovrDelta = oldOvr <= 88 && rng() < 0.2 ? 1 : 0;
      lateBloom = ovrDelta > 0;
      staminaDelta = defendProfile ? 0 : -1;
      phyDelta = defendProfile ? 0 : -1;
      reason =
        ovrDelta > 0
          ? `평점 ${perf.avgRating.toFixed(2)}, 서른 줄에 다시 성장`
          : `평점 ${perf.avgRating.toFixed(2)}, 서른 줄에도 기량 유지`;
    } else if (perf.tier === 'strong') {
      ovrDelta = 0;
      staminaDelta = defendProfile ? -1 : -2;
      phyDelta = defendProfile ? 0 : -1;
      reason = `평점 ${perf.avgRating.toFixed(2)}, 꾸준히 뛰며 기량 유지`;
    } else if (perf.tier === 'average') {
      ovrDelta = defendProfile ? (rng() < 0.35 ? -1 : 0) : rng() < 0.7 ? -1 : 0;
      staminaDelta = defendProfile ? -2 : -3;
      phyDelta = defendProfile ? -1 : -2;
      reason = ovrDelta < 0 ? '30대에 들어 스태미나와 속도 하락' : '기량 유지 · 스태미나는 조금 하락';
    } else {
      // poor or benched
      ovrDelta = -(1 + (rng() < 0.5 ? 1 : 0));
      staminaDelta = -4;
      phyDelta = -3;
      reason = '지난 시즌 부진에 나이까지 겹침';
    }
    if (hadSevereInjury) {
      ovrDelta -= 1;
      staminaDelta -= 2;
      phyDelta -= 2;
      reason = '장기 부상 여파';
    }
  } else if (newAge <= 34) {
    // Active Aging Zone (32..34): form still dramatically separates graceful aging vs sharp drop
    if (perf.tier === 'elite') {
      // v12.81.0: a standout season can still bring a late bloom (+1), and holds more often
      const bloomChance = oldOvr <= 88 ? 0.08 : 0;
      const holdChance = longLived ? 0.72 : 0.5;
      const r = rng();
      ovrDelta = r < bloomChance ? 1 : r < bloomChance + holdChance ? 0 : -1;
      lateBloom = ovrDelta > 0;
      staminaDelta = -2;
      phyDelta = ovrDelta > 0 ? 0 : -1;
      reason =
        ovrDelta > 0
          ? `평점 ${perf.avgRating.toFixed(2)}, 늦게 핀 꽃`
          : ovrDelta === 0
            ? `평점 ${perf.avgRating.toFixed(2)}, 나이에도 기량 유지`
            : `평점 ${perf.avgRating.toFixed(2)}, 잘 뛰었지만 나이만큼 하락`;
    } else if (perf.tier === 'strong') {
      ovrDelta = rng() < (longLived ? 0.3 : 0.15) ? 0 : -1;
      staminaDelta = -(2 + (rng() < 0.5 ? 1 : 0));
      phyDelta = -2;
      reason = ovrDelta === 0 ? '제 몫을 하며 기량 유지' : '제 몫은 했지만 나이만큼 하락';
    } else if (perf.tier === 'average') {
      ovrDelta = -(1 + (newAge >= 33 && rng() < 0.65 ? 1 : 0));
      staminaDelta = -(3 + Math.floor(rng() * 3));
      phyDelta = -(2 + Math.floor(rng() * 2));
      reason = '나이에 따른 하락';
    } else {
      ovrDelta = -(2 + (rng() < 0.5 ? 1 : 0));
      staminaDelta = -(5 + Math.floor(rng() * 2));
      phyDelta = -(4 + Math.floor(rng() * 2));
      reason = '부진과 출전 부족으로 크게 하락';
    }
    if (hadSevereInjury) {
      ovrDelta -= 1;
      staminaDelta -= 2;
      phyDelta -= 2;
      reason = '장기 부상 여파';
    }
  } else {
    // Twilight Zone (35+): strong performance mitigates drop; poor form triggers steep decline
    if (perf.tier === 'elite') {
      // v12.81.0: a standout season at 35+ can hold the line entirely
      const r = rng();
      ovrDelta = r < 0.35 ? 0 : -(1 + (rng() < 0.4 ? 1 : 0));
      staminaDelta = -3;
      phyDelta = -2;
      reason =
        ovrDelta === 0
          ? `평점 ${perf.avgRating.toFixed(2)}, ${newAge}세에도 기량 유지`
          : `평점 ${perf.avgRating.toFixed(2)}, 나이에 비해 덜 하락`;
    } else if (perf.tier === 'strong') {
      ovrDelta = rng() < 0.12 ? 0 : -2;
      staminaDelta = -4;
      phyDelta = -3;
      reason = ovrDelta === 0 ? '제 몫을 하며 기량 유지' : '제 몫은 했지만 나이만큼 하락';
    } else if (perf.tier === 'average') {
      ovrDelta = -(2 + (rng() < 0.6 ? 1 : 0));
      staminaDelta = -(5 + Math.floor(rng() * 3));
      phyDelta = -(4 + Math.floor(rng() * 3));
      reason = '나이에 따른 스태미나와 기량 하락';
    } else {
      ovrDelta = -(3 + (rng() < 0.5 ? 1 : 0));
      staminaDelta = -(6 + Math.floor(rng() * 3));
      phyDelta = -(5 + Math.floor(rng() * 3));
      reason = '부진과 출전 부족으로 크게 하락';
    }
    if (hadSevereInjury) {
      ovrDelta -= 1;
      staminaDelta -= 2;
      reason = '장기 부상 여파';
    }
  }

  if (maxGrowthDelta !== undefined && ovrDelta > maxGrowthDelta) {
    ovrDelta = maxGrowthDelta;
    phyDelta = Math.min(phyDelta, maxGrowthDelta);
    reason = '나이에 맞는 성장';
  }

  // Flag players approaching certain retirement next season
  //   v12.81.0: a 37~38 coming off a standout or strong season (or a ⚡꿈틀) is not told it is his last — he rolls again
  const nextEffAge = player.position === 'GK' ? newAge - 2 : newAge;
  const formDefersRetirement =
    perf.tier === 'elite' || perf.tier === 'strong' || premonitionVeteran;
  const markRetiringNextSeason =
    nextEffAge >= 39 ||
    (nextEffAge >= 37 && !formDefersRetirement) ||
    (nextEffAge === 36 && perf.tier === 'poor');

  const updated = applyOffseasonDeltaToPlayer({
    player,
    newAge,
    ovrDelta,
    staminaDelta,
    phyDelta,
    markRetiringNextSeason,
  });

  return {
    updatedPlayer: updated,
    change: {
      playerId: player.id,
      playerName: player.name,
      clubId,
      clubName,
      position: player.position,
      oldAge,
      newAge,
      oldOvr,
      newOvr: updated.ovr,
      ovrDelta: updated.ovr - oldOvr,
      oldStamina,
      newStamina: updated.stamina,
      retired: false,
      lateBloom: lateBloom && newAge >= 30 && updated.ovr > oldOvr ? true : undefined,
      reason,
    },
  };
}

// ── v11.5.0 Other-club prospect breakout (rare, performance-driven; never an `awakening` record) ──
export const OTHER_CLUB_NATURAL_GROWTH_MAX = 3;
export const PROSPECT_BREAKOUT_MIN_POTENTIAL = 85;
export const PROSPECT_BREAKOUT_MAX_AGE = 21;
export const PROSPECT_BREAKOUT_MIN_APPEARANCES = 20;
export const PROSPECT_BREAKOUT_MIN_GAIN = 4;
export const PROSPECT_BREAKOUT_MAX_GAIN = 6;
/** Chance that a league with a qualifying prospect actually produces its single breakout */
export const PROSPECT_BREAKOUT_LEAGUE_CHANCE = 0.5;
export const PROSPECT_BREAKOUT_MAX_PER_SEASON = 4;

/**
 * Scores a prospect's finished season for the rare big jump, or `null` when he does not qualify.
 * Requires a true high-ceiling youngster (potential 85+, 21 or younger, room for +4) who was a regular
 * and produced: high average rating, attacking points (FW/MF) or clean sheets (DF/GK).
 */
export function evaluateProspectBreakoutScore(
  player: Pick<Player, 'age' | 'ovr' | 'potentialCap' | 'position' | 'isLegend'>,
  stats: PlayerSeasonStats | undefined,
): number | null {
  if (player.isLegend || !stats) return null;
  if (getPlayerAge(player) > PROSPECT_BREAKOUT_MAX_AGE) return null;
  const potCap = getPlayerPotentialCap(player);
  if (potCap < PROSPECT_BREAKOUT_MIN_POTENTIAL) return null;
  if (potCap - player.ovr < PROSPECT_BREAKOUT_MIN_GAIN) return null;
  if (stats.appearances < PROSPECT_BREAKOUT_MIN_APPEARANCES) return null;

  const rating = stats.avgRating;
  const ga = stats.goals + stats.assists;
  const cs = stats.cleanSheets;
  const qualifies =
    player.position === 'FW'
      ? rating >= 7.3 || (ga >= 20 && rating >= 7.0)
      : player.position === 'MF'
        ? rating >= 7.3 || (ga >= 16 && rating >= 7.0)
        : rating >= 7.25 || (cs >= 15 && rating >= 7.0);
  if (!qualifies) return null;

  const output =
    player.position === 'FW' || player.position === 'MF' ? ga * 0.05 : cs * 0.05;
  return rating + output;
}

/**
 * Recomputes a club's aggregate `att`, `mid`, `def`, and `topScorers` from its evolved 11+ roster.
 */
export function recalculateClubStrengthFromRoster(club: Club, roster: Player[]): Club {
  if (roster.length === 0) return club;
  const starters = roster.slice(0, Math.min(11, roster.length));

  const fw = starters.filter((p) => p.position === 'FW');
  const mf = starters.filter((p) => p.position === 'MF');
  const df = starters.filter((p) => p.position === 'DF' || p.position === 'GK');

  const avgOf = (arr: Player[], key: 'att' | 'mid' | 'def', fallback: number) =>
    arr.length > 0
      ? Math.round(arr.reduce((s, p) => s + p[key], 0) / arr.length)
      : fallback;

  const rawAtt = avgOf(fw.length > 0 ? fw : starters, 'att', club.att);
  const rawMid = avgOf(mf.length > 0 ? mf : starters, 'mid', club.mid);
  const rawDef = avgOf(df.length > 0 ? df : starters, 'def', club.def);

  // Smooth blend (70% actual roster, 30% club identity) so clubs evolve noticeably without wild jumps
  const nextAtt = clamp(Math.round(rawAtt * 0.75 + club.att * 0.25), 65, 92);
  const nextMid = clamp(Math.round(rawMid * 0.75 + club.mid * 0.25), 65, 92);
  const nextDef = clamp(Math.round(rawDef * 0.75 + club.def * 0.25), 65, 92);

  const sortedScorers = [...starters]
    .sort((a, b) => b.att - a.att || b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => p.name);

  return {
    ...club,
    att: nextAtt,
    mid: nextMid,
    def: nextDef,
    topScorers: [
      sortedScorers[0] ?? club.topScorers[0],
      sortedScorers[1] ?? club.topScorers[1],
      sortedScorers[2] ?? club.topScorers[2],
    ],
  };
}

/**
 * v12.80 the opening season rates every club the way every later season does: from its own starting
 * roster (`recalculateClubStrengthFromRoster`, starters first). Before this the first season used the
 * club's data-sheet ratings and only the offseason switched to the roster, so the same club stood about
 * three points weaker in season one. The user's club (and any club without a roster) is left as it is.
 */
export function rateOpeningClubsFromRosters(
  clubs: readonly Club[],
  rosters: Readonly<Record<string, Player[]>>,
  userClubId: string,
): Club[] {
  return clubs.map((c) =>
    c.id === userClubId || c.isUser ? c : recalculateClubStrengthFromRoster(c, rosters[c.id] ?? []),
  );
}

function getLeagueClubsAndRosters(params: {
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  userAiRosters: Record<string, Player[]>;
  userAllPlayerStats: Record<string, PlayerSeasonStats>;
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
}): Array<{
  leagueId: LeagueId;
  clubs: Club[];
  rosters: Record<string, Player[]>;
  statsMap: Record<string, PlayerSeasonStats>;
}> {
  const bundles: Array<{
    leagueId: LeagueId;
    clubs: Club[];
    rosters: Record<string, Player[]>;
    statsMap: Record<string, PlayerSeasonStats>;
  }> = [
    {
      leagueId: params.userLeagueId,
      clubs: params.userLeagueClubs.filter((c) => !c.isUser),
      rosters: { ...params.userAiRosters },
      statsMap: params.userAllPlayerStats,
    },
  ];

  for (const [lid, bg] of Object.entries(params.otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    bundles.push({
      leagueId: lid,
      clubs: [...bg.clubs],
      rosters: { ...bg.aiRosters },
      statsMap: bg.playerStats ?? {},
    });
  }
  return bundles;
}

/**
 * Runs complete Offseason Step 1 evolution for:
 * 1) User's 16-player squad (aging, performance growth/defense, premonition step-up, retirement)
 * 2) All 96 AI clubs across Europe's Big 5 leagues (aging, youth surges, AI breakouts, reserve promotion, AI-to-AI transfers, club strength recalculation)
 * 3) External 16 UCL clubs' rosters
 */
export function runOffseasonWorldEvolution(params: {
  userClubName: string;
  userLeagueId: LeagueId;
  userStarters: (Player | null)[];
  userBench: (Player | null)[];
  userLeagueClubs: Club[];
  userAiRosters: Record<string, Player[]>;
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  uclExternalRosters?: Record<string, Player[]>;
  combinedUserStats: Record<string, PlayerSeasonStats>;
  userAllPlayerStats: Record<string, PlayerSeasonStats>;
  awakeningPremonitions?: Record<string, AwakeningPremonitionRecord>;
  focusedPlayerIds?: readonly string[];
  awakeningProgressByPlayerId?: Record<string, number>;
  storyCrisisLog?: SeasonStoryCrisisLog;
  existingRetiredIds?: string[];
  seasonNumberCompleted: 1 | 2;
  /** v12.91.0: players the news has promised for this summer's market — no AI club may take them first */
  pinnedPlayerIds?: ReadonlySet<string>;
  rng?: () => number;
}): {
  nextUserStarters: (Player | null)[];
  nextUserBench: (Player | null)[];
  nextUserLeagueClubs: Club[];
  nextUserAiRosters: Record<string, Player[]>;
  nextOtherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  nextUclExternalRosters: Record<string, Player[]>;
  nextRetiredIds: string[];
  report: OffseasonAgingReport;
} {
  const rng = params.rng ?? Math.random;
  const retiredSet = new Set<string>(params.existingRetiredIds ?? []);
  const focusedSet = new Set<string>(params.focusedPlayerIds ?? []);
  const severeInjurySet = new Set<string>(
    (params.storyCrisisLog?.keyInjuries ?? [])
      .filter((k) => k.severity === 'severe')
      .map((k) => k.playerId),
  );

  // ── 1) Evolve User Squad ──
  const prevStarterValid = params.userStarters.filter((p): p is Player => p !== null);
  const prevStarterAvgOvr =
    prevStarterValid.length > 0
      ? round1(prevStarterValid.reduce((s, p) => s + p.ovr, 0) / prevStarterValid.length)
      : 80.0;

  const userChanges: PlayerOffseasonChange[] = [];
  const userRetirements: PlayerOffseasonChange[] = [];

  const evolveUserSlot = (p: Player | null): Player | null => {
    if (!p) return null;
    const hadPremonition = Boolean(
      params.awakeningPremonitions?.[p.id] && !p.awakening,
    );
    const wasFocusedInTraining =
      focusedSet.has(p.id) ||
      (params.awakeningProgressByPlayerId?.[p.id] ?? 0) >= 20;
    const { updatedPlayer, change } = evaluatePlayerOffseasonEvolution({
      player: p,
      clubId: 'user-club',
      clubName: params.userClubName,
      seasonStats: params.combinedUserStats[p.id],
      hadPremonitionUnawakened: hadPremonition,
      wasFocusedInTraining,
      hadSevereInjury: severeInjurySet.has(p.id),
      rng,
    });
    userChanges.push(change);
    if (!updatedPlayer) {
      retiredSet.add(p.id);
      userRetirements.push(change);
      return null;
    }
    // v12.43.0: 성장 기록 — 오프시즌 OVR 상승만 기록 (하락·유지는 생략)
    const offLog = buildPlayerGrowthDiffEntry({
      id: `gl-off-s${params.seasonNumberCompleted}-${p.id}`,
      before: p,
      after: updatedPlayer,
      season: params.seasonNumberCompleted,
      round: 0,
      phase: 'offseason',
      source: 'offseason',
    });
    return offLog ? appendPlayerGrowthLog(updatedPlayer, [offLog]) : updatedPlayer;
  };

  const nextUserStarters = params.userStarters.map(evolveUserSlot);
  const nextUserBench = params.userBench.map(evolveUserSlot);

  const postStarterValid = nextUserStarters.filter((p): p is Player => p !== null);
  const postAgingStarterAvgOvr =
    postStarterValid.length > 0
      ? round1(postStarterValid.reduce((s, p) => s + p.ovr, 0) / postStarterValid.length)
      : prevStarterAvgOvr;

  const userOwnedIds = new Set<string>(
    [...nextUserStarters, ...nextUserBench]
      .filter((p): p is Player => p !== null)
      .map((p) => p.id),
  );

  // ── 2) Evolve All 96 Big-5 AI Clubs + AI Youth Breakouts ──
  const worldNotableRetirements: PlayerOffseasonChange[] = [];
  const worldYouthBreakouts: PlayerOffseasonChange[] = [];
  const allBundles = getLeagueClubsAndRosters({
    userLeagueId: params.userLeagueId,
    userLeagueClubs: params.userLeagueClubs,
    userAiRosters: params.userAiRosters,
    userAllPlayerStats: params.userAllPlayerStats,
    otherLeagues: params.otherLeagues,
  });

  // Track globally assigned AI player IDs to guarantee zero duplicates
  const assignedAiIds = new Set<string>(userOwnedIds);
  // v11.5.0: pre-seed with EVERY roster in the world (not only the clubs already processed) so a
  // catalog reserve who already plays for a later-processed club is never promoted a second time.
  for (const bundle of allBundles) {
    for (const roster of Object.values(bundle.rosters)) {
      for (const p of roster) assignedAiIds.add(p.id);
    }
  }
  for (const roster of Object.values(params.uclExternalRosters ?? {})) {
    for (const p of roster) assignedAiIds.add(p.id);
  }
  let worldBreakoutCount = 0;

  for (const bundle of allBundles) {
    // v11.5.0: other-club prospects who earned a rare big jump through last season's real performance
    const breakoutCandidates: Array<{
      club: Club;
      playerId: string;
      oldOvr: number;
      score: number;
    }> = [];

    for (const club of bundle.clubs) {
      const roster = bundle.rosters[club.id] ?? [];
      const nextRoster: Player[] = [];

      for (const p of roster) {
        if (userOwnedIds.has(p.id) || retiredSet.has(p.id)) continue;
        const { updatedPlayer, change } = evaluatePlayerOffseasonEvolution({
          player: p,
          clubId: club.id,
          clubName: club.name,
          seasonStats: bundle.statsMap[p.id],
          maxGrowthDelta: OTHER_CLUB_NATURAL_GROWTH_MAX,
          rng,
        });

        if (!updatedPlayer) {
          retiredSet.add(p.id);
          if (p.ovr >= 79) {
            worldNotableRetirements.push(change);
          }
          continue;
        }

        // Awakening is the user's club's system only: other clubs never hold a record.
        nextRoster.push(stripAwakeningForOtherClub(updatedPlayer));
        assignedAiIds.add(updatedPlayer.id);

        if (change.ovrDelta >= 3 && updatedPlayer.ovr >= 80) {
          worldYouthBreakouts.push(change);
        }

        const breakoutScore = evaluateProspectBreakoutScore(p, bundle.statsMap[p.id]);
        if (breakoutScore !== null) {
          breakoutCandidates.push({
            club,
            playerId: p.id,
            oldOvr: p.ovr,
            score: breakoutScore + rng() * 0.5,
          });
        }
      }

      // Also scan club's real reserves (unplayed 16..21 wonderkids like Max Dowman, Nwaneri, Bernal, etc.)
      const reserveWonderkids = ACTIVE_PLAYERS.filter(
        (ap) =>
          ap.club === club.name &&
          !assignedAiIds.has(ap.id) &&
          !retiredSet.has(ap.id) &&
          !userOwnedIds.has(ap.id) &&
          getPlayerAge(ap) <= 21 &&
          getPlayerPotentialCap(ap) >= 85,
      );
      for (const rk of reserveWonderkids) {
        const evolvedAge = getPlayerAge(rk) + params.seasonNumberCompleted;
        const boost = 1 + Math.floor(rng() * OTHER_CLUB_NATURAL_GROWTH_MAX); // +1..+3 natural growth
        const pot = getPlayerPotentialCap(rk);
        const newOvr = Math.min(pot, rk.ovr + boost);
        if (newOvr > rk.ovr) {
          const promoted = applyOffseasonDeltaToPlayer({
            player: rk,
            newAge: evolvedAge,
            ovrDelta: newOvr - rk.ovr,
            staminaDelta: 2,
            phyDelta: newOvr - rk.ovr,
          });
          // Promote directly into club roster if strong enough
          if (promoted.ovr >= 78 && nextRoster.length < 18) {
            nextRoster.push(promoted);
            assignedAiIds.add(promoted.id);
          }
        }
      }

      bundle.rosters[club.id] = nextRoster;
    }

    // Rare event: at most one per league, and only when a qualifying prospect exists.
    breakoutCandidates.sort((a, b) => b.score - a.score);
    const breakoutPick = breakoutCandidates[0];
    if (
      breakoutPick &&
      worldBreakoutCount < PROSPECT_BREAKOUT_MAX_PER_SEASON &&
      rng() < PROSPECT_BREAKOUT_LEAGUE_CHANCE
    ) {
      const roster = bundle.rosters[breakoutPick.club.id] ?? [];
      const idx = roster.findIndex((p) => p.id === breakoutPick.playerId);
      const cur = idx === -1 ? null : roster[idx];
      if (cur) {
        const targetGain =
          PROSPECT_BREAKOUT_MIN_GAIN +
          Math.floor(rng() * (PROSPECT_BREAKOUT_MAX_GAIN - PROSPECT_BREAKOUT_MIN_GAIN + 1)); // +4..+6
        const newOvr = Math.min(getPlayerPotentialCap(cur), breakoutPick.oldOvr + targetGain);
        const totalGain = newOvr - breakoutPick.oldOvr;
        const extraGain = newOvr - cur.ovr;
        if (totalGain >= PROSPECT_BREAKOUT_MIN_GAIN && extraGain > 0) {
          const boosted = applyOffseasonDeltaToPlayer({
            player: cur,
            newAge: getPlayerAge(cur),
            ovrDelta: extraGain,
            staminaDelta: 1,
            phyDelta: extraGain,
          });
          roster[idx] = boosted;
          worldBreakoutCount += 1;

          const prevIdx = worldYouthBreakouts.findIndex((c) => c.playerId === cur.id);
          if (prevIdx !== -1) worldYouthBreakouts.splice(prevIdx, 1);
          worldYouthBreakouts.push({
            playerId: cur.id,
            playerName: cur.name,
            clubId: breakoutPick.club.id,
            clubName: breakoutPick.club.name,
            position: cur.position,
            oldAge: getPlayerAge(cur) - 1,
            newAge: getPlayerAge(cur),
            oldOvr: breakoutPick.oldOvr,
            newOvr: boosted.ovr,
            ovrDelta: boosted.ovr - breakoutPick.oldOvr,
            oldStamina: cur.stamina,
            newStamina: boosted.stamina,
            retired: false,
            isAiBreakout: true,
            reason: `지난 시즌 활약으로 크게 성장 (+${boosted.ovr - breakoutPick.oldOvr})`,
          });
        }
      }
    }

    // Replenish any depleted AI club rosters back to at least 11 playable players
    for (const club of bundle.clubs) {
      let roster = bundle.rosters[club.id] ?? [];
      while (roster.length < 11) {
        const hasGk = roster.some((p) => p.position === 'GK');
        const needPos: Position = !hasGk
          ? 'GK'
          : roster.filter((p) => p.position === 'DF').length < 4
            ? 'DF'
            : roster.filter((p) => p.position === 'MF').length < 3
              ? 'MF'
              : 'FW';
        const dummyDeparted: Player = {
          id: `need-${club.id}-${roster.length}`,
          name: '결원',
          position: needPos,
          mainPositions: [needPos === 'GK' ? 'GK' : needPos === 'DF' ? 'CB' : needPos === 'MF' ? 'CM' : 'ST'],
          secondaryPositions: [],
          ovr: Math.max(72, Math.round((club.att + club.mid + club.def) / 3) - 2),
          nationality: '유럽',
          nationalityCode: 'EU',
          leagueId: bundle.leagueId,
          club: club.name,
          att: 70,
          mid: 70,
          def: 70,
          stamina: 80,
          playstyles: [needPos === 'GK' ? 'shot_stopper' : needPos === 'DF' ? 'stopper_cb' : needPos === 'MF' ? 'box_to_box' : 'complete_forward'],
          scoutNote: '오프시즌 내부 승격',
          isLegend: false,
          age: 20,
        };
        const rep = pickReplacementForAiClub({
          club,
          leagueId: bundle.leagueId,
          departedPlayer: dummyDeparted,
          currentRoster: roster,
          excludeIds: new Set([...assignedAiIds, ...retiredSet]),
        });
        roster = [...roster, { ...rep, club: club.name }];
        assignedAiIds.add(rep.id);
      }
      bundle.rosters[club.id] = roster;
    }
  }

  // ── 3) Realistic AI-to-AI Offseason Rebuilding Transfers (6..9 deals across Big 5) ──
  const aiTransfers: AiOffseasonTransferLog[] = [];
  const allClubsFlat = allBundles.flatMap((b) =>
    b.clubs.map((club) => ({
      club,
      leagueId: b.leagueId,
      rostersRef: b.rosters,
      strength: (club.att + club.mid + club.def) / 3,
    })),
  );

  // Buyers: stronger clubs with a weak position (or aging starter)
  const sortedBuyers = [...allClubsFlat]
    .filter((entry) => entry.strength >= 78.5)
    .sort((a, b) => b.strength - a.strength + (rng() - 0.5) * 4)
    .slice(0, 18);

  const movedPlayerIds = new Set<string>();
  const targetDealCount = 6 + Math.floor(rng() * 4); // 6..9 real AI deals

  for (const buyer of sortedBuyers) {
    if (aiTransfers.length >= targetDealCount) break;
    const buyerRoster = buyer.rostersRef[buyer.club.id] ?? [];
    if (buyerRoster.length < 11) continue;

    // Identify weakest starter slot on buyer
    const starters11 = buyerRoster.slice(0, 11);
    const weakest = starters11
      .filter((p) => !params.pinnedPlayerIds?.has(p.id))
      .sort((a, b) => a.ovr - b.ovr)[0];
    if (!weakest) continue;

    const needPos = weakest.position;
    const minTargetOvr = Math.max(79, weakest.ovr + 2);
    const maxTargetOvr = Math.min(89, Math.round(buyer.strength) + 5);

    // Search mid/lower-tier selling clubs for a standout in that exact position
    const sellerPool = allClubsFlat
      .filter(
        (s) =>
          s.club.id !== buyer.club.id &&
          s.strength <= buyer.strength + 1.5,
      )
      .sort(() => rng() - 0.5)
      .slice(0, 18);

    let chosenSeller: (typeof allClubsFlat)[number] | null = null;
    let chosenPlayer: Player | null = null;

    for (const seller of sellerPool) {
      const sRoster = seller.rostersRef[seller.club.id] ?? [];
      const gkCount = sRoster.filter((p) => p.position === 'GK').length;
      const candidates = sRoster.filter(
        (p) =>
          !p.isLegend &&
          !movedPlayerIds.has(p.id) &&
          !params.pinnedPlayerIds?.has(p.id) &&
          !isPlayerRetiringLocked(p) &&
          p.position === needPos &&
          p.ovr >= minTargetOvr &&
          p.ovr <= maxTargetOvr &&
          getPlayerAge(p) <= 30 &&
          (needPos !== 'GK' || gkCount >= 2 || sRoster.length >= 12),
      );
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.ovr - a.ovr);
        chosenSeller = seller;
        chosenPlayer = candidates[0];
        break;
      }
    }

    if (!chosenSeller || !chosenPlayer) continue;

    // Execute real swap/transfer: move chosenPlayer to buyer, send buyer's weakest (or replacement) to seller
    const sellerRoster = chosenSeller.rostersRef[chosenSeller.club.id] ?? [];
    const sellerWithoutTarget = sellerRoster.filter((p) => p.id !== chosenPlayer!.id);
    const buyerWithoutWeakest = buyerRoster.filter((p) => p.id !== weakest.id);

    const movedIn: Player = {
      ...chosenPlayer,
      club: buyer.club.name,
      leagueId: buyer.leagueId,
      formerClubs: appendFormerClubOnTransfer(chosenPlayer, buyer.club.name),
    };
    const movedOut: Player = {
      ...weakest,
      club: chosenSeller.club.name,
      leagueId: chosenSeller.leagueId,
      formerClubs: appendFormerClubOnTransfer(weakest, chosenSeller.club.name),
    };

    buyer.rostersRef[buyer.club.id] = [...buyerWithoutWeakest, movedIn];
    chosenSeller.rostersRef[chosenSeller.club.id] = [...sellerWithoutTarget, movedOut];
    movedPlayerIds.add(chosenPlayer.id);
    movedPlayerIds.add(weakest.id);

    aiTransfers.push({
      playerId: chosenPlayer.id,
      playerName: chosenPlayer.name,
      ovr: chosenPlayer.ovr,
      age: getPlayerAge(chosenPlayer),
      position: chosenPlayer.position,
      fromClubName: chosenSeller.club.name,
      toClubName: buyer.club.name,
      leagueId: buyer.leagueId,
      feeM: computePlayerMarketValueM(chosenPlayer),
      seasonNumber: params.seasonNumberCompleted + 1,
      occurredPhase: 'offseason',
      occurredRound: 0,
    });
  }

  // ── 4) Re-optimize every AI club roster & recalculate club att/mid/def ──
  const nextClubsByLeague: Partial<Record<LeagueId, Club[]>> = {};
  const nextRostersByLeague: Partial<Record<LeagueId, Record<string, Player[]>>> = {};

  for (const bundle of allBundles) {
    const updatedClubs: Club[] = [];
    const updatedRosters: Record<string, Player[]> = {};

    for (const club of bundle.clubs) {
      const rawRoster = bundle.rosters[club.id] ?? [];
      const optimized = reoptimizeAiClubRoster({
        roster: rawRoster,
        formation: club.formation,
        managerTraitId: club.manager?.traitId ?? null,
      });
      updatedRosters[club.id] = optimized;
      updatedClubs.push(recalculateClubStrengthFromRoster(club, optimized));
    }
    nextClubsByLeague[bundle.leagueId] = updatedClubs;
    nextRostersByLeague[bundle.leagueId] = updatedRosters;
  }

  // Reconstruct userLeagueClubs keeping user club intact
  const userClubEntry = params.userLeagueClubs.find((c) => c.isUser);
  const nextUserLeagueClubs: Club[] = [
    ...(userClubEntry ? [userClubEntry] : []),
    ...(nextClubsByLeague[params.userLeagueId] ?? []),
  ];
  const nextUserAiRosters = nextRostersByLeague[params.userLeagueId] ?? {};

  const nextOtherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>> = {};
  for (const [lid, bg] of Object.entries(params.otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    nextOtherLeagues[lid] = {
      ...bg,
      clubs: nextClubsByLeague[lid] ?? bg.clubs,
      aiRosters: nextRostersByLeague[lid] ?? bg.aiRosters,
    };
  }

  // ── 5) Evolve External 16 UCL Clubs ──
  const nextUclExternalRosters: Record<string, Player[]> = {};
  if (params.uclExternalRosters) {
    for (const [cid, roster] of Object.entries(params.uclExternalRosters)) {
      const nextR: Player[] = [];
      for (const p of roster) {
        if (userOwnedIds.has(p.id) || retiredSet.has(p.id)) continue;
        const { updatedPlayer } = evaluatePlayerOffseasonEvolution({
          player: p,
          clubId: cid,
          clubName: p.club,
          maxGrowthDelta: OTHER_CLUB_NATURAL_GROWTH_MAX,
          rng,
        });
        if (updatedPlayer) {
          nextR.push(stripAwakeningForOtherClub(updatedPlayer));
        } else {
          retiredSet.add(p.id);
        }
      }
      nextUclExternalRosters[cid] = nextR;
    }
  }

  // Sort report highlights by impact
  worldNotableRetirements.sort((a, b) => b.oldOvr - a.oldOvr);
  worldYouthBreakouts.sort(
    (a, b) =>
      (b.isAiBreakout ? 10 : 0) +
      b.ovrDelta * 2 +
      b.newOvr * 0.2 -
      ((a.isAiBreakout ? 10 : 0) + a.ovrDelta * 2 + a.newOvr * 0.2),
  );
  aiTransfers.sort((a, b) => b.ovr - a.ovr || b.feeM - a.feeM);

  return {
    nextUserStarters,
    nextUserBench,
    nextUserLeagueClubs,
    nextUserAiRosters,
    nextOtherLeagues,
    nextUclExternalRosters,
    nextRetiredIds: Array.from(retiredSet),
    report: {
      userChanges,
      userRetirements,
      worldNotableRetirements: worldNotableRetirements.slice(0, 8),
      worldYouthBreakouts: worldYouthBreakouts.slice(0, 10),
      aiTransfers: aiTransfers.slice(0, 10),
      prevStarterAvgOvr,
      postAgingStarterAvgOvr,
    },
  };
}

/**
 * v11.2.0: Executes 2~4 notable real inter-club transfers across the Big-5 European leagues
 * whenever a mid-season transfer window (1st/2nd/3rd) closes.
 * - Strictly excludes all user-owned & retired players; guarantees zero global duplicates.
 * - Immediately re-optimizes both clubs' rosters and recalculates `att/mid/def`.
 * - If any former user-club player moves to a rival contender (Top 6 in user league or UCL powerhouse),
 *   emits a `RivalBetrayalTransferEvent` promoted to #1 Main Headline!
 */
export function executeMidSeasonWorldTransfers(params: {
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  userAiRosters: Record<string, Player[]>;
  userLeagueStandings: StandingRow[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  userOwnedIds: ReadonlySet<string>;
  retiredPlayerIds?: readonly string[];
  formerUserPlayers?: Record<string, FormerUserPlayerRecord>;
  round: number;
  seasonNumber: DynastySeasonNumber;
  rng?: () => number;
}): {
  nextUserLeagueClubs: Club[];
  nextUserAiRosters: Record<string, Player[]>;
  nextOtherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  transfers: AiOffseasonTransferLog[];
  rivalBetrayals: RivalBetrayalTransferEvent[];
} {
  const {
    userLeagueId,
    userLeagueClubs,
    userAiRosters,
    userLeagueStandings,
    otherLeagues,
    userOwnedIds,
    retiredPlayerIds = [],
    formerUserPlayers = {},
    round,
    seasonNumber,
    rng = Math.random,
  } = params;

  const retiredSet = new Set(retiredPlayerIds);
  const nextUserRosters: Record<string, Player[]> = {};
  for (const [cid, r] of Object.entries(userAiRosters)) {
    nextUserRosters[cid] = [...r];
  }
  const nextOther: Partial<Record<LeagueId, OtherLeagueSeasonState>> = {};
  for (const [lid, bg] of Object.entries(otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    const copyRosters: Record<string, Player[]> = {};
    for (const [cid, r] of Object.entries(bg.aiRosters ?? {})) {
      copyRosters[cid] = [...r];
    }
    nextOther[lid] = {
      ...bg,
      clubs: bg.clubs.map((c) => ({ ...c })),
      aiRosters: copyRosters,
    };
  }

  const nextUserClubs = userLeagueClubs.map((c) => ({ ...c }));

  type ClubSlotRef = {
    club: Club;
    leagueId: LeagueId;
    rostersRef: Record<string, Player[]>;
    clubsArr: Club[];
    strength: number;
    isRival: boolean;
  };

  const checkRival = (club: Club, leagueId: LeagueId): boolean => {
    const str = (club.att + club.mid + club.def) / 3;
    if (leagueId === userLeagueId) {
      if (str >= 82.5) return true;
      const idx = userLeagueStandings.findIndex((r) => r.teamId === club.id);
      const row = idx !== -1 ? userLeagueStandings[idx] : undefined;
      if (idx !== -1 && idx < 3 && (row?.played ?? 0) >= 8 && str >= 80.5) {
        return true;
      }
      return false;
    }
    return str >= 84.0;
  };

  const isWorthyFormerStar = (playerOvr: number, rec: FormerUserPlayerRecord): boolean => {
    const icon = Boolean(rec.wasYouthGraduate || rec.wasAwakenedByUser);
    const stint =
      icon ||
      rec.appearances >= 15 ||
      rec.goals + rec.assists >= 8 ||
      rec.cleanSheets >= 8 ||
      (rec.wonTrophyWithUser && rec.appearances >= 10);
    if (!stint) return false;
    return icon ? playerOvr >= 82 : playerOvr >= 85;
  };

  const allClubRefs: ClubSlotRef[] = [
    ...nextUserClubs
      .filter((c) => !c.isUser)
      .map((club) => ({
        club,
        leagueId: userLeagueId,
        rostersRef: nextUserRosters,
        clubsArr: nextUserClubs,
        strength: (club.att + club.mid + club.def) / 3,
        isRival: checkRival(club, userLeagueId),
      })),
    ...Object.entries(nextOther).flatMap(([lid, bg]) => {
      if (!bg || !bg.aiRosters) return [];
      return bg.clubs.map((club) => ({
        club,
        leagueId: lid as LeagueId,
        rostersRef: bg.aiRosters!,
        clubsArr: bg.clubs,
        strength: (club.att + club.mid + club.def) / 3,
        isRival: checkRival(club, lid as LeagueId),
      }));
    }),
  ];

  const transfers: AiOffseasonTransferLog[] = [];
  const rivalBetrayals: RivalBetrayalTransferEvent[] = [];
  const movedPlayerIds = new Set<string>();
  const touchedClubIds = new Set<string>();
  const targetDeals = 1 + Math.floor(rng() * 2); // 1..2 real deals per window

  const executeSwap = (
    buyer: ClubSlotRef,
    seller: ClubSlotRef,
    incoming: Player,
    outgoing: Player,
  ) => {
    const bRoster = buyer.rostersRef[buyer.club.id] ?? [];
    const sRoster = seller.rostersRef[seller.club.id] ?? [];

    const movedIn: Player = {
      ...incoming,
      club: buyer.club.name,
      leagueId: buyer.leagueId,
      formerClubs: appendFormerClubOnTransfer(incoming, buyer.club.name),
    };
    const movedOut: Player = {
      ...outgoing,
      club: seller.club.name,
      leagueId: seller.leagueId,
      formerClubs: appendFormerClubOnTransfer(outgoing, seller.club.name),
    };

    const optBuyer = reoptimizeAiClubRoster({
      roster: [...bRoster.filter((p) => p.id !== outgoing.id && p.id !== incoming.id), movedIn],
      formation: buyer.club.formation,
      managerTraitId: buyer.club.manager?.traitId ?? null,
    });
    const optSeller = reoptimizeAiClubRoster({
      roster: [...sRoster.filter((p) => p.id !== incoming.id && p.id !== outgoing.id), movedOut],
      formation: seller.club.formation,
      managerTraitId: seller.club.manager?.traitId ?? null,
    });

    buyer.rostersRef[buyer.club.id] = optBuyer;
    seller.rostersRef[seller.club.id] = optSeller;

    const updatedBuyerClub = recalculateClubStrengthFromRoster(buyer.club, optBuyer);
    const updatedSellerClub = recalculateClubStrengthFromRoster(seller.club, optSeller);

    const bIdx = buyer.clubsArr.findIndex((c) => c.id === buyer.club.id);
    if (bIdx !== -1) buyer.clubsArr[bIdx] = updatedBuyerClub;
    const sIdx = seller.clubsArr.findIndex((c) => c.id === seller.club.id);
    if (sIdx !== -1) seller.clubsArr[sIdx] = updatedSellerClub;

    movedPlayerIds.add(incoming.id);
    movedPlayerIds.add(outgoing.id);
    touchedClubIds.add(buyer.club.id);
    touchedClubIds.add(seller.club.id);

    const feeM = computePlayerMarketValueM(incoming);
    transfers.push({
      playerId: incoming.id,
      playerName: incoming.name,
      ovr: incoming.ovr,
      age: getPlayerAge(incoming),
      position: incoming.position,
      fromClubName: seller.club.name,
      toClubName: buyer.club.name,
      leagueId: buyer.leagueId,
      feeM,
      round,
      seasonNumber,
      occurredPhase: 'mid_season',
      occurredRound: round,
    });

    const formerRec = formerUserPlayers[incoming.id];
    if (formerRec && buyer.isRival && isWorthyFormerStar(incoming.ovr, formerRec)) {
      rivalBetrayals.push({
        id: `betrayal-mid-s${seasonNumber}-r${round}-${incoming.id}`,
        playerId: incoming.id,
        playerName: incoming.name,
        position: incoming.position,
        ovr: incoming.ovr,
        age: getPlayerAge(incoming),
        fromClubName: seller.club.name,
        toClubName: buyer.club.name,
        toClubPrimaryColor: buyer.club.primaryColor,
        toLeagueId: buyer.leagueId,
        transferKind: 'subsequent_rival_move',
        feeM,
        formerRecord: formerRec,
        round,
        seasonNumber,
        occurredPhase: 'mid_season',
        occurredRound: round,
      });
    }
  };

  // Priority dramatic pass: occasionally check if a high-profile former star on a non-rival club is poached by a true rival
  const formerIds = Object.keys(formerUserPlayers);
  if (formerIds.length > 0 && rng() < 0.22) {
    for (const seller of allClubRefs) {
      if (seller.isRival) continue;
      const sRoster = seller.rostersRef[seller.club.id] ?? [];
      const formerStar = sRoster.find((p) => {
        const rec = formerUserPlayers[p.id];
        return (
          Boolean(rec) &&
          !userOwnedIds.has(p.id) &&
          !retiredSet.has(p.id) &&
          !isPlayerRetiringLocked(p) &&
          isWorthyFormerStar(p.ovr, rec)
        );
      });
      if (!formerStar) continue;
      const rivalBuyers = allClubRefs
        .filter(
          (b) =>
            b.isRival &&
            b.club.id !== seller.club.id &&
            !touchedClubIds.has(b.club.id),
        )
        .sort(() => rng() - 0.5);
      for (const buyer of rivalBuyers) {
        const bRoster = buyer.rostersRef[buyer.club.id] ?? [];
        const swapOut = [...bRoster]
          .filter(
            (p) =>
              p.position === formerStar.position &&
              !userOwnedIds.has(p.id) &&
              !movedPlayerIds.has(p.id) &&
              p.ovr < formerStar.ovr,
          )
          .sort((a, b) => a.ovr - b.ovr)[0];
        if (swapOut) {
          executeSwap(buyer, seller, formerStar, swapOut);
          break;
        }
      }
      if (transfers.length >= 1) break;
    }
  }

  // Standard notable mid-season Big-5 deals (prioritize user's league & top European contenders)
  const buyerPool = [...allClubRefs]
    .filter((c) => c.strength >= 79 && !touchedClubIds.has(c.club.id))
    .sort((a, b) => {
      const aBoost = a.leagueId === userLeagueId ? 2.5 : 0;
      const bBoost = b.leagueId === userLeagueId ? 2.5 : 0;
      return b.strength + bBoost - (a.strength + aBoost) + (rng() - 0.5) * 5;
    })
    .slice(0, 14);

  for (const buyer of buyerPool) {
    if (transfers.length >= targetDeals) break;
    if (touchedClubIds.has(buyer.club.id)) continue;
    const bRoster = buyer.rostersRef[buyer.club.id] ?? [];
    if (bRoster.length < 11) continue;

    const starters11 = bRoster.slice(0, 11);
    const weakest = [...starters11]
      .filter((p) => !movedPlayerIds.has(p.id) && !userOwnedIds.has(p.id))
      .sort((a, b) => a.ovr - b.ovr)[0];
    if (!weakest) continue;

    const needPos = weakest.position;
    const minTargetOvr = Math.max(81, weakest.ovr + 2);
    const maxTargetOvr = Math.min(89, Math.round(buyer.strength) + 5);

    const sellers = allClubRefs
      .filter(
        (s) =>
          s.club.id !== buyer.club.id &&
          !touchedClubIds.has(s.club.id) &&
          s.strength <= buyer.strength + 1,
      )
      .sort(() => rng() - 0.5)
      .slice(0, 18);

    for (const seller of sellers) {
      const sRoster = seller.rostersRef[seller.club.id] ?? [];
      const gkCount = sRoster.filter((p) => p.position === 'GK').length;
      const target = sRoster
        .filter(
          (p) =>
            !p.isLegend &&
            !userOwnedIds.has(p.id) &&
            !retiredSet.has(p.id) &&
            !movedPlayerIds.has(p.id) &&
            !isPlayerRetiringLocked(p) &&
            p.position === needPos &&
            p.ovr >= minTargetOvr &&
            p.ovr <= maxTargetOvr &&
            getPlayerAge(p) <= 31 &&
            (needPos !== 'GK' || gkCount >= 2 || sRoster.length >= 12),
        )
        .sort((a, b) => b.ovr - a.ovr)[0];

      if (target) {
        executeSwap(buyer, seller, target, weakest);
        break;
      }
    }
  }

  return {
    nextUserLeagueClubs: nextUserClubs,
    nextUserAiRosters: nextUserRosters,
    nextOtherLeagues: nextOther,
    transfers,
    rivalBetrayals,
  };
}
