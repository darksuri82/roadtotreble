import {
  CURATED_ATTRIBUTE_OVERRIDES,
  CURATED_CLASSIC_BY_NAME,
  CURATED_IQ_OVERRIDES,
} from '../data/attributeOverrides';
import { resolvePlayerAppearance } from './playerAppearanceEngine';
import type {
  GoalkeeperAttributes,
  Player,
  PlayerAttributes,
  PlaystyleId,
  ResolvedPlayerAttributes,
  SubPosition,
} from '../types/player';

/** v12.40.0: 필드 능력치 키 (`iq` = 판단·침착; v12.53.0 `pac` 속도 / `phy` 피지컬 분리 → 9대) */
export type FieldAttrKey = 'sho' | 'pas' | 'cro' | 'dri' | 'aer' | 'def' | 'pac' | 'phy' | 'iq';
/** v12.40.0: GK 6대 능력치 키 (`iq`는 필드와 같은 최상위 `attrs.iq`) */
export type GoalkeeperAttrKey = keyof GoalkeeperAttributes | 'iq';

function clampAttr(val: number): number {
  return Math.max(40, Math.min(99, Math.round(val)));
}

function hashPlayerId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededOffset(seed: number, salt: number, span = 2): number {
  const mixed = ((seed ^ (salt * 2654435761)) >>> 0) % (span * 2 + 1);
  return mixed - span;
}

export function getPrimarySubPosition(
  player: Pick<Player, 'position' | 'mainPositions'>,
): SubPosition {
  if (player.mainPositions && player.mainPositions.length > 0) {
    return player.mainPositions[0];
  }
  switch (player.position) {
    case 'GK':
      return 'GK';
    case 'DF':
      return 'CB';
    case 'MF':
      return 'CM';
    case 'FW':
    default:
      return 'ST';
  }
}

function getBaseSevenWeights(
  sub: SubPosition,
  playstyles?: readonly PlaystyleId[],
): Record<Exclude<FieldAttrKey, 'iq'>, number> {
  const ps = playstyles ? new Set(playstyles) : null;
  const isDeepPlaymaker = Boolean(ps?.has('deep_playmaker'));
  const isPlaymaker10 = Boolean(ps?.has('playmaker_10'));
  const isBallWinner = Boolean(ps?.has('ball_winner'));
  const isBoxToBox = Boolean(ps?.has('box_to_box'));
  const isLineBreaker = Boolean(ps?.has('line_breaker'));
  const isBallPlayingCb = Boolean(ps?.has('ball_playing_cb'));
  const isStopperCb = Boolean(ps?.has('stopper_cb'));

  switch (sub) {
    case 'ST':
      return { sho: 0.36, pas: 0.14, cro: 0.0, dri: 0.17, aer: 0.17, def: 0.0, pac: 0.10, phy: 0.06 };
    case 'LW':
    case 'RW':
    case 'LM':
    case 'RM':
      if ((isPlaymaker10 || isDeepPlaymaker) && !isLineBreaker && !isBoxToBox) {
        return { sho: 0.22, pas: 0.27, cro: 0.18, dri: 0.27, aer: 0.0, def: 0.0, pac: 0.05, phy: 0.01 };
      }
      return { sho: 0.20, pas: 0.20, cro: 0.17, dri: 0.29, aer: 0.0, def: 0.0, pac: 0.12, phy: 0.02 };
    case 'CAM':
      return { sho: 0.21, pas: 0.32, cro: 0.14, dri: 0.27, aer: 0.0, def: 0.0, pac: 0.04, phy: 0.02 };
    case 'CM':
      if ((isDeepPlaymaker || isPlaymaker10) && !isBoxToBox && !isBallWinner) {
        return { sho: 0.10, pas: 0.37, cro: 0.14, dri: 0.25, aer: 0.0, def: 0.10, pac: 0.02, phy: 0.02 };
      }
      return { sho: 0.11, pas: 0.31, cro: 0.08, dri: 0.20, aer: 0.0, def: 0.20, pac: 0.05, phy: 0.05 };
    case 'CDM':
      if (isDeepPlaymaker && !isBallWinner && !isBoxToBox) {
        // Regista / technical anchor (Pirlo, Pedri, Kimmich, Zubimendi)
        return { sho: 0.06, pas: 0.37, cro: 0.14, dri: 0.21, aer: 0.0, def: 0.18, pac: 0.01, phy: 0.03 };
      }
      if (isDeepPlaymaker && isBallWinner) {
        // Positional pivot / holding playmaker (Busquets, Rodri, Redondo)
        return { sho: 0.0, pas: 0.33, cro: 0.04, dri: 0.16, aer: 0.08, def: 0.34, pac: 0.01, phy: 0.04 };
      }
      return { sho: 0.0, pas: 0.21, cro: 0.0, dri: 0.10, aer: 0.14, def: 0.37, pac: 0.04, phy: 0.14 };
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      if (isDeepPlaymaker) {
        return { sho: 0.0, pas: 0.24, cro: 0.22, dri: 0.16, aer: 0.0, def: 0.26, pac: 0.08, phy: 0.04 };
      }
      return { sho: 0.0, pas: 0.16, cro: 0.20, dri: 0.16, aer: 0.0, def: 0.27, pac: 0.14, phy: 0.07 };
    case 'CB':
      if (isBallPlayingCb && !isStopperCb) {
        return { sho: 0.0, pas: 0.25, cro: 0.0, dri: 0.08, aer: 0.20, def: 0.37, pac: 0.04, phy: 0.06 };
      }
      return { sho: 0.0, pas: 0.15, cro: 0.0, dri: 0.0, aer: 0.25, def: 0.42, pac: 0.05, phy: 0.13 };
    case 'GK':
    default:
      return { sho: 0.0, pas: 0.15, cro: 0.0, dri: 0.0, aer: 0.25, def: 0.40, pac: 0.08, phy: 0.12 };
  }
}

/**
 * v12.40.0: 포지션별 IQ(판단·침착) 가중치 (`0.08..0.14`).
 * 빌드업·수비 조율 비중이 큰 피벗/센터백/플레이메이커일수록 높고, 순수 스피드·결정력 역할은 낮다.
 */
