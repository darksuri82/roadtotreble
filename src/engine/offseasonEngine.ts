import { FORMATIONS } from '../data/formations';
import { evaluateManagerPlayerSynergy, MANAGER_TRAITS } from '../data/managerTraits';
import type { DomesticCupState } from '../types/cup';
import type {
  DynastyBestXiSlot,
  DynastyCareerPlayerStats,
  DynastyGrade,
  DynastyScoreBreakdown,
  DynastySeasonSnapshot,
  OffseasonBigClubBid,
  OffseasonClassicContractItem,
  OffseasonFinanceSummary,
  YouthAcademyCandidate,
  YouthProspectTier,
} from '../types/dynasty';
import type { ManagerTraitId, OtherLeagueSeasonState } from '../types/game';
import type {
  Club,
  LeagueId,
  PlayerSeasonStats,
} from '../types/league';
import type { Player, PlaystyleId, Position, SubPosition } from '../types/player';
import type { UclTournamentState } from '../types/ucl';
import { getPlayerAttributes } from './attributeEngine';
import { computePlayerDraftCostM } from './budgetEngine';
import { didUserWinCup } from './cupEngine';
import { USER_CLUB_ID } from './matchEngine';
import { projectStatsMapForClub } from './standingsEngine';
import { computePlayerMarketValueM } from './transferEngine';
import { didUserWinUcl } from './uclEngine';

export const OFFSEASON_CASH_CARRY_CAP_M = 350;
export const OFFSEASON_UPKEEP_RATE = 0.235; // ~€200M upkeep on an €850M squad
export const OFFSEASON_AWAKENING_UPKEEP_DISCOUNT_RATE = 0.5; // 50% discount on awakened OVR gain cost
export const OFFSEASON_SUMMER_MAX_ATTEMPTS = 4;
export const PRESEASON_ADAPTATION_MATCHES = 1;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function countSquadPlayers(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): number {
  let n = 0;
  for (const p of starters) if (p) n += 1;
  for (const p of bench) if (p) n += 1;
  return n;
}

export function countSquadGoalkeepers(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): number {
  let n = 0;
  for (const p of starters) if (p && p.position === 'GK') n += 1;
  for (const p of bench) if (p && p.position === 'GK') n += 1;
  return n;
}

export function validateSquad16Integrity(
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
): { valid: boolean; totalCount: number; gkCount: number; reason?: string } {
  const totalCount = countSquadPlayers(starters, bench);
  const gkCount = countSquadGoalkeepers(starters, bench);
  if (totalCount < 16) {
    return {
      valid: false,
      totalCount,
      gkCount,
      reason: `스쿼드 인원이 ${totalCount}/16명입니다. 빈자리 ${16 - totalCount}명을 채워야 개막할 수 있습니다.`,
    };
  }
  if (gkCount < 1) {
    return {
      valid: false,
      totalCount,
      gkCount,
      reason: '최소 1명의 골키퍼(GK)가 스쿼드에 포함되어야 합니다.',
    };
  }
  return { valid: true, totalCount, gkCount };
}

/**
 * Inserts a player into the first empty slot (prefers starters if empty, then bench).
 */
export function insertPlayerIntoEmptySlot(
  starters: (Player | null)[],
  bench: (Player | null)[],
  player: Player,
): { starters: (Player | null)[]; bench: (Player | null)[]; inserted: boolean } {
  const nextStarters = [...starters];
  const nextBench = [...bench];
  const emptyStarterIdx = nextStarters.findIndex((p) => p === null);
  if (emptyStarterIdx !== -1) {
    nextStarters[emptyStarterIdx] = player;
    return { starters: nextStarters, bench: nextBench, inserted: true };
  }
  const emptyBenchIdx = nextBench.findIndex((p) => p === null);
  if (emptyBenchIdx !== -1) {
    nextBench[emptyBenchIdx] = player;
    return { starters: nextStarters, bench: nextBench, inserted: true };
  }
  return { starters: nextStarters, bench: nextBench, inserted: false };
}

/**
 * Removes a player by ID from starters or bench (leaving null so total count decreases cleanly).
 */
