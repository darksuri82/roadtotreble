import { getStoryScenarioMeta } from '../data/story/storyRegistry';
import type { SeasonState } from '../types/game';
import type {
  Club,
  LeagueId,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { GoalkeeperAttributes, Player, PlayerAttributes } from '../types/player';
import type {
  StoryChecklistEvalItem,
  StoryChecklistSummary,
  StoryClubSeed,
  StoryCodexRecord,
  StoryCodexStorage,
  StoryModeRuntimeState,
  StoryPlayerSeed,
  StoryScenarioDataBundle,
  StoryTransferPoolClub,
  StoryUclR16Prepared,
} from '../types/storyMode';
import { getPlayerAttributes } from './attributeEngine';
import { mergeSeenEventIds } from './conditionEngine';
import { didUserWinCup } from './cupEngine';
import { USER_CLUB_ID } from './matchEngine';
import { getUserRank } from './standingsEngine';
import { didUserWinUcl } from './uclEngine';

export const STORY_CODEX_STORAGE_KEY = 'rtt_story_mode_codex_v1';

/**
 * v12.72.0: 별 조건 재조정 (시나리오별 8~16시드 실측).
 * 스킵만으로 80~100% 따이던 ★2는 직접 지휘·육성 판단이 필요한 선으로 올리고,
 * 측정상 0%였던 아스널 ★2·★3은 '운이 따르면 가능한' 선으로 내렸다. 체크리스트 id는 도감 호환을 위해 유지한다.
 */
export const STORY_STAR_RULES = {
  leicesterTrioAwakenMin: 2,
  vardyLeagueGoals: 20,
  deskLeagueGa: 100,
  parkTotalGa: 20,
  arsenalNearInvincibleMaxLosses: 3,
  leverkusenTrioAwakenMin: 2,
  wirtzLeagueGa: 18,
  interTrioLeagueGa: 90,
  militoLeagueGoals: 28,
} as const;
export const STORY_ACTIVE_SAVE_KEY = 'rtt_story_mode_active_save_v1';
/** v12.77 a few bytes about the story save (which scenario, finished or not) for the hub banner */
export const STORY_ACTIVE_META_KEY = 'rtt_story_mode_active_meta_v1';

export interface StoryActiveSaveMeta {
  scenarioId: string;
  title: string;
  seasonLabel: string;
  finished: boolean;
}

let storyActiveMetaCache: string | null = null;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORY_ACTIVE_META_KEY || e.key === null) storyActiveMetaCache = null;
  });
}

/** Writes the meta only when it changed (the save itself is written far more often). */
export function writeStoryActiveSaveMeta(meta: StoryActiveSaveMeta): void {
  const raw = JSON.stringify(meta);
  if (raw === storyActiveMetaCache) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORY_ACTIVE_META_KEY, raw);
    storyActiveMetaCache = raw;
  } catch {
    // a full quota only loses the banner label
  }
}

export function readStoryActiveSaveMeta(): StoryActiveSaveMeta | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORY_ACTIVE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoryActiveSaveMeta> | null;
    if (!parsed || typeof parsed.scenarioId !== 'string') return null;
    return {
      scenarioId: parsed.scenarioId,
      title: typeof parsed.title === 'string' ? parsed.title : '',
      seasonLabel: typeof parsed.seasonLabel === 'string' ? parsed.seasonLabel : '',
      finished: parsed.finished === true,
    };
  } catch {
    return null;
  }
}

/**
 * Hydrates a compact JSON `StoryPlayerSeed` into a full immutable `Player`
 * compatible with all match, chemistry, attribute, transfer, and awakening engines.
 */
