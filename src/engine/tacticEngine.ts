import { FORMATIONS, formatFormationText } from '../data/formations';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player, PlaystyleId } from '../types/player';
import { evaluatePositionFit } from './positionEngine';
import { josa, josaOf } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';

export interface TacticMeta {
  id: TacticId;
  name: string;
  shortName: string;
  description: string;
  strongAgainst: string;
  weakAgainst: string;
  possessionMod: number; // % modifier
}

export const TACTICS: Record<TacticId, TacticMeta> = {
  possession: {
    id: 'possession',
    name: '점유율',
    shortName: '점유율',
    description: '짧은 패스로 공을 오래 쥐고 상대 수비에 틈이 나기를 기다립니다.',
    strongAgainst: '측면',
    weakAgainst: '압박',
    possessionMod: 5.5,
  },
  gegenpressing: {
    id: 'gegenpressing',
    name: '게겐프레싱',
    shortName: '압박',
    description: '라인을 올려 앞에서 공을 뺏고, 그 자리에서 곧장 공격합니다.',
    strongAgainst: '점유율',
    weakAgainst: '역습',
    possessionMod: 1.5,
  },
  counter: {
    id: 'counter',
    name: '선수비 후역습',
    shortName: '역습',
    description: '내려서서 버티다가 공을 뺏으면 뒷공간으로 빠르게 찌릅니다.',
    strongAgainst: '압박',
    weakAgainst: '측면',
    possessionMod: -5.5,
  },
  wingplay: {
    id: 'wingplay',
    name: '측면 공략',
    shortName: '측면',
    description: '윙어와 윙백이 바깥을 넓게 쓰고 크로스로 박스를 두드립니다.',
    strongAgainst: '역습',
    weakAgainst: '점유율',
    possessionMod: -0.5,
  },
  balanced: {
    id: 'balanced',
    name: '밸런스',
    shortName: '밸런스',
    description: '앞뒤 간격을 지키는 기본형입니다. 뚜렷한 약점이 없습니다.',
    strongAgainst: '없음 (어느 전술에도 밀리지 않음)',
    weakAgainst: '없음 (뚜렷한 약점 없음)',
    possessionMod: 0,
  },
};

export const TACTIC_LIST: TacticMeta[] = [
  TACTICS.possession,
  TACTICS.gegenpressing,
  TACTICS.counter,
  TACTICS.wingplay,
  TACTICS.balanced,
];

/**
 * Symmetric 5-tactic rock-paper-scissors matrix (in effective OVR points).
 * Strong advantage: +2.8, neutral: 0. Fallback only (rosters under 11); the live verdict comes from the
 * zone clash in unifiedTacticsEngine, which produces the same cycle: possession > wingplay > counter >
 * gegenpressing > possession, with balanced neutral.
 */
const TACTIC_MATRIX: Record<TacticId, Record<TacticId, number>> = {
  possession: {
    possession: 0,
    gegenpressing: -2.8,
    counter: 0,
    wingplay: 2.8,
    balanced: 0,
  },
  gegenpressing: {
    possession: 2.8,
    gegenpressing: 0,
    counter: -2.8,
    wingplay: 0,
    balanced: 0,
  },
  counter: {
    possession: 0,
    gegenpressing: 2.8,
    counter: 0,
    wingplay: -2.8,
    balanced: 0,
  },
  wingplay: {
    possession: -2.8,
    gegenpressing: 0,
    counter: 2.8,
    wingplay: 0,
    balanced: 0,
  },
  balanced: {
    possession: 0,
    gegenpressing: 0,
    counter: 0,
    wingplay: 0,
    balanced: 0,
  },
};

export interface MatchupEvaluation {
  delta: number; // positive = advantageous
  verdict: 'advantage' | 'slight_advantage' | 'neutral' | 'slight_disadvantage' | 'disadvantage';
  label: string;
  reason: string;
}

export function getTacticMatchupReason(
  myTactic: TacticId,
  oppTactic: TacticId,
): string {
  if (myTactic === 'possession' && oppTactic === 'wingplay') {
    return '중원 점유로 상대의 측면 전개와 크로스 공급 자체를 차단합니다.';
  }
  if (myTactic === 'possession' && oppTactic === 'gegenpressing') {
    return '상대의 강한 전방 압박에 빌드업 실수가 유발될 위험이 큽니다.';
  }
  if (myTactic === 'gegenpressing' && oppTactic === 'possession') {
    return '상대의 짧은 후방 빌드업을 높은 위치에서 강하게 압박해 탈취합니다.';
  }
  if (myTactic === 'gegenpressing' && oppTactic === 'counter') {
    return '높은 압박 라인 배후 공간을 상대 역습에 정면으로 노출할 위험이 큽니다.';
  }
  if (myTactic === 'counter' && oppTactic === 'gegenpressing') {
    return '낮은 블록으로 압박을 무력화하고 상대 높은 라인의 뒷공간을 역습으로 찌릅니다.';
  }
  if (myTactic === 'counter' && oppTactic === 'wingplay') {
    return '낮게 내려앉은 밀집 수비가 측면 오버래핑과 반복 크로스에 흔들립니다.';
  }
  if (myTactic === 'wingplay' && oppTactic === 'counter') {
    return '양 측면을 넓게 써서 가운데로 몰린 상대 수비를 벌립니다.';
  }
  if (myTactic === 'wingplay' && oppTactic === 'possession') {
    return '상대가 공을 오래 소유해 측면 돌파와 크로스 시도 횟수가 줄어듭니다.';
  }
  return '전술 상성이 호각이므로 선수 시너지와 플레이스타일·포메이션 조합이 승부를 가릅니다.';
}

export function evaluateTacticMatchup(
  myTactic: TacticId,
  oppTactic: TacticId,
): MatchupEvaluation {
  const delta = TACTIC_MATRIX[myTactic][oppTactic];
  const reason = getTacticMatchupReason(myTactic, oppTactic);
  if (delta >= 2.0) {
    return {
      delta,
      verdict: 'advantage',
      label: `${TACTICS[myTactic].shortName} > ${TACTICS[oppTactic].shortName} (상성 우위 +${delta.toFixed(1)})`,
      reason,
    };
  }
  if (delta > 0) {
    return {
      delta,
      verdict: 'slight_advantage',
      label: `${TACTICS[myTactic].shortName} > ${TACTICS[oppTactic].shortName} (조금 우위 +${delta.toFixed(1)})`,
      reason,
    };
  }
  if (delta <= -2.0) {
    return {
      delta,
      verdict: 'disadvantage',
      label: `${TACTICS[myTactic].shortName} < ${TACTICS[oppTactic].shortName} (상성 열위 ${delta.toFixed(1)})`,
      reason,
    };
  }
  if (delta < 0) {
    return {
      delta,
      verdict: 'slight_disadvantage',
      label: `${TACTICS[myTactic].shortName} < ${TACTICS[oppTactic].shortName} (조금 열위 ${delta.toFixed(1)})`,
      reason,
    };
  }
  return {
    delta: 0,
    verdict: 'neutral',
    label: '전술 상성 호각 (0.0)',
    reason,
  };
}

/**
 * Legacy fallback 9-formation structural reference matrix.
 * Primary v5.0 match engine uses unified 5-zone lineup clash (`evaluateUnifiedTacticalMatchup`).
 */
