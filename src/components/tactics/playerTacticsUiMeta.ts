import { FORMATIONS } from '../../data/formations';
import { getPlayerAttributes } from '../../engine/attributeEngine';
import {
  evaluatePlayerRoleSuitability,
  evaluateSetPieceSuitability,
  type PlayerRoleMatchupItem,
  type RoleSuitabilityGrade,
  type RoleSuitabilityResult,
  type SetPieceKind,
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
    description: '박스 마무리·슈팅 지분 극대화',
    keyStatsText: 'SHO · PHY',
    group: 'attack',
  },
  {
    id: 'playmaking',
    label: '플레이메이킹 중심',
    shortLabel: '플레이메이킹',
    description: '최종 패스·전개·도움 지분 집중',
    keyStatsText: 'PAS · DRI',
    group: 'attack',
  },
  {
    id: 'iso_crack',
    label: '측면 크랙 중심',
    shortLabel: '측면 크랙',
    description: '1v1 아이솔레이션 돌파·찬스 창출',
    keyStatsText: 'DRI · PAC',
    group: 'attack',
  },
  {
    id: 'line_marshal',
    label: '라인 지휘 중심',
    shortLabel: '라인 지휘',
    description: '라인 간격·오프사이드 전진·배후 커버',
    keyStatsText: 'DEF · IQ',
    group: 'defense',
  },
  {
    id: 'breakwater',
    label: '방파제 중심',
    shortLabel: '방파제',
    description: '상대 에이스 봉쇄·박스 진입 차단',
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
    description: '경기 중 PK 및 승부차기 1번 키커',
  },
  {
    kind: 'directFk',
    label: '직접 프리킥 (FK)',
    shortLabel: '직접 FK',
    description: '박스 부근 직접 프리킥 슈팅 전담',
  },
  {
    kind: 'cornerFk',
    label: '코너킥 (CK)',
    shortLabel: '코너킥',
    description: '코너·측면 간접 프리킥 킥 품질 전담',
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
    detail: '주전 조직력 유지 · 후반 막판 최소 교체',
  },
  {
    id: 'balanced',
    label: '밸런스',
    timing: "60'~82'",
    count: '3~4명',
    detail: '체력과 경기 흐름의 균형 잡힌 표준 교체',
  },
  {
    id: 'aggressive',
    label: '적극 로테이션',
    timing: "52'~76'",
    count: '4~5명',
    detail: '이른 타이밍 신선한 자원 다수 투입 · 에너지 유지',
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
    detail: '피로도가 빠르게 누적된 선발부터 안정 교체',
  },
  {
    id: 'tactical',
    label: '상황별 승부수',
    detail: '리드·추격 스코어에 맞춰 공격/수비 카드 투입',
  },
  {
    id: 'youth_dev',
    label: '유스·육성 우선',
    detail: '벤치 성골 유스·집중 육성 유망주 출전 시간 우선 확보',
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
  penalty: '적합 점수 = 핵심 SHO 65% + 보조 PAS·PHY 35% + 플레이스타일 보정',
  directFk: '적합 점수 = 핵심 SHO·CRO 65% + 보조 PAS 35% + 플레이스타일 보정',
  cornerFk: '적합 점수 = 핵심 CRO·PAS 65% + 보조 DRI 35% + 플레이스타일 보정',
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
  const myStatSummary = item.suitability.keyStats
    .slice(0, 2)
    .map((ks) => `${ATTR_SHORT_CODE[ks.key]} ${ks.value}`)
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

  let oppFacingSummary = `상대 ${tacticName} (${oppFormation})`;
  let actionHint: string | null = null;

  if (item.kind === 'focal') {
    const defMid = [...oppCbs, ...oppWideDef, ...oppMid];
    const avgDef = avgInt(defMid.map((e) => getPlayerAttributes(e.player).def), 78);
    oppFacingSummary =
      oppManagerOvr >= 85
        ? `상대 수비 블록(평균 DEF ${avgDef}) · 명장(OVR ${oppManagerOvr}) 집중 견제`
        : `상대 수비 블록 (평균 DEF ${avgDef} · ${tacticName})`;
    if (item.verdict === 'risk') {
      actionHint = '모드 전환 또는 다른 에이스로 중심축 분산 권장';
    }
    return { myStatSummary, oppFacingSummary, actionHint };
  }

  switch (item.roleId) {
    case 'regista': {
      const pressPool = [...oppFront, ...oppMid];
      const avgPac = avgInt(pressPool.map((e) => getPlayerAttributes(e.player).pac), 78);
      oppFacingSummary = `상대 ${tacticName} 전방 압박 (평균 PAC ${avgPac})`;
      if (item.verdict === 'risk') {
        actionHint = '압박 강한 상대 — 홀딩 앵커 전환 또는 역할 해제 권장';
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
        actionHint = 'DEF·PHY 우수한 중원 자원으로 변경 권장';
      }
      break;
    }
    case 'mezzala': {
      const avgMidDef = avgInt(
        (oppMid.length > 0 ? oppMid : oppEntries).map((e) => getPlayerAttributes(e.player).def),
        77,
      );
      oppFacingSummary = `상대 중원 수비 블록 (평균 DEF ${avgMidDef})`;
      if (item.verdict === 'risk') {
        actionHint = '중원 경합 열세 — 수비 커버 또는 역할 해제 검토';
      }
      break;
    }
    case 'free_roam_10': {
      const avgDef = avgInt(
        [...oppMid, ...oppCbs].map((e) => getPlayerAttributes(e.player).def),
        78,
      );
      oppFacingSummary = `상대 중원·박스 블록 (평균 DEF ${avgDef} · ${tacticName})`;
      if (item.verdict === 'risk') {
        actionHint = '밀집 수비 상대 — 측면 전개 역할 조합 권장';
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
          ? '상대 측면 역습 강세 — 인버티드 FB 전환 또는 역할 해제 검토'
          : '홀딩 앵커·커버링 CB 배치 권장 (뒷공간 60% 상쇄)';
      } else if (facingDef) {
        const a = getPlayerAttributes(facingDef.player);
        oppFacingSummary = `상대 ${facingDef.sub} ${facingDef.player.name} (DEF ${a.def}·PAC ${a.pac})`;
        if (!hasCoverRole && facingAtt) {
          actionHint = '전환 시 뒷공간 주의 — 커버 앵커 동반 시 안정성↑';
        }
      }
      break;
    }
    case 'inverted_fb': {
      const avgMidDef = avgInt(
        (oppMid.length > 0 ? oppMid : oppEntries).map((e) => getPlayerAttributes(e.player).def),
        77,
      );
      oppFacingSummary = `상대 중원 압박 (평균 DEF ${avgMidDef})`;
      if (item.verdict === 'risk') {
        actionHint = 'PAS·DRI 부족 시 오버래핑 WB 또는 역할 해제 권장';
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
        actionHint = '강압박 상대 — 커버링 스토퍼로 전환 권장';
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
        actionHint = '상대 측면 수비 우세 — 인사이드 FW 전환 또는 반대 측면 활용';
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
        oppFacingSummary = `상대 ${facingDef.sub} ${facingDef.player.name} (DEF ${a.def}·PAC ${a.pac}) & 박스 밀집`;
      }
      if (item.verdict === 'risk') {
        actionHint = '밀집 수비 상대 — 터치라인 윙어로 폭 확장 권장';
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
        actionHint = '상대 공중볼 우세 — 배후 침투 ST 전환 권장';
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
        actionHint = '로우블록·빠른 CB 상대 — 타겟맨 전환 또는 역할 해제 권장';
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
        actionHint = '빠른 침투 상대 — 라인 샷스토퍼 전환 또는 라인 하향 권장';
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
        oppFacingSummary = `상대 해결사 ${topFinisher.sub} ${topFinisher.player.name} (SHO ${a.sho})`;
      }
      if (item.verdict === 'risk') {
        actionHint = '마무리 질 우세 상대 — 커버링 스토퍼로 슈팅 각도 동반 차단 권장';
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