export function resolveIqPositionWeight(
  sub: SubPosition,
  playstyles?: readonly PlaystyleId[],
): number {
  const ps = playstyles ? new Set(playstyles) : null;
  const thinker =
    Boolean(ps?.has('deep_playmaker')) ||
    Boolean(ps?.has('playmaker_10')) ||
    Boolean(ps?.has('ball_playing_cb'));
  switch (sub) {
    case 'CDM':
      return thinker ? 0.14 : 0.12;
    case 'CM':
      return thinker ? 0.13 : 0.11;
    case 'CAM':
      return 0.12;
    case 'CB':
      return thinker ? 0.13 : 0.12;
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      return 0.10;
    case 'ST':
      return ps?.has('complete_forward') ? 0.10 : 0.08;
    case 'LW':
    case 'RW':
    case 'LM':
    case 'RM':
      return thinker ? 0.10 : 0.08;
    case 'GK':
    default:
      return 0.10;
  }
}

/**
 * Position weights for the field attributes (v12.40.0: `iq` added). v12.53.0: speed (`pac`) and
 * physical (`phy`) are separate and weighted the way real overall ratings weigh them — wide players and
 * full-backs lean on pace, anchors and centre-backs on strength, a central midfielder's rating barely
 * depends on either, and the share they gave up goes to passing / defending. The skill weights are
 * scaled by `1 - w_iq`, so the total stays `1.0`.
 */
export function getPositionWeights(
  sub: SubPosition,
  playstyles?: readonly PlaystyleId[],
): Record<FieldAttrKey, number> {
  const base = getBaseSevenWeights(sub, playstyles);
  const wIq = resolveIqPositionWeight(sub, playstyles);
  const k = 1 - wIq;
  return {
    sho: base.sho * k,
    pas: base.pas * k,
    cro: base.cro * k,
    dri: base.dri * k,
    aer: base.aer * k,
    def: base.def * k,
    pac: base.pac * k,
    phy: base.phy * k,
    iq: wIq,
  };
}

/** v12.40.0: GK 6대 능력치 가중치 (IQ `0.08` 편입, 합계 `1.0`) */
export const GK_OVR_WEIGHTS: Readonly<Record<GoalkeeperAttrKey, number>> = {
  div: 0.23,
  ref: 0.23,
  pos: 0.2,
  han: 0.16,
  kic: 0.1,
  iq: 0.08,
};

function weightedGoalkeeperFive(g: GoalkeeperAttributes): number {
  return g.div * 0.25 + g.ref * 0.25 + g.pos * 0.22 + g.han * 0.18 + g.kic * 0.10;
}

function weightedGoalkeeperSix(g: GoalkeeperAttributes, iq: number | undefined): number {
  const iqVal = typeof iq === 'number' ? iq : weightedGoalkeeperFive(g);
  return (
    g.div * GK_OVR_WEIGHTS.div +
    g.ref * GK_OVR_WEIGHTS.ref +
    g.pos * GK_OVR_WEIGHTS.pos +
    g.han * GK_OVR_WEIGHTS.han +
    g.kic * GK_OVR_WEIGHTS.kic +
    iqVal * GK_OVR_WEIGHTS.iq
  );
}

function weightedFieldSeven(attrs: PlayerAttributes, w: Record<FieldAttrKey, number>): number {
  return (
    attrs.sho * w.sho +
    attrs.pas * w.pas +
    attrs.cro * w.cro +
    attrs.dri * w.dri +
    attrs.aer * w.aer +
    attrs.def * w.def +
    resolveAttrPac(attrs) * w.pac +
    attrs.phy * w.phy
  );
}

/**
 * v12.53.0: speed of a stored sheet. A legacy sheet (no `pac`) still holds the old speed+physical
 * blend in `phy`, which is the best one-number read of its pace until `getPlayerAttributes` splits it.
 */
export function resolveAttrPac(attrs: Pick<PlayerAttributes, 'pac' | 'phy'>): number {
  return typeof attrs.pac === 'number' && Number.isFinite(attrs.pac) ? attrs.pac : attrs.phy;
}

/** Weighted field total; a missing `iq` (legacy save) falls back to the neutral seven-stat read. */
function weightedFieldEight(attrs: PlayerAttributes, w: Record<FieldAttrKey, number>): number {
  const seven = weightedFieldSeven(attrs, w);
  const iqVal = typeof attrs.iq === 'number' ? attrs.iq : seven / (1 - w.iq);
  return seven + iqVal * w.iq;
}

export function computePositionWeightedAttributeOvr(
  player: Pick<Player, 'position' | 'mainPositions'> & {
    playstyles?: readonly PlaystyleId[];
  },
  attrs: PlayerAttributes,
): number {
  if (player.position === 'GK' && attrs.gk) {
    return Math.round(weightedGoalkeeperSix(attrs.gk, attrs.iq));
  }
  const sub = getPrimarySubPosition(player);
  const w = getPositionWeights(sub, player.playstyles);
  return Math.round(weightedFieldEight(attrs, w));
}

/**
 * v12.48.0: brings a player's stored sub-attributes back in line with his OVR after a step that moved
 * only the OVR (a compact save ref restoring a grown / declined OVR, a legacy save whose growth patch
 * rolled the sub-attributes back). Within `minGap` nothing changes. `raiseOnly` never lowers a stat.
 * Legends keep their curated sheets. IQ is a read of the player and is never moved here.
 */
export function rebaseAttributesToOvr<P extends Player>(
  player: P,
  opts: { raiseOnly?: boolean; minGap?: number } = {},
): P {
  if (player.isLegend) return player;
  const attrs = getPlayerAttributes(player);
  const weighted = computePositionWeightedAttributeOvr(player, attrs);
  const gap = player.ovr - weighted;
  if (Math.abs(gap) < (opts.minGap ?? 2) || (opts.raiseOnly && gap <= 0)) return player;
  const normalized = normalizeToTargetOvr(player, attrs, 0.6);
  if (!opts.raiseOnly) return { ...player, attrs: { ...normalized, pac: normalized.pac ?? attrs.pac, iq: attrs.iq } };
  const gk =
    attrs.gk && normalized.gk
      ? {
          div: Math.max(attrs.gk.div, normalized.gk.div),
          han: Math.max(attrs.gk.han, normalized.gk.han),
          ref: Math.max(attrs.gk.ref, normalized.gk.ref),
          kic: Math.max(attrs.gk.kic, normalized.gk.kic),
          pos: Math.max(attrs.gk.pos, normalized.gk.pos),
        }
      : attrs.gk;
  return {
    ...player,
    attrs: {
      sho: Math.max(attrs.sho, normalized.sho),
      pas: Math.max(attrs.pas, normalized.pas),
      cro: Math.max(attrs.cro, normalized.cro),
      dri: Math.max(attrs.dri, normalized.dri),
      aer: Math.max(attrs.aer, normalized.aer),
      def: Math.max(attrs.def, normalized.def),
      pac: Math.max(attrs.pac, normalized.pac ?? attrs.pac),
      phy: Math.max(attrs.phy, normalized.phy),
      iq: attrs.iq,
      ...(gk ? { gk } : {}),
    },
  };
}