const FORMATION_MATRIX: Record<FormationId, Record<FormationId, number>> = {
  '4-3-3': {
    '4-3-3': 0,
    '4-4-2': 0.5,
    '4-4-2-diamond': 0.8,
    '4-2-3-1': 0.8,
    '3-5-2': 0.8,
    '3-5-2-dm': 0.4,
    '3-4-3': 0,
    '3-4-2-1': -0.8,
    '3-3-3-1': 0.5,
    '3-2-4-1': -0.7,
  },
  '4-4-2': {
    '4-3-3': -0.5,
    '4-4-2': 0,
    '4-4-2-diamond': -0.6,
    '4-2-3-1': -0.9,
    '3-5-2': -0.9,
    '3-5-2-dm': -0.5,
    '3-4-3': 0.9,
    '3-4-2-1': 0.8,
    '3-3-3-1': 0.6,
    '3-2-4-1': 0.7,
  },
  '4-4-2-diamond': {
    '4-3-3': -0.8,
    '4-4-2': 0.6,
    '4-4-2-diamond': 0,
    '4-2-3-1': 0.5,
    '3-5-2': 0.4,
    '3-5-2-dm': 0.3,
    '3-4-3': -0.9,
    '3-4-2-1': 0.2,
    '3-3-3-1': 0.4,
    '3-2-4-1': -0.6,
  },
  '4-2-3-1': {
    '4-3-3': -0.8,
    '4-4-2': 0.9,
    '4-4-2-diamond': -0.5,
    '4-2-3-1': 0,
    '3-5-2': 0,
    '3-5-2-dm': 0.2,
    '3-4-3': 0.8,
    '3-4-2-1': 0,
    '3-3-3-1': 0.6,
    '3-2-4-1': -0.4,
  },
  '3-5-2': {
    '4-3-3': -0.8,
    '4-4-2': 0.9,
    '4-4-2-diamond': -0.4,
    '4-2-3-1': 0,
    '3-5-2': 0,
    '3-5-2-dm': -0.3,
    '3-4-3': -0.9,
    '3-4-2-1': 0.8,
    '3-3-3-1': 0.5,
    '3-2-4-1': 0.3,
  },
  '3-5-2-dm': {
    '4-3-3': -0.4,
    '4-4-2': 0.5,
    '4-4-2-diamond': -0.3,
    '4-2-3-1': -0.2,
    '3-5-2': 0.3,
    '3-5-2-dm': 0,
    '3-4-3': -0.5,
    '3-4-2-1': 0.6,
    '3-3-3-1': 1.0,
    '3-2-4-1': 0.5,
  },
  '3-4-3': {
    '4-3-3': 0,
    '4-4-2': -0.9,
    '4-4-2-diamond': 0.9,
    '4-2-3-1': -0.8,
    '3-5-2': 0.9,
    '3-5-2-dm': 0.5,
    '3-4-3': 0,
    '3-4-2-1': -0.4,
    '3-3-3-1': -0.3,
    '3-2-4-1': 0.6,
  },
  '3-4-2-1': {
    '4-3-3': 0.8,
    '4-4-2': -0.8,
    '4-4-2-diamond': -0.2,
    '4-2-3-1': 0,
    '3-5-2': -0.8,
    '3-5-2-dm': -0.6,
    '3-4-3': 0.4,
    '3-4-2-1': 0,
    '3-3-3-1': 0.3,
    '3-2-4-1': -0.2,
  },
  '3-3-3-1': {
    '4-3-3': -0.5,
    '4-4-2': -0.6,
    '4-4-2-diamond': -0.4,
    '4-2-3-1': -0.6,
    '3-5-2': -0.5,
    '3-5-2-dm': -1.0,
    '3-4-3': 0.3,
    '3-4-2-1': -0.3,
    '3-3-3-1': 0,
    '3-2-4-1': -0.5,
  },
  '3-2-4-1': {
    '4-3-3': 0.7,
    '4-4-2': -0.7,
    '4-4-2-diamond': 0.6,
    '4-2-3-1': 0.4,
    '3-5-2': -0.3,
    '3-5-2-dm': -0.5,
    '3-4-3': -0.6,
    '3-4-2-1': 0.2,
    '3-3-3-1': 0.5,
    '3-2-4-1': 0,
  },
};

export interface FormationMatchupResult extends MatchupEvaluation {
  possessionDelta: number;
}

export function evaluateFormationMatchup(
  myFormation: FormationId,
  oppFormation: FormationId,
): FormationMatchupResult {
  const delta = FORMATION_MATRIX[myFormation]?.[oppFormation] ?? 0;
  const my = formatFormationText(myFormation);
  const opp = formatFormationText(oppFormation);

  let possessionDelta = 0;
  if (
    (myFormation === '3-5-2' || myFormation === '4-4-2-diamond' || myFormation === '3-3-3-1' || myFormation === '3-2-4-1') &&
    (oppFormation === '4-3-3' || oppFormation === '4-4-2')
  ) {
    possessionDelta = 3;
  } else if (
    (myFormation === '4-3-3' || myFormation === '4-4-2') &&
    (oppFormation === '3-5-2' || oppFormation === '4-4-2-diamond' || oppFormation === '3-3-3-1' || oppFormation === '3-2-4-1')
  ) {
    possessionDelta = -3;
  } else if (myFormation === '4-2-3-1' && oppFormation === '4-4-2') {
    possessionDelta = 3;
  } else if (myFormation === '4-4-2' && oppFormation === '4-2-3-1') {
    possessionDelta = -3;
  }

  if (delta >= 0.8) {
    return {
      delta,
      possessionDelta,
      verdict: 'advantage',
      label: `${my} vs ${opp} (우위)`,
      reason: `${my} 대형으로 상대 ${opp}의 빈 공간을 파고듭니다.`,
    };
  }
  if (delta > 0) {
    return {
      delta,
      possessionDelta,
      verdict: 'slight_advantage',
      label: `${my} vs ${opp} (조금 우위)`,
      reason: `${my} 배치가 상대 ${opp} 상대로 소폭 유리한 간격을 만듭니다.`,
    };
  }
  if (delta <= -0.8) {
    return {
      delta,
      possessionDelta,
      verdict: 'disadvantage',
      label: `${my} vs ${opp} (열위)`,
      reason: `상대 ${opp}의 수적 우위 구간에 공간이 열릴 수 있습니다.`,
    };
  }
  if (delta < 0) {
    return {
      delta,
      possessionDelta,
      verdict: 'slight_disadvantage',
      label: `${my} vs ${opp} (조금 열위)`,
      reason: `상대 ${opp} 앞에서는 중원과 측면 간격이 벌어집니다.`,
    };
  }
  return {
    delta: 0,
    possessionDelta,
    verdict: 'neutral',
    label: `${my} vs ${opp} (비슷함)`,
    reason: `${josa(my, '와/과')} ${opp}의 구조적 균형은 대등합니다.`,
  };
}

export function getBestCounterTactic(oppTactic: TacticId): TacticId {
  switch (oppTactic) {
    case 'possession':
      return 'gegenpressing';
    case 'gegenpressing':
      return 'counter';
    case 'counter':
      return 'wingplay';
    case 'wingplay':
      return 'possession';
    case 'balanced':
    default:
      return 'possession';
  }
}

