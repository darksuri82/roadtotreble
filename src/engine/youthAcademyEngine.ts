import { evaluateManagerPlayerSynergy } from '../data/managerTraits';
import type { YouthAcademyCandidate, YouthProspectTier } from '../types/dynasty';
import type {
  AcademyGrowthEvent,
  GameState,
  ManagerTraitId,
} from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player, PlaystyleId, Position, SubPosition } from '../types/player';
import { getPlayerAttributes } from './attributeEngine';
import { applyOffseasonDeltaToPlayer, getPlayerAge } from './dynastyAgingEngine';
import { countSquadGoalkeepers, countSquadPlayers } from './offseasonEngine';
import {
  addPlayerToFreeAgentPool,
  dedupeRosterPools,
  FLUID_MAX_SQUAD_SIZE,
  insertPlayerIntoFluidSquad,
  isSoleClubGoalkeeper,
  removePlayerFromFluidSquad,
} from './rosterIntegrity';

export const ACADEMY_MAX_SLOTS = 3;
export const ACADEMY_MIN_OPENING_AGE = 17;
export const ACADEMY_MAX_OPENING_AGE = 19;
export const ACADEMY_MIN_OPENING_OVR = 70;
export const ACADEMY_MAX_OPENING_OVR = 75;

/** Homegrown Youth Perk #2: +30% training & potential cultivation speed */
export const HOMEGROWN_TRAINING_SPEED_MULT = 1.3;

/** Midseason (19R/17R) residual academy breakthrough chance (9% — within 8~10%) */
export const ACADEMY_MIDSEASON_BREAKTHROUGH_PROB = 0.09;

/** Offseason (S1->S2, S2->S3) residual academy breakthrough chance (11% — within 10~12%) */
export const ACADEMY_OFFSEASON_BREAKTHROUGH_PROB = 0.11;