function normalizeToTargetOvr(
  player: Pick<Player, 'ovr' | 'position' | 'mainPositions' | 'isLegend'> & {
    playstyles?: readonly PlaystyleId[];
  },
  raw: PlayerAttributes,
  tolerance = 1.3,
): PlayerAttributes {
  const target = player.ovr;
  const maxCap = player.isLegend ? 99 : 97;
  const clampForTier = (v: number) => Math.max(40, Math.min(maxCap, Math.round(v)));

  if (player.position === 'GK' && raw.gk) {
    const gkCurrent = weightedGoalkeeperSix(raw.gk, raw.iq);
    const diff = target - gkCurrent;
    // IQ is held fixed, so the five keeper skills carry the whole correction (0.92 of the weight).
    const shift = Math.abs(diff) > tolerance ? (diff * 0.85) / 0.92 : 0;
    const gk: GoalkeeperAttributes = {
      div: clampForTier(raw.gk.div + shift),
      han: clampForTier(raw.gk.han + shift),
      ref: clampForTier(raw.gk.ref + shift),
      kic: clampForTier(raw.gk.kic + shift * 0.6),
      pos: clampForTier(raw.gk.pos + shift),
    };
    return {
      sho: clampForTier(raw.sho),
      pas: clampForTier(raw.pas),
      cro: clampForTier(raw.cro),
      dri: clampForTier(raw.dri),
      aer: clampForTier(raw.aer),
      def: clampForTier(raw.def),
      pac: clampForTier(resolveAttrPac(raw)),
      phy: clampForTier(raw.phy),
      ...(typeof raw.iq === 'number' ? { iq: clampAttr(raw.iq) } : {}),
      gk,
    };
  }

  const sub = getPrimarySubPosition(player);
  const w = getPositionWeights(sub, player.playstyles);
  // v12.40.0: IQ is never moved by the normaliser (it is a read of the player, not a filler);
  // the seven skills absorb the correction, scaled up by 1 / (1 - w_iq).
  const iqFixed = typeof raw.iq === 'number' ? clampAttr(raw.iq) : undefined;
  const iqScale = iqFixed === undefined ? 1 : 1 / (1 - w.iq);
  let copy: PlayerAttributes = {
    sho: clampForTier(raw.sho),
    pas: clampForTier(raw.pas),
    cro: clampForTier(raw.cro),
    dri: clampForTier(raw.dri),
    aer: clampForTier(raw.aer),
    def: clampForTier(raw.def),
    pac: clampForTier(resolveAttrPac(raw)),
    phy: clampForTier(raw.phy),
    ...(iqFixed !== undefined ? { iq: iqFixed } : {}),
  };

  for (let iter = 0; iter < 4; iter += 1) {
    const weighted = weightedFieldEight(copy, w);
    const delta = (target - weighted) * iqScale;
    if (Math.abs(delta) <= tolerance) break;
    // Speed and strength are reads of the athlete (v12.53.0: real-evaluation sheets) - they absorb
    // only a small share of a correction; the football skills carry it.
    const pacFactor = w.pac >= 0.1 ? 0.45 : 0.15;
    const phyFactor = w.phy >= 0.1 ? 0.45 : 0.15;
    copy = {
      sho: clampForTier(copy.sho + delta * (w.sho > 0 ? 0.95 : 0.25)),
      pas: clampForTier(copy.pas + delta * (w.pas > 0 ? 0.95 : 0.25)),
      cro: clampForTier(copy.cro + delta * (w.cro > 0 ? 0.95 : 0.25)),
      dri: clampForTier(copy.dri + delta * (w.dri > 0 ? 0.95 : 0.25)),
      aer: clampForTier(copy.aer + delta * (w.aer > 0 ? 0.95 : 0.20)),
      def: clampForTier(copy.def + delta * (w.def > 0 ? 0.95 : 0.18)),
      pac: clampForTier(resolveAttrPac(copy) + delta * pacFactor),
      phy: clampForTier(copy.phy + delta * phyFactor),
      ...(iqFixed !== undefined ? { iq: iqFixed } : {}),
    };
  }

  return copy;
}