export function getBestCounterFormation(oppFormation: FormationId): FormationId {
  switch (oppFormation) {
    case '4-3-3':
      return '3-4-2-1';
    case '4-4-2':
      return '4-2-3-1';
    case '4-4-2-diamond':
      return '3-4-3';
    case '4-2-3-1':
      return '4-3-3';
    case '3-5-2':
      return '3-4-3';
    case '3-5-2-dm':
      return '3-4-3';
    case '3-4-3':
      return '4-4-2';
    case '3-4-2-1':
      return '3-5-2';
    case '3-3-3-1':
      return '3-5-2-dm';
    case '3-2-4-1':
      return '4-4-2';
  }
}

/** v12.91 what the first half looked like from our side: chances (xG) first, then the shot count. */
export type HalftimeFlow =
  | 'dominant'
  | 'better'
  | 'even'
  | 'worse'
  | 'dominated'
  /** many more shots than they had, but the chances were level / theirs */
  | 'shots_only'
  | 'shots_wasted'
  /** far fewer shots than they had, but the chances were level / ours */
  | 'few_shots'
  | 'few_but_better';

/** Gaps as the board shows them: xG in tenths (it prints one decimal), and a shot count nobody would call level. */
const FLOW_XG_EDGE = 3;
const FLOW_XG_CLEAR = 6;
const FLOW_SHOT_GAP = 4;
const xgTenths = (xg: number): number => Math.round(Number(xg.toFixed(1)) * 10);

export function readHalftimeFlow(p: {
  userXg: number;
  oppXg: number;
  userShots?: number;
  oppShots?: number;
}): HalftimeFlow {
  const xg = xgTenths(p.userXg) - xgTenths(p.oppXg);
  const shots = (p.userShots ?? 0) - (p.oppShots ?? 0);
  if (shots >= FLOW_SHOT_GAP) {
    if (xg <= -FLOW_XG_EDGE) return 'shots_wasted';
    if (xg < FLOW_XG_EDGE) return 'shots_only';
    return 'dominant';
  }
  if (shots <= -FLOW_SHOT_GAP) {
    if (xg >= FLOW_XG_EDGE) return 'few_but_better';
    if (xg > -FLOW_XG_EDGE) return 'few_shots';
    return 'dominated';
  }
  if (xg >= FLOW_XG_CLEAR) return 'dominant';
  if (xg >= FLOW_XG_EDGE) return 'better';
  if (xg <= -FLOW_XG_CLEAR) return 'dominated';
  if (xg <= -FLOW_XG_EDGE) return 'worse';
  return 'even';
}

/** The half told in one sentence that never argues with the board above it (score · 점유 · xG · 슈팅). */
function halftimeFlowLine(p: {
  flow: HalftimeFlow;
  userXg: number;
  oppXg: number;
  userShots?: number;
  oppShots?: number;
  userPossession?: number;
}): string {
  const shots = `${p.userShots ?? 0}:${p.oppShots ?? 0}`;
  const xg = `${p.userXg.toFixed(1)}:${p.oppXg.toFixed(1)}`;
  const possession = p.userPossession ?? 50;
  switch (p.flow) {
    case 'dominant':
      return possession <= 43
        ? '공은 상대가 오래 잡았지만 기회는 우리가 훨씬 많았습니다.'
        : '전반은 우리가 몰아붙였습니다.';
    case 'better':
      return '기회는 우리가 조금 더 만들었습니다.';
    case 'worse':
      return '기회는 상대가 조금 더 만들었습니다.';
    case 'dominated':
      return possession >= 57
        ? '공은 우리가 오래 잡았지만 기회는 상대가 훨씬 많았습니다.'
        : '전반 내용은 상대에게 밀렸습니다.';
    case 'shots_only':
      return `슈팅은 ${josa(shots, '으로/로')} 많았지만 xG는 ${josa(xg, '으로/로')} 비슷했습니다.`;
    case 'shots_wasted':
      return `슈팅은 ${josa(shots, '으로/로')} 많았지만 좋은 기회는 상대가 더 잡았습니다.`;
    case 'few_shots':
      return `슈팅은 ${josa(shots, '으로/로')} 적었지만 xG는 ${josa(xg, '으로/로')} 비슷했습니다.`;
    case 'few_but_better':
      return `슈팅은 ${josa(shots, '으로/로')} 적었지만 좋은 기회는 우리가 더 잡았습니다.`;
    default:
      return '팽팽한 전반이었습니다.';
  }
}

/** A second leg is told twice: tonight's score, then the tie's. `edge` > 0 when the tie is ours as it stands. */
function secondLegScoreLine(p: {
  userGoals: number;
  oppGoals: number;
  userAgg: number;
  oppAgg: number;
  edge: number;
}): string {
  const night = `${p.userGoals}:${p.oppGoals}`;
  const agg = `${p.userAgg}:${p.oppAgg}`;
  const nightTo = josa(night, '으로/로');
  const aggTo = josa(agg, '으로/로');
  const nightDiff = p.userGoals - p.oppGoals;
  if (p.userAgg === p.oppAgg && p.edge !== 0) {
    return `오늘 ${night}, 합산 ${agg} 동점인데 원정 골에서 ${p.edge > 0 ? '앞서' : '뒤져'} 있습니다.`;
  }
  if (p.edge > 0) {
    if (nightDiff < 0) return `오늘은 ${nightTo} 뒤지지만 합산 ${aggTo} 앞서 있습니다.`;
    if (nightDiff === 0) return `오늘은 ${night}, 합산은 ${aggTo} 앞서 있습니다.`;
    return `오늘 ${night}, 합산 ${aggTo} 앞서 있습니다.`;
  }
  if (p.edge < 0) {
    if (nightDiff > 0) return `오늘은 ${nightTo} 앞서지만 합산 ${aggTo} 아직 뒤져 있습니다.`;
    if (nightDiff === 0) return `오늘은 ${night}, 합산은 ${aggTo} 뒤져 있습니다.`;
    return `오늘 ${night}, 합산 ${aggTo} 뒤져 있습니다.`;
  }
  if (nightDiff > 0) return `오늘 ${nightTo} 앞서 합산 ${agg} 동점을 만들었습니다.`;
  if (nightDiff < 0) return `오늘 ${nightTo} 뒤져 합산 ${agg} 동점이 됐습니다.`;
  return `오늘 ${night}, 합산 ${aggTo} 아직 동점입니다.`;
}

/**
 * Generates realistic Assistant Coach halftime analysis based on 1st-half data.
 * Introduces real-world tactical uncertainty: the coach analyzes the 1st-half setup and
 * highlights a plausible adjustment, explicitly accounting for the fact that the opposing
 * manager may also counter-adjust at halftime (never a guaranteed 100% script).
 * v12.91 what he says of the half comes from the board (score, xG, shots, possession); a zone is only
 * named when the board does not say the opposite. In a second leg tonight's score and the tie's are told
 * apart, and the advice follows the tie.
 */
