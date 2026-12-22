import type { FormationId, ManagerTraitId } from '../types/game';
import type {
  AttackRouteId,
  FinishTypeId,
  HighlightOutcomeType,
  HighlightPatternId,
  ShotAngleType,
  TacticId,
} from '../types/league';
import type { Player, SubPosition } from '../types/player';
import type { SetPieceTakersConfig } from '../types/tactics';
import { getPlayerAttributes, getPrimarySubPosition, readFieldAttr } from './attributeEngine';
import type { PlayerShareModifier } from './playerRoleTacticsEngine';
import { josa } from '../utils/josa';

export interface AttackChainResult {
  pattern: HighlightPatternId;
  attackRoute: AttackRouteId;
  finishType: FinishTypeId;
  scorer: Player;
  assister: Player | null;
  secondaryShooter?: Player;
  contestDefender?: Player;
  dribbleBeatCount?: number;
  shotAngle: ShotAngleType;
  pkDirection?: 'left' | 'center' | 'right';
  reboundOrigin?: 'save' | 'woodwork' | 'blocked';
  xgDelta: number;
  description: string;
}

function pickWeightedItem<T>(
  entries: { item: T; weight: number }[],
  rng: () => number,
): T {
  const total = entries.reduce((acc, e) => acc + Math.max(0, e.weight), 0);
  if (total <= 0) return entries[0].item;
  let roll = rng() * total;
  for (const entry of entries) {
    const w = Math.max(0, entry.weight);
    if (roll < w) return entry.item;
    roll -= w;
  }
  return entries[entries.length - 1].item;
}

function fastAttr(p: Player) {
  return p.attrs ?? getPlayerAttributes(p);
}

/**
 * v12.40.0: IQ(판단·침착) 득점자 배분 계수 — 침투 타이밍·리바운드 위치 선점·PK 침착성.
 * 팀 안에서 누가 마무리하느냐만 바꾸고(팀 xG 불변) 지수 `0.45`로 완만하게 반영한다.
 */
export const IQ_SCORER_EXPONENT = 0.45;
export function resolveIqScorerFactor(iq: number): number {
  return Math.pow(Math.max(45, iq) / 80, IQ_SCORER_EXPONENT);
}

export function mapPatternToAttackRoute(params: {
  pattern: HighlightPatternId;
  tactic: TacticId;
  roster: Player[];
  rng: () => number;
}): AttackRouteId {
  const { pattern, tactic, roster, rng } = params;
  let maxDri = 75;
  let maxShoMid = 75;
  for (let i = 0; i < roster.length; i += 1) {
    const p = roster[i];
    if (p.position === 'GK') continue;
    const a = fastAttr(p);
    if (a.dri > maxDri) maxDri = a.dri;
    if (p.position === 'MF' && a.sho > maxShoMid) maxShoMid = a.sho;
  }

  switch (pattern) {
    case 'wing_cross_header':
      return 'early_cross';
    case 'cutback_finish':
      return 'cutback';
    case 'through_ball_1v1':
      return 'through_ball';
    case 'cut_inside_curler': {
      // Branch into 3 authentic football routes:
      // 1) solo_dribble (원맨 드리블 돌파 쇼)
      // 2) cut_inside_curler (인버티드 컷인 감아차기)
      // 3) long_range_cannon (아크 정면 중거리 대포알 슈팅)
      const soloWeight =
        42 *
        (maxDri >= 93 ? 1.45 : maxDri >= 89 ? 1.2 : 0.9) *
        (tactic === 'counter' ? 1.25 : 1.0);
      const curlerWeight =
        40 * (tactic === 'possession' || tactic === 'wingplay' ? 1.2 : 1.0);
      const longShotWeight =
        26 * (maxShoMid >= 86 ? 1.35 : 1.0) * (tactic === 'balanced' ? 1.15 : 1.0);
      return pickWeightedItem<AttackRouteId>(
        [
          { item: 'solo_dribble', weight: soloWeight },
          { item: 'cut_inside_curler', weight: curlerWeight },
          { item: 'long_range_cannon', weight: longShotWeight },
        ],
        rng,
      );
    }
    case 'u_buildup_switch': {
      const tikiWeight =
        tactic === 'possession'
          ? 64
          : tactic === 'gegenpressing'
            ? 48
            : 38;
      const switchWeight =
        tactic === 'wingplay' ? 68 : 100 - tikiWeight;
      return rng() * (tikiWeight + switchWeight) < tikiWeight
        ? 'tiki_taka_triangle'
        : 'u_buildup_switch';
    }
    case 'high_press_counter': {
      if (tactic === 'gegenpressing') {
        return rng() < 0.78 ? 'gegenpress_steal' : 'low_block_counter';
      }
      if (tactic === 'counter') {
        return rng() < 0.76 ? 'low_block_counter' : 'gegenpress_steal';
      }
      return rng() < 0.52 ? 'gegenpress_steal' : 'low_block_counter';
    }
    case 'corner_kick':
      return 'corner_header';
    case 'direct_free_kick':
      return 'direct_fk';
    case 'rebound_finish':
      return 'rebound_poach';
    case 'penalty_kick':
    default:
      return 'penalty_kick';
  }
}

