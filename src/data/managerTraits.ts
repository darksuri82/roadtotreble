import type { ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player, PlaystyleId } from '../types/player';
import { PLAYSTYLES } from './playstyles';

export type ManagerTraitCategory = 'builder' | 'specialist';

export interface ManagerTraitConfig {
  id: ManagerTraitId;
  name: string;
  tagline: string;
  effectSummary: string;
  draftGuideTip: string;
  badgeColor: string;
  category: ManagerTraitCategory;
  /** Target count for progressive philosophy gauge (8 for style builders, 6 for galactico/total_football, 0 for pure situational) */
  philosophyTarget: number;
  synergyTactic?: TacticId;
  synergyPlaystyles: PlaystyleId[];
}

export const MANAGER_TRAITS: Record<ManagerTraitId, ManagerTraitConfig> = {
  tiki_taka: {
    id: 'tiki_taka',
    name: '티키타카 마스터',
    tagline: '짧은 패스로 공을 놓지 않는 축구',
    effectSummary:
      '궁합 1~9명 MID +3.2 · 점유율 +6.5% | 점유율 전술 시 ATT +1.0 · MID +1.0 추가 | 궁합 선수 OVR +1',
    draftGuideTip:
      '후방조율·찬스메이커·빌드업 CB·크랙을 9명까지 모을수록 중원과 점유율이 오릅니다.',
    badgeColor: '#38bdf8',
    category: 'builder',
    philosophyTarget: 9,
    synergyTactic: 'possession',
    synergyPlaystyles: [
      'deep_playmaker',
      'playmaker_10',
      'ball_playing_cb',
      'inverted_winger',
      'sweeper_keeper',
    ],
  },
  gegenpress_guru: {
    id: 'gegenpress_guru',
    name: '게겐프레싱 전도사',
    tagline: '전방 압박이 최고의 플레이메이커',
    effectSummary:
      '궁합 1~9명 ATT +2.2 · MID +1.8 | 압박 전술 시 ATT/DEF +0.8 · 체력 소모 완화(1.35→1.15배) | 궁합 +1',
    draftGuideTip:
      'B2B·볼위너·침투형·오버래핑을 9명까지 모을수록 공격과 중원이 오릅니다. 압박 전술의 체력 소모도 줄어듭니다.',
    badgeColor: '#f97316',
    category: 'builder',
    philosophyTarget: 9,
    synergyTactic: 'gegenpressing',
    synergyPlaystyles: [
      'box_to_box',
      'ball_winner',
      'line_breaker',
      'attacking_wingback',
    ],
  },
  catenaccio: {
    id: 'catenaccio',
    name: '카테나치오',
    tagline: '잠그고 기다렸다가 한 번에 찌르는 역습',
    effectSummary:
      '궁합 1~9명 DEF +3.3 | 역습 전술 시 DEF +1.2 · 상대 xG -0.14 추가 | 궁합 선수 OVR +1',
    draftGuideTip:
      '파이터 CB·슈퍼세이브·볼위너·침투형을 9명까지 모으고 역습 전술을 쓰면 수비가 가장 단단해집니다.',
    badgeColor: '#94a3b8',
    category: 'builder',
    philosophyTarget: 9,
    synergyTactic: 'counter',
    synergyPlaystyles: [
      'stopper_cb',
      'shot_stopper',
      'ball_winner',
      'line_breaker',
    ],
  },
  wing_bomber: {
    id: 'wing_bomber',
    name: '측면 폭격기',
    tagline: '터치라인을 넓게 쓰는 돌파와 크로스',
    effectSummary:
      '궁합 1~6명 ATT +2.6 | 측면 전술 시 ATT +1.2 · xG +0.15 추가 | 궁합 선수 OVR +1',
    draftGuideTip:
      '측면돌파·오버래핑·크랙·포처가 6명이면 효과가 다 찹니다. 측면 전술과 함께 쓰면 공격이 더 오릅니다.',
    badgeColor: '#22c55e',
    category: 'builder',
    philosophyTarget: 6,
    synergyTactic: 'wingplay',
    synergyPlaystyles: [
      'attacking_wingback',
      'classic_winger',
      'inverted_winger',
      'poacher',
    ],
  },
  halftime_wizard: {
    id: 'halftime_wizard',
    name: '하프타임 마법사',
    tagline: '하프타임에 판을 다시 짜는 감독',
    effectSummary:
      '하프타임에 전술이나 포메이션을 바꾸면 변경 효과 1.8배 · ATT +2.0 · MID +1.7 · DEF +1.4 · xG +0.24 (지고 있으면 ATT +1.0 · xG +0.12 더)',
    draftGuideTip:
      '찬스메이커·후방조율·B2B·완성형 FW는 개인 OVR +1을 받습니다. 전반이 안 풀리면 하프타임에 전술을 바꾸세요.',
    badgeColor: '#f59e0b',
    category: 'specialist',
    philosophyTarget: 0,
    synergyPlaystyles: [
      'playmaker_10',
      'deep_playmaker',
      'box_to_box',
      'complete_forward',
    ],
  },
  big_game_hunter: {
    id: 'big_game_hunter',
    name: '빅게임 승부사',
    tagline: '강팀을 만날수록 강해지는 감독',
    effectSummary:
      '상위 6팀 · OVR 84+ 강팀 · 컵 4강/결승 · UCL 토너먼트 시 전 라인 +2.5 · xG +0.14 | 궁합 선수 OVR +1',
    draftGuideTip:
      '완성형 FW·슈퍼세이브·파이터 CB·찬스메이커로 큰 경기에 나설 뼈대를 세우세요.',
    badgeColor: '#ef4444',
    category: 'specialist',
    philosophyTarget: 0,
    synergyPlaystyles: [
      'complete_forward',
      'stopper_cb',
      'shot_stopper',
      'playmaker_10',
    ],
  },
  set_piece_master: {
    id: 'set_piece_master',
    name: '세트피스 장인',
    tagline: '코너킥과 프리킥으로 승점을 따는 팀',
    effectSummary:
      '궁합 1~6명 ATT/DEF +0.9 · 세트피스 xG +0.15~+0.30 · 코너/프리킥 2.8배 · 상대 xG -0.07 | 궁합 +1',
    draftGuideTip:
      '파이터 CB·완성형 FW·포처·후방조율을 6명까지 모을수록 코너킥과 프리킥이 강해집니다.',
    badgeColor: '#14b8a6',
    category: 'specialist',
    philosophyTarget: 6,
    synergyPlaystyles: [
      'stopper_cb',
      'complete_forward',
      'deep_playmaker',
      'poacher',
    ],
  },
  underdog_killer: {
    id: 'underdog_killer',
    name: '언더독 킬러',
    tagline: '전력이 밀리는 경기에서 더 강한 팀',
    effectSummary:
      '상대 OVR이 우리와 비슷하거나(1.5 이내) 더 높으면 전 라인 +1.2~+3.5 · 격차가 클수록 크게 | 궁합 선수 OVR +1',
    draftGuideTip:
      '침투형·볼위너·슈퍼세이브·B2B로 막고 버티다 강팀의 뒷공간을 노리세요.',
    badgeColor: '#eab308',
    category: 'specialist',
    philosophyTarget: 0,
    synergyPlaystyles: [
      'line_breaker',
      'ball_winner',
      'shot_stopper',
      'box_to_box',
    ],
  },
  total_football: {
    id: 'total_football',
    name: '토탈 풋볼',
    tagline: '누가 어디에 서도 돌아가는 축구',
    effectSummary:
      '전술 노출 -38% · 파훼 피해 -40% | 부포지션 감점 없음 · 같은 라인 -1 · 다른 라인 -4 | 3포지션+ 선수 1~6명 전 라인 +0.35/명 (최대 +2.1) · 개인 OVR +1',
    draftGuideTip:
      '포지션을 3개 이상 보는 선수를 6명까지 모으세요. 같은 전술을 반복해도 상대에게 덜 읽힙니다.',
    badgeColor: '#06b6d4',
    category: 'specialist',
    philosophyTarget: 6,
    synergyPlaystyles: [],
  },
  galactico_manager: {
    id: 'galactico_manager',
    name: '갈락티코 매니저',
    tagline: '스타를 모아 한 팀으로 만드는 감독',
    effectSummary:
      'OVR 88+나 클래식 선발 1~5명 전 라인 +0.42/명 (최대 +2.1) · 개인 OVR +1',
    draftGuideTip:
      'OVR 88 이상 스타와 시대별 클래식을 5명까지 모을수록 공격·중원·수비가 함께 오릅니다.',
    badgeColor: '#fbbf24',
    category: 'builder',
    philosophyTarget: 5,
    synergyPlaystyles: [],
  },
  direct_football: {
    id: 'direct_football',
    name: '다이렉트 풋볼',
    tagline: '군더더기 없이 곧장 골문으로',
    effectSummary:
      '어떤 전술이든 궁합 1~6명 ATT +3.0 · xG 최대 +0.16 | 궁합 선수 OVR +1',
    draftGuideTip:
      '침투형·포처·완성형 FW·측면돌파·후방조율을 6명까지 모으세요. 전술과 상관없이 공격이 오릅니다.',
    badgeColor: '#fb7185',
    category: 'builder',
    philosophyTarget: 6,
    synergyPlaystyles: [
      'line_breaker',
      'poacher',
      'complete_forward',
      'classic_winger',
      'deep_playmaker',
    ],
  },
  defensive_architect: {
    id: 'defensive_architect',
    name: '수비 조직력 전문가',
    tagline: '간격을 지켜 골을 내주지 않는 팀',
    effectSummary:
      '어떤 전술이든 궁합 1~6명 DEF +3.0 · 상대 xG 최대 -0.15 | 궁합 선수 OVR +1',
    draftGuideTip:
      '파이터 CB·빌드업 CB·볼위너·슈퍼세이브 6명이면 어떤 전술을 써도 뒷문이 단단합니다.',
    badgeColor: '#60a5fa',
    category: 'builder',
    philosophyTarget: 6,
    synergyPlaystyles: [
      'stopper_cb',
      'ball_playing_cb',
      'ball_winner',
      'shot_stopper',
    ],
  },
  midfield_maestro: {
    id: 'midfield_maestro',
    name: '중원 지배자',
    tagline: '중원부터 잡고 시작하는 축구',
    effectSummary:
      '어떤 전술이든 궁합 1~6명 MID +3.0 · 점유율 최대 +6% · xG 최대 +0.08 · 상대 xG 최대 -0.06 | 궁합 선수 OVR +1',
    draftGuideTip:
      '후방조율·찬스메이커·B2B·볼위너·빌드업 CB를 6명까지 모을수록 중원 싸움에서 앞섭니다.',
    badgeColor: '#34d399',
    category: 'builder',
    philosophyTarget: 6,
    synergyPlaystyles: [
      'deep_playmaker',
      'playmaker_10',
      'box_to_box',
      'ball_winner',
      'ball_playing_cb',
    ],
  },
  super_sub: {
    id: 'super_sub',
    name: '교체 카드의 귀재',
    tagline: '후반에 들어간 선수가 경기를 바꾼다',
    effectSummary:
      '후반 교체 선수 OVR +3.0 · 팀 ATT +2.0 · MID +1.5 · DEF +1.2 · 교체당 xG +0.11 (최대 +0.33)',
    draftGuideTip:
      '벤치에 침투형·포처·크랙과 스태미나 86 이상 선수를 두고 후반에 넣으세요.',
    badgeColor: '#f472b6',
    category: 'specialist',
    philosophyTarget: 0,
    synergyPlaystyles: [
      'line_breaker',
      'poacher',
      'inverted_winger',
      'classic_winger',
    ],
  },
};