export function removePlayerFromSquadById(
  starters: (Player | null)[],
  bench: (Player | null)[],
  playerId: string,
): { starters: (Player | null)[]; bench: (Player | null)[]; removed: Player | null } {
  let removed: Player | null = null;
  const nextStarters = starters.map((p) => {
    if (p && p.id === playerId) {
      removed = p;
      return null;
    }
    return p;
  });
  const nextBench = bench.map((p) => {
    if (p && p.id === playerId) {
      removed = p;
      return null;
    }
    return p;
  });
  return { starters: nextStarters, bench: nextBench, removed };
}

/**
 * Computes Offseason Step 2 Prize Money vs Squad Upkeep settlement.
 * Calibrated to the €850M draft budget economy:
 * - High-OVR / multi-superstar squads incur heavy upkeep, creating real cash pressure.
 * - Players developed & awakened by the user receive a 50% upkeep discount on their awakened OVR gain cost!
 * - Deficit never causes bankruptcy/negative cash; instead net offseason inflow clamps to €0M.
 */
export function computeOffseasonFinanceSummary(params: {
  leagueRank: number;
  leagueSize: number;
  cup: DomesticCupState | null;
  ucl: UclTournamentState | null;
  squad: readonly (Player | null)[];
  carryOverCashM: number;
}): OffseasonFinanceSummary {
  const { leagueRank, leagueSize, cup, ucl, squad, carryOverCashM } = params;

  let leaguePrizeM = 65;
  if (leagueRank === 1) leaguePrizeM = 155;
  else if (leagueRank === 2) leaguePrizeM = 140;
  else if (leagueRank === 3) leaguePrizeM = 130;
  else if (leagueRank === 4) leaguePrizeM = 120;
  else if (leagueRank <= 6) leaguePrizeM = 105;
  else if (leagueRank <= 10) leaguePrizeM = 90;
  else if (leagueRank <= Math.max(14, leagueSize - 3)) leaguePrizeM = 78;

  let cupPrizeM = 0;
  if (cup) {
    if (didUserWinCup(cup, USER_CLUB_ID)) cupPrizeM = 30;
    else if (cup.userEliminatedAt === 'final') cupPrizeM = 15;
    else if (cup.userEliminatedAt === 'sf') cupPrizeM = 8;
  }

  let uclPrizeM = 0;
  if (ucl && ucl.userParticipated) {
    if (didUserWinUcl(ucl, USER_CLUB_ID)) uclPrizeM = 95;
    else if (ucl.userEliminatedAt === 'final') uclPrizeM = 65;
    else if (ucl.userEliminatedAt === 'sf') uclPrizeM = 45;
    else if (ucl.userEliminatedAt === 'qf') uclPrizeM = 30;
    else if (ucl.userEliminatedAt === 'r16') uclPrizeM = 18;
    else if (ucl.userEliminatedAt === 'playoff') uclPrizeM = 14;
    else uclPrizeM = 10;
  }

  const totalPrizeM = leaguePrizeM + cupPrizeM + uclPrizeM;

  let rawUpkeepFloat = 0;
  let discountFloat = 0;
  for (const p of squad) {
    if (!p) continue;
    const currentCost = computePlayerDraftCostM(p);
    rawUpkeepFloat += currentCost * OFFSEASON_UPKEEP_RATE;

    if (!p.isLegend && p.awakening && p.awakening.ovrGain > 0) {
      const baseCost = computePlayerDraftCostM({
        ovr: p.awakening.originalOvr,
        isLegend: false,
      });
      const gainCost = Math.max(0, currentCost - baseCost);
      discountFloat +=
        gainCost * OFFSEASON_UPKEEP_RATE * OFFSEASON_AWAKENING_UPKEEP_DISCOUNT_RATE;
    }
  }

  const rawSquadUpkeepM = Math.round(rawUpkeepFloat);
  const awakeningUpkeepDiscountM = Math.round(discountFloat);
  const finalSquadUpkeepM = Math.max(0, rawSquadUpkeepM - awakeningUpkeepDiscountM);
  const rawNet = totalPrizeM - finalSquadUpkeepM;
  const wasDeficit = rawNet < 0;
  const netOffseasonCashM = Math.max(0, rawNet);
  const safeCarryBefore = Math.max(0, Math.round(carryOverCashM));
  const totalCashAfterM = Math.min(
    OFFSEASON_CASH_CARRY_CAP_M,
    safeCarryBefore + netOffseasonCashM,
  );

  return {
    leagueRank,
    leaguePrizeM,
    cupPrizeM,
    uclPrizeM,
    totalPrizeM,
    rawSquadUpkeepM,
    awakeningUpkeepDiscountM,
    finalSquadUpkeepM,
    netOffseasonCashM,
    carryOverCashBeforeM: safeCarryBefore,
    totalCashAfterM,
    wasDeficit,
  };
}