export function buildHalftimeTacticalHint(params: {
  userTactic: TacticId;
  oppTactic: TacticId;
  userFormation: FormationId;
  oppFormation: FormationId;
  /** tonight's goals */
  userGoals: number;
  oppGoals: number;
  userXg: number;
  oppXg: number;
  userShots?: number;
  oppShots?: number;
  userPossession?: number;
  /** second leg only: the first leg's goals, and who the away-goals rule puts ahead when the tie is level */
  firstLeg?: { userGoals: number; oppGoals: number; awayGoalEdge?: number };
  oppManagerName?: string;
  oppManagerOvr?: number;
  weakestZoneLabel?: string;
  strongestZoneLabel?: string;
}): { hint: string; recommendedTactic: TacticId; recommendedFormation: FormationId } {
  const {
    userTactic,
    oppTactic,
    userFormation,
    oppFormation,
    userGoals,
    oppGoals,
    userXg,
    oppXg,
    userPossession = 50,
    firstLeg,
    oppManagerName,
    oppManagerOvr = 82,
    weakestZoneLabel,
    strongestZoneLabel,
  } = params;

  const recommendedTactic = getBestCounterTactic(oppTactic);
  const recommendedFormation = getBestCounterFormation(oppFormation);
  const mgrTag = oppManagerName ? formatManagerTitle(oppManagerName) : '상대 벤치';
  const counterWarning =
    oppManagerOvr >= 88
      ? ` ${mgrTag}(OVR ${oppManagerOvr})도 후반에 전술을 바꿔 올 공산이 큽니다.`
      : oppManagerOvr >= 82 && !firstLeg
        ? ` ${mgrTag}도 후반에 손을 쓸 수 있습니다.`
        : '';

  // v12.88 a recommendation he already plays is a "keep", never a "switch to"
  const sameTactic = recommendedTactic === userTactic;
  const sameFormation = recommendedFormation === userFormation;
  // the names on the buttons he is asked to press (압박 · 역습 …)
  const tacticName = TACTICS[recommendedTactic].shortName;
  const tacticTag = `[${tacticName}]`;
  const tacticTopic = josaOf(tacticName, '은/는');
  const tacticTo = josaOf(tacticName, '으로/로');
  const formationTo = josa(formatFormationText(recommendedFormation), '으로/로');
  const oppShape = `${formatFormationText(oppFormation)} ${TACTICS[oppTactic].shortName}`;
  const advice =
    sameTactic && sameFormation
      ? `지금의 ${tacticTag}·${josa(formatFormationText(userFormation), '을/를')} 유지하는 편이 좋습니다.`
      : sameTactic
        ? `${tacticTag}${tacticTopic} 유지하고 포메이션만 ${formationTo} 바꿔 볼 만합니다.`
        : sameFormation
          ? `전술을 ${tacticTag}${tacticTo} 바꿔 볼 만합니다.`
          : `전술은 ${tacticTag}, 포메이션은 ${formatFormationText(recommendedFormation)} 쪽이 맞습니다.`;

  const nightDiff = userGoals - oppGoals;
  const userAgg = userGoals + (firstLeg?.userGoals ?? 0);
  const oppAgg = oppGoals + (firstLeg?.oppGoals ?? 0);
  const awayGoalEdge = Math.sign(firstLeg?.awayGoalEdge ?? 0);
  // the match as it has to be won: the tie in a second leg (level = the away goals, when they count)
  const edge = userAgg !== oppAgg ? userAgg - oppAgg : awayGoalEdge;

  const flow = readHalftimeFlow(params);
  const flowLine = halftimeFlowLine({ ...params, flow });
  const onTop = flow === 'dominant' || flow === 'better' || flow === 'few_but_better';
  const under = flow === 'dominated' || flow === 'worse' || flow === 'shots_wasted';
  // a zone that argues with the possession on the board stays unnamed
  const weakZone = weakestZoneLabel?.startsWith('중원') && userPossession >= 53 ? undefined : weakestZoneLabel;
  const strongZone = strongestZoneLabel?.startsWith('중원') && userPossession <= 47 ? undefined : strongestZoneLabel;

  let read: string;
  if (firstLeg) {
    const scoreLine = secondLegScoreLine({ userGoals, oppGoals, userAgg, oppAgg, edge });
    read = `${scoreLine} ${flow === 'even' ? '전반 내용은 팽팽했습니다.' : flowLine}`;
  } else if (nightDiff > 0) {
    if (strongZone && (onTop || flow === 'even')) read = `${strongZone}에서 앞서며 리드를 잡았습니다.`;
    else if (onTop) read = '내용에서도 앞선 리드입니다.';
    else if (flow === 'even') read = '팽팽한 전반이었지만 리드는 우리가 잡았습니다.';
    else if (under) read = `앞서 있지만 ${flow === 'worse' ? '기회는 상대가 조금 더 만들었습니다' : '내용은 상대가 나았습니다'}.`;
    else read = `앞서 있습니다. ${flowLine}`;
  } else if (nightDiff < 0) {
    if (onTop) read = `${flowLine} 그런데 점수는 뒤져 있습니다.`;
    else if (flow === 'even') read = `전반 내용(xG ${userXg.toFixed(1)}:${oppXg.toFixed(1)})은 밀리지 않았습니다.`;
    else if (under && weakZone && flow !== 'shots_wasted') read = `${weakZone}에서 밀렸습니다.`;
    else read = flowLine;
  } else if (flow === 'dominant') {
    read = `${flowLine} ${userGoals === 0 ? '골만 없었습니다.' : '그런데도 동점입니다.'}`;
  } else if (flow === 'even') {
    read = weakZone ? `팽팽한 전반이었습니다. ${weakZone}에서는 조금 밀렸습니다.` : flowLine;
  } else if (flow === 'worse' && weakZone) {
    read = `${weakZone}에서 조금 밀렸습니다.`;
  } else if (flow === 'dominated') {
    read = `${flowLine} ${userGoals === 0 ? '실점이 없는 게 다행입니다.' : '동점으로 버텼습니다.'}`;
  } else {
    read = flowLine;
  }

  if (edge < 0) {
    const need = Math.max(1, -edge);
    const chase =
      need >= 3
        ? `${need}골을 따라가야 합니다. 공격 조커를 일찍 넣고 ${
            sameTactic ? `${tacticTag}${tacticTopic} 그대로 가세요.` : `전술은 ${tacticTag}${tacticTo} 바꾸세요.`
          }`
        : under
          ? `상대가 ${josa(oppShape, '으로/로')} 나왔으니 ${advice}`
          : sameTactic
            ? `${tacticTag}${tacticTopic} 그대로 두고 공격 조커를 넣으세요.`
            : onTop
              ? `흐름은 좋으니 공격 조커를 넣으세요. 상성만 보면 ${tacticTag}${josaOf(tacticName, '이/가')} 낫습니다.`
              : `공격 조커를 넣거나 전술을 ${tacticTag}${tacticTo} 바꾸면 따라잡을 만합니다.`;
    return { hint: `${read} ${chase}${counterWarning}`, recommendedTactic, recommendedFormation };
  }

  if (edge > 0) {
    // the same pick the tactic buttons mark: two goals up he is told to sit back, and a counter is kept
    const leadTactic: TacticId = edge >= 2 || userTactic === 'counter' ? 'counter' : recommendedTactic;
    const leadName = TACTICS[leadTactic].shortName;
    return {
      hint: `${read} 상대가 올라올 테니 ${
        leadTactic === userTactic
          ? `지금의 [${leadName}]${josaOf(leadName, '을/를')} 유지하거나`
          : `[${leadName}]${josaOf(leadName, '으로/로')} 바꾸거나`
      } 수비를 두텁게 하세요.${counterWarning}`,
      recommendedTactic: leadTactic,
      recommendedFormation: oppManagerOvr >= 85 ? '3-5-2-dm' : userFormation,
    };
  }

  // level: a half we were on top of is not torn up; the matchup pick is named as what it is
  const next = onTop
    ? sameTactic
      ? `지금의 ${tacticTag}${josaOf(tacticName, '을/를')} 그대로 밀고 가세요.`
      : `지금 전술로 밀고 가도 됩니다. 상성만 보면 ${tacticTag}${josaOf(tacticName, '이/가')} 낫습니다.`
    : `상대는 ${oppShape}입니다. ${advice}`;
  return { hint: `${read} ${next}${counterWarning}`, recommendedTactic, recommendedFormation };
}