/**
 * v12.66: the philosophy gauge targets as players read them, built from the table above so guide,
 * roulette help and tutorial never drift from it: "9명(3종) · 6명(6종) · 5명(갈락티코 매니저)".
 * v12.88: pass a category to count only that group (the builder line reads "9명(3종) · 6명(4종) · 5명(…)").
 */
export function getPhilosophyTargetSummary(category?: ManagerTraitCategory): string {
  const byTarget = new Map<number, string[]>();
  for (const cfg of Object.values(MANAGER_TRAITS)) {
    if (cfg.philosophyTarget <= 0) continue;
    if (category && cfg.category !== category) continue;
    byTarget.set(cfg.philosophyTarget, [...(byTarget.get(cfg.philosophyTarget) ?? []), cfg.name]);
  }
  return [...byTarget.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([target, names]) => `${target}명(${names.length === 1 ? names[0] : `${names.length}종`})`)
    .join(' · ');
}

const PHILOSOPHY_TARGETS = Object.values(MANAGER_TRAITS)
  .map((cfg) => cfg.philosophyTarget)
  .filter((n) => n > 0);
export const PHILOSOPHY_TARGET_MIN = Math.min(...PHILOSOPHY_TARGETS);
export const PHILOSOPHY_TARGET_MAX = Math.max(...PHILOSOPHY_TARGETS);

