import { FORMATIONS } from '../data/formations';
import { MANAGER_TRAITS } from '../data/managerTraits';
import { isTourneyThemeId } from '../data/tournamentThemes';
import type { FormationId } from '../types/game';
import type { LiveHalftimeState, TacticId } from '../types/league';
import type {
  TourneyLiveSave,
  TourneyMatchRecord,
  TourneyRun,
  TourneySetup,
  TourneySquad,
  TourneyStage,
} from '../types/mixedTournament';
import type { Player } from '../types/player';
import type { RoleFamiliarityMap } from '../types/tactics';
import { ROLE_FAMILIARITY_MAX } from '../types/tactics';
import { normalizeClubProfile, normalizeManagerAvatar } from '../utils/clubPresets';
import { findTourneyMatch, getUserTie, isMasteryId, resolveTourneyTeam, TOURNEY_STAGES } from './mixedTournamentEngine';
import { USER_CLUB_ID } from './matchEngine';
import { sanitizeMpPlayerTactics, sanitizeMpTeamStyle } from './mpTacticsSync';
import { TACTICS } from './tacticEngine';

/** v14.0 the one slot of the 16-team tournament. No other save of the game is read or written here. */
export const MIXED_TOURNEY_SAVE_KEY = 'rtt_mixed_tourney_save_v1';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isStage = (v: unknown): v is TourneyStage => (TOURNEY_STAGES as readonly unknown[]).includes(v);
const isFormation = (v: unknown): v is FormationId => typeof v === 'string' && Object.hasOwn(FORMATIONS, v);
const isTactic = (v: unknown): v is TacticId => typeof v === 'string' && Object.hasOwn(TACTICS, v);

function isPlayer(v: unknown): v is Player {
  return (
    isObject(v) &&
    isText(v.id) &&
    isText(v.name) &&
    ['ovr', 'att', 'mid', 'def'].every((k) => typeof v[k] === 'number' && Number.isFinite(v[k])) &&
    ['GK', 'DF', 'MF', 'FW'].includes(v.position as string) &&
    Array.isArray(v.mainPositions) &&
    Array.isArray(v.secondaryPositions)
  );
}

/** Eleven real starters and a bench without anybody twice. */
function readLineup(starters: unknown, bench: unknown): { starters: Player[]; bench: Player[] } | null {
  if (!Array.isArray(starters) || !Array.isArray(bench)) return null;
  if (starters.length !== 11 || bench.length > 12) return null;
  if (!starters.every(isPlayer) || !bench.every(isPlayer)) return null;
  const ids = [...starters, ...bench].map((p) => p.id);
  return new Set(ids).size === ids.length ? { starters, bench } : null;
}

function readSetup(raw: unknown): TourneySetup | null {
  if (!isObject(raw) || !isTourneyThemeId(raw.themeId)) return null;
  if (typeof raw.seed !== 'string' || !/^[0-9a-z]{1,16}$/.test(raw.seed)) return null;
  return {
    themeId: raw.themeId,
    seed: raw.seed,
    weekKey: typeof raw.weekKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.weekKey) ? raw.weekKey : null,
    shared: raw.shared === true,
  };
}

/** Only what is said about men of this squad; `null` when nothing is. */
function readRoleFamiliarity(raw: unknown, squad: readonly Player[]): RoleFamiliarityMap | null {
  if (!isObject(raw)) return null;
  const ids = squad.map((p) => p.id);
  const known = Object.entries(raw).filter(
    ([key, pct]) =>
      typeof pct === 'number' &&
      pct >= 0 &&
      pct <= ROLE_FAMILIARITY_MAX &&
      ids.some((id) => key.startsWith(`role:${id}:`) || key.startsWith(`focal:${id}:`)),
  );
  return known.length > 0 ? (Object.fromEntries(known) as RoleFamiliarityMap) : null;
}

/** v14.1 what a manager tells his men beside the line-up, as far as it fits this squad; nothing set, no field. */
export function readSquadOrders(
  raw: { playerTactics?: unknown; teamStyle?: unknown; roleFamiliarity?: unknown },
  starters: readonly Player[],
  bench: readonly Player[],
): Pick<TourneySquad, 'playerTactics' | 'teamStyle' | 'roleFamiliarity'> {
  const playerTactics = sanitizeMpPlayerTactics(raw.playerTactics, starters, bench);
  const teamStyle = sanitizeMpTeamStyle(raw.teamStyle);
  const roleFamiliarity = readRoleFamiliarity(raw.roleFamiliarity, [...starters, ...bench]);
  return {
    ...(playerTactics ? { playerTactics } : {}),
    ...(teamStyle ? { teamStyle } : {}),
    ...(roleFamiliarity ? { roleFamiliarity } : {}),
  };
}