/**
 * Computes 1-season special contract renewal fees for Era Classic players on the user's squad.
 */
export function buildClassicContractsList(
  squad: readonly (Player | null)[],
): OffseasonClassicContractItem[] {
  const items: OffseasonClassicContractItem[] = [];
  for (const p of squad) {
    if (!p || !p.isLegend) continue;
    const renewalCostM = p.ovr >= 95 ? 85 : p.ovr >= 92 ? 75 : 65;
    items.push({
      player: p,
      renewalCostM,
      decision: 'pending',
    });
  }
  return items;
}

/**
 * Generates 1~2 lucrative cash bids from European AI big clubs for user's awakened / high-performing aces.
 * Never bids on Era Classics or the user's sole goalkeeper.
 */
export function generateBigClubCashBids(params: {
  squad: readonly (Player | null)[];
  combinedStats: Record<string, PlayerSeasonStats>;
  userLeagueId: LeagueId;
  userLeagueClubs: Club[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  rng?: () => number;
}): OffseasonBigClubBid[] {
  const rng = params.rng ?? Math.random;
  const validPlayers = params.squad.filter((p): p is Player => p !== null);
  const gkCount = validPlayers.filter((p) => p.position === 'GK').length;

  // Candidate aces: active, non-retiring, OVR >= 84 or awakened or avgRating >= 7.2
  const candidates = validPlayers
    .filter((p) => {
      if (p.isLegend || p.isRetiringThisSeason) return false;
      if (p.position === 'GK' && gkCount <= 1) return false;
      const st = params.combinedStats[p.id];
      return (
        Boolean(p.awakening) ||
        p.ovr >= 85 ||
        (st && st.appearances >= 12 && st.avgRating >= 7.2)
      );
    })
    .sort((a, b) => {
      const aScore = a.ovr + (a.awakening ? 4 : 0) + (params.combinedStats[a.id]?.avgRating ?? 0);
      const bScore = b.ovr + (b.awakening ? 4 : 0) + (params.combinedStats[b.id]?.avgRating ?? 0);
      return bScore - aScore;
    });

  if (candidates.length === 0) return [];

  // Big-club buyer pool across all 5 leagues (avg strength >= 81)
  const buyers: Array<{ club: Club; leagueId: LeagueId }> = [];
  for (const c of params.userLeagueClubs) {
    if (!c.isUser && (c.att + c.mid + c.def) / 3 >= 80.5) {
      buyers.push({ club: c, leagueId: params.userLeagueId });
    }
  }
  for (const [lid, bg] of Object.entries(params.otherLeagues) as [
    LeagueId,
    OtherLeagueSeasonState | undefined,
  ][]) {
    if (!bg) continue;
    for (const c of bg.clubs) {
      if ((c.att + c.mid + c.def) / 3 >= 80.5) {
        buyers.push({ club: c, leagueId: lid });
      }
    }
  }
  if (buyers.length === 0) return [];

  const bidCount = candidates.length >= 2 && rng() < 0.72 ? 2 : 1;
  const bids: OffseasonBigClubBid[] = [];
  const usedBuyerIds = new Set<string>();

  for (let i = 0; i < bidCount && i < candidates.length; i += 1) {
    const target = candidates[i];
    const availableBuyers = buyers.filter((b) => !usedBuyerIds.has(b.club.id));
    if (availableBuyers.length === 0) break;
    const picked = availableBuyers[Math.floor(rng() * availableBuyers.length)];
    usedBuyerIds.add(picked.club.id);

    const mv = computePlayerMarketValueM(target);
    const mult = 1.15 + rng() * 0.2; // 1.15x .. 1.35x cash offer
    const offerCashM = Math.max(25, Math.round(mv * mult));
    const st = params.combinedStats[target.id];

    const pitch = target.awakening
      ? `${picked.club.name}이(가) 각성 폭발한 ${target.name}을(를) 향해 €${offerCashM}M 파격 현금 영입을 제안했습니다.`
      : st && st.avgRating >= 7.25
        ? `${picked.club.name}이(가) 직전 시즌 평점 ${st.avgRating.toFixed(2)}을 기록한 ${target.name} 영입에 €${offerCashM}M을 제시했습니다.`
        : `${picked.club.name}이(가) 즉시 전력감 ${target.name} 확보를 위해 €${offerCashM}M 현금 오퍼를 보냈습니다.`;

    bids.push({
      id: `bid-${picked.club.id}-${target.id}`,
      player: target,
      buyingClub: picked.club,
      buyingLeagueId: picked.leagueId,
      offerCashM,
      marketValueM: mv,
      pitch,
      status: 'pending',
    });
  }

  return bids;
}

const YOUTH_NAMES_BY_LEAGUE: Record<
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
    ],
  },
};