/**
 * Playstyle matchup weights against each opponent tactic (authentic football principles):
 * - vs counter (로우블록): playmaker_10, deep_playmaker, poacher, complete_forward, inverted_winger
 * - vs gegenpressing (높은 라인·강압박): line_breaker, classic_winger, deep_playmaker, ball_playing_cb
 * - vs possession (티키타카): box_to_box, ball_winner, inverted_winger, line_breaker, classic_winger
 * - vs wingplay (측면 크로스): stopper_cb, ball_playing_cb, shot_stopper, sweeper_keeper, ball_winner
 * - vs balanced: all-around impact (complete_forward, box_to_box, playmaker_10)
 */
export const STYLE_VS_OPP_TACTIC: Record<
  TacticId,
  Partial<Record<PlaystyleId, { att?: number; mid?: number; def?: number; label: string }>>
> = {
  counter: {
    playmaker_10: { att: 0.28, mid: 0.32, label: '밀집 수비 뚫기' },
    deep_playmaker: { mid: 0.28, att: 0.12, label: '전진 패스' },
    poacher: { att: 0.34, label: '박스 안 마무리' },
    complete_forward: { att: 0.30, label: '공중볼' },
    inverted_winger: { att: 0.28, mid: 0.12, label: '박스 밖 중거리 슛' },
    attacking_wingback: { att: 0.16, mid: 0.12, label: '측면 오버래핑' },
  },
  gegenpressing: {
    line_breaker: { att: 0.38, label: '뒷공간 침투' },
    classic_winger: { att: 0.28, mid: 0.12, label: '측면 돌파' },
    deep_playmaker: { mid: 0.34, def: 0.16, label: '압박 벗기기' },
    ball_playing_cb: { def: 0.32, mid: 0.20, label: '압박 속 빌드업' },
    sweeper_keeper: { def: 0.24, mid: 0.12, label: '롱킥' },
  },
  possession: {
    box_to_box: { mid: 0.34, def: 0.22, label: '중원 압박' },
    ball_winner: { mid: 0.32, def: 0.30, label: '패스 길목 차단' },
    inverted_winger: { att: 0.28, label: '안으로 접고 들어가는 역습' },
    line_breaker: { att: 0.32, label: '뒷공간 역습' },
    classic_winger: { att: 0.24, label: '측면 역습' },
  },
  wingplay: {
    stopper_cb: { def: 0.38, label: '공중볼과 대인 수비' },
    ball_playing_cb: { def: 0.22, label: '측면 커버' },
    shot_stopper: { def: 0.36, label: '가까운 거리 선방' },
    sweeper_keeper: { def: 0.28, label: '크로스 처리' },
    ball_winner: { def: 0.24, mid: 0.14, label: '컷백 차단' },
  },
  balanced: {
    complete_forward: { att: 0.20, label: '연계와 마무리' },
    box_to_box: { mid: 0.20, def: 0.10, label: '공수 왕복' },
    playmaker_10: { att: 0.16, mid: 0.18, label: '찬스 만들기' },
  },
};

export interface PlayerStyleMatchupInfo {
  totalScore: number; // ~0 .. 1.2
  attScore: number;
  midScore: number;
  defScore: number;
  reasons: string[];
  isScoreStateFit: boolean;
}

export function getPlayerStyleMatchupScore(params: {
  player: Player;
  oppTactic: TacticId;
  scoreDiff?: number; // >0 leading, <0 chasing, 0 level
  isSecondHalf?: boolean;
}): PlayerStyleMatchupInfo {
  const { player, oppTactic, scoreDiff = 0, isSecondHalf = false } = params;
  const table = STYLE_VS_OPP_TACTIC[oppTactic];
  let attScore = 0;
  let midScore = 0;
  let defScore = 0;
  const reasons: string[] = [];
  let isScoreStateFit = false;

  for (const ps of player.playstyles) {
    const entry = table[ps];
    if (entry) {
      attScore += entry.att ?? 0;
      midScore += entry.mid ?? 0;
      defScore += entry.def ?? 0;
      reasons.push(entry.label);
    }
  }

  // Second-half score-state situational modifier
  if (isSecondHalf) {
    if (scoreDiff > 0) {
      // Protecting a lead: defensive solidity + high workrate shine
      if (
        player.playstyles.some((ps) =>
          ['stopper_cb', 'ball_winner', 'box_to_box', 'shot_stopper'].includes(ps),
        )
      ) {
        defScore += 0.24;
        midScore += 0.1;
        isScoreStateFit = true;
        reasons.push('리드 지키기');
      }
      if ((player.stamina ?? 78) >= 84 && player.position !== 'GK') {
        defScore += 0.1;
        isScoreStateFit = true;
      }
    } else if (scoreDiff < 0) {
      // Chasing a goal: direct attackers, poachers, creators shine
      if (
        player.playstyles.some((ps) =>
          [
            'line_breaker',
            'poacher',
            'complete_forward',
            'inverted_winger',
            'playmaker_10',
          ].includes(ps),
        )
      ) {
        attScore += 0.28;
        midScore += 0.08;
        isScoreStateFit = true;
        reasons.push('추격용 공격');
      }
    }
  }

  return {
    totalScore: Math.round((attScore + midScore + defScore) * 100) / 100,
    attScore,
    midScore,
    defScore,
    reasons,
    isScoreStateFit,
  };
}

export interface PlaystyleTacticMatchupResult {
  attBonus: number;
  midBonus: number;
  defBonus: number;
  xgBonus: number;
  oppXgPenalty: number;
  matchedCount: number;
  highlights: string[];
}

/**
 * Aggregates starter playstyles against the opponent's tactic & live match score state.
 * Carefully bounded so tactical/style counters feel impactful without destabilizing 20-season calibration.
 */
export function evaluatePlaystyleTacticMatchup(params: {
  starters: Player[];
  oppTactic: TacticId;
  scoreDiff?: number;
  isSecondHalf?: boolean;
}): PlaystyleTacticMatchupResult {
  const { starters, oppTactic, scoreDiff = 0, isSecondHalf = false } = params;
  let attSum = 0;
  let midSum = 0;
  let defSum = 0;
  let matchedCount = 0;
  const highlightSet = new Set<string>();

  for (const player of starters) {
    const info = getPlayerStyleMatchupScore({
      player,
      oppTactic,
      scoreDiff,
      isSecondHalf,
    });
    if (info.totalScore > 0) {
      matchedCount += 1;
      attSum += info.attScore;
      midSum += info.midScore;
      defSum += info.defScore;
      for (const r of info.reasons) {
        if (highlightSet.size < 4) highlightSet.add(r);
      }
    }
  }

  // Center around a typical 11-player squad baseline (~0.72 per line) so random/mismatched
  // lineups stay neutral (~0) while intentional playstyle counters earn a meaningful tactical edge.
  const clampVal = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v));

  const attBonus = Math.round(clampVal((attSum - 0.72) * 0.92, -0.6, 1.6) * 100) / 100;
  const midBonus = Math.round(clampVal((midSum - 0.66) * 0.9, -0.6, 1.5) * 100) / 100;
  const defBonus = Math.round(clampVal((defSum - 0.66) * 0.95, -0.6, 1.6) * 100) / 100;

  let xgBonus =
    attSum >= 1.55 ? 0.14 : attSum >= 1.2 ? 0.09 : attSum >= 0.92 ? 0.05 : 0;
  let oppXgPenalty =
    defSum >= 1.45 ? 0.14 : defSum >= 1.1 ? 0.09 : defSum >= 0.85 ? 0.05 : 0;

  if (isSecondHalf && scoreDiff < 0 && attSum >= 0.95) {
    xgBonus += 0.06;
  } else if (isSecondHalf && scoreDiff > 0 && defSum >= 0.9) {
    oppXgPenalty += 0.06;
  }

  return {
    attBonus,
    midBonus,
    defBonus,
    xgBonus: Math.round(xgBonus * 100) / 100,
    oppXgPenalty: Math.round(oppXgPenalty * 100) / 100,
    matchedCount,
    highlights: Array.from(highlightSet),
  };
}