function deriveAttributesFromArchetype(player: Player): PlayerAttributes {
  const seed = hashPlayerId(player.id);
  const ovr = player.ovr;
  const sub = getPrimarySubPosition(player);
  const ps = new Set(player.playstyles);
  const hasWideMain = player.mainPositions.some((m) =>
    ['LW', 'RW', 'LM', 'RM', 'LWB', 'RWB'].includes(m),
  );
  const hasCamMain = player.mainPositions.includes('CAM');
  const hasStMain = player.mainPositions.includes('ST');

  if (player.position === 'GK') {
    const isSweeper = ps.has('sweeper_keeper');
    const isStopper = ps.has('shot_stopper');
    const div = clampAttr(ovr + (isStopper ? 2 : 0) + seededOffset(seed, 1, 1));
    const ref = clampAttr(ovr + (isStopper ? 3 : 1) + seededOffset(seed, 2, 1));
    const han = clampAttr(ovr - 1 + seededOffset(seed, 3, 2));
    const pos = clampAttr(ovr + (isSweeper ? 1 : 0) + seededOffset(seed, 4, 1));
    const kic = clampAttr(
      ovr + (isSweeper ? 4 : -5) + seededOffset(seed, 5, 2),
    );
    const gkRaw: PlayerAttributes = {
      sho: clampAttr(36 + seededOffset(seed, 6, 4)),
      pas: clampAttr(isSweeper ? ovr - 4 : ovr - 13),
      cro: clampAttr(isSweeper ? ovr - 14 : ovr - 22),
      dri: clampAttr(isSweeper ? ovr - 16 : ovr - 24),
      aer: clampAttr(ovr - 1 + seededOffset(seed, 7, 2)),
      def: clampAttr(ovr + seededOffset(seed, 8, 1)),
      // v12.53.0 keepers: real-evaluation pace sits far below outfielders (EA keepers ~45-70)
      pac: clampAttr(ovr - 25 + (isSweeper ? 3 : 0) + seededOffset(seed, 10, 3)),
      phy: clampAttr(ovr - 3 + seededOffset(seed, 9, 2)),
      gk: { div, han, ref, kic, pos },
    };
    return normalizeToTargetOvr(player, { ...gkRaw, iq: derivePlayerIq(player, gkRaw) });
  }

  // Base profile by primary sub-position
  let sho = ovr - 10;
  let pas = ovr - 6;
  let cro = ovr - 10;
  let dri = ovr - 6;
  let aer = ovr - 10;
  let def = ovr - 12;
  let phy = ovr - 4;
  let pac = ovr - 4;

  switch (sub) {
    case 'ST':
      sho = ovr + 2;
      pas = ovr - 9;
      cro = ovr - 16;
      dri = ovr - 3;
      aer = ovr - 2;
      def = Math.max(42, player.def - 3);
      pac = ovr - 1;
      phy = ovr - 1;
      break;
    case 'LW':
    case 'RW':
      sho = ovr - 2;
      pas = ovr - 3;
      cro = ovr - 2;
      dri = ovr + 3;
      aer = ovr - 22;
      def = Math.max(44, player.def - 2);
      pac = ovr + 1;
      phy = ovr - 8;
      break;
    case 'LM':
    case 'RM':
      sho = ovr - 4;
      pas = ovr - 2;
      cro = ovr + 1;
      dri = ovr + 2;
      aer = ovr - 18;
      def = Math.max(52, player.def);
      pac = ovr;
      phy = ovr - 6;
      break;
    case 'CAM':
      sho = ovr - 3;
      pas = ovr + 4;
      cro = ovr - 2;
      dri = ovr + 3;
      aer = ovr - 22;
      def = Math.max(48, player.def - 5);
      pac = ovr - 6;
      phy = ovr - 12;
      break;
    case 'CM':
      sho = ovr - 7;
      pas = ovr + 3;
      cro = ovr - 4;
      dri = ovr;
      aer = ovr - 12;
      def = ovr - 4;
      pac = ovr - 6;
      phy = ovr - 4;
      break;
    case 'CDM':
      sho = ovr - 13;
      pas = ovr + 1;
      cro = ovr - 10;
      dri = ovr - 3;
      aer = ovr - 6;
      def = ovr + 2;
      pac = ovr - 8;
      phy = ovr;
      break;
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      sho = ovr - 15;
      pas = ovr - 3;
      cro = ovr;
      dri = ovr - 2;
      aer = ovr - 11;
      def = ovr;
      pac = ovr + 2;
      phy = ovr - 5;
      break;
    case 'CB':
    default:
      sho = ovr - 25;
      pas = ovr - 8;
      cro = ovr - 22;
      dri = ovr - 14;
      aer = ovr + 2;
      def = ovr + 2;
      pac = ovr - 7;
      phy = ovr + 2;
      break;
  }

  // Playstyle modifiers (archetype shaping across all 5 leagues & classics)
  if (ps.has('poacher')) {
    sho += 4;
    aer += 3;
    pas -= 4;
    cro -= 5;
  }
  if (ps.has('complete_forward')) {
    sho += 2;
    aer += 3;
    phy += 3;
    pas += 2;
  }
  if (ps.has('line_breaker')) {
    pac += 5;
    sho += 1;
    dri += 1;
  }
  if (ps.has('inverted_winger')) {
    dri += 3;
    sho += 2;
    pas += 1;
  }
  if (ps.has('classic_winger')) {
    cro += 5;
    dri += 3;
    pac += 3;
    sho -= 2;
  }
  if (ps.has('playmaker_10')) {
    pas += 5;
    cro += 3;
    dri += 3;
    if (!ps.has('line_breaker') && !ps.has('box_to_box')) {
      phy -= 5;
      pac -= 2;
      aer -= 4;
    }
    if (hasWideMain) {
      // Creative winger archetype (e.g., Yamal/Olise/Saka/Kvara type across leagues)
      pas += 2;
      cro += 2;
    }
  }
  if (ps.has('deep_playmaker')) {
    pas += 7;
    cro += 3;
    dri += 2;
    sho -= 3;
    if (!ps.has('box_to_box') && !ps.has('line_breaker')) {
      phy -= 5;
      pac -= 4;
      aer -= 4;
    }
  }
  if (ps.has('box_to_box')) {
    phy += 4;
    pac += 1;
    sho += 2;
    def += 1;
  }
  if (ps.has('ball_winner')) {
    def += 4;
    // Technical pivots (deep_playmaker + ball_winner, e.g. Busquets/Rodri) rely on
    // positioning & reading rather than pure sprint/physicality like pure destroyers.
    if (ps.has('deep_playmaker')) {
      phy -= 1;
      aer += 1;
    } else {
      phy += 5;
      aer += 2;
    }
    sho -= 3;
  }
  if (ps.has('attacking_wingback')) {
    cro += 4;
    pac += 4;
    dri += 2;
    pas += 1;
  }
  if (ps.has('ball_playing_cb')) {
    pas += 6;
    dri += 4;
    if (!ps.has('stopper_cb')) {
      phy -= 2;
    }
  }
  if (ps.has('stopper_cb')) {
    def += 2;
    aer += 4;
    phy += 4;
    pac -= 1;
  }

  // Hybrid multi-position bonuses
  if (hasStMain && hasWideMain) {
    dri += 2;
    pac += 2;
  }
  if (hasCamMain && hasWideMain) {
    pas += 2;
    cro += 2;
  }

  // v12.53.0 body: frame from the player's height, a teenager still filling out, a veteran's legs
  const frame = resolvePlayerAppearance(player).height;
  if (frame === 'L') {
    phy += 3;
    pac -= 2;
  } else if (frame === 'S') {
    phy -= 3;
    pac += 2;
  }
  const age = player.age ?? 25;
  if (age <= 20) {
    phy -= 3;
    pac += 1;
  } else if (age >= 31) {
    pac -= Math.min(6, age - 30);
  }

  // Subtle deterministic variation per player ID
  const raw: PlayerAttributes = {
    sho: clampAttr(sho + seededOffset(seed, 11, 2)),
    pas: clampAttr(pas + seededOffset(seed, 13, 2)),
    cro: clampAttr(cro + seededOffset(seed, 17, 2)),
    dri: clampAttr(dri + seededOffset(seed, 19, 2)),
    aer: clampAttr(aer + seededOffset(seed, 23, 2)),
    def: clampAttr(def + seededOffset(seed, 29, 2)),
    pac: clampAttr(pac + seededOffset(seed, 41, 2)),
    phy: clampAttr(phy + seededOffset(seed, 31, 2)),
  };

  return normalizeToTargetOvr(player, { ...raw, iq: derivePlayerIq(player, raw) });
}

// ============================================================================
// v12.40.0 — IQ (판단·침착): 나이 경향 + 조숙한 축구 천재 예외
// ============================================================================