const POS_SUBPOS_MAP: Record<Position, SubPosition[]> = {
  GK: ['GK'],
  DF: ['CB', 'LB', 'RB'],
  MF: ['CM', 'CDM', 'CAM'],
  FW: ['ST', 'LW', 'RW'],
};

const POS_PLAYSTYLES: Record<Position, PlaystyleId[]> = {
  GK: ['shot_stopper', 'sweeper_keeper'],
  DF: ['ball_playing_cb', 'stopper_cb', 'attacking_wingback'],
  MF: ['box_to_box', 'deep_playmaker', 'playmaker_10', 'ball_winner'],
  FW: ['complete_forward', 'line_breaker', 'poacher', 'inverted_winger', 'classic_winger'],
};

function rollYouthTier(rng: () => number): {
  tier: YouthProspectTier;
  tierLabel: string;
  ovr: number;
  potentialCap: number;
} {
  const r = rng();
  // Bell-curve wide spectrum: 60s ("raw/flop") up to early 80s ("generational prodigy"), extremes are rare!
  if (r < 0.12) {
    // 12% Raw / Unpolished (66..69) — occasionally hides high potential!
    const ovr = 66 + Math.floor(rng() * 4);
    const hiddenGem = rng() < 0.25;
    const potentialCap = hiddenGem ? 83 + Math.floor(rng() * 4) : 77 + Math.floor(rng() * 5);
    return {
      tier: 'raw',
      tierLabel: hiddenGem ? '미완성 원석 (숨은 포텐)' : '미완성 아카데미생',
      ovr,
      potentialCap,
    };
  }
  if (r < 0.44) {
    // 32% Academy Rotation (70..73)
    const ovr = 70 + Math.floor(rng() * 4);
    const potentialCap = 81 + Math.floor(rng() * 6);
    return {
      tier: 'rotation',
      tierLabel: '로테이션 유망주',
      ovr,
      potentialCap,
    };
  }
  if (r < 0.82) {
    // 38% 1st-Team Prospect (74..77)
    const ovr = 74 + Math.floor(rng() * 4);
    const potentialCap = 85 + Math.floor(rng() * 5);
    return {
      tier: 'prospect',
      tierLabel: '1군 즉시 육성급',
      ovr,
      potentialCap,
    };
  }
  if (r < 0.95) {
    // 13% Elite Wonderkid (78..79)
    const ovr = 78 + Math.floor(rng() * 2);
    const potentialCap = 88 + Math.floor(rng() * 4);
    return {
      tier: 'elite',
      tierLabel: '특급 아카데미 유망주',
      ovr,
      potentialCap,
    };
  }
  // 5% Generational Prodigy (80..82) — Lamine Yamal / Max Dowman caliber!
  const ovr = 80 + Math.floor(rng() * 3);
  const potentialCap = 90 + Math.floor(rng() * 4);
  return {
    tier: 'generational',
    tierLabel: '🌟 세대급 아카데미 초신성',
    ovr,
    potentialCap,
  };
}