export function isHomegrownYouthPlayer(
  player: Pick<Player, 'isHomegrownYouth' | 'isYouthAcademy'> | null | undefined,
): boolean {
  return Boolean(player && (player.isHomegrownYouth || player.isYouthAcademy));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const ACADEMY_NAMES_BY_LEAGUE: Record<
  LeagueId,
  { nationality: string; code: string; names: string[] }
> = {
  epl: {
    nationality: '잉글랜드',
    code: 'GB-ENG',
    names: [
      '리암 오코너',
      '제이든 브룩스',
      '칼럼 하퍼',
      '노아 깁슨',
      '해리슨 웰스',
      '올리버 덴턴',
      '에단 클라크',
      '테오 마셜',
      '조쉬 애쉬튼',
      '핀리 쇼',
      '매튜 파커',
      '루이스 해리스',
    ],
  },
  laliga: {
    nationality: '스페인',
    code: 'ES',
    names: [
      '마르크 솔레르',
      '이케르 나바로',
      '파블로 멘데스',
      '알바로 로메로',
      '다니엘 세라노',
      '우나이 오르티스',
      '가엘 비달',
      '로만 프리에토',
      '루카스 바르가스',
      '아드리안 루이즈',
      '세르히오 캄포스',
      '하비에르 몰리나',
    ],
  },
  seriea: {
    nationality: '이탈리아',
    code: 'IT',
    names: [
      '마테오 벨리니',
      '로렌초 리치',
      '필리포 산토로',
      '알레산드로 콘티',
      '다비데 모레티',
      '니콜로 페리',
      '자코모 갈리',
      '토마소 브루노',
      '시모네 롬바르디',
      '에마누엘레 그레코',
      '안드레아 마리노',
      '파비오 코스타',
    ],
  },
  bundesliga: {
    nationality: '독일',
    code: 'DE',
    names: [
      '루카스 베버',
      '막시밀리안 바우어',
      '요나스 슐츠',
      '레온 하르트만',
      '노아 크루거',
      '핀 호프만',
      '야닉 브라운',
      '토비아스 크라우제',
      '모리츠 리히터',
      '펠릭스 슈나이더',
      '파울 슈미트',
      '율리안 마이 Meyer'.replace(' Meyer', '어'),
    ],
  },
  ligue1: {
    nationality: '프랑스',
    code: 'FR',
    names: [
      '엔조 로랑',
      '테오 뒤발',
      '마티스 르페브르',
      '루카스 가르니에',
      '노아 모렐',
      '킬리안 베르트랑',
      '라파엘 마르샹',
      '에단 시몽',
      '줄리앙 슈발리에',
      '위고 르루',
      '아르튀르 로뱅',
      '막심 폰텐',
    ],
  },
};

const SUBPOS_BY_POS: Record<Position, SubPosition[]> = {
  GK: ['GK'],
  DF: ['CB', 'CB', 'LB', 'RB', 'LWB', 'RWB'],
  MF: ['CM', 'CDM', 'CAM', 'LM', 'RM'],
  FW: ['ST', 'LW', 'RW'],
};

const WIDE_SECONDARY: Partial<Record<SubPosition, SubPosition>> = {
  LWB: 'LB',
  RWB: 'RB',
  LM: 'LW',
  RM: 'RW',
};

const PLAYSTYLES_BY_POS: Record<Position, PlaystyleId[]> = {
  GK: ['shot_stopper', 'sweeper_keeper'],
  DF: ['ball_playing_cb', 'stopper_cb', 'attacking_wingback'],
  MF: ['box_to_box', 'deep_playmaker', 'playmaker_10', 'ball_winner'],
  FW: ['complete_forward', 'line_breaker', 'poacher', 'inverted_winger', 'classic_winger'],
};

const INITIAL_SCOUT_LINES: Record<Position, readonly string[]> = {
  FW: [
    'U-19 리그 최전방 주전 · 침투 타이밍과 슈팅 감각이 예리함',
    '아카데미 공격의 핵심 · 1대1 돌파와 마무리 집중력이 돋보임',
    '유스 팀 득점원 · 1군 스태프가 꾸준히 관찰 중인 공격 원석',
  ],
  MF: [
    '유스 중원 사령관 · 탈압박과 전진 패스 시야가 뛰어남',
    '아카데미 활동량 1위 · 공수 연결과 템포 조율 능력이 안정적',
    'U-19 미드필더 핵심 · 좁은 공간에서의 볼 키핑이 돋보임',
  ],
  DF: [
    '아카데미 수비 리더 · 침착한 위치선정과 대인 방어가 강점',
    'U-19 수비 라인 핵심 · 공중볼 경합과 빌드업 모두 준수함',
    '유스 최후방 보루 · 빠른 커버 속도와 태클 정확도가 우수함',
  ],
  GK: [
    '아카데미 주전 수문장 · 반사신경과 1대1 각도 차단이 돋보임',
    'U-19 골키퍼 원석 · 안정적인 캐칭과 후방 롱킥이 장점',
  ],
};

function buildMidseasonReportLine(
  pos: Position,
  ovrDelta: number,
  isBreakthrough: boolean,
  rng: () => number,
): string {
  if (isBreakthrough) {
    if (pos === 'FW') {
      const goals = 8 + Math.floor(rng() * 5);
      return `유스 리그 11경기 ${goals}골 폭주 · 초신성 급부상, 1군 콜업 임박`;
    }
    if (pos === 'MF') {
      const assists = 6 + Math.floor(rng() * 4);
      return `유스 리그 12경기 4골 ${assists}도움 지배 · 1군 즉시 투입 유혹`;
    }
    if (pos === 'DF') {
      return '유스 리그 10경기 철벽 무실점 행진 · 1군 수비진 긴급 추천';
    }
    return '유스 리그 11경기 7클린시트 신들린 선방 · 초신성 급부상';
  }
  if (ovrDelta >= 1) {
    if (pos === 'FW') return '전반기 유스 리그 꾸준한 득점포 · 마무리 감각 한 단계 상승';
    if (pos === 'MF') return '전반기 유스 중원 풀타임 소화 · 패스 정확도와 시야 향상';
    if (pos === 'DF') return '전반기 유스 수비 안정감 상승 · 대인 마크 완성도 향상';
    return '전반기 유스 경기 선방률 개선 · 반사신경 꾸준히 성장 중';
  }
  return '아카데미 자체 훈련과 유스 리그 소화 · 기본기 다지는 중';
}

function buildOffseasonReportLine(
  pos: Position,
  ovrDelta: number,
  isBreakthrough: boolean,
): string {
  if (isBreakthrough) {
    if (pos === 'FW') {
      return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · 유스 리그 득점왕 등극, 당장 1군 주전 도전`;
    }
    if (pos === 'MF') {
      return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · 유스 무대 MVP 석권, 1군 콜업 최우선`;
    }
    if (pos === 'DF') {
      return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · U-19 최고 수비수 선정, 1군 즉시 전력감`;
    }
    return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · 유스 골든글러브 수상, 1군 콜업 임박`;
  }
  if (ovrDelta >= 2) {
    return `유스 리그 풀시즌 완주(+${ovrDelta}) · 피지컬과 경기 운영 능력 뚜렷한 성장`;
  }
  return `아카데미 정규 시즌 마무리(+${ovrDelta}) · 차근차근 1군 승격 준비 중`;
}

/**
 * Generates a single Homegrown Youth Academy prospect (17~19yo, OVR 70~75).
 */
export function generateHomegrownYouthPlayer(params: {
  leagueId: LeagueId;
  userClubName: string;
  position: Position;
  seasonNumber: number;
  slotIndex: number;
  excludeIds?: ReadonlySet<string>;
  existingNames?: ReadonlySet<string>;
  rng?: () => number;
}): Player {
  const {
    leagueId,
    userClubName,
    position,
    seasonNumber,
    slotIndex,
    excludeIds,
    existingNames,
    rng = Math.random,
  } = params;

  const locale = ACADEMY_NAMES_BY_LEAGUE[leagueId] ?? ACADEMY_NAMES_BY_LEAGUE.epl;
  const availableNames = locale.names.filter((n) => !existingNames?.has(n));
  const pool = availableNames.length > 0 ? availableNames : locale.names;
  const name = pool[Math.floor(rng() * pool.length)] ?? `아카데미 유망주 ${slotIndex + 1}`;

  const age =
    ACADEMY_MIN_OPENING_AGE +
    Math.floor(rng() * (ACADEMY_MAX_OPENING_AGE - ACADEMY_MIN_OPENING_AGE + 1)); // 17..19
  const ovr =
    ACADEMY_MIN_OPENING_OVR +
    Math.floor(rng() * (ACADEMY_MAX_OPENING_OVR - ACADEMY_MIN_OPENING_OVR + 1)); // 70..75
  const potentialCap = clamp(
    Math.max(86, ovr + 12 + Math.floor(rng() * 6)),
    86,
    94,
  );

  const subChoices = SUBPOS_BY_POS[position];
  const mainSub = subChoices[Math.floor(rng() * subChoices.length)];
  const wideSec = WIDE_SECONDARY[mainSub];
  const secondary: SubPosition[] = wideSec
    ? [wideSec]
    : subChoices.filter((s) => s !== mainSub).slice(0, 1);

  const posStyles = PLAYSTYLES_BY_POS[position];
  const primaryStyle = posStyles[Math.floor(rng() * posStyles.length)];

  let id = `hg-youth-s${seasonNumber}-${slotIndex}-${Math.floor(rng() * 1e6)}`;
  let salt = 0;
  while (excludeIds?.has(id)) {
    salt += 1;
    id = `hg-youth-s${seasonNumber}-${slotIndex}-${Math.floor(rng() * 1e6)}-${salt}`;
  }

  const lines = INITIAL_SCOUT_LINES[position];
  const reportLine = lines[Math.floor(rng() * lines.length)];

  const base: Player = {
    id,
    name,
    position,
    mainPositions: [mainSub],
    secondaryPositions: secondary,
    ovr,
    age,
    potentialCap,
    isYouthAcademy: true,
    isHomegrownYouth: true,
    academyInitialOvr: ovr,
    academyJoinedSeason: seasonNumber,
    academyReportLine: reportLine,
    nationality: locale.nationality,
    nationalityCode: locale.code,
    leagueId,
    club: `${userClubName} 아카데미`,
    att:
      position === 'FW'
        ? ovr + 2
        : position === 'MF'
          ? ovr - 2
          : position === 'DF'
            ? Math.max(46, ovr - 13)
            : 32,
    mid:
      position === 'MF'
        ? ovr + 2
        : position === 'GK'
          ? 54
          : ovr - 3,
    def:
      position === 'DF' || position === 'GK'
        ? ovr + 2
        : position === 'MF'
          ? ovr - 3
          : Math.max(42, ovr - 20),
    stamina: clamp(75 + Math.floor(rng() * 12), 74, 88),
    playstyles: [primaryStyle],
    scoutNote: `${userClubName} 성골 유스 (${age}세 · 잠재력 ~${potentialCap})`,
    isLegend: false,
    isGenerated: true,
  };

  return {
    ...base,
    attrs: getPlayerAttributes(base),
  };
}

/**
 * Generates the initial 3 Homegrown Youth Academy players for Season 1 opening.
 * Guarantees balanced FW / MF / DF position diversity (zero duplicate position lines).
 */
export function generateOpeningAcademyYouth(params: {
  leagueId: LeagueId;
  userClubName: string;
  seasonNumber?: number;
  excludeIds?: ReadonlySet<string>;
  rng?: () => number;
}): Player[] {
  const {
    leagueId,
    userClubName,
    seasonNumber = 1,
    excludeIds,
    rng = Math.random,
  } = params;

  const positions: Position[] = ['FW', 'MF', 'DF'];
  // Shuffle order while guaranteeing 1 FW, 1 MF, 1 DF
  for (let i = positions.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = positions[i];
    positions[i] = positions[j];
    positions[j] = tmp;
  }

  const usedIds = new Set<string>(excludeIds ?? []);
  const usedNames = new Set<string>();
  const created: Player[] = [];

  for (let i = 0; i < ACADEMY_MAX_SLOTS; i += 1) {
    const p = generateHomegrownYouthPlayer({
      leagueId,
      userClubName,
      position: positions[i],
      seasonNumber,
      slotIndex: i,
      excludeIds: usedIds,
      existingNames: usedNames,
      rng,
    });
    usedIds.add(p.id);
    usedNames.add(p.name);
    created.push(p);
  }

  return created;
}

/**
 * Refills empty academy slots up to 3 prospects while preserving all existing remaining youth
 * and minimizing position overlap (filling missing FW/MF/DF lines first).
 */
export function refillAcademyYouthToThree(params: {
  existingYouth: readonly Player[];
  leagueId: LeagueId;
  userClubName: string;
  seasonNumber: number;
  excludeIds?: ReadonlySet<string>;
  rng?: () => number;
}): { academyYouth: Player[]; newRecruits: Player[] } {
  const {
    existingYouth,
    leagueId,
    userClubName,
    seasonNumber,
    excludeIds,
    rng = Math.random,
  } = params;

  const kept = existingYouth.slice(0, ACADEMY_MAX_SLOTS);
  const needed = Math.max(0, ACADEMY_MAX_SLOTS - kept.length);
  if (needed === 0) {
    return { academyYouth: [...kept], newRecruits: [] };
  }

  const usedIds = new Set<string>(excludeIds ?? []);
  const usedNames = new Set<string>();
  const posCounts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of kept) {
    usedIds.add(p.id);
    usedNames.add(p.name);
    posCounts[p.position] += 1;
  }

  const coreLines: Position[] = ['FW', 'MF', 'DF'];
  const newRecruits: Player[] = [];

  for (let i = 0; i < needed; i += 1) {
    const missing = coreLines.filter((pos) => posCounts[pos] === 0);
    let chosenPos: Position;
    if (missing.length > 0) {
      chosenPos = missing[Math.floor(rng() * missing.length)];
    } else {
      const sorted = [...coreLines].sort((a, b) => posCounts[a] - posCounts[b]);
      chosenPos = sorted[0];
    }

    const recruit = generateHomegrownYouthPlayer({
      leagueId,
      userClubName,
      position: chosenPos,
      seasonNumber,
      slotIndex: kept.length + i,
      excludeIds: usedIds,
      existingNames: usedNames,
      rng,
    });
    usedIds.add(recruit.id);
    usedNames.add(recruit.name);
    posCounts[chosenPos] += 1;
    newRecruits.push(recruit);
  }

  return {
    academyYouth: [...kept, ...newRecruits],
    newRecruits,
  };
}

/**
 * First-half midpoint checkpoint (19R for 20-team / 17R for 18-team):
 * Remaining academy youth develop passively (+0..+1 OVR), with a rare (~9%)
 * '유스 리그 폭주 · 초신성 급부상' (+3..+4 OVR) surprise surge!
 */
export function evaluateMidseasonAcademyGrowth(params: {
  academyYouth: readonly Player[];
  seasonNumber: number;
  round: number;
  rng?: () => number;
}): {
  nextAcademyYouth: Player[];
  events: AcademyGrowthEvent[];
} {
  const { academyYouth, seasonNumber, round, rng = Math.random } = params;
  const nextAcademyYouth: Player[] = [];
  const events: AcademyGrowthEvent[] = [];

  for (const p of academyYouth) {
    const oldOvr = p.ovr;
    const isBreakthrough = rng() < ACADEMY_MIDSEASON_BREAKTHROUGH_PROB;
    const rawDelta = isBreakthrough
      ? 3 + Math.floor(rng() * 2) // +3..+4
      : rng() < 0.55
        ? 1
        : 0; // +0..+1
    const potCap = Math.min(92, p.potentialCap ?? 88);
    const clampedDelta = Math.min(rawDelta, Math.max(0, potCap - oldOvr));
    const reportLine = buildMidseasonReportLine(p.position, clampedDelta, isBreakthrough, rng);
    const breakthroughTag = isBreakthrough
      ? '유스 리그 폭주'
      : p.academyBreakthroughTag;

    const updatedBase =
      clampedDelta > 0
        ? applyOffseasonDeltaToPlayer({
            player: p,
            newAge: getPlayerAge(p), // Midseason: age unchanged
            ovrDelta: clampedDelta,
            staminaDelta: isBreakthrough ? 2 : 1,
            phyDelta: clampedDelta,
          })
        : { ...p };

    const updated: Player = {
      ...updatedBase,
      isYouthAcademy: true,
      isHomegrownYouth: true,
      academyInitialOvr: p.academyInitialOvr ?? oldOvr,
      academyReportLine: reportLine,
      academyLastGrowthDelta: clampedDelta,
      ...(breakthroughTag ? { academyBreakthroughTag: breakthroughTag } : {}),
    };
    nextAcademyYouth.push(updated);

    if (clampedDelta > 0 || isBreakthrough) {
      events.push({
        id: `acad-mid-s${seasonNumber}-r${round}-${p.id}`,
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        seasonNumber,
        checkpoint: 'midseason',
        round,
        oldOvr,
        newOvr: updated.ovr,
        ovrDelta: updated.ovr - oldOvr,
        isBreakthrough,
        ...(isBreakthrough ? { breakthroughTag: '유스 리그 폭주' } : {}),
        headline: isBreakthrough
          ? `[초신성 급부상] 아카데미 ${p.name}, 유스 리그 폭주로 OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr}) 급성장!`
          : `아카데미 ${p.name}, 전반기 유스 리그 활약으로 OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr}) 성장`,
        reportLine,
      });
    }
  }

  return { nextAcademyYouth, events };
}

/**
 * Offseason (S1->S2, S2->S3) settlement for remaining academy youth + refill to 3 slots:
 * - Each remaining youth ages +1 and grows +1..+2 OVR normally.
 * - Rare (~11%) '아카데미 역대급 잠재력 폭발' grants +4..+6 OVR!
 * - Empty slots left by call-ups are automatically refilled with new 17~19yo recruits.
 */
export function evaluateOffseasonAcademyGrowthAndRefill(params: {
  academyYouth: readonly Player[];
  leagueId: LeagueId;
  userClubName: string;
  targetSeasonNumber: 2 | 3;
  excludeIds?: ReadonlySet<string>;
  rng?: () => number;
}): {
  nextAcademyYouth: Player[];
  events: AcademyGrowthEvent[];
  newRecruits: Player[];
} {
  const {
    academyYouth,
    leagueId,
    userClubName,
    targetSeasonNumber,
    excludeIds,
    rng = Math.random,
  } = params;

  const grownRemaining: Player[] = [];
  const events: AcademyGrowthEvent[] = [];

  for (const p of academyYouth) {
    const oldOvr = p.ovr;
    const oldAge = getPlayerAge(p);
    const newAge = Math.min(22, oldAge + 1);
    const isBreakthrough = rng() < ACADEMY_OFFSEASON_BREAKTHROUGH_PROB;
    const rawDelta = isBreakthrough
      ? 4 + Math.floor(rng() * 3) // +4..+6
      : 1 + (rng() < 0.5 ? 1 : 0); // +1..+2
    const potCap = Math.min(93, p.potentialCap ?? 89);
    const clampedDelta = Math.min(rawDelta, Math.max(1, potCap - oldOvr));

    const updatedBase = applyOffseasonDeltaToPlayer({
      player: p,
      newAge,
      ovrDelta: clampedDelta,
      staminaDelta: isBreakthrough ? 3 : 1,
      phyDelta: clampedDelta,
    });

    const reportLine = buildOffseasonReportLine(p.position, updatedBase.ovr - oldOvr, isBreakthrough);
    const breakthroughTag = isBreakthrough
      ? '아카데미 역대급 폭발'
      : p.academyBreakthroughTag;

    const updated: Player = {
      ...updatedBase,
      isYouthAcademy: true,
      isHomegrownYouth: true,
      academyInitialOvr: p.academyInitialOvr ?? oldOvr,
      academyReportLine: reportLine,
      academyLastGrowthDelta: updatedBase.ovr - oldOvr,
      ...(breakthroughTag ? { academyBreakthroughTag: breakthroughTag } : {}),
    };
    grownRemaining.push(updated);

    events.push({
      id: `acad-off-s${targetSeasonNumber}-${p.id}`,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      seasonNumber: targetSeasonNumber,
      checkpoint: 'offseason',
      round: 0,
      oldOvr,
      newOvr: updated.ovr,
      ovrDelta: updated.ovr - oldOvr,
      isBreakthrough,
      ...(isBreakthrough ? { breakthroughTag: '아카데미 역대급 폭발' } : {}),
      headline: isBreakthrough
        ? `[아카데미 역대급 폭발] ${p.name}, 오프시즌 잠재력 대폭발! OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr})`
        : `아카데미 ${p.name}, 시즌 간 자체 성장으로 OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr})`,
      reportLine,
    });
  }

  const refilled = refillAcademyYouthToThree({
    existingYouth: grownRemaining,
    leagueId,
    userClubName,
    seasonNumber: targetSeasonNumber,
    excludeIds,
    rng,
  });

  return {
    nextAcademyYouth: refilled.academyYouth,
    events,
    newRecruits: refilled.newRecruits,
  };
}

/**
 * Converts `season.academyYouth` players into `YouthAcademyCandidate` objects
 * for seamless backward compatibility with Offseason Step 3.
 */
export function buildYouthAcademyCandidatesFromPool(params: {
  academyYouth: readonly Player[];
  squad: readonly (Player | null)[];
  managerTraitId: ManagerTraitId | null;
}): YouthAcademyCandidate[] {
  const { academyYouth, squad, managerTraitId } = params;
  const valid = squad.filter((p): p is Player => p !== null);
  const posCounts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of valid) posCounts[p.position] += 1;

  let needPos: Position = 'MF';
  if (posCounts.GK < 1) needPos = 'GK';
  else if (posCounts.DF < 5) needPos = 'DF';
  else if (posCounts.MF < 4) needPos = 'MF';
  else if (posCounts.FW < 4) needPos = 'FW';
  else {
    const ordered: Position[] = ['DF', 'MF', 'FW', 'GK'];
    ordered.sort((a, b) => posCounts[a] - posCounts[b]);
    needPos = ordered[0];
  }

  return academyYouth.map((p) => {
    const hasBreakthrough = Boolean(p.academyBreakthroughTag);
    let tier: YouthProspectTier = 'prospect';
    let tierLabel = '성골 아카데미 유망주';
    if (hasBreakthrough || p.ovr >= 80) {
      tier = 'generational';
      tierLabel = p.academyBreakthroughTag
        ? `★ ${p.academyBreakthroughTag}`
        : '★ 아카데미 초신성';
    } else if (p.ovr >= 77) {
      tier = 'elite';
      tierLabel = '특급 성골 유망주';
    } else if (p.ovr >= 74) {
      tier = 'prospect';
      tierLabel = '1군 즉시 육성급';
    } else {
      tier = 'rotation';
      tierLabel = '성골 원석 유망주';
    }

    const fitsManager = evaluateManagerPlayerSynergy(p, managerTraitId).isMatch;
    return {
      player: p,
      tier,
      tierLabel,
      scoutHeadline:
        p.academyReportLine ??
        `${p.age ?? 18}세 성골 원석 · 적응기 0 · 훈련 +30% · 유지비/재계약 면제`,
      fitsManager,
      fillsTeamNeed: p.position === needPos,
    };
  });
}