export function buildStoryPlayerFromSeed(
  seed: StoryPlayerSeed,
  clubName: string,
  leagueId: LeagueId | 'other',
): Player {
  const effectiveLeagueId: LeagueId = leagueId === 'other' ? 'epl' : leagueId;

  let explicitAttrs: PlayerAttributes | undefined;
  if (seed.f) {
    const [sho, pas, cro, dri, aer, defAttr, phy, pac] = seed.f;
    const gkAttrs: GoalkeeperAttributes | undefined = seed.gk
      ? {
          div: seed.gk[0],
          han: seed.gk[1],
          ref: seed.gk[2],
          kic: seed.gk[3],
          pos: seed.gk[4],
        }
      : undefined;
    explicitAttrs = {
      sho,
      pas,
      cro,
      dri,
      aer,
      def: defAttr,
      // v12.53.0: 8th value = speed (PAC); a 7-value seed is split by `getPlayerAttributes`
      ...(typeof pac === 'number' ? { pac } : {}),
      phy,
      ...(gkAttrs ? { gk: gkAttrs } : {}),
    };
  }

  const baseStub: Player = {
    id: seed.id,
    name: seed.name,
    position: seed.pos,
    mainPositions: [...seed.main],
    secondaryPositions: seed.sec ? [...seed.sec] : [],
    ovr: seed.ovr,
    nationality: seed.nat,
    nationalityCode: seed.code,
    leagueId: effectiveLeagueId,
    club: clubName,
    att: seed.ovr,
    mid: seed.ovr,
    def: seed.ovr,
    stamina: seed.sta,
    playstyles: [...seed.styles],
    scoutNote: seed.note ?? `${clubName} 소속`,
    isLegend: false,
    ...(explicitAttrs ? { attrs: explicitAttrs } : {}),
  };

  const attrs = explicitAttrs ?? getPlayerAttributes(baseStub);
  let att: number;
  let mid: number;
  let def: number;
  if (seed.pos === 'GK' && attrs.gk) {
    att = Math.round(attrs.gk.kic * 0.65);
    mid = Math.round(attrs.gk.kic * 0.78);
    def = seed.ovr;
  } else if (seed.pos === 'FW') {
    att = Math.min(
      99,
      Math.round(seed.ovr * 0.65 + (attrs.sho * 0.55 + attrs.dri * 0.45) * 0.35),
    );
    mid = Math.round(attrs.pas * 0.5 + attrs.dri * 0.3 + attrs.cro * 0.2);
    def = Math.round(attrs.def * 0.75 + attrs.phy * 0.25);
  } else if (seed.pos === 'MF') {
    att = Math.round(attrs.sho * 0.45 + attrs.dri * 0.35 + attrs.pas * 0.2);
    mid = Math.min(
      99,
      Math.round(seed.ovr * 0.65 + (attrs.pas * 0.55 + attrs.dri * 0.45) * 0.35),
    );
    def = Math.round(attrs.def * 0.72 + attrs.phy * 0.28);
  } else {
    att = Math.round(attrs.sho * 0.35 + attrs.cro * 0.4 + attrs.dri * 0.25);
    mid = Math.round(attrs.pas * 0.55 + attrs.cro * 0.25 + attrs.phy * 0.2);
    def = Math.min(
      99,
      Math.round(
        seed.ovr * 0.65 +
          (attrs.def * 0.6 + attrs.aer * 0.2 + attrs.phy * 0.2) * 0.35,
      ),
    );
  }

  return {
    ...baseStub,
    att,
    mid,
    def,
    attrs,
  };
}

const VALID_STORY_TACTICS = new Set<string>([
  'possession',
  'gegenpressing',
  'counter',
  'wingplay',
  'balanced',
]);

export function sanitizeStoryTacticId(tactic: string | undefined): Club['defaultTactic'] {
  if (tactic && VALID_STORY_TACTICS.has(tactic)) {
    return tactic as Club['defaultTactic'];
  }
  return 'counter';
}

function buildClubFromSeed(seed: StoryClubSeed, roster: Player[]): Club {
  const topScorersList = [...roster]
    .filter((p) => p.position === 'FW' || p.position === 'MF')
    .sort((a, b) => b.att - a.att || b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => p.name);
  const topScorers: [string, string, string] = [
    topScorersList[0] ?? roster[0]?.name ?? seed.shortName,
    topScorersList[1] ?? roster[1]?.name ?? seed.shortName,
    topScorersList[2] ?? roster[2]?.name ?? seed.shortName,
  ];
  const safeDefaultTactic = sanitizeStoryTacticId(seed.defaultTactic);
  const safePreferredTactics = seed.manager.preferredTactics?.map((t) =>
    sanitizeStoryTacticId(t),
  );
  return {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    primaryColor: seed.primaryColor,
    secondaryColor: seed.secondaryColor,
    pattern: seed.pattern ?? 'solid',
    formation: seed.formation,
    defaultTactic: safeDefaultTactic,
    att: seed.att,
    mid: seed.mid,
    def: seed.def,
    topScorers,
    manager: {
      ...seed.manager,
      ...(safePreferredTactics ? { preferredTactics: safePreferredTactics } : {}),
    },
  };
}

export interface HydratedStoryScenario {
  meta: ReturnType<typeof getStoryScenarioMeta>;
  userClub: Club;
  userStarters: Player[];
  userBench: Player[];
  domesticClubs: Club[];
  domesticAiRosters: Record<string, Player[]>;
  transferPoolClubs: StoryTransferPoolClub[];
  uclR16Prepared: StoryUclR16Prepared | null;
  runtimeState: StoryModeRuntimeState;
}

/**
 * Hydrates a loaded dynamic `StoryScenarioDataBundle` into ready-to-play season objects,
 * 35-club 5-league direct scouting pool, and optional 16-team UCL R16 package.
 */