/**
 * Generates 3 Youth Academy call-up candidates (age 17..18, wide OVR 66..82 spectrum).
 * Slot 1 addresses team vacancy/weakest position (guarantees GK if squad has 0 GKs),
 * Slot 2 matches the user's Manager Trait style, Slot 3 is a fresh wildcard.
 */
export function generateYouthAcademyCandidates(params: {
  leagueId: LeagueId;
  userClubName: string;
  squad: readonly (Player | null)[];
  managerTraitId: ManagerTraitId | null;
  seasonNumber: 2 | 3;
  rng?: () => number;
}): YouthAcademyCandidate[] {
  const rng = params.rng ?? Math.random;
  const valid = params.squad.filter((p): p is Player => p !== null);
  const posCounts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of valid) posCounts[p.position] += 1;

  // Determine most needed position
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

  const locale = YOUTH_NAMES_BY_LEAGUE[params.leagueId] ?? YOUTH_NAMES_BY_LEAGUE.epl;
  const shuffledNames = [...locale.names].sort(() => rng() - 0.5);
  const trait = params.managerTraitId ? MANAGER_TRAITS[params.managerTraitId] : null;
  const preferredStyles = trait?.synergyPlaystyles ?? [];

  const slots: Array<{ pos: Position; forceManagerStyle: boolean; fillsNeed: boolean }> = [
    { pos: needPos, forceManagerStyle: false, fillsNeed: true },
    {
      pos: (['DF', 'MF', 'FW'] as Position[])[Math.floor(rng() * 3)],
      forceManagerStyle: preferredStyles.length > 0,
      fillsNeed: false,
    },
    {
      pos: (['GK', 'DF', 'MF', 'FW'] as Position[])[Math.floor(rng() * 4)],
      forceManagerStyle: false,
      fillsNeed: false,
    },
  ];

  return slots.map((slot, idx) => {
    const rolled = rollYouthTier(rng);
    const pos = slot.pos;
    const subChoices = POS_SUBPOS_MAP[pos];
    const mainSub = subChoices[Math.floor(rng() * subChoices.length)];
    const secondary = subChoices.filter((s) => s !== mainSub).slice(0, 1);

    let playstyles: PlaystyleId[] = [];
    const posStyles = POS_PLAYSTYLES[pos];
    if (slot.forceManagerStyle && preferredStyles.length > 0) {
      const matching = posStyles.filter((ps) => preferredStyles.includes(ps));
      if (matching.length > 0) {
        playstyles = [matching[Math.floor(rng() * matching.length)]];
      }
    }
    if (playstyles.length === 0) {
      playstyles = [posStyles[Math.floor(rng() * posStyles.length)]];
    }

    const ovr = rolled.ovr;
    const age = rng() < 0.5 ? 17 : 18;
    const basePlayer: Player = {
      id: `youth-s${params.seasonNumber}-${idx}-${Math.floor(rng() * 1e6)}`,
      name: shuffledNames[idx] ?? `아카데미 원석 ${idx + 1}`,
      position: pos,
      mainPositions: [mainSub],
      secondaryPositions: secondary,
      ovr,
      age,
      potentialCap: rolled.potentialCap,
      isYouthAcademy: true,
      nationality: locale.nationality,
      nationalityCode: locale.code,
      leagueId: params.leagueId,
      club: params.userClubName,
      att: pos === 'FW' ? ovr + 1 : pos === 'MF' ? ovr - 2 : pos === 'DF' ? Math.max(45, ovr - 14) : 32,
      mid: pos === 'MF' ? ovr + 1 : pos === 'GK' ? 54 : ovr - 4,
      def: pos === 'DF' || pos === 'GK' ? ovr + 1 : pos === 'MF' ? ovr - 4 : Math.max(40, ovr - 22),
      stamina: clamp(74 + Math.floor(rng() * 13), 72, 88),
      playstyles,
      scoutNote: `${params.userClubName} 유스 아카데미 ${age}세 성골 원석 (잠재력 최대 ${rolled.potentialCap})`,
      isLegend: false,
      isGenerated: true,
    };
    const hydrated: Player = {
      ...basePlayer,
      attrs: getPlayerAttributes(basePlayer),
    };

    const fitsManager = evaluateManagerPlayerSynergy(
      hydrated,
      params.managerTraitId,
    ).isMatch;

    const scoutHeadline =
      rolled.tier === 'generational'
        ? `10년에 한 번 나올 ${age}세 천재 원석! 즉시 1군 투입 가능`
        : rolled.tier === 'elite'
          ? `유스 팀을 평정한 ${age}세 특급 재능 · 집중 육성 시 대폭 성장 기대`
          : rolled.tier === 'prospect'
            ? `균형 잡힌 ${age}세 아카데미 에이스 · 로테이션과 훈련장 육성 추천`
            : rolled.tier === 'rotation'
              ? `기초가 탄탄한 ${age}세 성골 유스 · 백업 자원으로 성장 가능`
              : `아직 거친 ${age}세 미완성 원석 · 인내심이 필요한 장기 프로젝트`;

    return {
      player: hydrated,
      tier: rolled.tier,
      tierLabel: rolled.tierLabel,
      scoutHeadline,
      fitsManager,
      fillsTeamNeed: slot.fillsNeed || pos === needPos,
    };
  });
}