/**
 * Atomic Anytime (€0) Homegrown Youth Call-Up:
 * - If squad <= 15 (e.g., during transfer market or offseason vacancies): promotes directly into empty slot at €0.
 * - If squad >= 16 (normal 16-man roster): swaps out 1 chosen non-loaned, non-sole-GK 1st-team player ->
 *   that released player IMMEDIATELY enters `season.freeAgentPool` & `userReleasedFaIds` (zero duplicate IDs!).
 * - Homegrown youth receives 0 adaptation matches (Perk #1) and passes `dedupeRosterPools`.
 */
export function executeAcademyYouthCallUp(
  state: GameState,
  params: {
    youthPlayerId: string;
    releasePlayerId?: string;
  },
): {
  state: GameState;
  promotedPlayer: Player | null;
  releasedPlayer: Player | null;
  error?: string;
} {
  if (!state.season) {
    return {
      state,
      promotedPlayer: null,
      releasedPlayer: null,
      error: '시즌 정보를 찾을 수 없습니다.',
    };
  }

  const academy = state.season.academyYouth ?? [];
  const youth = academy.find((p) => p.id === params.youthPlayerId);
  if (!youth) {
    return {
      state,
      promotedPlayer: null,
      releasedPlayer: null,
      error: '아카데미에서 해당 유망주를 찾을 수 없습니다.',
    };
  }

  const currentCount = countSquadPlayers(state.starters, state.bench);
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let nextSeason = state.season;
  let releasedPlayer: Player | null = null;
  let releaseSlotArea: 'starter' | 'bench' | null = null;
  let releaseSlotIdx = -1;

  if (currentCount >= 16) {
    if (!params.releasePlayerId) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '16명 스쿼드 상태에서는 교체 방출할 1군 선수 1명을 선택해야 합니다.',
      };
    }

    const allSquad = [...nextStarters, ...nextBench].filter(
      (p): p is Player => p !== null,
    );
    const targetRelease = allSquad.find((p) => p.id === params.releasePlayerId);
    if (!targetRelease) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '방출 대상 선수를 스쿼드에서 찾을 수 없습니다.',
      };
    }
    if (targetRelease.isLoanedIn) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '6개월 단기 임대 선수는 교체 방출할 수 없습니다.',
      };
    }
    const gkCount = countSquadGoalkeepers(nextStarters, nextBench);
    if (
      (isSoleClubGoalkeeper(allSquad, targetRelease.id) ||
        (targetRelease.position === 'GK' && gkCount <= 1)) &&
      youth.position !== 'GK'
    ) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '팀의 유일한 골키퍼(GK)는 교체 방출할 수 없습니다.',
      };
    }

    // Record exact vacated slot so swapping preserves starter/bench layout cleanly
    const sIdx = nextStarters.findIndex((p) => p?.id === targetRelease.id);
    if (sIdx !== -1) {
      releaseSlotArea = 'starter';
      releaseSlotIdx = sIdx;
    } else {
      const bIdx = nextBench.findIndex((p) => p?.id === targetRelease.id);
      if (bIdx !== -1) {
        releaseSlotArea = 'bench';
        releaseSlotIdx = bIdx;
      }
    }

    const removed = removePlayerFromFluidSquad(
      nextStarters,
      nextBench,
      targetRelease.id,
    );
    if (!removed.removed) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '선수 방출 처리에 실패했습니다.',
      };
    }
    nextStarters = removed.starters;
    nextBench = removed.bench;
    releasedPlayer = removed.removed;
    nextSeason = addPlayerToFreeAgentPool(nextSeason, removed.removed, {
      markRecentlyReleased: true,
    });
  }

  const promotedPlayer: Player = {
    ...youth,
    club: state.userClub.name,
    leagueId: nextSeason.leagueId,
    isYouthAcademy: true,
    isHomegrownYouth: true,
    academyInitialOvr: youth.academyInitialOvr ?? youth.ovr,
    promotedSeasonNumber: nextSeason.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1,
  };

  if (releaseSlotArea === 'starter' && releaseSlotIdx >= 0 && nextStarters[releaseSlotIdx] === null) {
    nextStarters[releaseSlotIdx] = promotedPlayer;
  } else if (releaseSlotArea === 'bench' && releaseSlotIdx >= 0 && nextBench[releaseSlotIdx] === null) {
    nextBench[releaseSlotIdx] = promotedPlayer;
  } else {
    const inserted = insertPlayerIntoFluidSquad(
      nextStarters,
      nextBench,
      promotedPlayer,
      FLUID_MAX_SQUAD_SIZE,
    );
    if (!inserted.inserted) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '스쿼드에 빈 슬롯이 없습니다.',
      };
    }
    nextStarters = inserted.starters;
    nextBench = inserted.bench;
  }

  // Perk #1: Immediate adaptation — guarantee 0 adaptation matches!
  const nextAdapt = { ...nextSeason.playerAdaptationMatches };
  delete nextAdapt[promotedPlayer.id];
  if (releasedPlayer) {
    delete nextAdapt[releasedPlayer.id];
  }

  const nextFocused = (nextSeason.focusedDevelopmentPlayerIds ?? []).filter(
    (id) => !releasedPlayer || id !== releasedPlayer.id,
  );
  const nextPremonitions = { ...nextSeason.awakeningPremonitions };
  if (releasedPlayer) {
    delete nextPremonitions[releasedPlayer.id];
  }

  const nextAcademy = academy.filter((p) => p.id !== promotedPlayer.id);
  const nextDeparted = Array.from(
    new Set([
      ...(nextSeason.departedPlayerIds ?? []),
      ...(releasedPlayer ? [releasedPlayer.id] : []),
    ]),
  );

  nextSeason = {
    ...nextSeason,
    academyYouth: nextAcademy,
    playerAdaptationMatches: nextAdapt,
    focusedDevelopmentPlayerIds: nextFocused,
    awakeningPremonitions: nextPremonitions,
    departedPlayerIds: nextDeparted,
  };

  const nextDynasty = state.dynasty
    ? {
        ...state.dynasty,
        youthGraduateIds: state.dynasty.youthGraduateIds.includes(promotedPlayer.id)
          ? state.dynasty.youthGraduateIds
          : [...state.dynasty.youthGraduateIds, promotedPlayer.id],
        academyYouth: nextAcademy,
        freeAgentPool: nextSeason.freeAgentPool ?? [],
        releasedToFaIds: nextSeason.releasedToFaIds ?? [],
        userReleasedFaIds: nextSeason.userReleasedFaIds ?? [],
        ...(state.dynasty.offseason
          ? {
              offseason: {
                ...state.dynasty.offseason,
                youthCandidates: buildYouthAcademyCandidatesFromPool({
                  academyYouth: nextAcademy,
                  squad: [...nextStarters, ...nextBench],
                  managerTraitId: state.manager.traitId,
                }),
                youthDecisionDone: true,
                signedYouthPlayerId: promotedPlayer.id,
              },
            }
          : {}),
      }
    : state.dynasty;

  const finalState = dedupeRosterPools({
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
    ...(nextDynasty !== undefined ? { dynasty: nextDynasty } : {}),
  });

  return {
    state: finalState,
    promotedPlayer,
    releasedPlayer,
  };
}