export function hydrateStoryScenarioBundle(
  bundle: StoryScenarioDataBundle,
): HydratedStoryScenario {
  const meta = getStoryScenarioMeta(bundle.scenarioId);

  const clubById = new Map<string, { club: Club; roster: Player[]; leagueId: LeagueId | 'other' }>();

  const domesticClubs: Club[] = [];
  const domesticAiRosters: Record<string, Player[]> = {};
  const transferPoolClubs: StoryTransferPoolClub[] = [];

  let userClub: Club | null = null;
  let userFullRoster: Player[] = [];

  for (const seed of bundle.domesticClubs) {
    const roster = seed.roster.map((p) =>
      buildStoryPlayerFromSeed(p, seed.name, seed.leagueId),
    );
    const club = buildClubFromSeed(seed, roster);
    clubById.set(seed.id, { club, roster, leagueId: seed.leagueId });

    if (seed.id === bundle.userClubId) {
      userClub = { ...club, id: USER_CLUB_ID, isUser: true };
      userFullRoster = roster;
      domesticClubs.push(userClub);
    } else {
      domesticClubs.push(club);
      domesticAiRosters[club.id] = roster;
      if (seed.leagueId !== 'other') {
        transferPoolClubs.push({
          club,
          leagueId: seed.leagueId,
          roster,
        });
      }
    }
  }

  if (!userClub) {
    throw new Error(`Story scenario user club not found: ${bundle.userClubId}`);
  }

  const userRosterMap = new Map(userFullRoster.map((p) => [p.id, p]));
  const userStarters: Player[] = bundle.userStarterIds
    .map((id) => userRosterMap.get(id))
    .filter((p): p is Player => Boolean(p));
  const userBench: Player[] = bundle.userBenchIds
    .map((id) => userRosterMap.get(id))
    .filter((p): p is Player => Boolean(p));

  // Hydrate foreign Top-4 clubs from the other 4 major European leagues
  for (const seed of bundle.foreignTop4Clubs) {
    const roster = seed.roster.map((p) =>
      buildStoryPlayerFromSeed(p, seed.name, seed.leagueId),
    );
    const club = buildClubFromSeed(seed, roster);
    clubById.set(seed.id, { club, roster, leagueId: seed.leagueId });
    if (seed.leagueId !== 'other') {
      transferPoolClubs.push({
        club,
        leagueId: seed.leagueId,
        roster,
      });
    }
  }

  // Hydrate non-Top-5 UCL R16 extra clubs (e.g. Celtic, Porto, Fenerbahce, Olympiacos)
  for (const seed of bundle.uclR16ExtraClubs ?? []) {
    const roster = seed.roster.map((p) =>
      buildStoryPlayerFromSeed(p, seed.name, seed.leagueId),
    );
    const club = buildClubFromSeed(seed, roster);
    clubById.set(seed.id, { club, roster, leagueId: seed.leagueId });
  }

  // Prepare 16-team direct UCL R16 package if scenario includes UCL
  let uclR16Prepared: StoryUclR16Prepared | null = null;
  if (meta.hasUcl && bundle.uclR16) {
    const uclClubs: Club[] = [];
    const uclAiRosters: Record<string, Player[]> = {};
    const seenIds = new Set<string>();

    const remappedPairings: [string, string][] = bundle.uclR16.pairings.map(
      ([a, b]) => [
        a === bundle.userClubId ? USER_CLUB_ID : a,
        b === bundle.userClubId ? USER_CLUB_ID : b,
      ],
    );

    const remappedOrigins: Record<string, string> = {};
    for (const [cid, label] of Object.entries(bundle.uclR16.originLabels)) {
      remappedOrigins[cid === bundle.userClubId ? USER_CLUB_ID : cid] = label;
    }

    for (const [rawA, rawB] of bundle.uclR16.pairings) {
      for (const rawId of [rawA, rawB]) {
        const mappedId = rawId === bundle.userClubId ? USER_CLUB_ID : rawId;
        if (seenIds.has(mappedId)) continue;
        seenIds.add(mappedId);
        if (mappedId === USER_CLUB_ID) {
          uclClubs.push(userClub);
        } else {
          const found = clubById.get(rawId);
          if (found) {
            uclClubs.push(found.club);
            uclAiRosters[found.club.id] = found.roster;
          }
        }
      }
    }

    uclR16Prepared = {
      seasonLabel: bundle.uclR16.seasonLabel,
      clubs: uclClubs,
      aiRosters: uclAiRosters,
      pairings: remappedPairings,
      originLabels: remappedOrigins,
    };
  }

  const runtimeState: StoryModeRuntimeState = {
    scenarioId: meta.id,
    seasonLabel: meta.seasonLabel,
    title: meta.title,
    hasUcl: meta.hasUcl,
    uclLabel: meta.uclLabel,
    transferRule: meta.transferRule,
    transferRuleLabel: meta.transferRuleLabel,
    transferRuleReason: meta.transferRuleReason,
    winterMaxSignings: meta.winterMaxSignings,
    allowUclTransferWindow: false,
    signingsThisWindow: 0,
    initialCashBudgetM: meta.cashBudgetM,
    transferPoolClubs,
    uclR16Prepared,
    bigMatchClubIds: [...bundle.bigMatchClubIds],
    missionKeyPlayerIds: [...bundle.missionKeyPlayerIds],
    awakeningFocusPlayerIds: [...bundle.awakeningFocusPlayerIds],
    missionTargets: { ...bundle.missionTargets },
    codexRecorded: false,
  };

  return {
    meta,
    userClub,
    userStarters,
    userBench,
    domesticClubs,
    domesticAiRosters,
    transferPoolClubs,
    uclR16Prepared,
    runtimeState,
  };
}