/**
 * Generates a free low-OVR (73..75) emergency club backup / FA fill player
 * to guarantee zero softlocks when squad < 16 or GK === 0 at the end of Offseason Step 4.
 */
export function generateEmergencyBackupPlayer(params: {
  leagueId: LeagueId;
  userClubName: string;
  squad: readonly (Player | null)[];
  index: number;
  rng?: () => number;
}): Player {
  const rng = params.rng ?? Math.random;
  const valid = params.squad.filter((p): p is Player => p !== null);
  const hasGk = valid.some((p) => p.position === 'GK');
  const pos: Position = !hasGk
    ? 'GK'
    : valid.filter((p) => p.position === 'DF').length < 5
      ? 'DF'
      : valid.filter((p) => p.position === 'MF').length < 4
        ? 'MF'
        : 'FW';

  const ovr = 73 + Math.floor(rng() * 3); // 73..75 (clear downgrade risk!)
  const locale = YOUTH_NAMES_BY_LEAGUE[params.leagueId] ?? YOUTH_NAMES_BY_LEAGUE.epl;
  const sub = POS_SUBPOS_MAP[pos][0];
  const style = POS_PLAYSTYLES[pos][0];

  const base: Player = {
    id: `fa-emergency-${Date.now()}-${params.index}-${Math.floor(rng() * 1e5)}`,
    name: `${pos === 'GK' ? '긴급 수문장' : 'FA 백업'} ${locale.names[params.index % locale.names.length]}`,
    position: pos,
    mainPositions: [sub],
    secondaryPositions: [],
    ovr,
    age: 26 + Math.floor(rng() * 5),
    potentialCap: ovr,
    nationality: locale.nationality,
    nationalityCode: locale.code,
    leagueId: params.leagueId,
    club: params.userClubName,
    att: pos === 'FW' ? ovr : pos === 'MF' ? ovr - 3 : 48,
    mid: pos === 'MF' ? ovr : pos === 'GK' ? 52 : ovr - 5,
    def: pos === 'DF' || pos === 'GK' ? ovr : pos === 'MF' ? ovr - 4 : 44,
    stamina: 76,
    playstyles: [style],
    scoutNote: '여름 이적시장 긴급 충원 FA 백업 자원',
    isLegend: false,
    isGenerated: true,
  };
  return { ...base, attrs: getPlayerAttributes(base) };
}

/**
 * Accumulates strictly our user-club stint stats (`projectStatsMapForClub(..., USER_CLUB_ID)`)
 * into the 3-season Dynasty Career Stats map for computing the 3-Season Dynasty Best XI.
 */