/** 이 나이 이하에서 영재 보호가 검토된다 */
export const IQ_PRODIGY_MAX_AGE = 22;
/** 22세 이하라도 이 OVR 이상이면 이미 판단이 완성된 선수로 본다 */
export const IQ_PRODIGY_OVR_GATE = 82;
/** 지능형 플레이스타일 + 이 패스/수비 이상이면 OVR이 조금 낮아도 영재로 본다 */
export const IQ_PRODIGY_READ_GATE = 80;
/** 유스 '축구 도사' 잠재 보정 (나이 감점 대신 가산) */
export const YOUTH_IQ_PRODIGY_BONUS = 7;
/** 판단형(지능형) 플레이스타일 */
export const IQ_THINKER_PLAYSTYLES: readonly PlaystyleId[] = [
  'playmaker_10',
  'deep_playmaker',
  'ball_playing_cb',
  'complete_forward',
];

const IQ_PLAYSTYLE_BONUS: Partial<Record<PlaystyleId, number>> = {
  deep_playmaker: 2,
  playmaker_10: 2,
  ball_playing_cb: 2,
  complete_forward: 1,
  ball_winner: 1,
  stopper_cb: 1,
  poacher: 1,
};
/** 포지션 읽기가 OVR에서 벗어난 만큼 반영하는 비율 */
const IQ_READ_BLEND = 0.35;

/**
 * 일반 경향(경험 곡선): 17~20세는 OVR 대비 `-6..-4`, 21~22세 `-3..-2`, 25~28세 `0`,
 * 30세 이상은 경험·침착 보정 `+2..+5`. 영재 예외는 `derivePlayerIq`에서 따로 상쇄한다.
 */
export function resolveIqAgeTendency(age: number | undefined): number {
  if (age === undefined || !Number.isFinite(age)) return 0;
  const a = Math.round(age);
  if (a <= 18) return -6;
  if (a === 19) return -5;
  if (a === 20) return -4;
  if (a === 21) return -3;
  if (a === 22) return -2;
  if (a <= 24) return -1;
  if (a <= 28) return 0;
  if (a === 29) return 1;
  if (a <= 31) return 2;
  if (a <= 33) return 3;
  if (a <= 35) return 4;
  return 5;
}

/**
 * 조숙한 축구 천재 판정 — 22세 이하이면서 이미 OVR 82 이상이거나,
 * 지능형 플레이스타일과 높은 패스/수비 읽기(80+)를 갖춘 선수.
 */
export function isFootballProdigy(
  player: Pick<Player, 'ovr' | 'age' | 'playstyles'>,
  attrs: Pick<PlayerAttributes, 'pas' | 'def'>,
): boolean {
  if (player.age === undefined || !Number.isFinite(player.age)) return false;
  if (player.age > IQ_PRODIGY_MAX_AGE) return false;
  if (player.ovr >= IQ_PRODIGY_OVR_GATE) return true;
  const thinker = player.playstyles.some((ps) => IQ_THINKER_PLAYSTYLES.includes(ps));
  return thinker && Math.max(attrs.pas, attrs.def) >= IQ_PRODIGY_READ_GATE;
}

function resolveIqPositionRead(
  player: Pick<Player, 'position' | 'mainPositions'>,
  attrs: PlayerAttributes,
): number {
  if (player.position === 'GK') {
    const g = attrs.gk;
    if (!g) return attrs.def;
    return g.pos * 0.6 + g.han * 0.25 + g.kic * 0.15;
  }
  switch (getPrimarySubPosition(player)) {
    case 'CB':
      return attrs.def * 0.55 + attrs.pas * 0.25 + attrs.aer * 0.2;
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      return attrs.def * 0.45 + attrs.pas * 0.35 + attrs.cro * 0.2;
    case 'CDM':
      return attrs.pas * 0.45 + attrs.def * 0.45 + attrs.dri * 0.1;
    case 'CM':
      return attrs.pas * 0.55 + attrs.def * 0.25 + attrs.dri * 0.2;
    case 'CAM':
      return attrs.pas * 0.6 + attrs.dri * 0.25 + attrs.sho * 0.15;
    case 'LW':
    case 'RW':
    case 'LM':
    case 'RM':
      return attrs.pas * 0.45 + attrs.dri * 0.3 + attrs.sho * 0.25;
    case 'ST':
    default:
      return attrs.sho * 0.45 + attrs.pas * 0.35 + attrs.dri * 0.2;
  }
}

/**
 * v12.40.0: 결정적 IQ(판단·침착) 산출.
 * `0.55 × OVR + 0.45 × 포지션 읽기 + 플레이스타일 + 나이 경향 + ID 지터(±2)`,
 * 조숙한 천재는 나이 감점을 면제(+완성도 보너스)하고, 실존 영재·축구 도사는 `CURATED_IQ_OVERRIDES`가 우선한다.
 */
export function derivePlayerIq(player: Player, attrs: PlayerAttributes): number {
  const curated = CURATED_IQ_OVERRIDES[player.id];
  if (typeof curated === 'number') return clampAttr(curated);

  const read = resolveIqPositionRead(player, attrs);
  let styleBonus = 0;
  for (const ps of player.playstyles) styleBonus += IQ_PLAYSTYLE_BONUS[ps] ?? 0;
  styleBonus = Math.min(3, styleBonus);

  let ageTerm = resolveIqAgeTendency(player.age);
  if (player.youthIqProdigy) {
    // 유스 '축구 도사' 잠재: 17세 전후라도 OVR을 웃도는 판단력으로 출발
    ageTerm = YOUTH_IQ_PRODIGY_BONUS;
  } else if (isFootballProdigy(player, attrs)) {
    // 영재 예외: 나이 감점을 상쇄하고 이미 증명된 완성도만큼 소폭 가산
    ageTerm = player.ovr >= 86 ? 2 : 1;
  }

  const jitter = seededOffset(hashPlayerId(player.id), 37, 2);
  const cap = player.isLegend ? 99 : 97;
  const raw = player.ovr + (read - player.ovr) * IQ_READ_BLEND + styleBonus + ageTerm + jitter;
  return Math.max(40, Math.min(cap, Math.round(raw)));
}

/** OVR 정합성 가드 여유 (반올림 후 `±2` 보장) */
const IQ_OVR_COHERENCE_MARGIN = 2.3;

/**
 * v12.40.0: 이미 고정된 7개 능력치(DB JSON · 구버전 세이브)에 IQ를 보간할 때,
 * 포지션 가중 OVR이 `player.ovr ± 2`를 벗어나지 않는 범위로만 IQ를 허용한다(극단값에서만 작동).
 */
