import { FORMATIONS } from '../../data/formations';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { ALL_CLUBS_WITH_LEAGUE, getPlayerById, LEAGUES } from '../../engine/dataLoader';
import { readSquadOrders } from '../../engine/mixedTournamentSave';
import { TACTICS } from '../../engine/tacticEngine';
import type {
  DraftState,
  FormationId,
  ManagerTraitId,
  RouletteReelResult,
} from '../../types/game';
import type { LeagueId, TacticId } from '../../types/league';
import type { Player } from '../../types/player';
import type { PlayerTacticsConfig, TeamStyleTweaks } from '../../types/tactics';

const DREAM_DRAFT_KEY = 'rtt_dream_draft_v1';

/** The team being drafted (or last drafted) in the Dream Match. */
export interface DreamDraftProgress {
  opponentId: string;
  clubName: string;
  managerTraitId: ManagerTraitId | null;
  formation: FormationId;
  tactic: TacticId;
  leaguePool: LeagueId[];
  starters: (Player | null)[];
  bench: (Player | null)[];
  draft: DraftState;
  /** v14.2 what the finished team was told; absent when nothing is set */
  playerTactics?: PlayerTacticsConfig | null;
  teamStyle?: TeamStyleTweaks | null;
}

/** A player with everything a match needs. */
export const isUsable = (p: Player | null | undefined): p is Player =>
  Boolean(p?.id && p.name) &&
  [p?.ovr, p?.att, p?.mid, p?.def].every((n) => Number.isFinite(n)) &&
  Array.isArray(p?.mainPositions) &&
  Array.isArray(p?.secondaryPositions);

/** An id is enough for everybody but the players the roulette made up. */
export const packPlayer = (p: Player | null) => (p && getPlayerById(p.id) ? p.id : p);
export function unpackPlayer(v: unknown): Player | null {
  if (typeof v === 'string') return getPlayerById(v) ?? null;
  const made = v as Player | null;
  return made?.isGenerated && isUsable(made) && Array.isArray(made.playstyles) ? made : null;
}

/** On the device an id stands for a player or a club, so they always come back from the current data. */
interface StoredDreamDraft {
  opponentId: string;
  clubName: string;
  managerTraitId: string | null;
  formation: string;
  tactic: string;
  leaguePool: string[];
  starterIds: (string | Player | null)[];
  benchIds: (string | Player | null)[];
  hasSpun: boolean;
  reels: {
    legend: boolean;
    era?: string;
    leagueId: string;
    clubId: string | null;
    playerIds: (string | Player | null)[];
  }[];
  playerTactics?: PlayerTacticsConfig;
  teamStyle?: TeamStyleTweaks;
}

export function countDreamDraftPlayers(
  progress: Pick<DreamDraftProgress, 'starters' | 'bench'>,
): number {
  return [...progress.starters, ...progress.bench].filter((p) => p !== null).length;
}

export function serializeDreamDraft(progress: DreamDraftProgress): string {
  const stored: StoredDreamDraft = {
    opponentId: progress.opponentId,
    clubName: progress.clubName,
    managerTraitId: progress.managerTraitId,
    formation: progress.formation,
    tactic: progress.tactic,
    leaguePool: progress.leaguePool,
    starterIds: progress.starters.map(packPlayer),
    benchIds: progress.bench.map(packPlayer),
    hasSpun: progress.draft.hasSpun,
    reels: progress.draft.reels.map((r) => ({
      legend: r.isLegendSlot,
      ...(r.classicEra ? { era: r.classicEra } : {}),
      leagueId: r.leagueId,
      clubId: r.club?.id ?? null,
      playerIds: r.candidates.map(packPlayer),
    })),
    ...(progress.playerTactics ? { playerTactics: progress.playerTactics } : {}),
    ...(progress.teamStyle ? { teamStyle: progress.teamStyle } : {}),
  };
  return JSON.stringify(stored);
}

/**
 * `null` when the stored text is damaged. A place whose player is not known comes back empty, to be drawn
 * again: until v14.2.0 a made-up keeper was kept by his id alone, and the whole team was lost with him.
 */
export function parseDreamDraft(raw: string | null): DreamDraftProgress | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<StoredDreamDraft>;
    if (!s.formation || !(s.formation in FORMATIONS)) return null;
    if (!s.tactic || !(s.tactic in TACTICS)) return null;
    if (s.managerTraitId && !(s.managerTraitId in MANAGER_TRAITS)) return null;
    if (s.starterIds?.length !== 11 || s.benchIds?.length !== 5) return null;
    const starters = s.starterIds.map(unpackPlayer);
    const bench = s.benchIds.map(unpackPlayer);
    const men = (squad: (Player | null)[]) => squad.filter((p) => p !== null);
    const ids = [...men(starters), ...men(bench)].map((p) => p.id);
    if (ids.length === 0 || new Set(ids).size !== ids.length) return null;
    const placesKept = [...s.starterIds, ...s.benchIds].filter((v) => v !== null).length;
    const leaguePool = LEAGUES.map((l) => l.id).filter((id) => s.leaguePool?.includes(id));
    if (leaguePool.length === 0) return null;

    // (a wheel kept for a later place is not for the place that opened again)
    const reels: RouletteReelResult[] = (s.hasSpun && ids.length === placesKept ? (s.reels ?? []) : []).map((r, i) => ({
      reelIndex: i,
      isLegendSlot: r.legend,
      ...(r.era ? { classicEra: r.era as RouletteReelResult['classicEra'] } : {}),
      club: ALL_CLUBS_WITH_LEAGUE.find((c) => c.club.id === r.clubId)?.club ?? null,
      leagueId: r.leagueId as RouletteReelResult['leagueId'],
      candidates: men(r.playerIds.map(unpackPlayer)),
    }));
    const hasSpun = reels.some((r) => r.candidates.length > 0);

    const openStarter = starters.findIndex((p) => p === null);
    const openBench = bench.findIndex((p) => p === null);
    const completed = openStarter < 0 && openBench < 0;
    return {
      opponentId: String(s.opponentId ?? ''),
      clubName: String(s.clubName ?? ''),
      managerTraitId: (s.managerTraitId ?? null) as ManagerTraitId | null,
      formation: s.formation as FormationId,
      tactic: s.tactic as TacticId,
      leaguePool,
      starters,
      bench,
      draft: {
        currentSlotType: openStarter >= 0 ? 'starter' : 'bench',
        currentSlotIndex: openStarter >= 0 ? openStarter : completed ? 4 : openBench,
        hasSpun: hasSpun && !completed,
        reels: hasSpun && !completed ? reels : [],
        completed,
      },
      ...readSquadOrders({ playerTactics: s.playerTactics, teamStyle: s.teamStyle }, men(starters), men(bench)),
    };
  } catch {
    return null;
  }
}

export function storeDreamDraft(progress: DreamDraftProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DREAM_DRAFT_KEY, serializeDreamDraft(progress));
  } catch {
    // storage full or blocked: this visit still has the team in memory
  }
}

export function loadDreamDraft(): DreamDraftProgress | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseDreamDraft(window.localStorage.getItem(DREAM_DRAFT_KEY));
  } catch {
    return null;
  }
}