export function accumulateDynastyUserClubStats(params: {
  existing: Record<string, DynastyCareerPlayerStats>;
  combinedSeasonStats: Record<string, PlayerSeasonStats>;
  currentSquad: readonly (Player | null)[];
}): Record<string, DynastyCareerPlayerStats> {
  const userClubOnly = projectStatsMapForClub(params.combinedSeasonStats, USER_CLUB_ID);
  const squadById = new Map<string, Player>();
  for (const p of params.currentSquad) {
    if (p) squadById.set(p.id, p);
  }

  const next: Record<string, DynastyCareerPlayerStats> = { ...params.existing };

  for (const st of Object.values(userClubOnly)) {
    if (st.appearances <= 0) continue;
    const prev = next[st.playerId];
    const livePlayer = squadById.get(st.playerId);
    const appearances = (prev?.appearances ?? 0) + st.appearances;
    const ratingSum = (prev?.ratingSum ?? 0) + st.ratingSum;

    next[st.playerId] = {
      playerId: st.playerId,
      playerName: st.playerName,
      position: st.position,
      mainPositions: livePlayer?.mainPositions ?? st.mainPositions,
      latestOvr: livePlayer?.ovr ?? Math.max(prev?.latestOvr ?? 0, st.ovr),
      isLegend: st.isLegend,
      ...(st.classicEra ? { classicEra: st.classicEra } : {}),
      ...(livePlayer?.isYouthAcademy || prev?.isYouthAcademy ? { isYouthAcademy: true } : {}),
      seasonsPlayed: (prev?.seasonsPlayed ?? 0) + 1,
      appearances,
      starts: (prev?.starts ?? 0) + st.starts,
      goals: (prev?.goals ?? 0) + st.goals,
      assists: (prev?.assists ?? 0) + st.assists,
      cleanSheets: (prev?.cleanSheets ?? 0) + st.cleanSheets,
      momCount: (prev?.momCount ?? 0) + st.momCount,
      ratingSum,
      avgRating: appearances > 0 ? Math.round((ratingSum / appearances) * 100) / 100 : 0,
      ...(livePlayer?.awakening
        ? { awakenedOvrGain: livePlayer.awakening.ovrGain }
        : prev?.awakenedOvrGain
          ? { awakenedOvrGain: prev.awakenedOvrGain }
          : {}),
    };
  }

  return next;
}

/**
 * Selects the 3-Season Dynasty Best XI (4-3-3 layout) purely from accumulated user-club stint records.
 */
export function buildDynastyBestXi(
  cumulativeStats: Record<string, DynastyCareerPlayerStats>,
): DynastyBestXiSlot[] {
  const slots = FORMATIONS['4-3-3'].slots;
  const pool = Object.values(cumulativeStats).filter((s) => s.appearances >= 5);
  if (pool.length === 0) return [];

  const scorePlayer = (s: DynastyCareerPlayerStats) =>
    s.avgRating * 14 +
    s.appearances * 0.45 +
    s.goals * 0.9 +
    s.assists * 0.75 +
    s.cleanSheets * 0.65 +
    s.momCount * 2.2 +
    s.seasonsPlayed * 5;

  const used = new Set<string>();
  const result: DynastyBestXiSlot[] = [];

  for (const slot of slots) {
    const exactMatch = pool
      .filter((p) => !used.has(p.playerId) && p.mainPositions.includes(slot.subPosition))
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));
    const posMatch = pool
      .filter((p) => !used.has(p.playerId) && p.position === slot.position)
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));
    const anyMatch = pool
      .filter((p) => !used.has(p.playerId))
      .sort((a, b) => scorePlayer(b) - scorePlayer(a));

    const pick = exactMatch[0] ?? posMatch[0] ?? anyMatch[0];
    if (!pick) continue;
    used.add(pick.playerId);
    result.push({
      slotIndex: slot.index,
      slotLabel: slot.subPosition,
      stats: pick,
    });
  }

  return result;
}

export function getDynastyGrade(totalScore: number): DynastyGrade {
  if (totalScore >= 28000) return 'S++';
  if (totalScore >= 24000) return 'S+';
  if (totalScore >= 20000) return 'S';
  if (totalScore >= 16500) return 'A+';
  if (totalScore >= 13000) return 'A';
  if (totalScore >= 10000) return 'B+';
  if (totalScore >= 7500) return 'B';
  return 'C';
}