// =============================================================================
// 3-Star Checklist Live & Final Evaluator (All 5 Scenarios)
// =============================================================================

function getCombinedGoalContributions(
  playerId: string,
  leagueStats: Record<string, PlayerSeasonStats>,
  cupStats: Record<string, PlayerSeasonStats>,
  uclStats: Record<string, PlayerSeasonStats>,
): { goals: number; assists: number; total: number } {
  const ls = leagueStats[playerId];
  const cs = cupStats[playerId];
  const us = uclStats[playerId];
  const goals = (ls?.goals ?? 0) + (cs?.goals ?? 0) + (us?.goals ?? 0);
  const assists = (ls?.assists ?? 0) + (cs?.assists ?? 0) + (us?.assists ?? 0);
  return { goals, assists, total: goals + assists };
}

function getMinLeagueGoalsAgainst(standings: StandingRow[]): number {
  if (standings.length === 0) return 999;
  return Math.min(...standings.map((r) => r.goalsAgainst));
}

export function evaluateStoryChecklist(params: {
  storyMode: StoryModeRuntimeState;
  season: SeasonState;
  starters: (Player | null)[];
  bench: (Player | null)[];
}): StoryChecklistSummary {
  const { storyMode, season, starters, bench } = params;
  const meta = getStoryScenarioMeta(storyMode.scenarioId);
  const leagueFinished = season.currentRound >= season.totalRounds;
  const userRank = getUserRank(season.standings, USER_CLUB_ID);
  const userRow = season.standings.find((r) => r.teamId === USER_CLUB_ID);
  // v12.72.0: 개막 전(0라운드)에는 이름순 정렬 순위("현재 3위 · 0점")를 보여주지 않는다.
  const notStarted = season.currentRound <= 0;
  const rankLabel = notStarted ? '개막 전' : `${userRank}위`;
  const standingNow = notStarted
    ? '개막 전'
    : `${leagueFinished ? '최종 ' : ''}${userRank}위 · ${userRow?.points ?? 0}점`;
  const wonLeague = leagueFinished && userRank === 1;
  const wonCup = didUserWinCup(season.cup, USER_CLUB_ID);
  const cupFinished = Boolean(season.cup?.completed);
  const cupUserEliminated =
    Boolean(season.cup?.userEliminatedAt) || (cupFinished && !wonCup);
  const wonUcl = didUserWinUcl(season.ucl, USER_CLUB_ID);
  const uclFinished = Boolean(season.ucl?.completed);
  const uclUserEliminated =
    Boolean(season.ucl?.userEliminatedAt) || (uclFinished && !wonUcl);
  const uclLabel = wonUcl
    ? '우승'
    : uclUserEliminated
      ? '탈락'
      : season.ucl
        ? '진행 중'
        : '시작 전';

  const awakenedMap = season.awakenedPlayers ?? {};
  const allUserPlayers = [...starters, ...bench].filter(
    (p): p is Player => p !== null,
  );
  const isPlayerAwakened = (id: string): boolean =>
    Boolean(
      awakenedMap[id] ||
        allUserPlayers.find((p) => p.id === id)?.awakening,
    );

  const remainingLeagueMatches = Math.max(
    0,
    season.totalRounds - season.currentRound,
  );
  const maxPossiblePoints = (userRow?.points ?? 0) + remainingLeagueMatches * 3;
  const leaderPoints = season.standings[0]?.points ?? 0;
  const cannotWinLeague =
    leagueFinished ? !wonLeague : maxPossiblePoints < leaderPoints;

  const items: StoryChecklistEvalItem[] = [];
  const defs = meta.checklist;

  if (storyMode.scenarioId === '1516_leicester') {
    // 1) EPL Title
    items.push({
      ...defs[0],
      status: wonLeague
        ? 'achieved'
        : cannotWinLeague
          ? 'failed'
          : 'in_progress',
      progressText: wonLeague
        ? `우승 확정 (${userRow?.points ?? 0}점)`
        : `${standingNow} (${season.currentRound}/${season.totalRounds}R)`,
    });

    // 2) Vardy/Mahrez/Kante >=2 awakenings AND Vardy league 20+ goals
    const trioIds = storyMode.missionTargets.leicesterTrioIds ?? [];
    const vardyId = storyMode.missionTargets.vardyId ?? '';
    const awakenedCount = trioIds.filter(isPlayerAwakened).length;
    const vardyGoals = season.allPlayerStats[vardyId]?.goals ?? 0;
    const star2Ok =
      awakenedCount >= STORY_STAR_RULES.leicesterTrioAwakenMin &&
      vardyGoals >= STORY_STAR_RULES.vardyLeagueGoals;
    items.push({
      ...defs[1],
      status: star2Ok
        ? 'achieved'
        : leagueFinished
          ? 'failed'
          : 'in_progress',
      progressText: `3인방 각성 ${awakenedCount}/${STORY_STAR_RULES.leicesterTrioAwakenMin} · 바디 리그 ${vardyGoals}/${STORY_STAR_RULES.vardyLeagueGoals}골`,
    });

    // 3) FA Cup Double OR League 85+ points
    const pts = userRow?.points ?? 0;
    const star3Ok = (wonLeague && wonCup) || pts >= 85;
    const canReach85 = maxPossiblePoints >= 85;
    const canDouble = !cannotWinLeague && !cupUserEliminated;
    items.push({
      ...defs[2],
      status: star3Ok
        ? 'achieved'
        : !canReach85 && !canDouble
          ? 'failed'
          : 'in_progress',
      progressText:
        wonLeague && wonCup
          ? 'EPL·FA 컵 더블'
          : pts >= 85
            ? `리그 승점 ${pts}점`
            : `승점 ${pts}/85 · FA 컵 ${wonCup ? '우승' : cupUserEliminated ? '탈락' : '진행 중'}`,
    });
  } else if (storyMode.scenarioId === '0708_manutd') {
    // 1) League + UCL Double
    const star1Ok = wonLeague && wonUcl;
    const star1Failed = cannotWinLeague || uclUserEliminated;
    items.push({
      ...defs[0],
      status: star1Ok
        ? 'achieved'
        : star1Failed
          ? 'failed'
          : 'in_progress',
      progressText: `EPL ${wonLeague ? '우승' : rankLabel} · UCL ${uclLabel}`,
    });

    // 2) Park Ji-sung Awakening + All-competition 20+ G+A (v12.72.0: 15, once quick select stopped benching him, was a given)
    const parkId = storyMode.missionTargets.parkId ?? '';
    const parkAwakened = isPlayerAwakened(parkId);
    const parkContrib = getCombinedGoalContributions(
      parkId,
      season.allPlayerStats,
      season.cupPlayerStats,
      season.uclPlayerStats,
    );
    const star2Ok = parkAwakened && parkContrib.total >= STORY_STAR_RULES.parkTotalGa;
    const seasonTotallyDone = leagueFinished && (!storyMode.hasUcl || uclFinished);
    items.push({
      ...defs[1],
      status: star2Ok
        ? 'achieved'
        : seasonTotallyDone
          ? 'failed'
          : 'in_progress',
      progressText: `박지성 각성 ${parkAwakened ? '완료' : '전'} · 공격포인트 ${parkContrib.total}/${STORY_STAR_RULES.parkTotalGa} (${parkContrib.goals}골 ${parkContrib.assists}도움)`,
    });

    // 3) Park Ji-sung selected to the season Best XI (globalAwards.worldBestXi, domestic + cup + UCL pool)
    const worldBestXi = season.globalAwards?.worldBestXi ?? null;
    const parkLeagueSt = season.allPlayerStats[parkId];
    const parkAvgRating = parkLeagueSt?.avgRating ?? 0;
    let star3Status: StoryChecklistEvalItem['status'] = 'in_progress';
    let star3Text =
      parkAvgRating > 0
        ? `박지성 평균 평점 ${parkAvgRating.toFixed(2)} · 공격포인트 ${parkContrib.total}`
        : '시즌 결산 때 발표';

    if (worldBestXi && worldBestXi.length > 0) {
      const inWorldBestXi = worldBestXi.some(
        (entry) => entry.stats.playerId === parkId,
      );
      if (inWorldBestXi) {
        star3Status = 'achieved';
        star3Text = `박지성 시즌 베스트 11 선정 (공격포인트 ${parkContrib.total})`;
      } else {
        star3Status = 'failed';
        star3Text = `시즌 베스트 11 탈락 (평균 평점 ${parkAvgRating.toFixed(2)} · 공격포인트 ${parkContrib.total})`;
      }
    }

    items.push({
      ...defs[2],
      status: star3Status,
      progressText: star3Text,
    });
  } else if (storyMode.scenarioId === '1819_tottenham') {
    // 1) EPL Title
    items.push({
      ...defs[0],
      status: wonLeague
        ? 'achieved'
        : cannotWinLeague
          ? 'failed'
          : 'in_progress',
      progressText: wonLeague
        ? `우승 확정 (${userRow?.points ?? 0}점)`
        : standingNow,
    });

    // 2) DESK combined league G+A >= 100 (v12.72.0: 60 was reached by season skip 8/8)
    const deskIds = storyMode.missionTargets.deskIds ?? [];
    const deskTotal = deskIds.reduce((sum, id) => {
      const s = season.allPlayerStats[id];
      return sum + (s?.goals ?? 0) + (s?.assists ?? 0);
    }, 0);
    items.push({
      ...defs[1],
      status:
        deskTotal >= STORY_STAR_RULES.deskLeagueGa
          ? 'achieved'
          : leagueFinished
            ? 'failed'
            : 'in_progress',
      progressText: `DESK 리그 공격포인트 ${deskTotal}/${STORY_STAR_RULES.deskLeagueGa}`,
    });

    // 3) 18-19 UCL + (EPL or FA Cup) Double/Treble
    const star3Ok = wonUcl && (wonLeague || wonCup);
    const cannotDouble = uclUserEliminated || (cannotWinLeague && cupUserEliminated);
    items.push({
      ...defs[2],
      status: star3Ok
        ? 'achieved'
        : cannotDouble
          ? 'failed'
          : 'in_progress',
      progressText: `UCL ${uclLabel} · 국내 ${wonLeague || wonCup ? '우승' : leagueFinished && (cupFinished || cupUserEliminated) ? '무관' : '도전 중'}`,
    });
  } else if (storyMode.scenarioId === '0304_arsenal') {
    const losses = userRow?.lost ?? 0;
    const unbeatenLeagueTitle = wonLeague && losses === 0;
    items.push({
      ...defs[0],
      status: wonLeague
        ? 'achieved'
        : cannotWinLeague
          ? 'failed'
          : 'in_progress',
      progressText: wonLeague
        ? `우승 확정 (${userRow?.points ?? 0}점)`
        : standingNow,
    });
    // 2) v12.72.0: 3패 이하 리그 우승 (무패에 가까운 시즌)
    const maxLosses = STORY_STAR_RULES.arsenalNearInvincibleMaxLosses;
    items.push({
      ...defs[1],
      status:
        wonLeague && losses <= maxLosses
          ? 'achieved'
          : losses > maxLosses || cannotWinLeague
            ? 'failed'
            : 'in_progress',
      progressText:
        losses === 0
          ? (userRow?.played ?? 0) === 0
            ? '아직 경기 전'
            : `무패 행진 중 (${userRow?.won ?? 0}승 ${userRow?.drawn ?? 0}무 0패)`
          : `리그 ${losses}패 / ${maxLosses}패 이하`,
    });
    // 3) v12.72.0: 38경기 무패 우승(역사 재현) 또는 리그·UCL 더블(역사 새로 쓰기)
    items.push({
      ...defs[2],
      status:
        unbeatenLeagueTitle || (wonLeague && wonUcl)
          ? 'achieved'
          : cannotWinLeague || (losses > 0 && uclUserEliminated)
            ? 'failed'
            : 'in_progress',
      progressText: unbeatenLeagueTitle
        ? '38경기 무패 우승'
        : `리그 ${losses}패 · UCL ${uclLabel}`,
    });
  } else if (storyMode.scenarioId === '2324_leverkusen') {
    // 1) Bundesliga Title
    items.push({
      ...defs[0],
      status: wonLeague
        ? 'achieved'
        : cannotWinLeague
          ? 'failed'
          : 'in_progress',
      progressText: wonLeague
        ? `분데스리가 우승 (${userRow?.points ?? 0}점)`
        : `${standingNow} (${season.currentRound}/${season.totalRounds}R)`,
    });

    // 2) Wirtz / Grimaldo / Boniface >= 2 Awakenings AND Wirtz league G+A >= 18
    const levTrioIds = storyMode.missionTargets.leverkusenTrioIds ?? [];
    const wirtzId = storyMode.missionTargets.wirtzId ?? '';
    const levAwakenedCount = levTrioIds.filter(isPlayerAwakened).length;
    const wirtzStat = season.allPlayerStats[wirtzId];
    const wirtzGa = (wirtzStat?.goals ?? 0) + (wirtzStat?.assists ?? 0);
    const star2Ok =
      levAwakenedCount >= STORY_STAR_RULES.leverkusenTrioAwakenMin &&
      wirtzGa >= STORY_STAR_RULES.wirtzLeagueGa;
    items.push({
      ...defs[1],
      status: star2Ok
        ? 'achieved'
        : leagueFinished
          ? 'failed'
          : 'in_progress',
      progressText: `3인방 각성 ${levAwakenedCount}/${STORY_STAR_RULES.leverkusenTrioAwakenMin} · 비르츠 리그 공격포인트 ${wirtzGa}/${STORY_STAR_RULES.wirtzLeagueGa}`,
    });

    // 3) Unbeaten Bundesliga Title OR Bundesliga + DFB-Pokal Double
    const losses = userRow?.lost ?? 0;
    const unbeatenLeague = wonLeague && losses === 0;
    const domesticDouble = wonLeague && wonCup;
    const star3Ok = unbeatenLeague || domesticDouble;
    const cannotUnbeaten = losses > 0 || cannotWinLeague;
    const cannotDouble = cannotWinLeague || cupUserEliminated;
    items.push({
      ...defs[2],
      status: star3Ok
        ? 'achieved'
        : cannotUnbeaten && cannotDouble
          ? 'failed'
          : 'in_progress',
      progressText: unbeatenLeague
        ? '34경기 무패 우승'
        : domesticDouble
          ? '분데스리가·DFB-포칼 더블'
          : `리그 ${losses}패 · 포칼 ${wonCup ? '우승' : cupUserEliminated ? '탈락' : '진행 중'}`,
    });
  } else if (storyMode.scenarioId === '0910_inter') {
    // 1) Serie A Title
    items.push({
      ...defs[0],
      status: wonLeague
        ? 'achieved'
        : cannotWinLeague
          ? 'failed'
          : 'in_progress',
      progressText: wonLeague
        ? `세리에 A 우승 (${userRow?.points ?? 0}점)`
        : `${standingNow} (${season.currentRound}/${season.totalRounds}R)`,
    });

    // 2) Milito / Sneijder / Eto'o combined league G+A >= 90 AND Milito 28+ league goals (v12.72.0: 45/18 was reached by skip 8/8)
    const interTrioIds = storyMode.missionTargets.interTrioIds ?? [];
    const militoId = storyMode.missionTargets.militoId ?? '';
    const trioGa = interTrioIds.reduce((sum, id) => {
      const s = season.allPlayerStats[id];
      return sum + (s?.goals ?? 0) + (s?.assists ?? 0);
    }, 0);
    const militoGoals = season.allPlayerStats[militoId]?.goals ?? 0;
    const star2Ok =
      trioGa >= STORY_STAR_RULES.interTrioLeagueGa &&
      militoGoals >= STORY_STAR_RULES.militoLeagueGoals;
    items.push({
      ...defs[1],
      status: star2Ok
        ? 'achieved'
        : leagueFinished
          ? 'failed'
          : 'in_progress',
      progressText: `트리오 리그 공격포인트 ${trioGa}/${STORY_STAR_RULES.interTrioLeagueGa} · 밀리토 ${militoGoals}/${STORY_STAR_RULES.militoLeagueGoals}골`,
    });

    // 3) Historic Italian Treble (Serie A + Coppa Italia + 09-10 UCL)
    const trebleOk = wonLeague && wonCup && wonUcl;
    const cannotTreble = cannotWinLeague || cupUserEliminated || uclUserEliminated;
    items.push({
      ...defs[2],
      status: trebleOk
        ? 'achieved'
        : cannotTreble
          ? 'failed'
          : 'in_progress',
      progressText: `리그 ${wonLeague ? '우승' : rankLabel} · 코파 ${wonCup ? '우승' : cupUserEliminated ? '탈락' : '진행 중'} · UCL ${uclLabel}`,
    });
  } else {
    // 1314_atletico
    const ga = userRow?.goalsAgainst ?? 0;
    const minGa = getMinLeagueGoalsAgainst(season.standings);
    const isBestDefense = ga <= 28 && ga <= minGa;
    items.push({
      ...defs[0],
      status: wonLeague
        ? 'achieved'
        : cannotWinLeague
          ? 'failed'
          : 'in_progress',
      progressText: wonLeague
        ? `라리가 우승 (${userRow?.points ?? 0}점)`
        : standingNow,
    });
    items.push({
      ...defs[1],
      status:
        leagueFinished && isBestDefense
          ? 'achieved'
          : ga > 28 || leagueFinished
            ? 'failed'
            : 'in_progress',
      progressText: `실점 ${ga}/28 (리그 최소 ${minGa}실점)`,
    });
    items.push({
      ...defs[2],
      status:
        wonLeague && wonUcl
          ? 'achieved'
          : cannotWinLeague || uclUserEliminated
            ? 'failed'
            : 'in_progress',
      progressText: `라리가 ${wonLeague ? '우승' : rankLabel} · UCL ${uclLabel}`,
    });
  }

  const starsEarned = items.filter((i) => i.status === 'achieved').length;
  return {
    scenarioId: storyMode.scenarioId,
    items,
    starsEarned,
    isAllClear: starsEarned === 3,
  };
}

