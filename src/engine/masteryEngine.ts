import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { MASTERY_BY_ID, MASTERY_DEFINITIONS, masteryForOutfit, masteryForReward } from '../data/masteryCodex';
import type { DynastySeasonSnapshot } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { LeagueId } from '../types/league';
import type { HallOfFameEntry, LegacyStorageState } from '../types/legacy';
import type {
  CabinetThemeId,
  MasteryDefinition,
  MasteryFacts,
  MasteryId,
  MasteryMowId,
  MasteryReward,
  MasteryStorageState,
  RelicId,
} from '../types/mastery';
import { filterAwakenedMapToSeason } from './awakeningEngine';
import { didUserWinCup } from './cupEngine';
import { getAchievementProgress } from './legacyEngine';
import { createEmptyMasteryFacts, mergeMasteryFacts, RELIC_IDS } from './masteryState';
import { USER_CLUB_ID } from './matchEngine';
import { getUserRank } from './standingsEngine';
import { didUserWinUcl } from './uclEngine';

/**
 * v14.0 mastery codex rules. Everything here reads records that already exist and answers "how far";
 * nothing returned from this module is ever read by a match, a transfer, a rating or a budget.
 */

const HISTORICAL_IDS: ReadonlySet<string> = new Set(HISTORICAL_BENCHMARK_TEAMS.map((t) => t.id));

/** Achievements that cannot be earned without that league's title. */
const LEAGUE_TITLE_ACHIEVEMENTS: Record<string, LeagueId> = {
  epl_iron_wall: 'epl',
  epl_invincibles: 'epl',
  epl_centurions: 'epl',
  laliga_100_king: 'laliga',
  seriea_102_dominator: 'seriea',
  seriea_catenaccio_unbeaten: 'seriea',
  bundesliga_neverkusen: 'bundesliga',
  bundesliga_91_limit: 'bundesliga',
  ligue1_unbeaten_myth: 'ligue1',
};
/** Title achievements open in any league: the record itself says which one. */
const ANY_LEAGUE_TITLE_ACHIEVEMENTS = [
  'dynasty_treble',
  'dynasty_perfect_invincible',
  'fairytale_leicester',
  'chemistry_one_team',
] as const;
const LEAGUE_BY_KOREAN_NAME: Record<string, LeagueId> = {
  프리미어리그: 'epl',
  라리가: 'laliga',
  '세리에 A': 'seriea',
  분데스리가: 'bundesliga',
  '리그 1': 'ligue1',
};
const UNBEATEN_ACHIEVEMENTS = [
  'epl_invincibles',
  'seriea_catenaccio_unbeaten',
  'bundesliga_neverkusen',
  'ligue1_unbeaten_myth',
  'dynasty_perfect_invincible',
] as const;

/** '30승 8무 0패' → true. A record that cannot be read proves nothing. */
function isUnbeatenRecord(record: string | undefined): boolean {
  const m = /(\d+)\s*승\s*(\d+)\s*무\s*(\d+)\s*패/.exec(record ?? '');
  return Boolean(m && Number(m[1]) + Number(m[2]) > 0 && Number(m[3]) === 0);
}

type SeasonProof = Pick<
  DynastySeasonSnapshot,
  'leagueId' | 'isLeagueChampion' | 'cupWon' | 'uclWon' | 'leagueRecord' | 'defaultTactic'
>;

function trophiesOf(s: Pick<SeasonProof, 'isLeagueChampion' | 'cupWon' | 'uclWon'>): number {
  return Number(s.isLeagueChampion) + Number(s.cupWon) + Number(s.uclWon);
}

/** One finished season, wherever it was written down. */
function addSeason(facts: MasteryFacts, s: SeasonProof, smallClub: boolean): void {
  if (s.isLeagueChampion && !facts.leagues.includes(s.leagueId)) facts.leagues.push(s.leagueId);
  if ((s.isLeagueChampion || s.uclWon) && s.defaultTactic && !facts.titleTactics.includes(s.defaultTactic)) {
    facts.titleTactics.push(s.defaultTactic);
  }
  if (s.isLeagueChampion && isUnbeatenRecord(s.leagueRecord)) facts.unbeatenTitle = true;
  if (smallClub) {
    if (s.isLeagueChampion) facts.smallClubTitle = true;
    facts.smallClubBestTrophies = Math.max(facts.smallClubBestTrophies, trophiesOf(s));
  }
}