/**
 * Computes the official 3-Season Dynasty Total Score & continuity breakdown.
 */
export function computeDynastyScore(params: {
  snapshots: readonly DynastySeasonSnapshot[];
  awakenedCount: number;
  youthAwakenedCount: number;
}): DynastyScoreBreakdown {
  const s1 = params.snapshots[0]?.seasonScore?.totalScore ?? 0;
  const s2 = params.snapshots[1]?.seasonScore?.totalScore ?? 0;
  const s3 = params.snapshots[2]?.seasonScore?.totalScore ?? 0;
  const seasonsTotal = Math.round(s1 + s2 + s3);

  const bonusDetails: string[] = [];

  // Consecutive League Titles
  const lFlags = params.snapshots.map((s) => s.isLeagueChampion);
  const maxLeagueStreak = computeMaxStreak(lFlags);
  let leagueStreakBonus = 0;
  if (maxLeagueStreak >= 3) {
    leagueStreakBonus = 2000;
    bonusDetails.push('리그 3연패 쓰리핏 +2,000');
  } else if (maxLeagueStreak === 2) {
    leagueStreakBonus = 800;
    bonusDetails.push('리그 2연패 +800');
  }

  // Consecutive UCL Titles
  const uFlags = params.snapshots.map((s) => s.uclWon);
  const maxUclStreak = computeMaxStreak(uFlags);
  let uclStreakBonus = 0;
  if (maxUclStreak >= 3) {
    uclStreakBonus = 2800;
    bonusDetails.push('UCL 3연패 쓰리핏 +2,800');
  } else if (maxUclStreak === 2) {
    uclStreakBonus = 1200;
    bonusDetails.push('UCL 2연패 +1,200');
  }

  // Consecutive Trebles
  const tFlags = params.snapshots.map((s) => s.isTreble);
  const maxTrebleStreak = computeMaxStreak(tFlags);
  let trebleStreakBonus = 0;
  if (maxTrebleStreak >= 3) {
    trebleStreakBonus = 2500;
    bonusDetails.push('전무후무 3연속 트레블 +2,500');
  } else if (maxTrebleStreak === 2) {
    trebleStreakBonus = 1200;
    bonusDetails.push('2연속 트레블 +1,200');
  }

  // Cumulative Trophy Count (+180 per trophy, max 9)
  const totalTrophies = params.snapshots.reduce(
    (sum, s) =>
      sum + (s.isLeagueChampion ? 1 : 0) + (s.cupWon ? 1 : 0) + (s.uclWon ? 1 : 0),
    0,
  );
  const trophiesBonus = Math.min(1620, totalTrophies * 180);
  if (trophiesBonus > 0) {
    bonusDetails.push(`3시즌 누적 트로피 ${totalTrophies}관왕 +${trophiesBonus.toLocaleString()}`);
  }

  // Development & Awakening Bonus (cap +1,200)
  const developmentBonus = Math.min(
    1200,
    Math.max(0, params.awakenedCount) * 220 + Math.max(0, params.youthAwakenedCount) * 180,
  );
  if (developmentBonus > 0) {
    bonusDetails.push(
      `포텐 각성 ${params.awakenedCount}명${params.youthAwakenedCount > 0 ? ` (유스 ${params.youthAwakenedCount}명)` : ''} +${developmentBonus.toLocaleString()}`,
    );
  }

  const totalScore =
    seasonsTotal +
    leagueStreakBonus +
    uclStreakBonus +
    trebleStreakBonus +
    trophiesBonus +
    developmentBonus;

  return {
    season1Score: Math.round(s1),
    season2Score: Math.round(s2),
    season3Score: Math.round(s3),
    seasonsTotal,
    leagueStreakBonus,
    uclStreakBonus,
    trebleStreakBonus,
    trophiesBonus,
    developmentBonus,
    bonusDetails,
    totalScore,
    grade: getDynastyGrade(totalScore),
  };
}

function computeMaxStreak(flags: boolean[]): number {
  let max = 0;
  let cur = 0;
  for (const f of flags) {
    if (f) {
      cur += 1;
      if (cur > max) max = cur;
    } else {
      cur = 0;
    }
  }
  return max;
}