// =============================================================================
// Story Mode Codex & Isolated Active Save Storage
// =============================================================================

export function createEmptyStoryCodex(): StoryCodexStorage {
  return { version: 1, records: {} };
}

export function loadStoryCodex(): StoryCodexStorage {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createEmptyStoryCodex();
    }
    const raw = window.localStorage.getItem(STORY_CODEX_STORAGE_KEY);
    if (!raw) return createEmptyStoryCodex();
    const parsed = JSON.parse(raw) as StoryCodexStorage;
    if (parsed && parsed.version === 1 && parsed.records) {
      return parsed;
    }
    return createEmptyStoryCodex();
  } catch {
    return createEmptyStoryCodex();
  }
}

export function saveStoryCodex(codex: StoryCodexStorage): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORY_CODEX_STORAGE_KEY, JSON.stringify(codex));
  } catch {
    // ignore quota errors
  }
}

/** Adds the events of the running scenario to the record every scenario shares. */
export function rememberStoryEventIds(eventIds: readonly string[]): void {
  const codex = loadStoryCodex();
  const known = new Set(codex.seenEventIds ?? []);
  if (eventIds.every((id) => known.has(id))) return;
  saveStoryCodex({ ...codex, seenEventIds: mergeSeenEventIds(codex.seenEventIds, eventIds) });
}