function getBoxPresenceMultiplier(sub: SubPosition, route: AttackRouteId): number {
  switch (route) {
    case 'early_cross':
      if (sub === 'ST') return 1.25;
      if (sub === 'LW' || sub === 'RW') return 0.78; // far-post winger header/volley
      if (sub === 'CAM') return 0.62;
      if (sub === 'CM' || sub === 'LM' || sub === 'RM') return 0.44;
      if (sub === 'CB') return 0.16;
      return 0.14;
    case 'corner_header':
      if (sub === 'CB') return 1.22;
      if (sub === 'ST') return 1.12;
      if (sub === 'CDM' || sub === 'CM') return 0.55;
      return 0.28;
    case 'cutback':
      if (sub === 'ST') return 1.12;
      if (sub === 'CAM') return 1.0;
      if (sub === 'LW' || sub === 'RW') return 0.96;
      if (sub === 'CM' || sub === 'LM' || sub === 'RM') return 0.68;
      return 0.20;
    case 'through_ball':
    case 'low_block_counter':
    case 'gegenpress_steal':
      if (sub === 'ST') return 1.16;
      if (sub === 'LW' || sub === 'RW') return 1.02;
      if (sub === 'CAM') return 0.78;
      if (sub === 'CM' || sub === 'LM' || sub === 'RM') return 0.46;
      return 0.16;
    case 'solo_dribble':
      if (sub === 'LW' || sub === 'RW') return 1.38;
      if (sub === 'CAM') return 1.12;
      if (sub === 'ST') return 0.92;
      if (sub === 'LM' || sub === 'RM' || sub === 'CM') return 0.62;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.38;
      return 0.10;
    case 'cut_inside_curler':
      if (sub === 'LW' || sub === 'RW') return 1.42;
      if (sub === 'CAM') return 1.10;
      if (sub === 'ST') return 0.85;
      if (sub === 'LM' || sub === 'RM' || sub === 'CM') return 0.62;
      return 0.14;
    case 'long_range_cannon':
      if (sub === 'CAM' || sub === 'CM') return 1.40;
      if (sub === 'CDM') return 0.96;
      if (sub === 'LW' || sub === 'RW') return 0.90;
      if (sub === 'ST') return 0.72;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.48;
      return 0.22;
    case 'tiki_taka_triangle':
    case 'u_buildup_switch':
      if (sub === 'ST') return 1.06;
      if (sub === 'LW' || sub === 'RW') return 1.12;
      if (sub === 'CAM') return 0.95;
      if (sub === 'CM' || sub === 'LM' || sub === 'RM') return 0.58;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.36;
      return 0.12;
    case 'rebound_poach':
      if (sub === 'ST') return 1.24;
      if (sub === 'LW' || sub === 'RW' || sub === 'CAM') return 0.90;
      if (sub === 'CM') return 0.56;
      return 0.22;
    case 'direct_fk':
      if (sub === 'CAM' || sub === 'LW' || sub === 'RW') return 1.28;
      if (sub === 'ST' || sub === 'CM') return 1.0;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.78;
      return 0.18;
    case 'penalty_kick':
    default:
      if (sub === 'ST') return 1.32;
      if (sub === 'LW' || sub === 'RW' || sub === 'CAM') return 1.0;
      if (sub === 'CM' || sub === 'CDM') return 0.48;
      return 0.12;
  }
}