export interface HalftimeSubRecommendation {
  id: string;
  starterIndex: number;
  benchIndex: number;
  slotLabel: string;
  outPlayer: Player;
  inPlayer: Player;
  outStaminaPct: number;
  outFirstHalfRating: number;
  badge: string;
  reason: string;
  priorityScore: number;
}

function estimateFirstHalfStarterRating(
  player: Player,
  events: MatchEvent[],
  staminaPct: number,
  userGoals: number,
  oppGoals: number,
): number {
  let rating = 6.5;
  if (userGoals > oppGoals) rating += 0.25;
  else if (userGoals < oppGoals) rating -= 0.25;

  for (const ev of events) {
    if (ev.type === 'goal' && ev.scorerId === player.id) rating += 1.0;
    if (ev.type === 'goal' && ev.assistId === player.id) rating += 0.6;
    if (ev.type === 'save' && ev.scorerId === player.id) rating += 0.5;
    if (ev.type === 'yellow' && ev.scorerId === player.id) rating -= 0.35;
    if (ev.type === 'red' && ev.scorerId === player.id) rating -= 1.2;
    if (ev.type === 'goal' && ev.isOwnGoal && ev.ownGoalPlayerId === player.id) rating -= 0.6;
  }

  if (staminaPct < 62) rating -= 0.35;
  else if (staminaPct < 70) rating -= 0.15;

  return Math.round(Math.max(5.0, Math.min(9.5, rating)) * 10) / 10;
}

/** v12.91 a forward, or a midfielder who plays off the front (10 / wide): the men who chase a goal. */
export function isAttackingResource(p: Pick<Player, 'position' | 'mainPositions'>): boolean {
  if (p.position === 'FW') return true;
  const main = p.mainPositions?.[0];
  return p.position === 'MF' && (main === 'CAM' || main === 'LM' || main === 'RM' || main === 'LW' || main === 'RW');
}

/** A goalkeeper, a defender or a holding midfielder: taking one off opens the back. */
function isHoldingResource(p: Pick<Player, 'position' | 'mainPositions'>): boolean {
  return p.position === 'DF' || p.position === 'GK' || p.mainPositions?.[0] === 'CDM';
}

function buildCoachRecommendationReason(params: {
  outPlayer: Player;
  inPlayer: Player;
  outStaminaPct: number;
  outRating: number;
  oppTactic: TacticId;
  scoreDiff: number;
  styleReasons: string[];
  /** 0 = the first card on screen; the next card does not repeat the same opening line */
  order: number;
  /** second leg: the lead is the tie's, tonight's score may say something else */
  onAggregate: boolean;
}): { badge: string; reason: string } {
  const {
    outPlayer,
    inPlayer,
    outStaminaPct,
    outRating,
    oppTactic,
    scoreDiff,
    styleReasons,
    order,
    onAggregate,
  } = params;

  const hasStyle = (styles: string[]) => inPlayer.playstyles.some((ps) => styles.includes(ps));
  const inObj = josa(inPlayer.name, '을/를');
  // The same briefing also runs before extra time, so the notes never say 전반/후반
  const outNote =
    outStaminaPct <= 68
      ? `체력이 떨어진 ${outPlayer.name}(${outStaminaPct}%)`
      : outRating <= 6.2
        ? `오늘 조용했던 ${outPlayer.name}(평점 ${outRating.toFixed(1)})`
        : `${outPlayer.name}(체력 ${outStaminaPct}%)`;
  const compose = (lead: string, goal: string) =>
    order === 0
      ? `${lead} ${outNote} 대신 ${inObj} 넣어 ${goal}`
      : `${outNote} 대신 ${inObj} 넣는 것도 방법입니다.`;

  if (
    oppTactic === 'gegenpressing' &&
    hasStyle(['line_breaker', 'classic_winger', 'deep_playmaker', 'ball_playing_cb'])
  ) {
    return hasStyle(['line_breaker', 'classic_winger'])
      ? { badge: '뒷공간 공략', reason: compose('상대 라인이 높습니다.', '뒷공간을 노리세요.') }
      : { badge: '압박 벗기기', reason: compose('상대가 앞에서부터 달려듭니다.', '압박을 벗겨 내세요.') };
  }

  // a side that is behind comes out: it never "sits deep" while we lead
  if (
    oppTactic === 'counter' &&
    scoreDiff <= 0 &&
    hasStyle(['playmaker_10', 'deep_playmaker', 'poacher', 'complete_forward', 'inverted_winger'])
  ) {
    return {
      badge: '밀집 수비 뚫기',
      reason: compose('상대가 내려앉았습니다.', '박스 앞을 흔드세요.'),
    };
  }

  if (
    oppTactic === 'possession' &&
    hasStyle(['box_to_box', 'ball_winner', 'inverted_winger', 'line_breaker'])
  ) {
    return hasStyle(['box_to_box', 'ball_winner'])
      ? { badge: '중원 압박', reason: compose('상대는 공을 오래 쥐는 팀입니다.', '중원에서 끊으세요.') }
      : { badge: '역습 카드', reason: compose('상대는 공을 오래 쥐는 팀입니다.', '뺏는 순간 치고 나가세요.') };
  }

  if (
    oppTactic === 'wingplay' &&
    hasStyle(['stopper_cb', 'ball_playing_cb', 'ball_winner', 'shot_stopper'])
  ) {
    return {
      badge: '크로스 수비',
      reason: compose('상대가 측면에서 계속 올립니다.', '크로스를 막으세요.'),
    };
  }

  if (scoreDiff < 0 && isAttackingResource(inPlayer) && inPlayer.att > outPlayer.att) {
    return { badge: '추격 카드', reason: compose('골이 급합니다.', '공격에 힘을 실으세요.') };
  }

  if (scoreDiff > 0) {
    return {
      badge: '리드 지키기',
      reason: compose(
        onAggregate ? '합산 리드를 지켜야 합니다.' : '이 리드를 지켜야 합니다.',
        isAttackingResource(inPlayer)
          ? '앞에서 시간을 버세요.'
          : isHoldingResource(inPlayer)
            ? '뒤를 단단히 하세요.'
            : '중원을 지키세요.',
      ),
    };
  }

  const strength = styleReasons[0] ? ` ${styleReasons[0]}에 강합니다.` : '';
  return {
    badge: outStaminaPct <= 76 || scoreDiff < 0 ? '체력 보강' : '분위기 전환',
    reason: `${outNote} 대신 ${order === 0 ? `쌩쌩한 ${inObj} 넣을 때입니다` : `${inObj} 넣는 것도 방법입니다`}.${strength}`,
  };
}