export function clampIqForOvrCoherence(
  player: Pick<Player, 'ovr' | 'position' | 'mainPositions' | 'playstyles'>,
  attrs: PlayerAttributes,
  iq: number,
): number {
  let rest: number;
  let wIq: number;
  if (player.position === 'GK') {
    const g = attrs.gk;
    if (!g) return iq;
    rest =
      g.div * GK_OVR_WEIGHTS.div +
      g.ref * GK_OVR_WEIGHTS.ref +
      g.pos * GK_OVR_WEIGHTS.pos +
      g.han * GK_OVR_WEIGHTS.han +
      g.kic * GK_OVR_WEIGHTS.kic;
    wIq = GK_OVR_WEIGHTS.iq;
  } else {
    const w = getPositionWeights(getPrimarySubPosition(player), player.playstyles);
    rest = weightedFieldSeven(attrs, w);
    wIq = w.iq;
  }
  const lo = Math.ceil((player.ovr - IQ_OVR_COHERENCE_MARGIN - rest) / wIq);
  const hi = Math.floor((player.ovr + IQ_OVR_COHERENCE_MARGIN - rest) / wIq);
  if (lo > hi) return iq;
  return Math.max(40, Math.min(99, Math.max(lo, Math.min(hi, iq))));
}

const ATTRIBUTE_CACHE = new Map<string, ResolvedPlayerAttributes>();
/** v12.40.0: 저장된 `attrs`(구버전 세이브 · DB JSON)에 IQ/GK를 보간한 결과 — 같은 객체에는 같은 참조를 돌려준다 */
const RESOLVED_ATTRS_CACHE = new WeakMap<PlayerAttributes, ResolvedPlayerAttributes>();

function hasResolvedIq(attrs: PlayerAttributes): attrs is PlayerAttributes & { iq: number } {
  return typeof attrs.iq === 'number' && Number.isFinite(attrs.iq);
}

function hasResolvedPac(attrs: PlayerAttributes): attrs is PlayerAttributes & { pac: number } {
  return typeof attrs.pac === 'number' && Number.isFinite(attrs.pac);
}

function hasResolvedSheet(attrs: PlayerAttributes): attrs is ResolvedPlayerAttributes {
  return hasResolvedIq(attrs) && hasResolvedPac(attrs);
}

// ============================================================================
// v12.53.0 — 속도(PAC) / 피지컬(PHY) 분리: 구버전 시트의 `phy`(스피드+피지컬)를 나누는 규칙
// ============================================================================

const LEGACY_PACE_LEAN_BY_POSITION: Partial<Record<SubPosition, number>> = {
  LW: 6,
  RW: 6,
  LM: 5,
  RM: 5,
  LWB: 5,
  RWB: 5,
  LB: 4,
  RB: 4,
  CAM: 2,
  ST: 0,
  CM: 0,
  CDM: -4,
  CB: -6,
};

const LEGACY_PACE_LEAN_BY_STYLE: Partial<Record<PlaystyleId, number>> = {
  line_breaker: 5,
  classic_winger: 3,
  attacking_wingback: 3,
  inverted_winger: 1,
  poacher: 1,
  playmaker_10: 1,
  complete_forward: -2,
  stopper_cb: -3,
  ball_winner: -2,
  box_to_box: -1,
};

/**
 * v12.53.0: splits a legacy one-number `phy` (speed + physical) into `pac` / `phy`.
 * Lean (+ = quicker than strong): position, playstyles, frame (height tier) and age (a teenager is
 * quick but light; past 30 pace fades a little while strength holds). The stronger side keeps the old
 * number (+a quarter of the lean), the other side gives up the lean — the old rating read the dominant trait.
 */
export function splitLegacyPacePhysical(
  player: Pick<Player, 'id' | 'position' | 'mainPositions' | 'playstyles' | 'age' | 'nationalityCode'> &
    Partial<Pick<Player, 'isLegend'>>,
  legacyPhy: number,
): { pac: number; phy: number } {
  const cap = player.isLegend ? 99 : 97;
  const clampTier = (v: number) => Math.max(40, Math.min(cap, Math.round(v)));
  if (player.position === 'GK') {
    return { pac: clampTier(legacyPhy - 22), phy: clampTier(legacyPhy) };
  }
  let lean = LEGACY_PACE_LEAN_BY_POSITION[getPrimarySubPosition(player)] ?? 0;
  for (const ps of player.playstyles ?? []) lean += LEGACY_PACE_LEAN_BY_STYLE[ps] ?? 0;
  const frame = resolvePlayerAppearance(player as Player).height;
  lean += frame === 'S' ? 3 : frame === 'L' ? -3 : 0;
  const age = player.age ?? 25;
  if (age <= 21) lean += 22 - age;
  else if (age >= 31) lean -= age - 30;
  lean = Math.max(-16, Math.min(16, lean));
  const h = Math.abs(lean) * 0.7;
  return lean >= 0
    ? { pac: clampTier(legacyPhy + h * 0.25), phy: clampTier(legacyPhy - h) }
    : { pac: clampTier(legacyPhy - h), phy: clampTier(legacyPhy + h * 0.25) };
}

/**
 * v12.53.0: a saved sheet from before the split (grown / declined since the catalog) takes the catalog's
 * real-evaluation speed and strength, moved by the growth the sheet's football skills show.
 */
export function adoptCanonicalPacePhysical(
  stored: PlayerAttributes,
  canonical: PlayerAttributes,
): PlayerAttributes {
  if (hasResolvedPac(stored) || !hasResolvedPac(canonical)) return stored;
  const keys = ['sho', 'pas', 'cro', 'dri', 'aer', 'def'] as const;
  let growth = 0;
  for (const k of keys) growth += stored[k] - canonical[k];
  growth = Math.round(growth / keys.length);
  return {
    ...stored,
    pac: clampAttr(canonical.pac + growth),
    phy: clampAttr(canonical.phy + growth),
  };
}

/**
 * Returns the 8 core field sub-attributes (+ 5 GK skills for goalkeepers, whose 6th stat is the shared `iq`)
 * for any player in the game.
 * - Uses curated profile when defined, or derives deterministically from archetype.
 * - Legacy saves without `attrs.iq` get a deterministic `derivePlayerIq` fill (never `NaN` / `undefined`).
 * - Guarantees position-weighted OVR consistency within ±2 of `player.ovr`.
 */
