import { FORMATIONS, formatFormationShort } from '../../data/formations';
import { getPlayerAttributes } from '../../engine/attributeEngine';
import {
  evaluatePlayerRoleSuitability,
  evaluateSetPieceSuitability,
  type PlayerRoleMatchupItem,
  type RoleSuitabilityGrade,
  type RoleSuitabilityResult,
  type SetPieceKind,
  readRoleAttr,
  type SetPieceSuitabilityResult,
} from '../../engine/playerRoleTacticsEngine';
import { getPrimaryPosition } from '../../engine/positionEngine';
import { TACTICS } from '../../engine/tacticEngine';
import type { FormationId, ManagerTraitId } from '../../types/game';
import type { TacticId } from '../../types/league';
import type { Player, SubPosition } from '../../types/player';
import {
  isGoalkeeperRoleId,
  PLAYER_ROLE_DEFINITIONS,
  PLAYER_ROLE_IDS,
  type FocalPointMode,
  type PlayerRoleDefinition,
  type PlayerRoleId,
  type PlayerRoleLineGroup,
  type RoleAttributeKey,
  type SubstitutionFrequency,
  type SubstitutionPriority,
} from '../../types/tactics';

export const ROLE_CHIP_SHORT_LABELS: Record<PlayerRoleId, string> = {
  regista: '조율',
  ball_winner_anchor: '앵커',
  mezzala: '메찰',
  free_roam_10: '프리10',
  overlapping_wb: '오버랩',
  inverted_fb: '인버FB',
  ball_playing_cb: '빌드CB',
  covering_stopper: '커버CB',
  touchline_winger: '터치윙',
  inside_forward: '컷인FW',
  target_man: '타겟',
  line_breaker_st: '배후ST',
  sweeper_keeper: '스위퍼',
  line_shot_stopper: '수호신',
  // v12.54.0
  false_nine: '폴스9',
  box_to_box: 'B2B',
  shadow_striker: '섀도ST',
  tuck_in_fb: '턱인FB',
};

export const ROLE_LINE_GROUP_LABELS: Record<PlayerRoleLineGroup, string> = {
  GK: '골키퍼',
  MF: '미드필더',
  DF: '수비수',
  FW: '공격수',
};

export const ROLE_PITCH_CHIP_CLS: Record<PlayerRoleLineGroup, string> = {
  GK: 'border-violet-400/55 bg-violet-950/95 text-violet-200',
  MF: 'border-sky-400/55 bg-sky-950/95 text-sky-200',
  DF: 'border-emerald-400/55 bg-emerald-950/95 text-emerald-200',
  FW: 'border-amber-400/55 bg-amber-950/95 text-amber-200',
};

export const ATTR_SHORT_CODE: Record<RoleAttributeKey, string> = {
  sho: 'SHO',
  pas: 'PAS',
  cro: 'CRO',
  dri: 'DRI',
  aer: 'AER',
  def: 'DEF',
  pac: 'PAC',
  phy: 'PHY',
  stamina: 'STA',
  iq: 'IQ',
  gk_div: 'DIV',
  gk_han: 'HAN',
  gk_kic: 'KIC',
  gk_ref: 'REF',
  gk_pos: 'POS',
};

export function getGradeBadgeClasses(grade: RoleSuitabilityGrade): string {
  switch (grade) {
    case 'S':
      return 'border-amber-400/55 bg-amber-500/15 text-amber-200';
    case 'A':
      return 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200';
    case 'B':
      return 'border-sky-400/45 bg-sky-500/12 text-sky-200';
    case 'C':
      return 'border-amber-500/40 bg-amber-950/50 text-amber-300';
    case 'D':
    default:
      return 'border-rose-500/55 bg-rose-500/15 text-rose-200';
  }
}

export interface FocalModeMeta {
  id: FocalPointMode;
  label: string;
  shortLabel: string;
  description: string;
  keyStatsText: string;
  /** v12.84.0 attacking or defensive core axis */
  group: 'attack' | 'defense';
}