/**
 * Generates 1-2 actionable Halftime Assistant Coach substitution recommendations
 * based on opponent tactic, 1st-half score, live stamina, 1st-half rating, and bench style matchup.
 */
export function buildHalftimeCoachRecommendations(params: {
  starters: (Player | null)[];
  bench: (Player | null)[];
  formation: FormationId;
  oppTactic: TacticId;
  /** tonight's goals */
  userGoals: number;
  oppGoals: number;
  /** second leg only: how far ahead we are in the tie (tonight's score is not what has to be won) */
  tieEdge?: number;
  /** men already sent off: nobody comes on for them */
  sentOffIds?: ReadonlySet<string>;
  staminaByPlayerId: Record<string, number>;
  firstHalfEvents: MatchEvent[];
  disabledBenchIds: Set<string>;
  managerTraitId: ManagerTraitId | null;
  maxRecommendations?: number;
}): HalftimeSubRecommendation[] {
  const {
    starters,
    bench,
    formation,
    oppTactic,
    userGoals,
    oppGoals,
    tieEdge,
    sentOffIds,
    staminaByPlayerId,
    firstHalfEvents,
    disabledBenchIds,
    managerTraitId,
    maxRecommendations = 2,
  } = params;

  const slots = FORMATIONS[formation].slots;
  const scoreDiff = tieEdge ?? userGoals - oppGoals;

  interface CandidatePair {
    starterIndex: number;
    benchIndex: number;
    outPlayer: Player;
    inPlayer: Player;
    outStaminaPct: number;
    outRating: number;
    slotLabel: string;
    priorityScore: number;
    styleReasons: string[];
    /** we are behind and he brings more attack than the man he replaces */
    chaser: boolean;
  }

  const candidates: CandidatePair[] = [];

  for (let sIdx = 0; sIdx < starters.length; sIdx += 1) {
    const outP = starters[sIdx];
    const slot = slots[sIdx];
    if (!outP || !slot || sentOffIds?.has(outP.id)) continue;
    // Normally avoid recommending GK swap unless GK is severely mismatched or fatigued
    const isGkSlot = slot.subPosition === 'GK';

    const outStaminaPct = staminaByPlayerId[outP.id] ?? 76;
    const outFit = evaluatePositionFit(
      outP,
      slot.subPosition,
      managerTraitId,
      slot.alternateSubPositions,
    );
    const outRating = estimateFirstHalfStarterRating(
      outP,
      firstHalfEvents,
      outStaminaPct,
      userGoals,
      oppGoals,
    );
    const outMatch = getPlayerStyleMatchupScore({
      player: outP,
      oppTactic,
      scoreDiff,
      isSecondHalf: true,
    });

    for (let bIdx = 0; bIdx < bench.length; bIdx += 1) {
      const inP = bench[bIdx];
      if (!inP || disabledBenchIds.has(inP.id)) continue;
      if (isGkSlot && inP.position !== 'GK') continue;
      if (!isGkSlot && inP.position === 'GK') continue;

      const inFit = evaluatePositionFit(
        inP,
        slot.subPosition,
        managerTraitId,
        slot.alternateSubPositions,
      );
      if (inFit.fit === 'severe') continue;
      // v12.91 chasing a goal nobody takes an attacker off for a holder, protecting a lead nobody opens the back
      const inAttacks = isAttackingResource(inP);
      if (scoreDiff < 0 && isAttackingResource(outP) && !inAttacks) continue;
      if (scoreDiff > 0 && isHoldingResource(outP) && !isHoldingResource(inP)) continue;

      const inMatch = getPlayerStyleMatchupScore({
        player: inP,
        oppTactic,
        scoreDiff,
        isSecondHalf: true,
      });

      const effectiveOvrDelta = inFit.effectiveOvr - outFit.effectiveOvr;
      // Don't recommend huge OVR downgrades unless starter is very tired & bench is a strong style counter
      if (effectiveOvrDelta < -7) continue;

      const staminaGain = Math.max(0, 100 - outStaminaPct);
      const fatigueUrgency =
        outStaminaPct < 62 ? 12 : outStaminaPct < 70 ? 7.5 : outStaminaPct < 76 ? 3.5 : 0.8;
      const ratingPenaltyBonus = outRating <= 6.2 ? 3.5 : outRating >= 7.6 ? -5.0 : 0;
      const styleDelta = (inMatch.totalScore - outMatch.totalScore) * 14;
      const scoreRoleBonus =
        scoreDiff < 0 && (slot.position === 'FW' || slot.position === 'MF')
          ? 2.8
          : scoreDiff > 0 && (slot.position === 'DF' || slot.position === 'MF')
            ? 2.4
            : 0;
      const gkDiscourage = isGkSlot ? -14 : 0;

      const priorityScore =
        effectiveOvrDelta * 1.45 +
        staminaGain * 0.22 +
        fatigueUrgency +
        ratingPenaltyBonus +
        styleDelta +
        scoreRoleBonus +
        gkDiscourage;

      // behind, an attacker is kept as an option even when the plain sums say "leave it"
      const chaser = scoreDiff < 0 && inAttacks && inP.att >= outP.att;
      if (priorityScore > 2.0 || chaser) {
        candidates.push({
          chaser,
          starterIndex: sIdx,
          benchIndex: bIdx,
          outPlayer: outP,
          inPlayer: inP,
          outStaminaPct,
          outRating,
          slotLabel: slot.label,
          priorityScore,
          styleReasons: inMatch.reasons,
        });
      }
    }
  }

  candidates.sort((a, b) => b.priorityScore - a.priorityScore);

  const chosen: CandidatePair[] = [];
  const free = (cand: CandidatePair, others: readonly CandidatePair[]) =>
    others.every((c) => c.starterIndex !== cand.starterIndex && c.benchIndex !== cand.benchIndex);
  for (const cand of candidates) {
    if (chosen.length >= maxRecommendations) break;
    if (cand.priorityScore > 2.0 && free(cand, chosen)) chosen.push(cand);
  }
  // v12.91 behind, one of the cards is always a man who can score (when the bench has one)
  if (scoreDiff < 0 && maxRecommendations > 0 && !chosen.some((c) => c.chaser)) {
    const kept = chosen.slice(0, maxRecommendations - 1);
    const chaser = candidates.find((c) => c.chaser && free(c, kept));
    if (chaser) chosen.splice(0, chosen.length, ...kept, chaser);
  }

  const picked: HalftimeSubRecommendation[] = [];
  for (const cand of chosen) {

    const { badge, reason } = buildCoachRecommendationReason({
      outPlayer: cand.outPlayer,
      inPlayer: cand.inPlayer,
      outStaminaPct: cand.outStaminaPct,
      outRating: cand.outRating,
      oppTactic,
      scoreDiff,
      styleReasons: cand.styleReasons,
      order: picked.length,
      onAggregate: tieEdge !== undefined,
    });

    picked.push({
      id: `ht-rec-${cand.starterIndex}-${cand.benchIndex}`,
      starterIndex: cand.starterIndex,
      benchIndex: cand.benchIndex,
      slotLabel: cand.slotLabel,
      outPlayer: cand.outPlayer,
      inPlayer: cand.inPlayer,
      outStaminaPct: cand.outStaminaPct,
      outFirstHalfRating: cand.outRating,
      badge,
      reason,
      priorityScore: Math.round(cand.priorityScore * 10) / 10,
    });
  }

  return picked;
}

