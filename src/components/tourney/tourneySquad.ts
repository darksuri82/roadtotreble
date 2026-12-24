import { FORMATIONS } from '../../data/formations';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { getPlayerAttributes } from '../../engine/attributeEngine';
import { ALL_CLUBS_WITH_LEAGUE, getPlayerById, LEAGUES } from '../../engine/dataLoader';
import { reconstructHallOfFameSquad } from '../../engine/legacyEngine';
import { createLiveMatchSeed, createMatchRng } from '../../engine/matchSeed';
import { createTourneySetup } from '../../engine/mixedTournamentEngine';
import { readSquadOrders } from '../../engine/mixedTournamentSave';
import { TACTICS } from '../../engine/tacticEngine';
import { readCareerSaveSummary } from '../../store/GameContext';
import { readCareerInMatch } from '../../store/saveRecovery';
import type { DynastyHallOfFameEntry } from '../../types/dynasty';
import type {
  FormationId,
  GameState,
  ManagerAvatarConfig,
  ManagerRouletteState,
  ManagerTraitId,
  RouletteReelResult,
  UserClubProfile,
} from '../../types/game';
import type { LeagueId, TacticId } from '../../types/league';
import type { HallOfFameEntry, LegacyStorageState } from '../../types/legacy';
import type { TourneySetup, TourneySquad, TourneySquadSource } from '../../types/mixedTournament';
import type { Player } from '../../types/player';
import type { PlayerTacticsConfig, RoleFamiliarityMap, TeamStyleTweaks } from '../../types/tactics';
import { normalizeClubProfile, normalizeManagerAvatar } from '../../utils/clubPresets';
import { formatCupCode, parseCupCode } from '../../utils/cupLink';
import { findCareerWithSquad } from '../dream/careerSquad';
import type { DreamDraftProgress } from '../dream/dreamDraftSave';

/** v14.0 the user's team for one tournament. Every builder hands back a deep copy or nothing. */

/** The save drops a longer bench (see mixedTournamentSave). */
const MAX_BENCH = 12;
const SEED_LETTERS = '0123456789abcdefghijklmnopqrstuvwxyz';

type ManagerLike = {
  name?: string;
  avatar?: Partial<ManagerAvatarConfig> | null;
  traitId?: ManagerTraitId | null;
};

interface SquadParts {
  source: TourneySquadSource;
  sourceLabel: string;
  userClub: UserClubProfile;
  manager: ManagerLike;
  formation: FormationId;
  tactic: TacticId;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  playerTactics?: PlayerTacticsConfig;
  teamStyle?: TeamStyleTweaks;
  roleFamiliarity?: RoleFamiliarityMap;
}

const isUsable = (p: Player | null | undefined): p is Player =>
  Boolean(p?.id && p.name) &&
  [p?.ovr, p?.att, p?.mid, p?.def].every((n) => Number.isFinite(n)) &&
  Array.isArray(p?.mainPositions) &&
  Array.isArray(p?.secondaryPositions);

/** `null` unless there are eleven different starters; a bench place that repeats somebody is dropped. */
function buildSquad(parts: SquadParts): TourneySquad | null {
  const starters = parts.starters.filter(isUsable);
  if (parts.starters.length !== 11 || starters.length !== 11) return null;
  const seen = new Set(starters.map((p) => p.id));
  if (seen.size !== 11 || !Object.hasOwn(FORMATIONS, parts.formation)) return null;
  const bench: Player[] = [];
  for (const p of parts.bench) {
    if (!isUsable(p) || seen.has(p.id) || bench.length >= MAX_BENCH) continue;
    seen.add(p.id);
    bench.push(p);
  }
  const { name, avatar, traitId } = parts.manager;
  const manager: ManagerRouletteState = {
    name: name?.trim() ?? '',
    avatar: normalizeManagerAvatar(avatar),
    traitId: traitId && Object.hasOwn(MANAGER_TRAITS, traitId) ? traitId : null,
    rerollsRemaining: 0,
    hasSpun: true,
  };
  return {
    source: parts.source,
    sourceLabel: parts.sourceLabel,
    userClub: normalizeClubProfile(parts.userClub),
    manager,
    formation: parts.formation,
    defaultTactic: Object.hasOwn(TACTICS, parts.tactic) ? parts.tactic : 'balanced',
    starters: structuredClone(starters),
    bench: structuredClone(bench),
    ...structuredClone(readSquadOrders(parts, starters, bench)),
  };
}

// ── The career being played ─────────────────────────────────────────────────