export const FOCAL_MODE_OPTIONS: readonly FocalModeMeta[] = [
  {
    id: 'finish',
    label: '피니시 중심',
    shortLabel: '피니시',
    description: '슛 기회를 이 선수에게 모은다',
    keyStatsText: 'SHO · PHY',
    group: 'attack',
  },
  {
    id: 'playmaking',
    label: '플레이메이킹 중심',
    shortLabel: '플레이메이킹',
    description: '마지막 패스가 이 선수를 거친다',
    keyStatsText: 'PAS · DRI',
    group: 'attack',
  },
  {
    id: 'iso_crack',
    label: '측면 크랙 중심',
    shortLabel: '측면 크랙',
    description: '측면에서 1대1을 걸게 한다',
    keyStatsText: 'DRI · PAC',
    group: 'attack',
  },
  {
    id: 'line_marshal',
    label: '라인 지휘 중심',
    shortLabel: '라인 지휘',
    description: '라인 간격과 오프사이드를 지휘한다',
    keyStatsText: 'DEF · IQ',
    group: 'defense',
  },
  {
    id: 'breakwater',
    label: '방파제 중심',
    shortLabel: '방파제',
    description: '상대 에이스를 박스 앞에서 막는다',
    keyStatsText: 'DEF · PHY',
    group: 'defense',
  },
];

/** v12.84.0 the keeper's line commander axis reads his keeper skills. */
export const KEEPER_LINE_MARSHAL_KEY_STATS_TEXT = 'POS · IQ';

export interface SetPieceKindMeta {
  kind: SetPieceKind;
  label: string;
  shortLabel: string;
  description: string;
}

export const SET_PIECE_KIND_META: readonly SetPieceKindMeta[] = [
  {
    kind: 'penalty',
    label: '페널티킥 (PK)',
    shortLabel: 'PK',
    description: '경기 중 PK와 승부차기 1번',
  },
  {
    kind: 'directFk',
    label: '직접 프리킥 (FK)',
    shortLabel: '직접 FK',
    description: '박스 근처에서 직접 차는 프리킥',
  },
  {
    kind: 'cornerFk',
    label: '코너킥 (CK)',
    shortLabel: '코너킥',
    description: '코너킥과 측면에서 올리는 프리킥',
  },
];

export interface SubFrequencyMeta {
  id: SubstitutionFrequency;
  label: string;
  timing: string;
  count: string;
  detail: string;
}

export const SUB_FREQUENCY_OPTIONS: readonly SubFrequencyMeta[] = [
  {
    id: 'conservative',
    label: '보수적',
    timing: "70'~84'",
    count: '2~3명',
    detail: '주전 위주로 가고 막판에만 바꾼다',
  },
  {
    id: 'balanced',
    label: '밸런스',
    timing: "60'~82'",
    count: '3~4명',
    detail: '지치는 선수부터 차례로 바꾼다',
  },
  {
    id: 'aggressive',
    label: '적극 로테이션',
    timing: "52'~76'",
    count: '4~5명',
    detail: '일찍부터 여러 명을 바꿔 체력을 아낀다',
  },
];

export interface SubPriorityMeta {
  id: SubstitutionPriority;
  label: string;
  detail: string;
}

export const SUB_PRIORITY_OPTIONS: readonly SubPriorityMeta[] = [
  {
    id: 'stamina',
    label: '체력 우선',
    detail: '가장 지친 선발부터 뺀다',
  },
  {
    id: 'tactical',
    label: '상황별 승부수',
    detail: '이기면 수비, 지면 공격 카드를 먼저 넣는다',
  },
  {
    id: 'youth_dev',
    label: '유스·육성 우선',
    detail: '벤치의 유스와 집중 육성 선수부터 넣는다',
  },
];

export interface RoleCandidateEvaluation {
  definition: PlayerRoleDefinition;
  suitability: RoleSuitabilityResult;
  isPositionRecommended: boolean;
}