export interface ExtraTimeCoachBriefing {
  headline: string;
  /** one short status line shown on screen; `adviceLines` sit behind the `?` */
  summaryLine: string;
  adviceLines: string[];
  exhaustedPlayers: { name: string; staminaPct: number }[];
  /** `onBench`: he has to come on first (only named while a change is left) */
  recommendedPkKickers: { name: string; att: number; ovr: number; onBench?: boolean }[];
  recommendations: HalftimeSubRecommendation[];
}

/**
 * Generates Extra Time specific Assistant Coach briefing (at 90' and 105' ET halftime):
 * - Explains the 6th extra substitution rule and remaining subs
 * - Highlights exhausted starters (<52% stamina)
 * - Recommends fresh bench jokers & strong penalty shootout kickers
 */
export function buildExtraTimeCoachBriefing(params: {
  stage: 'before_et1' | 'et_halftime';
  starters: (Player | null)[];
  bench: (Player | null)[];
  formation: FormationId;
  oppTactic: TacticId;
  userAggGoals: number;
  oppAggGoals: number;
  /** second leg only: tonight's goals, and how far ahead we are in the tie (away goals count when the rule is on) */
  secondLeg?: { userGoals: number; oppGoals: number; edge: number };
  sentOffIds?: ReadonlySet<string>;
  staminaByPlayerId: Record<string, number>;
  eventsSoFar: MatchEvent[];
  disabledBenchIds: Set<string>;
  subsRemaining: number;
  managerTraitId: ManagerTraitId | null;
}): ExtraTimeCoachBriefing {
  const {
    stage,
    starters,
    bench,
    formation,
    oppTactic,
    userAggGoals,
    oppAggGoals,
    secondLeg,
    sentOffIds,
    staminaByPlayerId,
    eventsSoFar,
    disabledBenchIds,
    subsRemaining,
    managerTraitId,
  } = params;

  // a man sent off neither tires nor takes a kick
  const filledStarters = starters.filter((p): p is Player => p !== null && !sentOffIds?.has(p.id));
  const exhaustedPlayers = filledStarters
    .filter((p) => p.position !== 'GK' && (staminaByPlayerId[p.id] ?? 60) < 52)
    .map((p) => ({
      name: p.name,
      staminaPct: staminaByPlayerId[p.id] ?? 50,
    }))
    .sort((a, b) => a.staminaPct - b.staminaPct);

  const availableBench = bench.filter(
    (p): p is Player => p !== null && !disabledBenchIds.has(p.id),
  );
  const pkScore = (p: Player) => p.att * 0.65 + p.ovr * 0.35;
  const topBenchPkKickers = (subsRemaining > 0 ? availableBench : [])
    .filter((p) => p.position !== 'GK')
    .sort((a, b) => pkScore(b) - pkScore(a))
    .slice(0, 2);
  // v12.88 a bench kicker is only worth naming when he beats the 5th-best kicker already on the pitch
  const onPitchPkKickers = filledStarters
    .filter((p) => p.position !== 'GK')
    .sort((a, b) => pkScore(b) - pkScore(a));
  const fifthOnPitchScore = onPitchPkKickers[4] ? pkScore(onPitchPkKickers[4]) : -Infinity;
  const benchPkUpgrade =
    topBenchPkKickers[0] && pkScore(topBenchPkKickers[0]) > fifthOnPitchScore ? topBenchPkKickers[0] : null;

  const benchKickerIds = new Set(topBenchPkKickers.map((p) => p.id));
  const recommendedPkKickers = [...onPitchPkKickers, ...topBenchPkKickers]
    .sort((a, b) => pkScore(b) - pkScore(a))
    .slice(0, 5)
    .map((p) => ({ name: p.name, att: p.att, ovr: p.ovr, ...(benchKickerIds.has(p.id) ? { onBench: true } : {}) }));

  const recommendations =
    subsRemaining > 0
      ? buildHalftimeCoachRecommendations({
          starters,
          bench,
          formation,
          oppTactic,
          userGoals: secondLeg?.userGoals ?? userAggGoals,
          oppGoals: secondLeg?.oppGoals ?? oppAggGoals,
          tieEdge: secondLeg?.edge,
          sentOffIds,
          staminaByPlayerId,
          firstHalfEvents: eventsSoFar,
          disabledBenchIds,
          managerTraitId,
          maxRecommendations: Math.min(2, subsRemaining),
        })
      : [];

  const adviceLines: string[] = [];
  if (stage === 'before_et1') {
    adviceLines.push(
      `연장에는 교체 카드가 한 장 더 생겨 모두 6명까지 바꿀 수 있습니다. (남은 카드 ${subsRemaining}장)`,
    );
  } else {
    adviceLines.push(
      subsRemaining > 0
        ? `이제 마지막 15분입니다. 교체 카드는 ${subsRemaining}장 남았습니다.`
        : '이제 마지막 15분입니다. 교체 카드는 다 썼습니다.',
    );
  }

  if (exhaustedPlayers.length > 0) {
    const names = exhaustedPlayers
      .slice(0, 3)
      .map((e) => `${e.name}(${e.staminaPct}%)`)
      .join(', ');
    adviceLines.push(
      `${josa(names, '은/는')} 다리가 풀렸습니다. ${subsRemaining > 0 ? '먼저 바꿔 주세요.' : '무리하게 뛰게 하지 마세요.'}`,
    );
  } else {
    adviceLines.push(
      subsRemaining > 0
        ? '아직 다들 버틸 만합니다. 카드는 승부를 걸 때 쓰세요.'
        : '아직 다들 버틸 만합니다.',
    );
  }

  const scoreDiff = secondLeg?.edge ?? userAggGoals - oppAggGoals;
  const tag = secondLeg ? '합산 ' : '';
  if (scoreDiff === 0) {
    const pkBenchTip =
      benchPkUpgrade && subsRemaining > 0
        ? ` 벤치의 ${benchPkUpgrade.name}(ATT ${benchPkUpgrade.att})도 믿을 만한 키커입니다.`
        : '';
    adviceLines.push(
      `이대로면 승부차기입니다. 끝까지 뛴 선수가 차니까 결정력 좋은 선수를 남겨 두세요.${pkBenchTip}`,
    );
  } else if (scoreDiff > 0) {
    adviceLines.push(
      `${tag}리드만 지키면 됩니다. [${TACTICS.counter.shortName}]이나 [${TACTICS.balanced.shortName}]로 내려서도 좋습니다.`,
    );
  } else {
    adviceLines.push(
      subsRemaining > 0
        ? '골이 필요합니다. 쌩쌩한 공격수를 넣고 라인을 올리세요.'
        : '골이 필요합니다. 라인을 올리세요.',
    );
  }

  const summaryLine = [
    stage === 'before_et1' ? `교체 +1장 · 잔여 ${subsRemaining}장` : `마지막 15분 · 잔여 교체 ${subsRemaining}장`,
    scoreDiff === 0
      ? `${tag}동점 · 승부차기 대비`
      : scoreDiff > 0
        ? `${tag}리드 지키기`
        : `${tag}${-scoreDiff}골 차 추격`,
    exhaustedPlayers.length > 0 ? `지친 선수 ${exhaustedPlayers.length}명` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const headline =
    stage === 'before_et1'
      ? '연장(91\'~120\') 준비 · 수석코치 브리핑'
      : '연장 하프타임(105\') · 수석코치 브리핑';

  return {
    headline,
    summaryLine,
    adviceLines,
    exhaustedPlayers,
    recommendedPkKickers,
    recommendations,
  };
}