export function buildCareerSquad(career: GameState): TourneySquad | null {
  return buildSquad({
    source: 'career',
    sourceLabel: '이번 시즌 팀',
    userClub: career.userClub,
    manager: career.manager,
    formation: career.formation,
    tactic: career.season?.defaultTactic ?? career.defaultTactic,
    starters: career.starters,
    bench: career.bench,
    // the roles, takers and style of the season come along; from here on they are the tournament's own
    playerTactics: career.playerTactics,
    teamStyle: career.teamStyle,
    roleFamiliarity: career.season?.roleFamiliarity,
  });
}

/** The career on screen, or the saved one from the title screen. Never writes, also not mid-match. */
export function findTourneyCareerSquad(state: GameState): TourneySquad | null {
  const live = buildCareerSquad(state);
  if (live) return live;
  if (state.storyMode || !readCareerSaveSummary()) return null;
  const career = readCareerInMatch() ?? findCareerWithSquad(state);
  return career ? buildCareerSquad(career) : null;
}

// ── Hall of fame and dynasties ──────────────────────────────────────────────

export interface TourneyRecordSquad {
  key: string;
  kind: 'dynasty' | 'hof';
  grade: string;
  score: number;
  squad: TourneySquad;
}

export function buildHallOfFameSquad(entry: HallOfFameEntry): TourneySquad | null {
  const { starters, bench } = reconstructHallOfFameSquad(entry);
  return buildSquad({
    source: 'record',
    sourceLabel: '명예의 전당',
    userClub: entry.userClub,
    manager: { name: entry.managerName, avatar: entry.managerAvatar, traitId: entry.managerTraitId },
    formation: entry.formation,
    tactic: entry.defaultTactic,
    starters,
    bench,
  });
}

export function buildDynastySquad(entry: DynastyHallOfFameEntry): TourneySquad | null {
  const withAttrs = (p: Player): Player => ({ ...p, attrs: getPlayerAttributes(p) });
  return buildSquad({
    source: 'record',
    sourceLabel: '왕조 시즌 3',
    userClub: entry.userClub,
    manager: { name: entry.managerName, avatar: entry.managerAvatar, traitId: entry.managerTraitId },
    formation: entry.formation,
    tactic: entry.defaultTactic,
    starters: (entry.finalStarters ?? []).slice(0, 11).map(withAttrs),
    bench: (entry.finalBench ?? []).map(withAttrs),
  });
}

/** Every team left in the records that can still take the field, dynasties first. */
export function listRecordSquads(
  legacy: Pick<LegacyStorageState, 'hallOfFame' | 'dynastyArchive'>,
): TourneyRecordSquad[] {
  const dynasties = (legacy.dynastyArchive ?? []).map((e) => ({
    key: `dynasty-${e.id}`,
    kind: 'dynasty' as const,
    grade: e.dynastyScore.grade,
    score: e.dynastyScore.totalScore,
    squad: buildDynastySquad(e),
  }));
  const seasons = legacy.hallOfFame.map((e) => ({
    key: `hof-${e.id}`,
    kind: 'hof' as const,
    grade: e.seasonScore.grade,
    score: e.seasonScore.totalScore,
    squad: buildHallOfFameSquad(e),
  }));
  return [...dynasties, ...seasons].flatMap((r) => (r.squad ? [{ ...r, squad: r.squad }] : []));
}

// ── Drafted teams ───────────────────────────────────────────────────────────

export const DRAFT_CLUB_NAME = '드림 챌린저스';

export function buildDraftSquad(
  profile: { userClub: UserClubProfile; manager: ManagerLike },
  team: Pick<
    DreamDraftProgress,
    'clubName' | 'managerTraitId' | 'formation' | 'tactic' | 'starters' | 'bench'
  >,
  sourceLabel = '새로 뽑은 팀',
): TourneySquad | null {
  return buildSquad({
    source: 'draft',
    sourceLabel,
    userClub: { ...profile.userClub, name: team.clubName.trim() || DRAFT_CLUB_NAME },
    manager: { ...profile.manager, traitId: team.managerTraitId },
    formation: team.formation,
    tactic: team.tactic,
    starters: team.starters,
    bench: team.bench,
  });
}

/** The team left from the Dream Match draft, only once all sixteen are picked. Read, never written. */
export function buildDreamDraftSquad(
  profile: { userClub: UserClubProfile; manager: ManagerLike },
  saved: DreamDraftProgress | null,
): TourneySquad | null {
  return saved?.draft.completed ? buildDraftSquad(profile, saved, '드림 매치에서 뽑은 팀') : null;
}

// ── An unfinished draft ─────────────────────────────────────────────────────

/** Session storage: a reload keeps the picks, a new tab starts clean. */
const DRAFT_KEY = 'rtt_mixed_tourney_draft_v1';