/** v12.12.0: Total Football max A·M·D lift at 6 multi-position starters (+0.35 / player, nerfed from 3.25) */
export const TOTAL_FOOTBALL_MAX_LINE_LIFT = 2.1;
/** v12.12.0: Galactico Manager max A·M·D lift at 5 OVR 88+ / Classic starters (+0.42 / player, nerfed from 3.20) */
export const GALACTICO_MAX_LINE_LIFT = 2.1;
export const GALACTICO_MIN_OVR = 88;
/** v11.5: Underdog Killer also fires in near-even matches (our OVR up to 1.5 above the opponent) */
export const UNDERDOG_NEAR_EVEN_OVR_MARGIN = 1.5;
/** Fresh-substitute scorer / assister selection weights (default vs super_sub manager) */
export const JOKER_SCORER_BOOST_DEFAULT = 1.52;
export const JOKER_SCORER_BOOST_SUPER_SUB = 1.9;
export const JOKER_ASSIST_BOOST_SUPER_SUB = 1.35;

export const MANAGER_TRAIT_LIST: ManagerTraitConfig[] =
  Object.values(MANAGER_TRAITS);

export interface ManagerPlayerSynergyEval {
  isMatch: boolean;
  bonus: number; // 0 or 1 (decoupled flat +1 for all matching players, no cap with neighbor synergy)
  badgeLabel: string;
  reason: string;
  matchedPlaystyles: PlaystyleId[];
}

/**
 * Evaluates whether an individual player fits the active Manager Style (completely decoupled from player-to-player links).
 * Every matching player receives a clean flat +1 OVR without capping player link synergy.
 */
export function evaluateManagerPlayerSynergy(
  player: Player,
  managerTraitId: ManagerTraitId | null | undefined,
  _managerOvr = 84,
): ManagerPlayerSynergyEval {
  void _managerOvr;
  if (!managerTraitId) {
    return {
      isMatch: false,
      bonus: 0,
      badgeLabel: '',
      reason: '',
      matchedPlaystyles: [],
    };
  }

  const trait = MANAGER_TRAITS[managerTraitId];
  if (!trait) {
    return {
      isMatch: false,
      bonus: 0,
      badgeLabel: '',
      reason: '',
      matchedPlaystyles: [],
    };
  }

  const matchedPlaystyles = player.playstyles.filter((ps) =>
    trait.synergyPlaystyles.includes(ps),
  );

  // Special trait-specific criteria beyond playstyles
  if (
    managerTraitId === 'galactico_manager' &&
    (player.isLegend || player.ovr >= GALACTICO_MIN_OVR)
  ) {
    return {
      isMatch: true,
      bonus: 1,
      badgeLabel: '감독 궁합',
      reason: `${trait.name}: ${player.isLegend ? `${player.classicEra ?? ''} 클래식`.trim() : `OVR ${player.ovr}`} (+1 OVR)`,
      matchedPlaystyles,
    };
  }

  if (
    managerTraitId === 'total_football' &&
    player.mainPositions.length + player.secondaryPositions.length >= 3
  ) {
    return {
      isMatch: true,
      bonus: 1,
      badgeLabel: '감독 궁합',
      reason: `${trait.name}: 3개 이상 포지션 소화 (+1 OVR)`,
      matchedPlaystyles,
    };
  }

  if (managerTraitId === 'super_sub' && (player.stamina ?? 80) >= 86) {
    return {
      isMatch: true,
      bonus: 1,
      badgeLabel: '감독 궁합',
      reason: `${trait.name}: 스태미나 ${player.stamina} (+1 OVR)`,
      matchedPlaystyles,
    };
  }

  if (matchedPlaystyles.length > 0) {
    const names = matchedPlaystyles
      .map((ps) => PLAYSTYLES[ps]?.shortName ?? ps)
      .join('·');
    return {
      isMatch: true,
      bonus: 1,
      badgeLabel: '감독 궁합',
      reason: `${trait.name} (${names}) (+1 OVR)`,
      matchedPlaystyles,
    };
  }

  return {
    isMatch: false,
    bonus: 0,
    badgeLabel: '',
    reason: '',
    matchedPlaystyles: [],
  };
}

export interface ManagerTeamEffectInput {
  traitId: ManagerTraitId | null | undefined;
  starters: (Player | null)[];
  tactic?: TacticId;
  /** Optional match-day / live context for situational specialist traits */
  userAvgOvr?: number;
  oppAvgOvr?: number;
  opponentRank?: number;
  isBigKnockout?: boolean;
  halftimeAdjusted?: boolean;
  halftimeSubsMade?: number;
  isSecondHalf?: boolean;
  trailingAtHalftime?: boolean;
  /** True during full-match quick/auto-sim so halftime_wizard & super_sub apply realistic 2nd-half averaged impact */
  isFullMatchQuickSim?: boolean;
}