export function getPlayerAttributes(player: Player): ResolvedPlayerAttributes {
  const stored = player.attrs;
  if (stored && typeof stored.sho === 'number') {
    const needsGk = player.position === 'GK' && !stored.gk;
    if (!needsGk && hasResolvedSheet(stored)) return stored;
    const hit = RESOLVED_ATTRS_CACHE.get(stored);
    if (hit) return hit;
    const withGk: PlayerAttributes = needsGk
      ? { ...stored, gk: deriveAttributesFromArchetype(player).gk }
      : stored;
    // v12.53.0: a legacy sheet (speed + physical in one `phy`) is split deterministically
    const withPac: PlayerAttributes & { pac: number } = hasResolvedPac(withGk)
      ? withGk
      : { ...withGk, ...splitLegacyPacePhysical(player, withGk.phy) };
    const resolved: ResolvedPlayerAttributes = hasResolvedIq(withPac)
      ? { ...withPac }
      : { ...withPac, iq: clampIqForOvrCoherence(player, withPac, derivePlayerIq(player, withPac)) };
    RESOLVED_ATTRS_CACHE.set(stored, resolved);
    return resolved;
  }

  const cacheKey = `${player.id}:${player.ovr}:${player.position}`;
  const cached = ATTRIBUTE_CACHE.get(cacheKey);
  if (cached) return cached;

  const curatedRaw =
    CURATED_ATTRIBUTE_OVERRIDES[player.id] ??
    (player.isLegend ? CURATED_CLASSIC_BY_NAME[player.name] : undefined);
  const curated =
    curatedRaw && !hasResolvedPac(curatedRaw)
      ? { ...curatedRaw, ...splitLegacyPacePhysical(player, curatedRaw.phy) }
      : curatedRaw;
  const normalized = curated
    ? normalizeToTargetOvr(
        player,
        hasResolvedIq(curated) ? curated : { ...curated, iq: derivePlayerIq(player, curated) },
        1.5,
      )
    : deriveAttributesFromArchetype(player);
  const withPac: PlayerAttributes & { pac: number } = hasResolvedPac(normalized)
    ? normalized
    : { ...normalized, pac: resolveAttrPac(normalized) };
  const computed: ResolvedPlayerAttributes = hasResolvedIq(withPac)
    ? withPac
    : { ...withPac, iq: derivePlayerIq(player, withPac) };

  ATTRIBUTE_CACHE.set(cacheKey, computed);
  return computed;
}

/**
 * Scales a player's sub-attributes according to their live effective OVR
 * (reflecting synergy, morale, injury play-through penalty, or fatigue).
 */
export function getEffectivePlayerAttributes(
  player: Player,
  effectiveOvr?: number,
): ResolvedPlayerAttributes {
  const base = getPlayerAttributes(player);
  if (effectiveOvr === undefined || effectiveOvr === player.ovr) {
    return base;
  }
  const delta = effectiveOvr - player.ovr;
  const gk = base.gk
    ? {
        div: clampAttr(base.gk.div + delta),
        han: clampAttr(base.gk.han + delta),
        ref: clampAttr(base.gk.ref + delta),
        kic: clampAttr(base.gk.kic + delta),
        pos: clampAttr(base.gk.pos + delta),
      }
    : undefined;

  return {
    sho: clampAttr(base.sho + delta),
    pas: clampAttr(base.pas + delta),
    cro: clampAttr(base.cro + delta),
    dri: clampAttr(base.dri + delta),
    aer: clampAttr(base.aer + delta),
    def: clampAttr(base.def + delta),
    pac: clampAttr(base.pac + delta),
    phy: clampAttr(base.phy + delta),
    // 판단·침착은 컨디션 변동을 절반 남짓만 받는다
    iq: clampAttr(base.iq + delta * 0.6),
    gk,
  };
}

export interface PlayerArchetypeProfile {
  tag: string;
  badgeClass: string;
  description: string;
  topStats: { key: string; label: string; value: number }[];
}

/** v12.40.0: 필드 능력치 (v12.53.0: 속도 PAC / 피지컬 PHY 분리 → 9대 · 3×3 · 정9각 레이더) */
export const FIELD_ATTR_META: {
  key: FieldAttrKey;
  shortLabel: string;
  fullLabel: string;
}[] = [
  { key: 'sho', shortLabel: 'SHO', fullLabel: '슈팅/결정력' },
  { key: 'pas', shortLabel: 'PAS', fullLabel: '패스/시야' },
  { key: 'cro', shortLabel: 'CRO', fullLabel: '크로스/킥' },
  { key: 'dri', shortLabel: 'DRI', fullLabel: '드리블/돌파' },
  { key: 'aer', shortLabel: 'AER', fullLabel: '헤더/공중볼' },
  { key: 'def', shortLabel: 'DEF', fullLabel: '수비/태클' },
  { key: 'pac', shortLabel: 'PAC', fullLabel: '속도' },
  { key: 'phy', shortLabel: 'PHY', fullLabel: '피지컬' },
  { key: 'iq', shortLabel: 'IQ', fullLabel: '판단/침착' },
];

/** v12.40.0: GK 6대 능력치 (3×2 대칭 · 정6각 레이더) — `iq`는 최상위 `attrs.iq` */
export const GK_ATTR_META: {
  key: GoalkeeperAttrKey;
  shortLabel: string;
  fullLabel: string;
}[] = [
  { key: 'div', shortLabel: 'DIV', fullLabel: '다이빙' },
  { key: 'han', shortLabel: 'HAN', fullLabel: '핸들링' },
  { key: 'ref', shortLabel: 'REF', fullLabel: '반사신경' },
  { key: 'kic', shortLabel: 'KIC', fullLabel: '킥/빌드업' },
  { key: 'pos', shortLabel: 'POS', fullLabel: '위치선정' },
  { key: 'iq', shortLabel: 'IQ', fullLabel: '판단/침착' },
];

/** v12.40.0: 필드 능력치 값 (구버전 `attrs`의 빈 `iq`는 중립 읽기로 대체) */
export function readFieldAttr(attrs: PlayerAttributes, key: FieldAttrKey): number {
  if (key === 'iq') {
    if (typeof attrs.iq === 'number') return attrs.iq;
    return Math.round((attrs.pas + attrs.def + attrs.dri) / 3);
  }
  if (key === 'pac') return resolveAttrPac(attrs);
  return attrs[key];
}

/** v12.40.0: GK 능력치 값 (`iq`는 최상위에서 읽음) */
export function readGoalkeeperAttr(attrs: PlayerAttributes, key: GoalkeeperAttrKey): number {
  if (key === 'iq') return readFieldAttr(attrs, 'iq');
  const g = attrs.gk;
  return g ? g[key] : attrs.def;
}