export function recordStoryCompletionInCodex(params: {
  codex: StoryCodexStorage;
  summary: StoryChecklistSummary;
  bestSummaryText: string;
}): { nextCodex: StoryCodexStorage; isNewBest: boolean } {
  const { codex, summary, bestSummaryText } = params;
  const prev = codex.records[summary.scenarioId];
  const prevBestStars = prev?.bestStars ?? 0;
  const achievedNow = summary.items
    .filter((i) => i.status === 'achieved')
    .map((i) => i.id);
  const mergedIds = Array.from(
    new Set([...(prev?.achievedChecklistIds ?? []), ...achievedNow]),
  );
  const isNewBest = summary.starsEarned > prevBestStars || !prev;

  const nextRecord: StoryCodexRecord = {
    scenarioId: summary.scenarioId,
    bestStars: Math.max(prevBestStars, summary.starsEarned),
    achievedChecklistIds: mergedIds,
    clearCount: (prev?.clearCount ?? 0) + (summary.starsEarned >= 1 ? 1 : 0),
    attempts: (prev?.attempts ?? 0) + 1,
    bestSummaryText:
      summary.starsEarned >= prevBestStars
        ? bestSummaryText
        : (prev?.bestSummaryText ?? bestSummaryText),
    lastPlayedAt: new Date().toISOString(),
  };

  const nextCodex: StoryCodexStorage = {
    ...codex,
    version: 1,
    records: {
      ...codex.records,
      [summary.scenarioId]: nextRecord,
    },
  };
  saveStoryCodex(nextCodex);
  return { nextCodex, isNewBest };
}