export interface TourneyDraftTeam {
  clubName: string;
  managerTraitId: ManagerTraitId;
  formation: FormationId;
  tactic: TacticId;
  leaguePool: LeagueId[];
  starters: (Player | null)[];
  bench: (Player | null)[];
  /** the spin that waits for a pick */
  reels: RouletteReelResult[] | null;
}

export interface TourneyDraft {
  setup: TourneySetup;
  team: TourneyDraftTeam;
}

type Raw = Record<string, unknown>;
const isText = (v: unknown): v is string => typeof v === 'string';

/** An id is enough for everybody but the players the roulette made up. */
const packPlayer = (p: Player | null) => (p && getPlayerById(p.id) ? p.id : p);
function unpackPlayer(v: unknown): Player | null {
  if (isText(v)) return getPlayerById(v) ?? null;
  const made = v as Player | null;
  return made?.isGenerated && isUsable(made) && Array.isArray(made.playstyles) ? made : null;
}

function unpackTeam(raw: Raw): TourneyDraftTeam | null {
  const { formation, tactic, managerTraitId, clubName } = raw;
  if (!isText(formation) || !Object.hasOwn(FORMATIONS, formation)) return null;
  if (!isText(tactic) || !Object.hasOwn(TACTICS, tactic)) return null;
  if (!isText(managerTraitId) || !Object.hasOwn(MANAGER_TRAITS, managerTraitId)) return null;
  const places = [...(raw.starters as unknown[]), ...(raw.bench as unknown[])];
  const men = places.map(unpackPlayer);
  const picked = men.filter((p) => p !== null);
  if ((raw.starters as unknown[]).length !== 11 || places.length !== 16 || picked.length === 0) return null;
  if (men.some((p, i) => p === null && places[i] !== null)) return null;
  if (new Set(picked.map((p) => p.id)).size !== picked.length) return null;
  const leaguePool = LEAGUES.map((l) => l.id).filter((id) => (raw.leaguePool as unknown[]).includes(id));
  if (leaguePool.length === 0) return null;
  const reels = ((raw.reels ?? []) as (RouletteReelResult & { clubId: string | null })[]).map(
    ({ clubId, candidates, ...reel }) => ({
      ...reel,
      club: ALL_CLUBS_WITH_LEAGUE.find((c) => c.club.id === clubId)?.club ?? null,
      candidates: candidates.map(unpackPlayer).filter((p) => p !== null),
    }),
  );
  return {
    clubName: isText(clubName) ? clubName.slice(0, 20) : '',
    managerTraitId: managerTraitId as ManagerTraitId,
    formation: formation as FormationId,
    tactic: tactic as TacticId,
    leaguePool,
    starters: men.slice(0, 11),
    bench: men.slice(11),
    reels: reels.some((r) => r.candidates.length > 0) ? reels : null,
  };
}

export function storeTourneyDraft({ setup, team }: TourneyDraft): void {
  const packed = {
    ...team,
    starters: team.starters.map(packPlayer),
    bench: team.bench.map(packPlayer),
    reels: team.reels?.map(({ club, candidates, ...reel }) => ({
      ...reel,
      clubId: club?.id ?? null,
      candidates: candidates.map(packPlayer),
    })),
  };
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ setup, team: packed }));
  } catch {
    // storage full or blocked: this visit still has the picks in memory
  }
}

export function clearTourneyDraft(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // nothing was stored either
  }
}

/** `null` when nothing is kept, or when the draw, a player or a setting in it cannot be read any more. */
export function loadTourneyDraft(): TourneyDraft | null {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? 'null') as { setup: Raw; team: Raw };
    const { themeId, seed, weekKey } = raw.setup;
    const code = parseCupCode(`${String(themeId)}-${String(seed)}`);
    const team = unpackTeam(raw.team);
    if (!code || !team) return null;
    const shared = raw.setup.shared === true;
    const inWeek = isText(weekKey) && /^\d{4}-\d{2}-\d{2}$/.test(weekKey);
    return { setup: inWeek ? createTourneySetup(code, weekKey, shared) : { ...code, weekKey: null, shared }, team };
  } catch {
    return null;
  }
}

/** The picks already made for this very draw. */
export function loadDraftFor(setup: TourneySetup): TourneyDraftTeam | null {
  const kept = loadTourneyDraft();
  return kept && formatCupCode(kept.setup) === formatCupCode(setup) ? kept.team : null;
}

// ── Free draws ──────────────────────────────────────────────────────────────

/** Six letters or digits for a draw nobody has shared yet. */
export function createTourneySeed(): string {
  const rng = createMatchRng(createLiveMatchSeed());
  return Array.from({ length: 6 }, () => SEED_LETTERS[Math.floor(rng() * SEED_LETTERS.length)]).join('');
}