function readSquad(raw: unknown): TourneySquad | null {
  if (!isObject(raw) || !isObject(raw.manager) || !isObject(raw.userClub)) return null;
  const lineup = readLineup(raw.starters, raw.bench);
  if (!lineup || !isFormation(raw.formation) || !isTactic(raw.defaultTactic)) return null;
  const manager = raw.manager as unknown as TourneySquad['manager'];
  if (manager.traitId && !Object.hasOwn(MANAGER_TRAITS, manager.traitId)) return null;
  return {
    source: raw.source === 'career' || raw.source === 'record' ? raw.source : 'draft',
    sourceLabel: isText(raw.sourceLabel) ? raw.sourceLabel : '',
    userClub: normalizeClubProfile(raw.userClub as unknown as TourneySquad['userClub']),
    manager: {
      ...manager,
      name: isText(manager.name) ? manager.name : '',
      avatar: normalizeManagerAvatar(manager.avatar),
    },
    formation: raw.formation,
    defaultTactic: raw.defaultTactic,
    ...lineup,
    ...readSquadOrders(raw, lineup.starters, lineup.bench),
  };
}

function readMatches(raw: unknown, slots: readonly string[]): TourneyMatchRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const ok = raw.every(
    (m) =>
      isObject(m) &&
      isStage(m.stage) &&
      isCount(m.index) &&
      slots.includes(m.homeId as string) &&
      slots.includes(m.awayId as string) &&
      (m.winnerId === m.homeId || m.winnerId === m.awayId) &&
      isCount(m.homeGoals) &&
      isCount(m.awayGoals) &&
      Array.isArray(m.scorers) &&
      m.scorers.every((s) => isObject(s) && isText(s.teamId) && typeof s.name === 'string' && isText(s.minute)),
  );
  return ok ? (raw as TourneyMatchRecord[]) : null;
}

/** A match that cannot be resumed simply starts again from the tactics room. */
function readLive(raw: unknown, stage: TourneyStage, opponentClubId: string): TourneyLiveSave | null {
  if (!isObject(raw) || raw.stage !== stage || !isObject(raw.halftime) || !isObject(raw.kickoff)) return null;
  const lineup = readLineup(raw.starters, raw.bench);
  const kickoff = readLineup(raw.kickoff.starters, raw.kickoff.bench);
  const halftime = raw.halftime as unknown as LiveHalftimeState;
  if (!lineup || !kickoff || !isFormation(raw.kickoff.formation)) return null;
  if (!isFormation(raw.formation) || !isTactic(raw.tactic)) return null;
  if (halftime.homeTeamId !== USER_CLUB_ID || halftime.awayTeamId !== opponentClubId) return null;
  if (!isText(halftime.phase) || !Array.isArray(halftime.firstHalfEvents)) return null;
  if (halftime.fullMatchResult && !Array.isArray(halftime.fullMatchResult.events)) return null;
  if (halftime.interventionLog && !Array.isArray(halftime.interventionLog)) return null;
  // a man with a role may be on the bench by now
  const playerTactics = sanitizeMpPlayerTactics(raw.playerTactics, lineup.starters, lineup.bench, { includeBench: true });
  return {
    stage,
    halftime,
    formation: raw.formation,
    tactic: raw.tactic,
    ...lineup,
    kickoff: { formation: raw.kickoff.formation, ...kickoff },
    etSubIds: Array.isArray(raw.etSubIds) ? raw.etSubIds.filter(isText) : [],
    ...(playerTactics ? { playerTactics } : {}),
  };
}

/** `null` for anything damaged, from another version, or naming a team the game no longer has. */
export function parseTourneyRun(text: string | null): TourneyRun | null {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (!isObject(raw) || raw.version !== 1 || !isText(raw.runId) || !isStage(raw.stage)) return null;
    if (raw.status !== 'playing' && raw.status !== 'champion' && raw.status !== 'eliminated') return null;
    const setup = readSetup(raw.setup);
    const squad = readSquad(raw.squad);
    if (!setup || !squad) return null;
    const slots = Array.isArray(raw.slots) ? raw.slots.filter(isText) : [];
    if (slots.length !== 16 || new Set(slots).size !== 16 || !slots.includes(USER_CLUB_ID)) return null;
    if (!slots.every((id) => id === USER_CLUB_ID || resolveTourneyTeam(id))) return null;
    const matches = readMatches(raw.matches, slots);
    if (!matches) return null;
    const run: TourneyRun = {
      version: 1,
      runId: raw.runId,
      setup,
      attempt: isCount(raw.attempt) && raw.attempt > 0 ? raw.attempt : 1,
      slots,
      matches,
      stage: raw.stage,
      status: raw.status,
      squad,
      live: null,
      ...(Array.isArray(raw.unlocked) ? { unlocked: raw.unlocked.filter(isMasteryId) } : {}),
    };
    if (run.status !== 'playing') return findTourneyMatch(run, 'final', 0) ? run : null;
    const tie = getUserTie(run);
    if (!tie) return null;
    return { ...run, live: readLive(raw.live, run.stage, tie.opponent.club.id) };
  } catch {
    return null;
  }
}

export function loadTourneyRun(): TourneyRun | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseTourneyRun(window.localStorage.getItem(MIXED_TOURNEY_SAVE_KEY));
  } catch {
    return null;
  }
}

/** `false` when the device refused the write (the run goes on in memory). */
export function storeTourneyRun(run: TourneyRun): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(MIXED_TOURNEY_SAVE_KEY, JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

export function clearTourneyRun(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MIXED_TOURNEY_SAVE_KEY);
  } catch {
    // nothing to clear
  }
}