export function pickChainScorer(params: {
  roster: Player[];
  route: AttackRouteId;
  freshSubIds: Set<string>;
  /** Scorer weight multiplier for fresh substitutes (default 1.52, raised by the super_sub manager) */
  freshSubBoost?: number;
  defendingRoster?: Player[];
  markedTargetId?: string | null;
  markedTargetMult?: number;
  playerShareModifiers?: Record<string, PlayerShareModifier>;
  setPieceTakers?: SetPieceTakersConfig | null;
  rng: () => number;
}): Player {
  const {
    roster,
    route,
    freshSubIds,
    freshSubBoost = 1.52,
    defendingRoster,
    markedTargetId = null,
    markedTargetMult = 1.0,
    playerShareModifiers,
    setPieceTakers,
    rng,
  } = params;
  const outfield = roster.filter((p) => p.position !== 'GK');
  const pool = outfield.length > 0 ? outfield : roster;

  // Designated set-piece takers step up directly when currently on the pitch
  if (route === 'penalty_kick' && setPieceTakers?.penaltyPlayerId) {
    const designated = pool.find((p) => p.id === setPieceTakers.penaltyPlayerId);
    if (designated) return designated;
  }
  if (route === 'direct_fk' && setPieceTakers?.directFkPlayerId) {
    const designated = pool.find((p) => p.id === setPieceTakers.directFkPlayerId);
    if (designated) return designated;
  }

  // Defensive line average attributes for contest scaling
  const defLine =
    defendingRoster?.filter((p) => p.position === 'DF' || p.position === 'MF') ?? [];
  const avgDefAer =
    defLine.length > 0
      ? defLine.reduce((s, p) => s + fastAttr(p).aer, 0) / defLine.length
      : 80;
  const avgDefTac =
    defLine.length > 0
      ? defLine.reduce((s, p) => s + fastAttr(p).def, 0) / defLine.length
      : 80;

  const weighted = pool.map((p) => {
    const attrs = fastAttr(p);
    const sub = getPrimarySubPosition(p);
    const boxMult = getBoxPresenceMultiplier(sub, route);
    const jokerBoost = freshSubIds.has(p.id) ? freshSubBoost : 1.0;

    let attrScore = 1.0;
    switch (route) {
      case 'early_cross': {
        const aerRatio = Math.max(45, attrs.aer) / Math.max(60, avgDefAer);
        const shoFactor = Math.pow(Math.max(45, attrs.sho) / 80, 1.75);
        const aerFactor = Math.pow(aerRatio, 1.85);
        attrScore = shoFactor * 0.48 + aerFactor * 0.52;
        if (p.playstyles.some((s) => ['poacher', 'complete_forward'].includes(s))) {
          attrScore *= 1.22;
        }
        break;
      }
      case 'corner_header': {
        const aerRatio = Math.max(45, attrs.aer) / Math.max(60, avgDefAer);
        attrScore =
          Math.pow(aerRatio, 2.2) *
          Math.pow(Math.max(45, attrs.phy) / 80, 1.15);
        if (p.playstyles.some((s) => ['stopper_cb', 'complete_forward', 'poacher'].includes(s))) {
          attrScore *= 1.24;
        }
        break;
      }
      case 'solo_dribble': {
        const driRatio = Math.max(45, attrs.dri) / Math.max(60, avgDefTac);
        attrScore =
          Math.pow(driRatio, 2.2) *
          Math.pow(Math.max(45, readFieldAttr(attrs, 'pac')) / 80, 1.15) *
          Math.pow(Math.max(45, attrs.sho) / 80, 1.25);
        if (p.playstyles.some((s) => ['inverted_winger', 'classic_winger', 'line_breaker'].includes(s))) {
          attrScore *= 1.25;
        }
        break;
      }
      case 'cut_inside_curler': {
        attrScore =
          Math.pow(Math.max(45, attrs.dri) / 80, 1.65) *
          Math.pow(Math.max(45, attrs.sho) / 80, 1.85);
        if (p.playstyles.includes('inverted_winger')) attrScore *= 1.32;
        break;
      }
      case 'long_range_cannon': {
        attrScore =
          Math.pow(Math.max(45, attrs.sho) / 80, 2.15) *
          Math.pow(Math.max(45, attrs.pas) / 80, 0.8);
        if (p.playstyles.some((s) => ['box_to_box', 'playmaker_10'].includes(s))) {
          attrScore *= 1.28;
        }
        break;
      }
      case 'through_ball':
      case 'low_block_counter':
      case 'gegenpress_steal': {
        attrScore =
          Math.pow(Math.max(45, attrs.sho) / 80, 1.85) *
          Math.pow(Math.max(45, readFieldAttr(attrs, 'pac')) / 80, 1.2) *
          Math.pow(Math.max(45, attrs.dri) / 80, 0.8) *
          resolveIqScorerFactor(readFieldAttr(attrs, 'iq'));
        if (p.playstyles.some((s) => ['line_breaker', 'poacher', 'complete_forward'].includes(s))) {
          attrScore *= 1.22;
        }
        break;
      }
      case 'direct_fk': {
        const fkSkill = attrs.cro * 0.52 + attrs.sho * 0.48;
        attrScore = Math.pow(Math.max(45, fkSkill) / 82, 2.6);
        if (p.playstyles.includes('playmaker_10')) attrScore *= 1.3;
        break;
      }
      case 'penalty_kick': {
        const pkSkill = attrs.sho * 0.62 + p.ovr * 0.22 + readFieldAttr(attrs, 'iq') * 0.16;
        attrScore = Math.pow(Math.max(50, pkSkill) / 82, 2.6);
        if (p.playstyles.some((s) => ['complete_forward', 'poacher', 'playmaker_10'].includes(s))) {
          attrScore *= 1.28;
        }
        break;
      }
      case 'cutback':
      case 'tiki_taka_triangle':
      case 'u_buildup_switch':
      case 'rebound_poach':
      default: {
        attrScore =
          Math.pow(Math.max(45, attrs.sho) / 80, 1.95) *
          Math.pow(Math.max(45, attrs.dri) / 80, 0.7) *
          resolveIqScorerFactor(readFieldAttr(attrs, 'iq'));
        if (p.playstyles.some((s) => ['poacher', 'complete_forward'].includes(s))) {
          attrScore *= 1.2;
        }
        break;
      }
    }

    const markMod =
      markedTargetId && p.id === markedTargetId ? markedTargetMult : 1.0;
    const shareMod = playerShareModifiers?.[p.id];
    const roleGoalMod = shareMod
      ? shareMod.goalMult * (shareMod.routeGoalBonus[route] ?? 1.0)
      : 1.0;

    return {
      item: p,
      weight: Math.max(0.01, boxMult * attrScore * jokerBoost * markMod * roleGoalMod),
    };
  });

  return pickWeightedItem(weighted, rng);
}