function longestStreak(seasons: readonly boolean[]): number {
  let best = 0;
  let run = 0;
  for (const won of seasons) {
    run = won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function hofHasAwakenedAcademyPlayer(entry: HallOfFameEntry): boolean {
  return [...(entry.fullStarters ?? []), ...(entry.fullBench ?? [])].some(
    (p) => (p?.isYouthAcademy || p?.isHomegrownYouth) && p.awakening,
  );
}

/** Everything the permanent records can still prove, including seasons played before the codex existed. */
export function deriveFactsFromLegacy(legacy: LegacyStorageState, storyStars: number): MasteryFacts {
  const facts = createEmptyMasteryFacts();
  const profile = legacy.careerProfile;
  for (const [leagueId, titles] of Object.entries(profile?.leagueTitlesByLeague ?? {})) {
    if ((titles ?? 0) > 0) facts.leagues.push(leagueId as LeagueId);
  }
  facts.dynasties = profile?.totalDynastiesCompleted ?? 0;
  facts.awakenedTotal = profile?.totalAwakenedPlayers ?? 0;

  const unlocked = legacy.unlockedAchievements;
  const addLeague = (id: LeagueId | undefined) => {
    if (id && !facts.leagues.includes(id)) facts.leagues.push(id);
  };
  for (const [id, leagueId] of Object.entries(LEAGUE_TITLE_ACHIEVEMENTS)) {
    if (unlocked[id]) addLeague(leagueId);
  }
  for (const id of ANY_LEAGUE_TITLE_ACHIEVEMENTS) {
    if (unlocked[id]) addLeague(LEAGUE_BY_KOREAN_NAME[unlocked[id].leagueName]);
  }
  if (UNBEATEN_ACHIEVEMENTS.some((id) => unlocked[id])) facts.unbeatenTitle = true;

  for (const entry of legacy.hallOfFame) {
    if (entry.storyScenarioId) continue;
    addSeason(facts, entry, entry.clubTier === 'small');
    if (hofHasAwakenedAcademyPlayer(entry)) facts.academyAwakened = ['record'];
  }
  for (const run of legacy.dynastyArchive ?? []) {
    const seasons = Array.isArray(run.seasonSnapshots) ? run.seasonSnapshots : [];
    for (const s of seasons) addSeason(facts, s, run.clubTier === 'small');
    facts.bestTitleStreak = Math.max(
      facts.bestTitleStreak,
      run.hasLeagueThreepeat || run.hasUclThreepeat ? 3 : 0,
      longestStreak(seasons.map((s) => s.isLeagueChampion)),
      longestStreak(seasons.map((s) => s.uclWon)),
    );
    if ((run.youthAwakenedCount ?? 0) > 0) facts.academyAwakened = ['record'];
  }

  facts.storyStars = storyStars;
  facts.achievements = getAchievementProgress(legacy).unlocked;
  facts.legendsBeaten = Object.entries(legacy.dreamMatchRecords ?? {})
    .filter(([id, rec]) => HISTORICAL_IDS.has(id) && (rec?.wins ?? 0) > 0)
    .map(([id]) => id);
  return facts;
}

/** What the career being played right now adds (story runs never count). Pure: it only looks. */
export function deriveFactsFromCareer(state: GameState): MasteryFacts | null {
  const season = state.season;
  if (state.storyMode || !season) return null;
  const facts = createEmptyMasteryFacts();
  const dynasty = state.dynasty;
  const small = state.clubTier === 'small';
  const past = dynasty?.seasonSnapshots ?? [];
  for (const s of past) addSeason(facts, s, small);

  const leagueWon = past.map((s) => s.isLeagueChampion);
  const uclWon = past.map((s) => s.uclWon);
  const seasonNumber = season.seasonNumber ?? 1;
  const alreadyInPast = past.some((s) => s.seasonNumber === seasonNumber);
  if (state.phase === 'season_end' && season.ucl?.completed && !alreadyInPast) {
    const row = season.standings.find((r) => r.teamId === USER_CLUB_ID);
    const isLeagueChampion = getUserRank(season.standings, USER_CLUB_ID) === 1;
    const wonUcl = didUserWinUcl(season.ucl, USER_CLUB_ID);
    addSeason(
      facts,
      {
        leagueId: season.leagueId,
        isLeagueChampion,
        cupWon: didUserWinCup(season.cup, USER_CLUB_ID),
        uclWon: wonUcl,
        leagueRecord: row ? `${row.won}승 ${row.drawn}무 ${row.lost}패` : '',
        // the same field the season snapshot and the hall of fame keep, so one title stays one tactic
        defaultTactic: season.defaultTactic,
      },
      small,
    );
    leagueWon.push(isLeagueChampion);
    uclWon.push(wonUcl);
  }
  facts.bestTitleStreak = Math.max(longestStreak(leagueWon), longestStreak(uclWon));

  const academy = new Set(dynasty?.youthGraduateIds ?? []);
  if (academy.size > 0) {
    facts.academyAwakened = Object.keys(filterAwakenedMapToSeason(season.awakenedPlayers, seasonNumber)).filter((id) =>
      academy.has(id),
    );
  }

  const runId = dynasty?.dynastyRunId ?? season.runId ?? null;
  const biz = season.clubBusiness;
  if (runId && biz) {
    const met = biz.pastDeals.filter((d) => d.status === 'met').map((d) => d.id);
    // messages carried over from an earlier season of this career still name the deals that were met
    const told = biz.events.flatMap((e) =>
      e.kind === 'sponsor_goal_met' && typeof e.refs?.dealId === 'string' ? [e.refs.dealId] : [],
    );
    facts.sponsorRunId = runId;
    facts.sponsorMetIds = Array.from(new Set([...met, ...told]));
    facts.bestSponsorGoals = facts.sponsorMetIds.length;
  }
  return facts;
}

/** A finished 16-team tournament run, as the codex needs it. */
export interface MasteryCupRun {
  runId: string;
  themeId: string;
  /** the week key (Monday, KST) when this was that week's shared draw */
  weekKey: string | null;
  /** opened from a link or a typed code */
  shared: boolean;
  champion: boolean;
  /** the final was won without conceding, or on penalties */
  finalDrama: boolean;
  /** historical ('hist-*') and era ('era-*') teams beaten on the way */
  legendsBeaten: string[];
}

export function applyCupRunToFacts(facts: MasteryFacts, run: MasteryCupRun): MasteryFacts {
  if (facts.cup.recordedRunIds.includes(run.runId)) return facts;
  return mergeMasteryFacts(facts, {
    ...facts,
    legendsBeaten: run.legendsBeaten.filter((id) => HISTORICAL_IDS.has(id)),
    cup: {
      titles: facts.cup.titles + Number(run.champion),
      weeklyTitleWeeks: run.champion && run.weekKey ? [run.weekKey] : [],
      titleThemes: run.champion ? [run.themeId] : [],
      finalDrama: run.champion && run.finalDrama,
      legendsBeaten: run.legendsBeaten,
      sharedFinished: facts.cup.sharedFinished + Number(run.shared),
      recordedRunIds: [run.runId],
    },
  });
}

/** The raw count behind each entry (it may exceed the target). */
const MASTERY_COUNT: Record<MasteryId, (f: MasteryFacts) => number> = {
  three_nations: (f) => f.leagues.length,
  five_nations: (f) => f.leagues.length,
  small_club_title: (f) => Number(f.smallClubTitle),
  small_club_treble: (f) => f.smallClubBestTrophies,
  dynasty_complete: (f) => f.dynasties,
  threepeat: (f) => f.bestTitleStreak,
  three_tactics: (f) => f.titleTactics.length,
  five_tactics: (f) => f.titleTactics.length,
  unbeaten_title: (f) => Number(f.unbeatenTitle),
  academy_awakening: (f) => f.academyAwakened.length,
  ten_awakenings: (f) => f.awakenedTotal,
  sponsor_goals: (f) => f.bestSponsorGoals,
  cup_first_title: (f) => f.cup.titles,
  cup_weekly_title: (f) => f.cup.weeklyTitleWeeks.length,
  cup_four_themes: (f) => f.cup.titleThemes.length,
  cup_final_drama: (f) => Number(f.cup.finalDrama),
  cup_five_legends: (f) => f.cup.legendsBeaten.length,
  cup_shared_draw: (f) => f.cup.sharedFinished,
  story_twelve_stars: (f) => f.storyStars,
  story_all_stars: (f) => f.storyStars,
  achievements_ten: (f) => f.achievements,
  achievements_twenty: (f) => f.achievements,
  legends_ten: (f) => f.legendsBeaten.length,
  legends_all: (f) => f.legendsBeaten.length,
};

export interface MasteryProgress {
  definition: MasteryDefinition;
  /** clamped to the target */
  current: number;
  target: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export function getMasteryProgress(state: MasteryStorageState, id: MasteryId): MasteryProgress {
  const definition = MASTERY_BY_ID[id];
  const unlockedAt = state.unlockedAt[id] ?? null;
  const reached = Math.min(definition.target, MASTERY_COUNT[id](state.facts));
  return {
    definition,
    current: unlockedAt ? definition.target : reached,
    target: definition.target,
    unlocked: unlockedAt !== null,
    unlockedAt,
  };
}

export function listMasteryProgress(state: MasteryStorageState): MasteryProgress[] {
  return MASTERY_DEFINITIONS.map((m) => getMasteryProgress(state, m.id));
}

export function getMasteryTotals(state: MasteryStorageState): { unlocked: number; total: number; percent: number } {
  const total = MASTERY_DEFINITIONS.length;
  const unlocked = MASTERY_DEFINITIONS.filter((m) => state.unlockedAt[m.id]).length;
  return { unlocked, total, percent: Math.floor((unlocked / total) * 100) };
}

/**
 * Joins new facts into the state and opens whatever they reach. The same object comes back when nothing
 * changed, so callers can skip the write.
 */
export function advanceMastery(
  state: MasteryStorageState,
  facts: MasteryFacts,
  nowIso: string,
): { next: MasteryStorageState; newlyUnlocked: MasteryId[] } {
  const merged = mergeMasteryFacts(state.facts, facts);
  const newlyUnlocked = MASTERY_DEFINITIONS.filter(
    (m) => !state.unlockedAt[m.id] && MASTERY_COUNT[m.id](merged) >= m.target,
  ).map((m) => m.id);
  const factsChanged = JSON.stringify(merged) !== JSON.stringify(state.facts);
  if (!factsChanged && newlyUnlocked.length === 0) return { next: state, newlyUnlocked };
  const unlockedAt = { ...state.unlockedAt };
  for (const id of newlyUnlocked) unlockedAt[id] = nowIso;
  return { next: { ...state, facts: merged, unlockedAt }, newlyUnlocked };
}

/** Older records are counted quietly, once: everything they prove opens together without a toast. */
export function reconcileMasteryFromLegacy(
  legacy: LegacyStorageState,
  mastery: MasteryStorageState,
  storyStars: number,
  career: GameState | null,
  nowIso: string,
): { next: MasteryStorageState; newlyUnlocked: MasteryId[] } {
  let facts = deriveFactsFromLegacy(legacy, storyStars);
  const live = career ? deriveFactsFromCareer(career) : null;
  if (live) facts = mergeMasteryFacts(facts, live);
  const { next, newlyUnlocked } = advanceMastery(mastery, facts, nowIso);
  if (next.backfilled) return { next, newlyUnlocked };
  return { next: { ...next, backfilled: true }, newlyUnlocked };
}

// ── Looks ───────────────────────────────────────────────────────────────────

export function isMasteryRewardUnlocked(
  state: MasteryStorageState | null | undefined,
  kind: MasteryReward['kind'],
  id: string,
): boolean {
  const mastery = masteryForReward(kind, id);
  return Boolean(mastery && state?.unlockedAt[mastery.id]);
}

/** The mastery still to finish before this outfit can be worn, or null when it is free to wear. */
export function lockedOutfitMastery(
  state: MasteryStorageState | null | undefined,
  outfitId: string,
): MasteryDefinition | null {
  const mastery = masteryForOutfit(outfitId);
  return mastery && !state?.unlockedAt[mastery.id] ? mastery : null;
}

/** null = the ground's own cut, exactly as before the codex existed. */
export function resolveEquippedMow(state: MasteryStorageState | null | undefined): MasteryMowId | null {
  const mow = state?.equipped.mow ?? null;
  return mow && isMasteryRewardUnlocked(state, 'mow', mow) ? mow : null;
}

export function resolveEquippedCabinet(state: MasteryStorageState | null | undefined): CabinetThemeId {
  const theme = state?.equipped.cabinet ?? 'mahogany';
  return theme !== 'mahogany' && isMasteryRewardUnlocked(state, 'cabinet', theme) ? theme : 'mahogany';
}

/** Earned relics on show, in catalogue order. */
export function resolveShownRelics(state: MasteryStorageState | null | undefined): RelicId[] {
  if (!state) return [];
  return RELIC_IDS.filter(
    (id) => isMasteryRewardUnlocked(state, 'relic', id) && !state.equipped.hiddenRelics.includes(id),
  );
}

export type MasteryEquipAction =
  | { kind: 'mow'; id: MasteryMowId | null }
  | { kind: 'cabinet'; id: CabinetThemeId }
  | { kind: 'relic'; id: RelicId; shown: boolean };

/** A look that is still locked changes nothing. */
export function equipMasteryLook(state: MasteryStorageState, action: MasteryEquipAction): MasteryStorageState {
  if (action.kind === 'mow') {
    if (action.id && !isMasteryRewardUnlocked(state, 'mow', action.id)) return state;
    return { ...state, equipped: { ...state.equipped, mow: action.id } };
  }
  if (action.kind === 'cabinet') {
    if (action.id !== 'mahogany' && !isMasteryRewardUnlocked(state, 'cabinet', action.id)) return state;
    return { ...state, equipped: { ...state.equipped, cabinet: action.id } };
  }
  if (!isMasteryRewardUnlocked(state, 'relic', action.id)) return state;
  const hidden = state.equipped.hiddenRelics.filter((id) => id !== action.id);
  return {
    ...state,
    equipped: { ...state.equipped, hiddenRelics: action.shown ? hidden : [...hidden, action.id] },
  };
}