export function getPlayerArchetypeProfile(
  player: Player,
): PlayerArchetypeProfile {
  const attrs = getPlayerAttributes(player);
  const sub = getPrimarySubPosition(player);

  if (player.position === 'GK' && attrs.gk) {
    const g = attrs.gk;
    const isSweeper =
      player.playstyles.includes('sweeper_keeper') || g.kic >= g.div - 2;
    const sorted = GK_ATTR_META.map((m) => ({
      key: m.shortLabel,
      label: m.fullLabel,
      value: readGoalkeeperAttr(attrs, m.key),
    })).sort((a, b) => b.value - a.value);

    return {
      tag: isSweeper ? '스위퍼 키퍼' : '슈퍼 세이브 수문장',
      badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      description: isSweeper
        ? '정교한 킥(KIC)과 넓은 커버 범위로 후방 빌드업의 시발점이 되는 현대형 골키퍼'
        : '압도적인 반사신경(REF)과 다이빙(DIV)으로 결정적 1대1·중거리 슛을 막아내는 수문장',
      topStats: sorted.slice(0, 2),
    };
  }

  const sortedField = FIELD_ATTR_META.map((m) => ({
    key: m.shortLabel,
    label: m.fullLabel,
    value: readFieldAttr(attrs, m.key),
  })).sort((a, b) => b.value - a.value);

  const isWinger = ['LW', 'RW', 'LM', 'RM'].includes(sub);

  if (sub === 'ST') {
    if (attrs.pas >= attrs.sho - 8 && player.playstyles.includes('playmaker_10')) {
      return {
        tag: '완성형 연계 스트라이커',
        badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
        description:
          '최정상급 결정력(SHO)·공중볼(AER)에 더해 2선 스루패스 연계(PAS)까지 수행하는 올라운드 9번',
        topStats: sortedField.slice(0, 2),
      };
    }
    if (attrs.aer >= attrs.dri + 4) {
      return {
        tag: '타겟형 정통 9번',
        badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
        description:
          '압도적인 골 결정력(SHO)과 타점 높은 헤더(AER)·몸싸움(PHY)으로 박스를 지배하는 스트라이커',
        topStats: sortedField.slice(0, 2),
      };
    }
    return {
      tag: '침투형 라인브레이커',
      badgeClass: 'border-orange-400/40 bg-orange-500/15 text-orange-200',
      description:
        '폭발적인 속도(PAC)와 드리블(DRI)·마무리(SHO)로 수비 뒷공간을 허무는 침투형 공격수',
      topStats: sortedField.slice(0, 2),
    };
  }

  if (isWinger) {
    if (attrs.pas >= 87 && attrs.cro >= 87) {
      return {
        tag: '크랙 & 찬스메이커 윙어',
        badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
        description:
          '화려한 드리블(DRI)과 날카로운 크로스(CRO)·킬패스(PAS), 컷인 감아차기(SHO)를 모두 갖춘 측면 에이스',
        topStats: sortedField.slice(0, 2),
      };
    }
    if (attrs.dri >= attrs.sho + 8) {
      return {
        tag: '폭발적 크랙 드리블러',
        badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
        description:
          '최상위 1대1 드리블(DRI)과 스피드(PAC)로 측면 수비를 허물어 원맨 돌파·컷백·PK를 만드는 크랙',
        topStats: sortedField.slice(0, 2),
      };
    }
    return {
      tag: '인사이드 포워드',
      badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      description:
        '측면에서 하프스페이스로 파고들어 감아차기(SHO)와 컷백(CRO)으로 득점·도움을 생산하는 윙어',
      topStats: sortedField.slice(0, 2),
    };
  }

  if (sub === 'CAM') {
    return {
      tag: '마에스트로 찬스메이커',
      badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      description:
        '정교한 스루패스(PAS)와 탈압박(DRI), 2선 중거리 슈팅(SHO)으로 공격을 지휘하는 10번 플레이메이커',
      topStats: sortedField.slice(0, 2),
    };
  }

  if (sub === 'CM' || sub === 'CDM') {
    if (attrs.pas >= attrs.def + 4) {
      return {
        tag: '딥라잉 빌드업 코어',
        badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
        description:
          '후방과 중원에서 높은 패스 정확도(PAS)와 시야로 빌드업과 대각선 반대전환을 주도하는 사령관',
        topStats: sortedField.slice(0, 2),
      };
    }
    if (attrs.def >= attrs.pas + 2) {
      return {
        tag: '중원 볼위너 홀딩',
        badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
        description:
          '강력한 태클(DEF)과 피지컬(PHY)로 상대 역습을 차단하고 공수 균형을 잡는 수비형 미드필더',
        topStats: sortedField.slice(0, 2),
      };
    }
    return {
      tag: '박스 투 박스 엔진',
      badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      description:
        '왕성한 기동력(PAC·PHY)과 공수 밸런스(PAS·DEF·SHO)로 전방 압박과 2선 침투를 겸하는 전천후 미드필더',
      topStats: sortedField.slice(0, 2),
    };
  }

  if (['LB', 'RB', 'LWB', 'RWB'].includes(sub)) {
    if (attrs.cro >= attrs.def + 2) {
      return {
        tag: '오버래핑 크로스 윙백',
        badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
        description:
          '빠른 오버래핑(PAC)과 날카로운 얼리 크로스·컷백(CRO)으로 측면 공격을 지원하는 공격형 풀백',
        topStats: sortedField.slice(0, 2),
      };
    }
    return {
      tag: '밸런스 수비·빌드업 풀백',
      badgeClass: 'border-slate-400/40 bg-slate-500/15 text-slate-200',
      description:
        '견고한 측면 1대1 수비(DEF)와 안정적인 후방 빌드업 연계(PAS)를 수행하는 풀백',
      topStats: sortedField.slice(0, 2),
    };
  }

  // CB
  if (attrs.pas >= player.ovr - 5 || player.playstyles.includes('ball_playing_cb')) {
    return {
      tag: '볼플레잉 빌드업 센터백',
      badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      description:
        '침착한 대인 수비(DEF)·제공권(AER)과 함께 후방 전진 패스(PAS)로 공격의 물꼬를 트는 현대형 센터백',
      topStats: sortedField.slice(0, 2),
    };
  }
  return {
    tag: '제공권 파이터 스토퍼',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    description:
      '압도적인 공중볼 장악(AER)과 대인 마크(DEF)·몸싸움(PHY)으로 박스 안을 철통 방어하고 세트피스 헤더를 노리는 센터백',
    topStats: sortedField.slice(0, 2),
  };
}