/**
 * v12.72.0: 도감 별은 "몇 개"가 아니라 "어느 별"을 모았는지로 그린다.
 * ★2만 달성한 기록이 ★1 자리에 불이 들어오던 문제를 막고, 시도마다 다른 별을 모은 경우도 합산한다.
 * 체크리스트 ID가 없는 예전 기록은 bestStars 개수만큼 앞에서부터 채운다.
 */
export function getStoryCollectedStarIndexes(
  rec: Pick<StoryCodexRecord, 'bestStars' | 'achievedChecklistIds'> | undefined,
  checklist: ReadonlyArray<{ id: string; starIndex: 1 | 2 | 3 }>,
): Set<1 | 2 | 3> {
  const collected = new Set<1 | 2 | 3>();
  if (!rec) return collected;
  const ids = new Set(rec.achievedChecklistIds ?? []);
  for (const item of checklist) {
    if (ids.has(item.id)) collected.add(item.starIndex);
  }
  if (collected.size === 0) {
    const legacy = Math.max(0, Math.min(3, Math.round(rec.bestStars ?? 0)));
    for (let i = 1; i <= legacy; i += 1) collected.add(i as 1 | 2 | 3);
  }
  return collected;
}

export function getTotalStoryStars(codex: StoryCodexStorage): number {
  return Object.values(codex.records).reduce((sum, rec) => {
    if (!rec) return sum;
    const checklist = getStoryScenarioMeta(rec.scenarioId)?.checklist ?? [];
    return sum + Math.max(rec.bestStars ?? 0, getStoryCollectedStarIndexes(rec, checklist).size);
  }, 0);
}