export function getSortedRoleCandidatesForStarter(
  player: Player,
  deployedSubPos: SubPosition,
  managerTraitId: ManagerTraitId | null,
): {
  recommended: RoleCandidateEvaluation[];
  others: RoleCandidateEvaluation[];
} {
  const recommended: RoleCandidateEvaluation[] = [];
  const others: RoleCandidateEvaluation[] = [];
  // v12.41.0: GK starters only see GK roles; outfield starters never see GK roles.
  const isKeeper = player.position === 'GK';

  for (const roleId of PLAYER_ROLE_IDS) {
    if (isGoalkeeperRoleId(roleId) !== isKeeper) continue;
    const definition = PLAYER_ROLE_DEFINITIONS[roleId];
    const suitability = evaluatePlayerRoleSuitability(
      player,
      deployedSubPos,
      roleId,
      managerTraitId,
    );
    const isPositionRecommended =
      definition.allowedSubPositions.includes(deployedSubPos);
    const entry: RoleCandidateEvaluation = {
      definition,
      suitability,
      isPositionRecommended,
    };
    if (isPositionRecommended) {
      recommended.push(entry);
    } else {
      others.push(entry);
    }
  }

  recommended.sort((a, b) => b.suitability.score - a.suitability.score);
  others.sort((a, b) => b.suitability.score - a.suitability.score);

  return { recommended, others };
}

export interface SetPieceCandidateEvaluation {
  player: Player;
  slotLabel: string;
  suitability: SetPieceSuitabilityResult;
  statSummary: string;
}

/** How the hidden kicker ranking score is built (tooltip only). */
export const SET_PIECE_SCORE_BASIS: Record<SetPieceKind, string> = {
  penalty: '슈팅을 가장 크게 보고 패스와 몸싸움을 더한 점수',
  directFk: '슈팅과 크로스를 가장 크게 보고 패스를 더한 점수',
  cornerFk: '크로스와 패스를 가장 크게 보고 드리블을 더한 점수',
};

export function formatSetPieceStatSummary(
  player: Player,
  kind: SetPieceKind,
): string {
  const attrs = getPlayerAttributes(player);
  if (kind === 'penalty') return `SHO ${attrs.sho}`;
  if (kind === 'directFk') return `SHO ${attrs.sho}·CRO ${attrs.cro}`;
  return `CRO ${attrs.cro}·PAS ${attrs.pas}`;
}

export function getRankedSetPieceCandidates(
  starters: readonly (Player | null)[],
  formation: FormationId,
  kind: SetPieceKind,
): SetPieceCandidateEvaluation[] {
  const slots = FORMATIONS[formation]?.slots ?? FORMATIONS['4-3-3'].slots;
  const list: SetPieceCandidateEvaluation[] = [];

  starters.forEach((p, idx) => {
    if (!p || p.position === 'GK') return;
    const suitability = evaluateSetPieceSuitability(p, kind);
    list.push({
      player: p,
      slotLabel: slots[idx]?.label ?? p.position,
      suitability,
      statSummary: formatSetPieceStatSummary(p, kind),
    });
  });

  list.sort(
    (a, b) =>
      b.suitability.score - a.suitability.score ||
      b.suitability.expectedSuccessRate - a.suitability.expectedSuccessRate ||
      b.player.ovr - a.player.ovr,
  );
  return list;
}

export interface MatchupFacingDetail {
  myStatSummary: string;
  oppFacingSummary: string;
  actionHint: string | null;
}

function avgInt(vals: number[], fallback = 78): number {
  if (vals.length === 0) return fallback;
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
}

function pickTopPlayer(
  pool: { player: Player; sub: SubPosition }[],
  scorer: (p: Player) => number,
): { player: Player; sub: SubPosition } | null {
  if (pool.length === 0) return null;
  let best = pool[0];
  let bestScore = scorer(best.player);
  for (let i = 1; i < pool.length; i += 1) {
    const sc = scorer(pool[i].player);
    if (sc > bestScore) {
      best = pool[i];
      bestScore = sc;
    }
  }
  return best;
}

