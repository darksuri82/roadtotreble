import { useCallback, useRef, useState } from 'react';
import { getClubManager } from '../../data/aiManagers';
import { buildAiPlayerTacticsConfig } from '../../engine/aiPlayerTacticsEngine';
import type { AiPlayerTacticsPlan } from '../../engine/aiPlayerTacticsEngine';
import { applySlotSynergiesToStarters, calculateChemistry } from '../../engine/chemistryEngine';
import { adaptLiveRoleFamiliarity, resolveManagerCommandProfile } from '../../engine/managerCommandEngine';
import { readSquadOrders } from '../../engine/mixedTournamentSave';
import { applyPlayerTacticsEdit, sanitizeMpPlayerTactics } from '../../engine/mpTacticsSync';
import type { PlayerTacticsEdit } from '../../engine/mpTacticsSync';
import { buildAiTeamStyleTweaks, setTeamStyleAxisLevel } from '../../engine/teamStyleEngine';
import type { ManagerTraitId } from '../../types/game';
import type { Club, LiveHalftimeState, TacticId } from '../../types/league';
import type { Player } from '../../types/player';
import type {
  PlayerTacticsConfig,
  RoleFamiliarityMap,
  TeamStyleAxisId,
  TeamStyleTweaks,
} from '../../types/tactics';

/** v14.2 what my men are told in the Dream Match: roles, core axis, takers, substitution plan and style. */

type Squad = readonly (Player | null)[];

export interface DreamOrders {
  playerTactics: PlayerTacticsConfig | null;
  teamStyle: TeamStyleTweaks | null;
  roleFamiliarity: RoleFamiliarityMap | null;
}

const NOTHING_TOLD: DreamOrders = { playerTactics: null, teamStyle: null, roleFamiliarity: null };

const menOf = (squad: Squad) => squad.filter((p): p is Player => p !== null);

/** The orders a team brings, as a copy cleaned against its line-up. */
export function readDreamOrders(
  raw: { playerTactics?: unknown; teamStyle?: unknown; roleFamiliarity?: unknown },
  starters: Squad,
  bench: Squad,
): DreamOrders {
  return structuredClone({ ...NOTHING_TOLD, ...readSquadOrders(raw, menOf(starters), menOf(bench)) });
}

/** What the engine is told beside the line-up. A role given in the match beds in at the manager's own pace. */
export function dreamOrderContext(
  orders: DreamOrders,
  traitId: ManagerTraitId | null,
  log: LiveHalftimeState['interventionLog'],
) {
  return {
    playerTactics: orders.playerTactics,
    teamStyle: orders.teamStyle,
    roleFamiliarity: adaptLiveRoleFamiliarity(
      orders.roleFamiliarity ?? undefined,
      log,
      resolveManagerCommandProfile({ traitId }),
    ),
  };
}

/**
 * The orders of the team on screen. They belong to the team: a rematch or another opponent keeps them, another
 * team brings its own. The ref is ahead of the state within one click, because a role given during the match
 * and the order that plays it come together.
 */
export function useDreamOrders() {
  const [orders, setOrders] = useState<DreamOrders>(NOTHING_TOLD);
  const latest = useRef(orders);
  const teamRef = useRef<string | null>(null);

  const put = useCallback((next: DreamOrders) => {
    latest.current = next;
    setOrders(next);
  }, []);

  /** After every change of the line-up: a man who left hands back what he was told (not during a match). */
  const fit = useCallback(
    (starters: Squad, bench: Squad) => {
      const { playerTactics } = latest.current;
      if (!playerTactics) return;
      put({ ...latest.current, playerTactics: sanitizeMpPlayerTactics(playerTactics, starters, bench) });
    },
    [put],
  );

  const takeTeam = useCallback(
    (team: string, brought: DreamOrders | null, starters: Squad, bench: Squad) => {
      if (teamRef.current === team) {
        fit(starters, bench);
        return;
      }
      teamRef.current = team;
      put(brought ?? NOTHING_TOLD);
    },
    [fit, put],
  );

  /** The drafted team: always as it was kept on the device, or empty for a new draft. */
  const takeDraft = useCallback(
    (kept: DreamOrders | null) => {
      teamRef.current = null;
      put(kept ?? NOTHING_TOLD);
    },
    [put],
  );

  const edit = useCallback(
    (change: PlayerTacticsEdit, starters: Squad, bench: Squad, inMatch: boolean) => {
      const options = { includeBench: inMatch };
      const next = applyPlayerTacticsEdit(latest.current.playerTactics, change, starters, bench, options);
      put({ ...latest.current, playerTactics: sanitizeMpPlayerTactics(next, starters, bench, options) });
    },
    [put],
  );

  const setStyleAxis = useCallback(
    (axis: TeamStyleAxisId, level: number, tactic: TacticId) => {
      const teamStyle = setTeamStyleAxisLevel(tactic, latest.current.teamStyle ?? undefined, axis, level);
      put({ ...latest.current, teamStyle });
    },
    [put],
  );

  const resetStyle = useCallback(() => put({ ...latest.current, teamStyle: null }), [put]);

  return { orders, latest, takeTeam, takeDraft, fit, edit, setStyleAxis, resetStyle };
}

/**
 * The roles of the opponent as the engine reads them: it looks at a historical side with its cohesion already
 * on the men, at a side from the records as it is.
 */
export function dreamOpponentRolePlan(
  club: Club,
  starters: readonly Player[],
  formation = club.formation,
  tactic = club.defaultTactic,
): AiPlayerTacticsPlan {
  const { traitId, ovr } = getClubManager(club);
  const eleven = starters.slice(0, 11);
  return buildAiPlayerTacticsConfig({
    starters: club.id.startsWith('hist-')
      ? applySlotSynergiesToStarters(eleven, calculateChemistry(formation, eleven, tactic, traitId, ovr).slotSynergies)
      : eleven,
    formation,
    tactic,
    managerOvr: ovr,
    managerTraitId: traitId,
  });
}

/** What he told the men who are on now, for the pitch. */
export function dreamOpponentPlanNow(
  club: Club,
  starters: readonly Player[],
  halftime: LiveHalftimeState,
): { playerTactics: PlayerTacticsConfig; teamStyle: TeamStyleTweaks } {
  const change =
    halftime.phase === 'first_half'
      ? null
      : (halftime.fullMatchResult?.aiHalftimeAdjustment ?? halftime.aiHalftimeAdjustment);
  const changed = change?.updatedStarters ?? [];
  const eleven = changed.length >= 11 ? changed.slice(0, 11) : starters.slice(0, 11);
  const formation = halftime.fullMatchResult?.awayFormation ?? halftime.awayFormation;
  const tactic = halftime.fullMatchResult?.awayTactic ?? halftime.awayTactic;
  return {
    playerTactics: dreamOpponentRolePlan(club, eleven, formation, tactic).config,
    teamStyle: buildAiTeamStyleTweaks({ clubId: club.id, tactic, manager: getClubManager(club), roster: eleven }),
  };
}