export function hasActiveStorySave(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(STORY_ACTIVE_SAVE_KEY);
    return Boolean(raw && raw.length > 20);
  } catch {
    return false;
  }
}

export function clearActiveStorySave(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STORY_ACTIVE_SAVE_KEY);
    window.localStorage.removeItem(STORY_ACTIVE_META_KEY);
    storyActiveMetaCache = null;
  } catch {
    // ignore
  }
}

/**
 * Selects up to 2 eligible Story Mode focus/mission protagonists to pre-populate the
 * Training Ground at Round 1 (mission-key + focus intersection first, then remaining focus/mission stars).
 * Users can still freely swap or remove them in the Training Ground at any time.
 */
export function buildInitialStoryFocusedPlayerIds(params: {
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  awakeningFocusPlayerIds: readonly string[];
  missionKeyPlayerIds?: readonly string[];
}): string[] {
  const squadById = new Map<string, Player>();
  for (const p of [...params.starters, ...params.bench]) {
    if (p) squadById.set(p.id, p);
  }
  const missionSet = new Set(params.missionKeyPlayerIds ?? []);
  const orderedIds: string[] = [];
  const pushUnique = (id: string) => {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  };

  for (const id of params.awakeningFocusPlayerIds) {
    if (missionSet.has(id)) pushUnique(id);
  }
  for (const id of params.awakeningFocusPlayerIds) {
    pushUnique(id);
  }
  for (const id of params.missionKeyPlayerIds ?? []) {
    pushUnique(id);
  }

  const result: string[] = [];
  for (const id of orderedIds) {
    if (result.length >= 2) break;
    const player = squadById.get(id);
    if (!player) continue;
    if (player.isLegend || player.awakening || player.awakeningSpent) continue;
    if (player.ovr > 89) continue;
    result.push(id);
  }
  return result;
}