/** '3/9명': matching players against the number the trait asks for. Traits without such a number show the count alone. */
export function formatManagerFitCount(count: number, traitId?: ManagerTraitId | null): string {
  const target = traitId ? (MANAGER_TRAITS[traitId]?.philosophyTarget ?? 0) : 0;
  return target > 0 ? `${Math.min(count, target)}/${target}명` : `${count}명`;
}

export interface ManagerTeamEffectResult {
  category: ManagerTraitCategory;
  matchedCount: number;
  targetCount: number;
  progressRatio: number; // 0..1
  isTacticSynergyActive: boolean;
  isSituationalActive: boolean;
  /** Always-on / tactic-matching bonuses displayed live on Squad/Draft/Tactics A/M/D */
  baseAttDelta: number;
  baseMidDelta: number;
  baseDefDelta: number;
  /** Situational match bonuses (big_game, underdog, halftime, super_sub) */
  situationalAttDelta: number;
  situationalMidDelta: number;
  situationalDefDelta: number;
  /** Combined total (base + situational) */
  attDelta: number;
  midDelta: number;
  defDelta: number;
  xgBonus: number;
  oppXgPenalty: number;
  possessionBonus: number;
  halftimeTacticMultiplier: number;
  staminaDrainMult: number; // multiplier applied on top of TACTIC_STAMINA_MULT (e.g. 1.15/1.35 for gegenpress_guru)
  jokerOvrLift: number; // 1.4 default, 3.0 for super_sub
  /** Short, clean summary badge text for UI (no verbose prose) */
  compactSummary: string;
  situationalBadge?: string;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function formatStatDeltaParts(att: number, mid: number, def: number): string {
  const a = Math.round(att * 10) / 10;
  const m = Math.round(mid * 10) / 10;
  const d = Math.round(def * 10) / 10;
  if (a > 0 && a === m && m === d) {
    return `전 라인 +${a.toFixed(1)}`;
  }
  const parts: string[] = [];
  if (a > 0) parts.push(`공격 +${a.toFixed(1)}`);
  if (m > 0) parts.push(`중원 +${m.toFixed(1)}`);
  if (d > 0) parts.push(`수비 +${d.toFixed(1)}`);
  return parts.join(' · ');
}

/**
 * Single Source of Truth for all 14 Manager Trait team-level effects.
 * Used identically by `calculateTeamRatings` (live A/M/D UI across Solo/Draft/Transfer/UCL/MP/Dream)
 * and `matchEngine` (with zero double-counting via `TeamRatings.managerAtt/Mid/DefBonus`).
 */
export function evaluateManagerTeamEffect(
  input: ManagerTeamEffectInput,
): ManagerTeamEffectResult {
  const {
    traitId,
    starters,
    tactic = 'balanced',
    userAvgOvr,
    oppAvgOvr,
    opponentRank,
    isBigKnockout = false,
    halftimeAdjusted = false,
    halftimeSubsMade = 0,
    isSecondHalf = false,
    trailingAtHalftime = false,
    isFullMatchQuickSim = false,
  } = input;

  const empty: ManagerTeamEffectResult = {
    category: 'specialist',
    matchedCount: 0,
    targetCount: 0,
    progressRatio: 0,
    isTacticSynergyActive: false,
    isSituationalActive: false,
    baseAttDelta: 0,
    baseMidDelta: 0,
    baseDefDelta: 0,
    situationalAttDelta: 0,
    situationalMidDelta: 0,
    situationalDefDelta: 0,
    attDelta: 0,
    midDelta: 0,
    defDelta: 0,
    xgBonus: 0,
    oppXgPenalty: 0,
    possessionBonus: 0,
    halftimeTacticMultiplier: 1.0,
    staminaDrainMult: 1.0,
    jokerOvrLift: 1.4,
    compactSummary: '',
  };

  if (!traitId) return empty;
  const cfg = MANAGER_TRAITS[traitId];
  if (!cfg) return empty;

  const filled = starters.filter((p): p is Player => p !== null);
  const targetCount = cfg.philosophyTarget;

  // 100% unified matching: every player with ★ manager fit increments matchedCount identically
  const matchedCount = filled.filter(
    (p) => evaluateManagerPlayerSynergy(p, traitId).isMatch,
  ).length;

  const progressRatio =
    targetCount > 0 ? Math.min(1, matchedCount / targetCount) : 0;
  const isTacticSynergyActive = Boolean(
    cfg.synergyTactic && cfg.synergyTactic === tactic,
  );

  let baseAttDelta = 0;
  let baseMidDelta = 0;
  let baseDefDelta = 0;
  let situationalAttDelta = 0;
  let situationalMidDelta = 0;
  let situationalDefDelta = 0;
  let xgBonus = 0;
  let oppXgPenalty = 0;
  let possessionBonus = 0;
  let halftimeTacticMultiplier = 1.0;
  let staminaDrainMult = 1.0;
  let jokerOvrLift = 1.4;
  let isSituationalActive = false;
  let situationalBadge: string | undefined;

  switch (traitId) {
    // ── Group A: Tactic + 1..9 Builder Managers ────────────────────────────
    case 'tiki_taka':
      baseMidDelta += 3.2 * progressRatio;
      possessionBonus += 6.5 * progressRatio;
      if (isTacticSynergyActive) {
        baseAttDelta += 1.0;
        baseMidDelta += 1.0;
      }
      break;

    case 'gegenpress_guru':
      baseAttDelta += 2.2 * progressRatio;
      baseMidDelta += 1.8 * progressRatio;
      if (isTacticSynergyActive) {
        baseAttDelta += 0.8;
        baseDefDelta += 0.8;
        staminaDrainMult = 1.15 / 1.35; // mitigates gegenpressing stamina drain 1.35 -> 1.15
      }
      break;

    case 'catenaccio':
      baseDefDelta += 3.3 * progressRatio;
      if (isTacticSynergyActive) {
        baseDefDelta += 1.2;
        oppXgPenalty += 0.14;
      }
      break;

    case 'wing_bomber':
      baseAttDelta += 2.6 * progressRatio;
      if (isTacticSynergyActive) {
        baseAttDelta += 1.2;
        xgBonus += 0.15;
      }
      break;

    // ── Group B: Always-On Line Specialists (1..6 players) ─────────────────
    case 'defensive_architect':
      baseDefDelta += 3.0 * progressRatio;
      oppXgPenalty += 0.15 * progressRatio;
      break;

    case 'midfield_maestro':
      baseMidDelta += 3.0 * progressRatio;
      possessionBonus += 6 * progressRatio;
      // v11.5: midfield control now also creates chances and chokes the opponent's supply
      xgBonus += 0.08 * progressRatio;
      oppXgPenalty += 0.06 * progressRatio;
      break;

    case 'direct_football':
      baseAttDelta += 3.0 * progressRatio;
      xgBonus += 0.16 * progressRatio;
      break;

    case 'galactico_manager': {
      // v12.12.0: OVR 88+ / Classic 1..5 players (+0.42/player, max +2.10 A·M·D)
      const lift = GALACTICO_MAX_LINE_LIFT * progressRatio;
      baseAttDelta += lift;
      baseMidDelta += lift;
      baseDefDelta += lift;
      break;
    }

    // ── Group C: Signature Specialists ─────────────────────────────────────
    case 'total_football': {
      // v12.12.0: Position penalty 0/-1/-4 in positionEngine + 3+ position multi-player bonus (1..6 players, +0.35/player, max +2.10 A·M·D)
      // Tactical exposure -38% / counter damage -40% lives in tacticalAdaptationEngine
      const lift = TOTAL_FOOTBALL_MAX_LINE_LIFT * progressRatio;
      baseAttDelta += lift;
      baseMidDelta += lift;
      baseDefDelta += lift;
      break;
    }

    case 'set_piece_master':
      // v12.12.0: Adds visible aerial/set-piece A·D (+0.9 at 6 players) + xG +0.15..+0.30 + oppXg -0.07
      baseAttDelta += 0.9 * progressRatio;
      baseDefDelta += 0.9 * progressRatio;
      xgBonus += 0.15 + 0.15 * progressRatio;
      oppXgPenalty += 0.07;
      break;

    case 'big_game_hunter': {
      const isBig =
        isBigKnockout ||
        (opponentRank !== undefined && opponentRank <= 6) ||
        (oppAvgOvr !== undefined && oppAvgOvr >= 84);
      if (isBig) {
        isSituationalActive = true;
        situationalAttDelta += 2.5;
        situationalMidDelta += 2.5;
        situationalDefDelta += 2.5;
        xgBonus += 0.14;
        situationalBadge = '빅게임 전 라인 +2.5';
      }
      break;
    }

    case 'underdog_killer': {
      // v11.5: near-even matches (our OVR up to +1.5) also fire a reduced tier; lower tiers gained xG / defensive edge
      if (
        userAvgOvr !== undefined &&
        oppAvgOvr !== undefined &&
        userAvgOvr <= oppAvgOvr + UNDERDOG_NEAR_EVEN_OVR_MARGIN
      ) {
        const gap = oppAvgOvr - userAvgOvr;
        isSituationalActive = true;
        if (gap >= 5) {
          situationalAttDelta += 3.5;
          situationalMidDelta += 3.5;
          situationalDefDelta += 3.5;
          xgBonus += 0.16;
          oppXgPenalty += 0.12;
          situationalBadge = '자이언트 킬러 전 라인 +3.5';
        } else if (gap >= 2) {
          situationalAttDelta += 2.8;
          situationalMidDelta += 2.8;
          situationalDefDelta += 2.8;
          xgBonus += 0.06;
          oppXgPenalty += 0.1;
          situationalBadge = '언더독 전 라인 +2.8';
        } else if (gap >= 0) {
          situationalAttDelta += 2.0;
          situationalMidDelta += 2.0;
          situationalDefDelta += 2.0;
          oppXgPenalty += 0.05;
          situationalBadge = '언더독 전 라인 +2.0';
        } else {
          situationalAttDelta += 1.2;
          situationalMidDelta += 1.2;
          situationalDefDelta += 1.2;
          situationalBadge = '접전 전 라인 +1.2';
        }
      }
      break;
    }

    case 'halftime_wizard':
      if (isSecondHalf && halftimeAdjusted) {
        isSituationalActive = true;
        halftimeTacticMultiplier = 1.8;
        situationalAttDelta += 2.0 + (trailingAtHalftime ? 1.0 : 0);
        situationalMidDelta += 1.7;
        situationalDefDelta += 1.4;
        xgBonus += 0.24 + (trailingAtHalftime ? 0.12 : 0);
        situationalBadge = trailingAtHalftime
          ? '하프타임 추격 · 효과 1.8배'
          : '하프타임 변경 · 효과 1.8배';
      } else if (isFullMatchQuickSim) {
        // Quick/auto-sim averages the coach's 2nd-half halftime adaptation across 90 minutes
        isSituationalActive = true;
        situationalAttDelta += 1.2;
        situationalMidDelta += 1.0;
        situationalDefDelta += 0.9;
        xgBonus += 0.16;
      }
      break;

    case 'super_sub':
      jokerOvrLift = 3.0;
      if (isSecondHalf && halftimeSubsMade > 0) {
        isSituationalActive = true;
        situationalAttDelta += 2.0;
        situationalMidDelta += 1.5;
        situationalDefDelta += 1.2;
        xgBonus += Math.min(0.33, halftimeSubsMade * 0.11);
        situationalBadge = `조커 ${halftimeSubsMade}명 · OVR +3.0`;
      } else if (isFullMatchQuickSim) {
        // Quick/auto-sim averages 2nd-half super-sub impact across 90 minutes
        isSituationalActive = true;
        const effectiveQuickSubs = Math.max(2, halftimeSubsMade);
        situationalAttDelta += 1.0;
        situationalMidDelta += 0.8;
        situationalDefDelta += 0.6;
        xgBonus += Math.min(0.18, effectiveQuickSubs * 0.06);
      }
      break;
  }

  baseAttDelta = round2(baseAttDelta);
  baseMidDelta = round2(baseMidDelta);
  baseDefDelta = round2(baseDefDelta);
  situationalAttDelta = round2(situationalAttDelta);
  situationalMidDelta = round2(situationalMidDelta);
  situationalDefDelta = round2(situationalDefDelta);

  const attDelta = round2(baseAttDelta + situationalAttDelta);
  const midDelta = round2(baseMidDelta + situationalMidDelta);
  const defDelta = round2(baseDefDelta + situationalDefDelta);

  // Build crisp, zero-clutter summary label for UI
  const statText = formatStatDeltaParts(baseAttDelta, baseMidDelta, baseDefDelta);
  let compactSummary = statText;
  if (!compactSummary) {
    if (traitId === 'set_piece_master') {
      compactSummary = `세트피스 xG +${xgBonus.toFixed(2)}`;
    } else if (traitId === 'big_game_hunter') {
      compactSummary = situationalBadge ?? '강팀·토너먼트 전 라인 +2.5';
    } else if (traitId === 'underdog_killer') {
      compactSummary = situationalBadge ?? '동급↑ 상대 전 라인 +1.2~3.5';
    } else if (traitId === 'halftime_wizard') {
      compactSummary = '하프타임 변경 1.8배';
    } else if (traitId === 'super_sub') {
      compactSummary = '교체 조커 OVR +3.0';
    } else if (traitId === 'total_football') {
      compactSummary = '부포지션 감점 없음 · 파훼 피해↓';
    }
  } else if (isTacticSynergyActive && cfg.synergyTactic) {
    compactSummary = `${compactSummary} (추천 전술)`;
  }

  return {
    category: cfg.category,
    matchedCount,
    targetCount,
    progressRatio: round2(progressRatio),
    isTacticSynergyActive,
    isSituationalActive,
    baseAttDelta,
    baseMidDelta,
    baseDefDelta,
    situationalAttDelta,
    situationalMidDelta,
    situationalDefDelta,
    attDelta,
    midDelta,
    defDelta,
    xgBonus: round2(xgBonus),
    oppXgPenalty: round2(oppXgPenalty),
    possessionBonus: round2(possessionBonus),
    halftimeTacticMultiplier,
    staminaDrainMult,
    jokerOvrLift,
    compactSummary,
    situationalBadge,
  };
}

export type ManagerFitScalingMode = 'progressive' | 'situational';

export interface ManagerFitStarterEntry {
  slotIndex: number;
  player: Player;
  /** True if this starter increments the 1..11 team-level scaling (always false for situational specialists) */
  countsForTeamEffect: boolean;
  /** True if this starter receives individual ★+1 OVR manager synergy */
  hasPersonalSynergy: boolean;
  reason: string;
}

export interface ManagerFitMilestone {
  count: number;
  attDelta: number;
  midDelta: number;
  defDelta: number;
  ovrDelta: number;
  summary: string;
  reached: boolean;
}

export interface ManagerFitSituationalRule {
  shortTrigger: string;
  triggerLabel: string;
  effectLabel: string;
  note: string;
}

export interface ManagerFitDetail {
  traitId: ManagerTraitId;
  config: ManagerTraitConfig;
  scalingMode: ManagerFitScalingMode;
  /** Headline numerator out of totalSlots (identical for personal ★+1 and team scaling on progressive traits) */
  matchedCount: number;
  /** Target denominator: 6 for rare-criteria traits (total_football / galactico_manager), 11 for style builders & situational */
  totalSlots: number;
  filledCount: number;
  /** Starters receiving individual ★+1 OVR */
  personalMatchedCount: number;
  /** Starters scaling team stats (0 for situational traits whose team effect does not depend on count) */
  teamScalingMatchedCount: number;
  /** Always false now that all 10 progressive traits share a 100% unified criteria */
  hasSeparatePersonalCriteria: boolean;
  effect: ManagerTeamEffectResult;
  /** Team OVR lift from baseAtt/Mid/Def deltas = (ΔA + ΔM + ΔD) / 3 */
  teamLineOvrDelta: number;
  /** Average OVR lift across 11 starters from personal ★+1 bonuses */
  personalAvgOvrDelta: number;
  /** Combined visible team OVR lift */
  totalOvrDelta: number;
  /** Short active effect chips for 1-line UI display */
  activeBoostChips: string[];
  /** Criteria labels for matching players */
  criteriaLabels: string[];
  /** Korean tactic label if this manager has a recommended synergy tactic */
  synergyTacticLabel: string | null;
  /** Recommended tactic bonus description (for Group A managers) */
  tacticSynergyBonusLabel: string | null;
  /** Per-player scaling step description for progressive traits (null for situational) */
  perPlayerStepLabel: string | null;
  /** Next milestone (2/4/6 or 3/6/9/11) for progressive traits */
  nextMilestone: {
    targetCount: number;
    remaining: number;
    summary: string;
  } | null;
  /** Milestone reference table (empty for situational traits so players never think count scales team effect) */
  milestones: ManagerFitMilestone[];
  /** Explicit trigger & non-scaling note for the 4 situational specialists */
  situationalRule: ManagerFitSituationalRule | null;
  /** Matched starters */
  matchedStarters: ManagerFitStarterEntry[];
  /** Filled starters that do not match this manager */
  unmatchedStarters: { slotIndex: number; player: Player }[];
}

const SYNERGY_TACTIC_LABELS: Record<TacticId, string> = {
  balanced: '밸런스',
  possession: '점유율',
  gegenpressing: '압박',
  counter: '역습',
  wingplay: '측면',
};

const TACTIC_SYNERGY_BONUS_LABELS: Partial<Record<ManagerTraitId, string>> = {
  tiki_taka: '점유율 전술 시 ATT +1.0 · MID +1.0 추가',
  gegenpress_guru: '압박 전술 시 ATT +0.8 · DEF +0.8 · 체력 소모 완화',
  catenaccio: '역습 전술 시 DEF +1.2 · 상대 xG -0.14 추가',
  wing_bomber: '측면 전술 시 ATT +1.2 · xG +0.15 추가',
};

const PER_PLAYER_STEP_LABELS: Partial<Record<ManagerTraitId, string>> = {
  tiki_taka: '+1명당 MID +0.36 · 점유율 +0.7% (최대 9명)',
  gegenpress_guru: '+1명당 ATT +0.24 · MID +0.20 (최대 9명)',
  catenaccio: '+1명당 DEF +0.37 (최대 9명)',
  wing_bomber: '+1명당 ATT +0.43 (최대 6명)',
  direct_football: '+1명당 ATT +0.50 · xG +0.027 (최대 6명)',
  defensive_architect: '+1명당 DEF +0.50 · 상대 xG -0.025 (최대 6명)',
  midfield_maestro: '+1명당 MID +0.50 · 점유율 +1.0% · xG +0.013 · 상대 xG -0.01 (최대 6명)',
  galactico_manager: '+1명당 전 라인 +0.42 (최대 5명)',
  total_football: '+1명당 전 라인 +0.35 (최대 6명)',
  set_piece_master: '+1명당 ATT/DEF +0.15 · 세트피스 xG +0.025 (최대 6명 · +0.30)',
};

const SITUATIONAL_RULES: Partial<
  Record<ManagerTraitId, ManagerFitSituationalRule>
> = {
  big_game_hunter: {
    shortTrigger: '강팀·빅매치 +2.5',
    triggerLabel: '상위 6팀 · OVR 84+ · 컵 4강/결승 · UCL 토너먼트',
    effectLabel: '전 라인 +2.5 · xG +0.14',
    note: '궁합 인원과 상관없이 조건만 맞으면 적용됩니다. 궁합 선수는 개인 OVR +1을 따로 받습니다.',
  },
  underdog_killer: {
    shortTrigger: '동급↑ 상대 +1.2~3.5',
    triggerLabel: '상대 평균 OVR이 우리와 비슷하거나(1.5 이내) 더 높을 때',
    effectLabel: '격차별 전 라인 +1.2 / +2.0 / +2.8 / +3.5 · 격차가 크면 xG도 유리',
    note: '궁합 인원과 상관없이 상대 전력만 봅니다. 궁합 선수는 개인 OVR +1을 따로 받습니다.',
  },
  halftime_wizard: {
    shortTrigger: '하프타임 변경 1.8배',
    triggerLabel: '하프타임에 전술이나 포메이션을 바꿨을 때',
    effectLabel: '변경 효과 1.8배 · ATT +2.0 · MID +1.7 · DEF +1.4 · xG +0.24 (지고 있으면 더)',
    note: '궁합 인원과 상관없이 하프타임에 바꾸면 적용됩니다. 궁합 선수는 개인 OVR +1을 따로 받습니다.',
  },
  super_sub: {
    shortTrigger: '후반 조커 +3.0',
    triggerLabel: '후반에 벤치 선수를 넣었을 때',
    effectLabel: '조커 OVR +3.0 · ATT +2.0 · MID +1.5 · DEF +1.2 · 교체당 xG +0.11',
    note: '궁합 인원과 상관없이 후반 교체에 적용됩니다. 스킵이나 자동진행 때도 55분부터 4~5명을 먼저 넣습니다. 궁합 선수는 개인 OVR +1을 따로 받습니다.',
  },
};

function buildMilestoneAtCount(
  traitId: ManagerTraitId,
  count: number,
  targetCount: number,
  currentCount: number,
): ManagerFitMilestone {
  const ratio = Math.min(1, count / Math.max(1, targetCount));
  let att = 0;
  let mid = 0;
  let def = 0;
  let extra = '';

  switch (traitId) {
    case 'tiki_taka':
      mid = 3.2 * ratio;
      extra = `점유 +${(6.5 * ratio).toFixed(1)}%`;
      break;
    case 'gegenpress_guru':
      att = 2.2 * ratio;
      mid = 1.8 * ratio;
      break;
    case 'catenaccio':
      def = 3.3 * ratio;
      break;
    case 'wing_bomber':
      att = 2.6 * ratio;
      break;
    case 'defensive_architect':
      def = 3.0 * ratio;
      extra = `상대 xG -${(0.15 * ratio).toFixed(2)}`;
      break;
    case 'midfield_maestro':
      mid = 3.0 * ratio;
      extra = `점유 +${(6 * ratio).toFixed(1)}% · xG +${(0.08 * ratio).toFixed(2)} · 상대 xG -${(0.06 * ratio).toFixed(2)}`;
      break;
    case 'direct_football':
      att = 3.0 * ratio;
      extra = `xG +${(0.16 * ratio).toFixed(2)}`;
      break;
    case 'galactico_manager': {
      const lift = GALACTICO_MAX_LINE_LIFT * ratio;
      att = lift;
      mid = lift;
      def = lift;
      break;
    }
    case 'total_football': {
      const lift = TOTAL_FOOTBALL_MAX_LINE_LIFT * ratio;
      att = lift;
      mid = lift;
      def = lift;
      break;
    }
    case 'set_piece_master':
      att = 0.9 * ratio;
      def = 0.9 * ratio;
      extra = `세트피스 xG +${(0.15 + 0.15 * ratio).toFixed(2)}`;
      break;
    default:
      break;
  }

  const attDelta = round2(att);
  const midDelta = round2(mid);
  const defDelta = round2(def);
  const ovrDelta = round2((attDelta + midDelta + defDelta) / 3);
  const statStr = formatStatDeltaParts(attDelta, midDelta, defDelta);
  const summary = [statStr, extra].filter(Boolean).join(' · ');

  return {
    count,
    attDelta,
    midDelta,
    defDelta,
    ovrDelta,
    summary,
    reached: currentCount >= count,
  };
}

function getCriteriaLabels(traitId: ManagerTraitId): string[] {
  const cfg = MANAGER_TRAITS[traitId];
  if (!cfg) return [];
  if (traitId === 'galactico_manager') {
    return [`OVR ${GALACTICO_MIN_OVR}+ · 클래식`];
  }
  if (traitId === 'total_football') {
    return ['3포지션+ 멀티'];
  }
  const styleNames = cfg.synergyPlaystyles.map(
    (ps) => PLAYSTYLES[ps]?.shortName ?? PLAYSTYLES[ps]?.name ?? ps,
  );
  if (traitId === 'super_sub') {
    return ['스태미나 86+', ...styleNames];
  }
  return styleNames;
}

/**
 * Single Source of Truth detail evaluator for Manager Fit UI across all Draft & Squad screens.
 * Strictly mirrors `evaluateManagerTeamEffect` and `evaluateManagerPlayerSynergy` without duplicating formulas.
 */
export function evaluateManagerFitDetail(params: {
  traitId: ManagerTraitId | null | undefined;
  starters: (Player | null)[];
  tactic?: TacticId;
}): ManagerFitDetail | null {
  const { traitId, starters, tactic = 'balanced' } = params;
  if (!traitId) return null;
  const cfg = MANAGER_TRAITS[traitId];
  if (!cfg) return null;

  const effect = evaluateManagerTeamEffect({ traitId, starters, tactic });
  const scalingMode: ManagerFitScalingMode =
    cfg.philosophyTarget > 0 ? 'progressive' : 'situational';
  const totalSlots = cfg.philosophyTarget > 0 ? cfg.philosophyTarget : 11;

  const matchedStarters: ManagerFitStarterEntry[] = [];
  const unmatchedStarters: { slotIndex: number; player: Player }[] = [];
  let filledCount = 0;
  let personalMatchedCount = 0;
  let teamScalingMatchedCount = 0;

  starters.forEach((player, slotIndex) => {
    if (!player) return;
    filledCount += 1;
    const personal = evaluateManagerPlayerSynergy(player, traitId);
    const countsForTeam = scalingMode === 'progressive' && personal.isMatch;
    if (personal.isMatch) personalMatchedCount += 1;
    if (countsForTeam) teamScalingMatchedCount += 1;

    if (personal.isMatch) {
      matchedStarters.push({
        slotIndex,
        player,
        countsForTeamEffect: countsForTeam,
        hasPersonalSynergy: true,
        reason: personal.reason,
      });
    } else {
      unmatchedStarters.push({ slotIndex, player });
    }
  });

  const matchedCount = personalMatchedCount;

  const teamLineOvrDelta = round2(
    (effect.baseAttDelta + effect.baseMidDelta + effect.baseDefDelta) / 3,
  );
  const personalAvgOvrDelta = round2(personalMatchedCount / 11);
  const totalOvrDelta = round2(teamLineOvrDelta + personalAvgOvrDelta);

  const activeBoostChips: string[] = [];
  const situationalRule =
    scalingMode === 'situational' ? (SITUATIONAL_RULES[traitId] ?? null) : null;

  if (scalingMode === 'situational' && situationalRule) {
    activeBoostChips.push('팀 효과 인원 무관');
    activeBoostChips.push(situationalRule.shortTrigger);
  } else {
    const statPart = formatStatDeltaParts(
      effect.baseAttDelta,
      effect.baseMidDelta,
      effect.baseDefDelta,
    );
    if (statPart) {
      activeBoostChips.push(statPart);
    }
    if (traitId === 'set_piece_master') {
      activeBoostChips.push(`세트피스 xG +${effect.xgBonus.toFixed(2)}`);
      activeBoostChips.push(`상대 xG -${effect.oppXgPenalty.toFixed(2)}`);
    } else {
      if (effect.possessionBonus > 0) {
        activeBoostChips.push(`점유 +${effect.possessionBonus.toFixed(1)}%`);
      }
      if (effect.xgBonus > 0) {
        activeBoostChips.push(`xG +${effect.xgBonus.toFixed(2)}`);
      }
      if (effect.oppXgPenalty > 0) {
        activeBoostChips.push(`상대 xG -${effect.oppXgPenalty.toFixed(2)}`);
      }
      if (traitId === 'total_football') {
        activeBoostChips.push('부포지션 감점 없음');
        activeBoostChips.push('노출 -38% · 파훼 피해 -40%');
      }
      if (traitId === 'gegenpress_guru' && effect.isTacticSynergyActive) {
        activeBoostChips.push('체력 소모↓');
      }
    }
  }

  const milestoneCounts =
    totalSlots === 4
      ? [1, 2, 4]
      : totalSlots === 5
        ? [1, 3, 5]
        : totalSlots === 6
          ? [2, 4, 6]
          : totalSlots === 9
            ? [3, 6, 9]
            : [3, 6, 9, 11];
  const milestones: ManagerFitMilestone[] =
    scalingMode === 'progressive'
      ? milestoneCounts.map((c) =>
          buildMilestoneAtCount(traitId, c, totalSlots, matchedCount),
        )
      : [];

  const nextMs = milestones.find((m) => m.count > matchedCount) ?? null;
  const nextMilestone = nextMs
    ? {
        targetCount: nextMs.count,
        remaining: nextMs.count - matchedCount,
        summary: nextMs.summary,
      }
    : null;

  return {
    traitId,
    config: cfg,
    scalingMode,
    matchedCount,
    totalSlots,
    filledCount,
    personalMatchedCount,
    teamScalingMatchedCount,
    hasSeparatePersonalCriteria: false,
    effect,
    teamLineOvrDelta,
    personalAvgOvrDelta,
    totalOvrDelta,
    activeBoostChips,
    criteriaLabels: getCriteriaLabels(traitId),
    synergyTacticLabel: cfg.synergyTactic
      ? SYNERGY_TACTIC_LABELS[cfg.synergyTactic]
      : null,
    tacticSynergyBonusLabel: TACTIC_SYNERGY_BONUS_LABELS[traitId] ?? null,
    perPlayerStepLabel: PER_PLAYER_STEP_LABELS[traitId] ?? null,
    nextMilestone,
    milestones,
    situationalRule,
    matchedStarters,
    unmatchedStarters,
  };
}