function getCreatorRoleMultiplier(sub: SubPosition, route: AttackRouteId): number {
  switch (route) {
    case 'early_cross':
      if (sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM') return 1.55;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 1.38;
      if (sub === 'CAM') return 0.92;
      if (sub === 'CM') return 0.58;
      if (sub === 'ST') return 0.35;
      return 0.22;
    case 'cutback':
      if (sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM') return 1.62;
      if (sub === 'CAM') return 1.15;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 1.10;
      if (sub === 'ST') return 0.65;
      if (sub === 'CM') return 0.62;
      return 0.18;
    case 'through_ball':
    case 'tiki_taka_triangle':
      if (sub === 'CAM') return 1.55;
      if (sub === 'LW' || sub === 'RW') return 1.38;
      if (sub === 'CM') return 1.12;
      if (sub === 'ST') return 0.82; // Complete 9 link-up play (Kane, Benzema, Alvarez)
      if (sub === 'CDM') return 0.78;
      if (sub === 'LM' || sub === 'RM') return 0.95;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.58;
      return 0.30;
    case 'u_buildup_switch':
      if (sub === 'CM' || sub === 'CDM') return 1.35;
      if (sub === 'CAM' || sub === 'LW' || sub === 'RW') return 1.25;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 1.15;
      if (sub === 'CB') return 0.72; // Ball-playing CB diagonal switch
      if (sub === 'ST') return 0.55;
      return 0.40;
    case 'gegenpress_steal':
    case 'low_block_counter':
      if (sub === 'CAM' || sub === 'LW' || sub === 'RW') return 1.35;
      if (sub === 'CM' || sub === 'CDM') return 1.15;
      if (sub === 'ST') return 0.85;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.80;
      return 0.35;
    case 'corner_header':
      if (sub === 'CAM' || sub === 'LW' || sub === 'RW' || sub === 'LM' || sub === 'RM') return 1.45;
      if (sub === 'CM' || sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 1.20;
      if (sub === 'CDM') return 0.75;
      return 0.15;
    case 'cut_inside_curler':
    case 'long_range_cannon':
    case 'solo_dribble':
    default:
      if (sub === 'CAM' || sub === 'CM') return 1.30;
      if (sub === 'LW' || sub === 'RW') return 1.22;
      if (sub === 'ST' || sub === 'CDM') return 0.85;
      if (sub === 'LB' || sub === 'RB' || sub === 'LWB' || sub === 'RWB') return 0.78;
      return 0.30;
  }
}

export function pickChainAssister(params: {
  roster: Player[];
  scorerId: string;
  route: AttackRouteId;
  /** Fresh substitutes + assist weight multiplier (only passed for the super_sub manager) */
  freshSubIds?: Set<string>;
  freshSubBoost?: number;
  markedTargetId?: string | null;
  markedTargetMult?: number;
  playerShareModifiers?: Record<string, PlayerShareModifier>;
  setPieceTakers?: SetPieceTakersConfig | null;
  rng: () => number;
}): Player | null {
  const {
    roster,
    scorerId,
    route,
    freshSubIds,
    freshSubBoost = 1.0,
    markedTargetId = null,
    markedTargetMult = 1.0,
    playerShareModifiers,
    setPieceTakers,
    rng,
  } = params;

  // Routes that never have a direct assist
  if (
    route === 'direct_fk' ||
    route === 'penalty_kick' ||
    route === 'rebound_poach'
  ) {
    return null;
  }

  // Solo dribble show is usually an unassisted solo run (68% unassisted, 32% pre-dribble lay-off)
  const noAssistProb =
    route === 'solo_dribble'
      ? 0.68
      : route === 'long_range_cannon'
        ? 0.32
        : route === 'cut_inside_curler'
          ? 0.24
          : route === 'gegenpress_steal'
            ? 0.18
            : route === 'corner_header'
              ? 0.06
              : 0.08;

  if (rng() < noAssistProb) return null;

  const candidates = roster.filter(
    (p) => p.id !== scorerId && p.position !== 'GK',
  );
  if (candidates.length === 0) return null;

  // Designated corner taker delivers corner kicks when on pitch and not the header scorer
  if (route === 'corner_header' && setPieceTakers?.cornerFkPlayerId) {
    const designatedCorner = candidates.find(
      (p) => p.id === setPieceTakers.cornerFkPlayerId,
    );
    if (designatedCorner) return designatedCorner;
  }

  const weighted = candidates.map((p) => {
    const attrs = getPlayerAttributes(p);
    const sub = getPrimarySubPosition(p);
    const roleMult = getCreatorRoleMultiplier(sub, route);

    let skillScore = 1.0;
    switch (route) {
      case 'early_cross':
        skillScore =
          Math.pow(Math.max(45, attrs.cro) / 80, 2.55) *
          Math.pow(Math.max(45, attrs.pas) / 80, 1.1);
        if (p.playstyles.some((s) => ['classic_winger', 'attacking_wingback', 'inverted_winger'].includes(s))) {
          skillScore *= 1.38;
        }
        break;
      case 'cutback':
        skillScore =
          Math.pow(Math.max(45, attrs.dri) / 80, 1.65) *
          Math.pow(Math.max(45, attrs.cro) / 80, 1.55) *
          Math.pow(Math.max(45, attrs.pas) / 80, 1.25);
        if (p.playstyles.some((s) => ['inverted_winger', 'classic_winger', 'playmaker_10', 'attacking_wingback'].includes(s))) {
          skillScore *= 1.35;
        }
        break;
      case 'through_ball':
      case 'tiki_taka_triangle':
        skillScore =
          Math.pow(Math.max(45, attrs.pas) / 80, 2.65) *
          Math.pow(Math.max(45, attrs.dri) / 80, 1.15);
        if (p.playstyles.some((s) => ['playmaker_10', 'deep_playmaker', 'inverted_winger'].includes(s))) {
          skillScore *= 1.4;
        }
        break;
      case 'u_buildup_switch':
        skillScore =
          Math.pow(Math.max(45, attrs.pas) / 80, 2.2) *
          Math.pow(Math.max(45, attrs.cro) / 80, 1.45);
        if (p.playstyles.some((s) => ['deep_playmaker', 'ball_playing_cb', 'playmaker_10', 'attacking_wingback'].includes(s))) {
          skillScore *= 1.42;
        }
        break;
      case 'corner_header': {
        const setPieceSkill = attrs.cro * 0.65 + attrs.pas * 0.35;
        skillScore = Math.pow(Math.max(45, setPieceSkill) / 82, 3.0);
        if (p.playstyles.some((s) => ['playmaker_10', 'classic_winger', 'deep_playmaker', 'attacking_wingback'].includes(s))) {
          skillScore *= 1.35;
        }
        break;
      }
      case 'gegenpress_steal':
      case 'low_block_counter':
      default:
        skillScore =
          Math.pow(Math.max(45, attrs.pas) / 80, 2.05) *
          Math.pow(Math.max(45, attrs.dri) / 80, 1.15);
        if (p.playstyles.some((s) => ['playmaker_10', 'box_to_box', 'inverted_winger', 'classic_winger'].includes(s))) {
          skillScore *= 1.3;
        }
        break;
    }

    const markMod =
      markedTargetId && p.id === markedTargetId ? markedTargetMult : 1.0;

    const jokerMod = freshSubIds?.has(p.id) ? freshSubBoost : 1.0;
    const shareMod = playerShareModifiers?.[p.id];
    const roleAssistMod = shareMod
      ? shareMod.assistMult * (shareMod.routeAssistBonus[route] ?? 1.0)
      : 1.0;

    return {
      item: p,
      weight: Math.max(0.01, roleMult * skillScore * markMod * jokerMod * roleAssistMod),
    };
  });

  return pickWeightedItem(weighted, rng);
}

export function pickFinishType(params: {
  route: AttackRouteId;
  scorer: Player;
  rng: () => number;
}): FinishTypeId {
  const { route, scorer, rng } = params;
  const attrs = getPlayerAttributes(scorer);

  switch (route) {
    case 'early_cross':
      if (attrs.aer >= 84) {
        return rng() < 0.8 ? 'header' : 'volley';
      }
      // v12.51 a cross is met with the head more often than not (headed goals ~15-18% overall); the
      // rest are volleys, so the goal line ("타점 높은 헤더" unless volley) always matches the finish type
      return rng() < 0.62 ? 'header' : 'volley';
    case 'corner_header':
      return rng() < 0.86 ? 'header' : 'volley';
    case 'cutback':
      return rng() < 0.58 ? 'one_touch' : 'inside_shot';
    case 'through_ball':
    case 'low_block_counter':
      return rng() < 0.38 ? 'chip_1v1' : rng() < 0.6 ? 'inside_shot' : 'power_drive';
    case 'gegenpress_steal':
      return rng() < 0.52 ? 'power_drive' : 'inside_shot';
    case 'solo_dribble':
      return 'solo_finish';
    case 'cut_inside_curler':
      return 'curler';
    case 'long_range_cannon':
      return 'long_cannon';
    case 'tiki_taka_triangle':
      return rng() < 0.6 ? 'one_touch' : 'inside_shot';
    case 'u_buildup_switch':
      return rng() < 0.5 ? 'volley' : 'power_drive';
    case 'direct_fk':
      return 'free_kick';
    case 'penalty_kick':
      return 'penalty';
    case 'rebound_poach':
      // v12.51 a loose ball in the six-yard box is nodded in about one time in five
      return rng() < 0.2 ? 'header' : 'one_touch';
    default:
      return 'one_touch';
  }
}

export function pickContestDefender(
  defendingRoster: Player[] | undefined,
  rng: () => number,
): Player | undefined {
  if (!defendingRoster || defendingRoster.length === 0) return undefined;
  const defs = defendingRoster.filter(
    (p) => p.position === 'DF' || p.position === 'MF',
  );
  const pool = defs.length > 0 ? defs : defendingRoster;
  return pool[Math.floor(rng() * pool.length)];
}

export function formatAttackChainDescription(params: {
  pattern: HighlightPatternId;
  attackRoute?: AttackRouteId;
  finishType?: FinishTypeId;
  outcome: HighlightOutcomeType;
  scorerName: string;
  assistName?: string;
  gkName?: string;
  secondaryShooterName?: string;
  contestDefenderName?: string;
  dribbleBeatCount?: number;
  reboundOrigin?: 'save' | 'woodwork' | 'blocked';
  pkDirection?: 'left' | 'center' | 'right';
  shotAngle?: ShotAngleType;
  isJoker?: boolean;
}): string {
  const {
    pattern,
    attackRoute,
    finishType,
    outcome,
    scorerName,
    assistName,
    gkName,
    secondaryShooterName,
    contestDefenderName,
    dribbleBeatCount = 2,
    reboundOrigin = 'save',
    pkDirection = 'right',
    shotAngle,
    isJoker = false,
  } = params;

  const jokerPrefix = isJoker ? '교체 카드가 통했습니다! ' : '';
  const assistTag = assistName ? ` (도움: ${assistName})` : '';
  const gkLabel = gkName ? `${gkName} 골키퍼` : '상대 골키퍼';
  const defLabel = contestDefenderName ? `${contestDefenderName}` : '상대 수비수';

  const pkAimKr =
    pkDirection === 'left' ? '왼쪽 아래로' : pkDirection === 'right' ? '오른쪽 구석으로' : '한가운데로';
  const reboundSourceKr =
    reboundOrigin === 'woodwork'
      ? '골대를 맞고 나온 공을'
      : reboundOrigin === 'blocked'
        ? '수비 맞고 흐른 공을'
        : '골키퍼가 쳐낸 공을';
  // A rebound goal names the first shooter when someone else finished it off
  const reboundLeadKr =
    secondaryShooterName && secondaryShooterName !== scorerName
      ? reboundOrigin === 'woodwork'
        ? `${secondaryShooterName}의 슛이 골대를 맞고 나오자`
        : reboundOrigin === 'blocked'
          ? `${secondaryShooterName}의 슛이 수비 맞고 흐르자`
          : `${secondaryShooterName}의 슛을 골키퍼가 쳐내자`
      : reboundSourceKr;
  const angleNote =
    shotAngle === 'acute_left' || shotAngle === 'acute_right'
      ? '좁은 각에서'
      : shotAngle === 'far_post'
        ? '먼 쪽 구석으로 감아 차'
        : shotAngle === 'near_post'
          ? '가까운 쪽 구석을 찔러'
          : '강하게 때려';
  const crossFinishNoun = finishType === 'volley' ? '발리' : '헤더';

  if (outcome === 'var_offside') {
    return `${josa(scorerName, '이/가')} 골망을 흔들었지만 부심의 깃발이 올라갔습니다. VAR 확인 결과 오프사이드, 득점 취소입니다.`;
  }

  // GOAL descriptions enriched with attackRoute & finishType
  if (outcome === 'goal') {
    if (attackRoute === 'solo_dribble') {
      return `${jokerPrefix}골! ${josa(scorerName, '이/가')} 혼자 수비 ${dribbleBeatCount}명을 제치고 ${angleNote} 마무리합니다!${assistTag}`;
    }
    if (attackRoute === 'long_range_cannon') {
      return `${jokerPrefix}중거리 골! ${josa(scorerName, '이/가')} 멀리서 때린 슛이 골문 구석에 꽂힙니다!${assistTag}`;
    }
    if (attackRoute === 'tiki_taka_triangle') {
      return `${jokerPrefix}골! 짧은 원투패스로 수비를 벗겨내고 ${josa(scorerName, '이/가')} 바로 차 넣습니다!${assistTag}`;
    }
    if (attackRoute === 'low_block_counter') {
      return `${jokerPrefix}역습 골! 공을 끊자마자 뒷공간으로 롱패스, 달려 들어간 ${josa(scorerName, '이/가')} ${angleNote} 골망을 가릅니다!${assistTag}`;
    }
    if (attackRoute === 'gegenpress_steal') {
      return `${jokerPrefix}골! 상대 진영에서 공을 뺏어 곧장 속공, ${josa(scorerName, '이/가')} ${angleNote} 골로 연결합니다!${assistTag}`;
    }

    switch (pattern) {
      case 'wing_cross_header':
        if (finishType === 'volley') {
          return `${jokerPrefix}골! ${assistName ? `${assistName}의 이른 크로스를` : '측면 크로스를'} ${josa(scorerName, '이/가')} 발리로 그대로 때려 넣습니다!`;
        }
        return `${jokerPrefix}골! ${assistName ? `${assistName}의 크로스` : '측면에서 올라온 크로스'}, ${josa(scorerName, '이/가')} ${josa(defLabel, '을/를')} 이겨내고 머리로 꽂아 넣습니다!`;
      case 'cutback_finish':
        return `${jokerPrefix}골! ${assistName ? `${josa(assistName, '이/가')} 엔드라인까지 파고들어 내준 컷백` : '엔드라인에서 낮게 깔린 컷백'}, ${josa(scorerName, '이/가')} 문전에서 밀어 넣습니다!`;
      case 'through_ball_1v1':
        if (finishType === 'chip_1v1') {
          return `${jokerPrefix}골! ${assistName ? `${assistName}의 스루패스` : '수비 뒤로 빠진 스루패스'}, ${josa(scorerName, '이/가')} 달려 나온 키퍼 머리 위로 띄워 넣습니다!`;
        }
        return `${jokerPrefix}골! ${assistName ? `${assistName}의 킬패스` : '수비 뒤로 빠진 스루패스'}, ${josa(scorerName, '이/가')} 1대1에서 침착하게 넣습니다!`;
      case 'cut_inside_curler':
        return `${jokerPrefix}골! ${josa(scorerName, '이/가')} 측면에서 치고 들어와 먼 쪽 구석으로 감아 넣습니다!${assistTag}`;
      case 'corner_kick':
        return `${jokerPrefix}골! ${assistName ? `${josa(assistName, '이/가')} 올린 코너킥` : '코너킥 혼전'}, ${josa(scorerName, '이/가')} ${finishType === 'header' ? '머리로 받아 넣습니다' : finishType === 'volley' ? '발리로 때려 넣습니다' : '골문 앞에서 밀어 넣습니다'}!`;
      case 'direct_free_kick':
        return `${jokerPrefix}골! ${scorerName}의 프리킥이 수비벽을 넘어 구석에 꽂힙니다!`;
      case 'high_press_counter':
        return `${jokerPrefix}골! 앞에서 공을 뺏어 빠르게 치고 나간 역습, ${josa(scorerName, '이/가')} ${angleNote} 마무리합니다!${assistTag}`;
      case 'u_buildup_switch':
        return `${jokerPrefix}골! 뒤에서 돌리다 반대편으로 길게 넘긴 패스, ${josa(scorerName, '이/가')} ${angleNote} 그물을 흔듭니다!${assistTag}`;
      case 'rebound_finish': {
        const nod = finishType === 'header' ? '머리로 ' : '';
        if (reboundOrigin === 'blocked') {
          return `${jokerPrefix}골! 문전 우당탕탕 혼전! ${reboundLeadKr} ${josa(scorerName, '이/가')} 끝까지 달려들어 ${nod}밀어 넣습니다!`;
        }
        return `${jokerPrefix}골! ${reboundLeadKr} ${josa(scorerName, '이/가')} 먼저 달려들어 ${nod}밀어 넣습니다!`;
      }
      case 'penalty_kick':
        return `${jokerPrefix}페널티킥 골! ${josa(scorerName, '이/가')} ${pkAimKr} 침착하게 차 넣습니다!`;
    }
  }

  if (outcome === 'save') {
    if (attackRoute === 'solo_dribble') {
      return `수비 ${dribbleBeatCount}명을 제친 ${scorerName}의 슛, ${josa(gkLabel, '이/가')} 각을 좁혀 막아냅니다!`;
    }
    if (attackRoute === 'long_range_cannon') {
      return `${scorerName}의 중거리 슛을 ${josa(gkLabel, '이/가')} 손끝으로 쳐냅니다!`;
    }
    switch (pattern) {
      case 'wing_cross_header':
        return `측면 크로스를 받은 ${scorerName}의 ${crossFinishNoun}, ${josa(gkLabel, '이/가')} 몸을 날려 쳐냅니다!`;
      case 'cutback_finish':
        return `컷백을 받은 ${scorerName}의 문전 슛, ${josa(gkLabel, '이/가')} 반사적으로 막아냅니다!`;
      case 'through_ball_1v1':
        return `1대1 기회! ${scorerName}의 슛을 ${josa(gkLabel, '이/가')} 달려 나와 막아냅니다!`;
      case 'cut_inside_curler':
        return `감아 찬 ${scorerName}의 슛, ${gkLabel}의 손끝에 걸립니다!`;
      case 'corner_kick':
        return `코너킥 혼전, ${scorerName}의 슛을 ${josa(gkLabel, '이/가')} 간신히 쳐냅니다!`;
      case 'direct_free_kick':
        return `${scorerName}의 프리킥이 수비벽을 넘겼지만 ${josa(gkLabel, '이/가')} 몸을 던져 쳐냅니다!`;
      case 'high_press_counter':
        return `앞에서 공을 뺏은 역습! ${scorerName}의 슛은 ${gkLabel}에게 막힙니다!`;
      case 'u_buildup_switch':
        return `반대편으로 길게 넘어온 패스, ${scorerName}의 슛을 ${josa(gkLabel, '이/가')} 막아섭니다!`;
      case 'rebound_finish':
        return `문전 혼전! ${reboundSourceKr} ${josa(scorerName, '이/가')} 다시 때렸지만 ${josa(gkLabel, '이/가')} 막아냅니다!`;
      case 'penalty_kick':
        return `페널티킥 선방! ${pkAimKr} 찬 ${scorerName}의 킥을 ${josa(gkLabel, '이/가')} 읽고 막아냅니다!`;
    }
  }

  if (outcome === 'woodwork') {
    if (attackRoute === 'solo_dribble') {
      return `수비를 혼자 뚫은 ${scorerName}의 슛이 골대를 맞고 나옵니다!`;
    }
    if (attackRoute === 'long_range_cannon') {
      return `${scorerName}의 중거리 슛이 크로스바를 때립니다!`;
    }
    switch (pattern) {
      case 'direct_free_kick':
        return `${scorerName}의 프리킥이 크로스바를 맞고 나옵니다!`;
      case 'cut_inside_curler':
        return `감아 찬 ${scorerName}의 슛, 먼 쪽 골대를 때립니다!`;
      case 'corner_kick':
        return `코너킥에서 나온 ${scorerName}의 ${crossFinishNoun}, 골대를 맞습니다!`;
      case 'u_buildup_switch':
        return `반대편에서 받은 ${scorerName}의 슛, 골대를 맞고 나갑니다!`;
      case 'penalty_kick':
        return `페널티킥 실축! ${scorerName}의 킥이 골대를 맞고 나옵니다!`;
      default:
        return `${scorerName}의 슛이 골대를 때립니다. 아쉽습니다!`;
    }
  }

  if (outcome === 'blocked') {
    if (attackRoute === 'solo_dribble') {
      return `박스 안까지 파고든 ${josa(scorerName, '을/를')} ${josa(defLabel, '이/가')} 태클로 막아섭니다!`;
    }
    switch (pattern) {
      case 'cutback_finish':
        return `컷백을 받은 ${scorerName}의 슛, ${josa(defLabel, '이/가')} 몸을 던져 막아냅니다!`;
      case 'corner_kick':
        return `코너킥에서 흘러나온 공을 ${josa(scorerName, '이/가')} 때렸지만 수비 맞고 꺾입니다!`;
      case 'high_press_counter':
        return `역습 끝 ${scorerName}의 슛, 끝까지 쫓아온 ${josa(defLabel, '이/가')} 슬라이딩으로 걷어냅니다!`;
      case 'u_buildup_switch':
        return `반대편에서 때린 ${scorerName}의 슛을 ${josa(defLabel, '이/가')} 가로막습니다!`;
      default:
        return `${scorerName}의 슛을 ${josa(defLabel, '이/가')} 태클로 끊어냅니다!`;
    }
  }

  // near_miss
  if (attackRoute === 'solo_dribble') {
    return `수비 ${dribbleBeatCount}명을 제친 ${scorerName}의 슛이 골대 옆으로 살짝 벗어납니다!`;
  }
  switch (pattern) {
    case 'wing_cross_header':
      return `측면 크로스에 맞춘 ${scorerName}의 ${crossFinishNoun}, 골문 위로 살짝 넘어갑니다!`;
    case 'through_ball_1v1':
      return `1대1 기회! ${scorerName}의 슛이 골대 옆을 스칩니다!`;
    case 'direct_free_kick':
      return `${scorerName}의 프리킥이 골문 구석을 살짝 비껴갑니다!`;
    case 'cut_inside_curler':
      return `안으로 접고 감아 찬 ${scorerName}의 슛, 조금 많이 휘었습니다!`;
    case 'u_buildup_switch':
      return `반대편에서 받은 ${scorerName}의 슛이 먼 쪽으로 빗나갑니다!`;
    case 'rebound_finish':
      return `${reboundSourceKr} ${josa(scorerName, '이/가')} 다시 때렸지만 크로스바를 넘깁니다!`;
    case 'penalty_kick':
      return `페널티킥 실축! ${scorerName}의 킥이 골문 옆으로 나갑니다!`;
    default:
      return `${scorerName}의 슛이 골문을 살짝 벗어납니다!`;
  }
}

export function computeTeamSubAttributeModifier(params: {
  attackingRoster: Player[];
  defendingRoster: Player[];
  tactic: TacticId;
  formation?: FormationId;
}): { xgDelta: number; possessionDelta: number } {
  const { attackingRoster, defendingRoster, tactic } = params;
  if (attackingRoster.length === 0 || defendingRoster.length === 0) {
    return { xgDelta: 0, possessionDelta: 0 };
  }

  let atkCount = 0;
  let atkPasSum = 0;
  let sho1 = 0;
  let sho2 = 0;
  let sho3 = 0;
  let cre1 = 0;
  let cre2 = 0;
  let cre3 = 0;
  let maxCro = 0;
  let maxFwAer = 0;

  for (let i = 0; i < attackingRoster.length; i += 1) {
    const p = attackingRoster[i];
    if (p.position === 'GK') continue;
    const a = p.attrs ?? getPlayerAttributes(p);
    atkCount += 1;
    atkPasSum += a.pas;
    if (a.cro > maxCro) maxCro = a.cro;
    if (p.position === 'FW' && a.aer > maxFwAer) maxFwAer = a.aer;

    // Top 3 SHO
    if (a.sho >= sho1) {
      sho3 = sho2;
      sho2 = sho1;
      sho1 = a.sho;
    } else if (a.sho >= sho2) {
      sho3 = sho2;
      sho2 = a.sho;
    } else if (a.sho > sho3) {
      sho3 = a.sho;
    }

    // Top 3 Creator max(pas, cro, dri)
    const cre = a.pas >= a.cro ? (a.pas >= a.dri ? a.pas : a.dri) : (a.cro >= a.dri ? a.cro : a.dri);
    if (cre >= cre1) {
      cre3 = cre2;
      cre2 = cre1;
      cre1 = cre;
    } else if (cre >= cre2) {
      cre3 = cre2;
      cre2 = cre;
    } else if (cre > cre3) {
      cre3 = cre;
    }
  }

  let defCount = 0;
  let defPasSum = 0;
  let d1 = 0;
  let d2 = 0;
  let d3 = 0;
  let d4 = 0;

  for (let i = 0; i < defendingRoster.length; i += 1) {
    const p = defendingRoster[i];
    if (p.position === 'GK') continue;
    const a = p.attrs ?? getPlayerAttributes(p);
    defCount += 1;
    defPasSum += a.pas;
    const res = a.def * 0.7 + a.phy * 0.15 + readFieldAttr(a, 'pac') * 0.15;
    if (res >= d1) {
      d4 = d3;
      d3 = d2;
      d2 = d1;
      d1 = res;
    } else if (res >= d2) {
      d4 = d3;
      d3 = d2;
      d2 = res;
    } else if (res >= d3) {
      d4 = d3;
      d3 = res;
    } else if (res > d4) {
      d4 = res;
    }
  }

  if (atkCount === 0 || defCount === 0) {
    return { xgDelta: 0, possessionDelta: 0 };
  }

  const topShoCount = Math.min(3, atkCount);
  const topDefCount = Math.min(4, defCount);
  const avgTopSho = (sho1 + sho2 + sho3) / topShoCount;
  const avgTopCre = (cre1 + cre2 + cre3) / topShoCount;
  const avgTopDef = (d1 + d2 + d3 + d4) / topDefCount;

  const atkThreat = avgTopSho * 0.52 + avgTopCre * 0.48;
  let rawXgDelta = (atkThreat - avgTopDef) * 0.0025;
  if (tactic === 'wingplay' && maxCro >= 88 && maxFwAer >= 85) {
    rawXgDelta += 0.015;
  }

  const xgDelta = Math.max(-0.06, Math.min(0.06, rawXgDelta));
  const possessionDelta = (atkPasSum / atkCount - defPasSum / defCount) * 0.18;

  return { xgDelta, possessionDelta };
}

export function resolveHighlightPatternWeightsWithSubAttributes(params: {
  baseWeights: Record<HighlightPatternId, number>;
  roster: Player[];
  tactic: TacticId;
  managerTraitId?: ManagerTraitId | null;
  allowPenalty: boolean;
}): Record<HighlightPatternId, number> {
  const { baseWeights, roster, allowPenalty } = params;
  const weights = { ...baseWeights };
  let maxDri = 0;
  let maxCro = 0;
  let maxPas = 0;
  let fwAer = 72;
  let hasOutfield = false;

  for (let i = 0; i < roster.length; i += 1) {
    const p = roster[i];
    if (p.position === 'GK') continue;
    hasOutfield = true;
    const a = fastAttr(p);
    if (a.dri > maxDri) maxDri = a.dri;
    if (a.cro > maxCro) maxCro = a.cro;
    if (a.pas > maxPas) maxPas = a.pas;
    if (p.position === 'FW' && a.aer > fwAer) fwAer = a.aer;
  }
  if (!hasOutfield) return weights;

  // Boost routes that match the squad's sub-attribute profile
  if (maxCro >= 88 && fwAer >= 84) {
    weights.wing_cross_header *= 1.24;
  }
  if (maxDri >= 92) {
    weights.cut_inside_curler *= 1.25;
    weights.cutback_finish *= 1.18;
    if (allowPenalty) weights.penalty_kick *= 1.15;
  }
  if (maxPas >= 91) {
    weights.through_ball_1v1 *= 1.22;
    weights.u_buildup_switch *= 1.18;
  }

  return weights;
}