export function buildMatchupFacingDetail(params: {
  item: PlayerRoleMatchupItem;
  myPlayer: Player;
  mySlotSub: SubPosition;
  mySlotX: number;
  oppStarters: readonly (Player | null)[];
  oppFormation: FormationId;
  oppTactic: TacticId;
  oppManagerOvr: number;
  hasCoverRole: boolean;
}): MatchupFacingDetail {
  const {
    item,
    myPlayer,
    mySlotX,
    oppStarters,
    oppFormation,
    oppTactic,
    oppManagerOvr,
    hasCoverRole,
  } = params;

  const myAttrs = getPlayerAttributes(myPlayer);
  // v12.91.0 the attribute sheet every other screen shows (the matchup itself is judged on the
  // synergy-lifted starters, so its own key stats read 1~2 higher for the same man)
  const myStatSummary = item.suitability.keyStats
    .slice(0, 2)
    .map((ks) => `${ATTR_SHORT_CODE[ks.key]} ${readRoleAttr(myPlayer, ks.key)}`)
    .join('·');

  const oppForm = FORMATIONS[oppFormation] ?? FORMATIONS['4-3-3'];
  const oppEntries: { player: Player; sub: SubPosition; x: number }[] = [];
  oppStarters.slice(0, 11).forEach((p, idx) => {
    if (!p || p.position === 'GK') return;
    const slot = oppForm.slots[idx];
    oppEntries.push({
      player: p,
      sub: slot?.subPosition ?? getPrimaryPosition(p),
      x: slot?.x ?? 50,
    });
  });

  const oppCbs = oppEntries.filter((e) => e.sub === 'CB');
  const oppWideDef = oppEntries.filter(
    (e) => e.sub === 'LB' || e.sub === 'RB' || e.sub === 'LWB' || e.sub === 'RWB',
  );
  const oppWideAtt = oppEntries.filter(
    (e) => e.sub === 'LW' || e.sub === 'RW' || e.sub === 'LM' || e.sub === 'RM',
  );
  const oppMid = oppEntries.filter(
    (e) => e.sub === 'CDM' || e.sub === 'CM' || e.sub === 'CAM',
  );
  const oppFront = oppEntries.filter(
    (e) =>
      e.sub === 'ST' ||
      e.sub === 'CAM' ||
      e.sub === 'LW' ||
      e.sub === 'RW',
  );
  const oppStrikers = oppEntries.filter((e) => e.sub === 'ST');
  const tacticName = TACTICS[oppTactic]?.shortName ?? oppTactic;

  // Match facing side on pitch (our left flank faces opponent's right flank)
  const isMyLeft = mySlotX < 42;
  const isMyRight = mySlotX > 58;
  const pickFacingFlank = (
    pool: { player: Player; sub: SubPosition; x: number }[],
    scorer: (p: Player) => number,
  ) => {
    if (pool.length === 0) return null;
    const facing = pool.filter((e) => {
      if (isMyLeft) return e.sub === 'RW' || e.sub === 'RM' || e.sub === 'RB' || e.sub === 'RWB';
      if (isMyRight) return e.sub === 'LW' || e.sub === 'LM' || e.sub === 'LB' || e.sub === 'LWB';
      return true;
    });
    return pickTopPlayer(facing.length > 0 ? facing : pool, scorer);
  };

  let oppFacingSummary = `상대 ${tacticName} (${formatFormationShort(oppFormation)})`;
  let actionHint: string | null = null;

  if (item.kind === 'focal') {
    const defMid = [...oppCbs, ...oppWideDef, ...oppMid];
    const avgDef = avgInt(defMid.map((e) => getPlayerAttributes(e.player).def), 78);
    oppFacingSummary =
      oppManagerOvr >= 85
        ? `상대 수비(평균 DEF ${avgDef}) · 감독(OVR ${oppManagerOvr}) 집중 견제`
        : `상대 수비 (평균 DEF ${avgDef} · ${tacticName})`;
    if (item.verdict === 'risk') {
      actionHint = '중심축 방식을 바꾸거나 다른 선수에게 맡기세요';
    }
    return { myStatSummary, oppFacingSummary, actionHint };
  }

  switch (item.roleId) {
    case 'regista': {
      const pressPool = [...oppFront, ...oppMid];
      const avgPac = avgInt(pressPool.map((e) => getPlayerAttributes(e.player).pac), 78);
      oppFacingSummary = `상대 ${tacticName} 전방 압박 (평균 PAC ${avgPac})`;
      if (item.verdict === 'risk') {
        actionHint = '홀딩 앵커로 바꾸는 편이 안전합니다';
      }
      break;
    }
    case 'ball_winner_anchor': {
      const topCreator = pickTopPlayer(
        oppMid.length > 0 ? oppMid : oppFront,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.pas * 0.5 + a.dri * 0.5;
        },
      );
      if (topCreator) {
        const a = getPlayerAttributes(topCreator.player);
        oppFacingSummary = `상대 ${topCreator.sub} ${topCreator.player.name} (PAS ${a.pas}·DRI ${a.dri})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '수비와 몸싸움이 더 강한 미드필더에게 맡기세요';
      }
      break;
    }
    case 'mezzala': {
      const avgMidDef = avgInt(
        (oppMid.length > 0 ? oppMid : oppEntries).map((e) => getPlayerAttributes(e.player).def),
        77,
      );
      oppFacingSummary = `상대 중원 (평균 DEF ${avgMidDef})`;
      if (item.verdict === 'risk') {
        actionHint = '뒤를 받칠 앵커를 붙이거나 역할을 푸세요';
      }
      break;
    }
    case 'free_roam_10': {
      const avgDef = avgInt(
        [...oppMid, ...oppCbs].map((e) => getPlayerAttributes(e.player).def),
        78,
      );
      oppFacingSummary = `상대 중원·센터백 (평균 DEF ${avgDef} · ${tacticName})`;
      if (item.verdict === 'risk') {
        actionHint = '측면으로 벌리는 역할을 섞으면 숨통이 트입니다';
      }
      break;
    }
    case 'overlapping_wb': {
      const facingAtt = pickFacingFlank(
        oppWideAtt.length > 0 ? oppWideAtt : oppStrikers,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.pac * 0.52 + a.dri * 0.48;
        },
      );
      const facingDef = pickFacingFlank(
        oppWideDef.length > 0 ? oppWideDef : oppCbs,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.def * 0.58 + a.pac * 0.28 + a.phy * 0.14;
        },
      );
      if (item.verdict === 'risk' && facingAtt) {
        const a = getPlayerAttributes(facingAtt.player);
        oppFacingSummary = `상대 ${facingAtt.sub} ${facingAtt.player.name} (PAC ${a.pac}·DRI ${a.dri})`;
        actionHint = hasCoverRole
          ? '인버티드 풀백으로 바꾸면 뒤가 덜 빕니다'
          : '홀딩 앵커나 커버링 CB를 두면 뒷공간 부담이 60% 줄어듭니다';
      } else if (facingDef) {
        const a = getPlayerAttributes(facingDef.player);
        oppFacingSummary = `상대 ${facingDef.sub} ${facingDef.player.name} (DEF ${a.def}·PAC ${a.pac})`;
        if (!hasCoverRole && facingAtt) {
          actionHint = '공을 뺏기면 뒤가 빕니다. 홀딩 앵커를 함께 세우세요';
        }
      }
      break;
    }
    case 'inverted_fb': {
      const avgMidDef = avgInt(
        (oppMid.length > 0 ? oppMid : oppEntries).map((e) => getPlayerAttributes(e.player).def),
        77,
      );
      oppFacingSummary = `상대 중원 (평균 DEF ${avgMidDef})`;
      if (item.verdict === 'risk') {
        actionHint = '패스와 드리블이 부족하면 오버래핑 WB가 낫습니다';
      }
      break;
    }
    case 'ball_playing_cb': {
      const topPresser = pickTopPlayer(
        oppFront.length > 0 ? oppFront : oppEntries,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.pac * 0.3 + a.phy * 0.25 + a.def * 0.45;
        },
      );
      if (topPresser) {
        const a = getPlayerAttributes(topPresser.player);
        oppFacingSummary = `상대 ${tacticName} 전방 압박 · ${topPresser.sub} ${topPresser.player.name} (PAC ${a.pac})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '커버링 스토퍼로 바꾸면 위험한 패스가 줄어듭니다';
      }
      break;
    }
    case 'covering_stopper': {
      const topSt = pickTopPlayer(
        oppStrikers.length > 0 ? oppStrikers : oppFront,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.pac * 0.25 + a.phy * 0.25 + a.sho * 0.3 + a.aer * 0.2;
        },
      );
      if (topSt) {
        const a = getPlayerAttributes(topSt.player);
        oppFacingSummary = `상대 ${topSt.sub} ${topSt.player.name} (PAC ${a.pac}·PHY ${a.phy}·SHO ${a.sho})`;
      }
      break;
    }
    case 'touchline_winger': {
      const facingDef = pickFacingFlank(
        oppWideDef.length > 0 ? oppWideDef : oppCbs,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.def * 0.58 + a.pac * 0.28 + a.phy * 0.14;
        },
      );
      if (facingDef) {
        const a = getPlayerAttributes(facingDef.player);
        oppFacingSummary = `상대 ${facingDef.sub} ${facingDef.player.name} (DEF ${a.def}·PAC ${a.pac})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '인사이드 FW로 바꾸거나 반대쪽 측면을 쓰세요';
      }
      break;
    }
    case 'inside_forward': {
      const facingDef = pickFacingFlank(
        oppWideDef.length > 0 ? oppWideDef : oppCbs,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.def * 0.58 + a.pac * 0.28 + a.phy * 0.14;
        },
      );
      if (facingDef) {
        const a = getPlayerAttributes(facingDef.player);
        oppFacingSummary = `상대 ${facingDef.sub} ${facingDef.player.name} (DEF ${a.def}·PAC ${a.pac})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '터치라인 윙어로 폭을 벌려 보는 것도 방법입니다';
      }
      break;
    }
    case 'target_man': {
      const topCb = pickTopPlayer(oppCbs, (p) => {
        const a = getPlayerAttributes(p);
        return a.aer * 0.58 + a.phy * 0.42;
      });
      if (topCb) {
        const a = getPlayerAttributes(topCb.player);
        oppFacingSummary = `상대 CB ${topCb.player.name} (AER ${a.aer}·PHY ${a.phy})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '머리 싸움 대신 배후 침투 ST로 뛰게 하세요';
      }
      break;
    }
    case 'line_breaker_st': {
      const topCb = pickTopPlayer(oppCbs, (p) => {
        const a = getPlayerAttributes(p);
        return a.pac * 0.54 + a.def * 0.46;
      });
      if (topCb) {
        const a = getPlayerAttributes(topCb.player);
        oppFacingSummary = `상대 ${tacticName} 라인 · CB ${topCb.player.name} (PAC ${a.pac}·DEF ${a.def})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '타겟맨으로 바꿔 등지고 버티게 하세요';
      }
      break;
    }
    case 'sweeper_keeper': {
      const topRunner = pickTopPlayer(
        oppStrikers.length > 0 ? oppStrikers : oppFront,
        (p) => {
          const a = getPlayerAttributes(p);
          return a.pac * 0.62 + a.dri * 0.38;
        },
      );
      if (topRunner) {
        const a = getPlayerAttributes(topRunner.player);
        oppFacingSummary = `상대 ${topRunner.sub} ${topRunner.player.name} 배후 침투 (PAC ${a.pac}·DRI ${a.dri})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '라인 샷스토퍼로 바꾸거나 수비 라인을 내리세요';
      }
      break;
    }
    case 'line_shot_stopper': {
      const topFinisher = pickTopPlayer(
        [...oppStrikers, ...oppWideAtt],
        (p) => {
          const a = getPlayerAttributes(p);
          return a.sho * 0.62 + a.dri * 0.2 + a.pac * 0.1 + a.phy * 0.08;
        },
      );
      if (topFinisher) {
        const a = getPlayerAttributes(topFinisher.player);
        oppFacingSummary = `상대 골잡이 ${topFinisher.sub} ${topFinisher.player.name} (SHO ${a.sho})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '커버링 스토퍼를 두면 슛 각이 좁아집니다';
      }
      break;
    }
    default: {
      void myAttrs;
      break;
    }
  }

  return { myStatSummary, oppFacingSummary, actionHint };
}
