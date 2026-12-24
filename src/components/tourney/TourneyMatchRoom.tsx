import { ArrowLeft, Play, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import { calculateChemistry } from '../../engine/chemistryEngine';
import { getTourneyRoundHook } from '../../engine/tourneyRoundHooks';
import type { ManagerTraitId, PlayerSlotSynergy } from '../../types/game';
import type { MatchResult } from '../../types/league';
import type { TourneyRun } from '../../types/mixedTournament';
import type { Player, SubPosition } from '../../types/player';
import { createDefaultPlayerTacticsConfig } from '../../types/tactics';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { LiveMatchBroadcast } from '../league/LiveMatchBroadcast';
import { MatchDayTacticsRoom } from '../league/MatchDayTacticsRoom';
import { opponentRolePlan } from './knockoutMatch';
import { useKnockoutLiveMatch } from './useKnockoutLiveMatch';

export interface TourneyMatchRoomProps {
  /** status 'playing'; its `live` is a match to resume */
  run: TourneyRun;
  /** line-up edits and the live state at each period start; the arena stores them */
  onChange: (run: TourneyRun) => void;
  /** called once, the moment the match is decided */
  onFinish: (result: MatchResult) => void;
  onBack: () => void;
}

const NOTHING_SET = createDefaultPlayerTacticsConfig();

interface Inspected {
  player: Player;
  slotSubPosition?: SubPosition;
  slotSynergy?: PlayerSlotSynergy | null;
  managerTraitId?: ManagerTraitId | null;
  managerRating?: number;
}

/** v14.0 the user's own match of the tournament: the tactics room, then the pitch, then the result. */
export function TourneyMatchRoom({ run, onChange, onFinish, onBack }: TourneyMatchRoomProps) {
  const match = useKnockoutLiveMatch({ run, onChange, onFinish });
  const { tie, chemistry, override } = match;
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const rolePlan = useMemo(() => (tie ? opponentRolePlan(tie) : undefined), [tie]);
  const roundLine = useMemo(() => getTourneyRoundHook(run), [run]);

  const opponent = tie?.opponent ?? null;
  const oppSynergies = useMemo(
    () =>
      opponent && tie
        ? calculateChemistry(
            opponent.club.formation,
            opponent.starters,
            opponent.club.defaultTactic,
            tie.manager.traitId,
            tie.manager.ovr,
          ).slotSynergies
        : [],
    [opponent, tie],
  );

  if (!tie || !opponent || !chemistry) return null;
  if (override) return <LiveMatchBroadcast clubsById={match.clubsById} override={override} />;
  if (match.busy) return null;

  const { club, starters: oppStarters, bench: oppBench } = opponent;
  const inspectOpponent = (player: Player) => {
    const slot = oppStarters.findIndex((p) => p.id === player.id);
    setInspected({
      player,
      slotSubPosition: FORMATIONS[club.formation].slots[slot]?.subPosition,
      slotSynergy: Object.values(oppSynergies).find((s) => s.playerId === player.id) ?? null,
      managerTraitId: tie.manager.traitId,
      managerRating: tie.manager.ovr,
    });
  };
  const inspectMine = (player: Player, slotSubPosition?: SubPosition) => {
    const slot = match.starters.findIndex((p) => p.id === player.id);
    setInspected({
      player,
      slotSubPosition: slotSubPosition ?? FORMATIONS[match.formation].slots[slot]?.subPosition,
      slotSynergy: Object.values(chemistry.slotSynergies).find((s) => s.playerId === player.id) ?? null,
      managerTraitId: run.squad.manager.traitId,
    });
  };

  return (
    <div id="tourney-match-room" className="space-y-4">
      <button type="button" onClick={onBack} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
        <ArrowLeft className="h-3.5 w-3.5 text-slate-400" />
        <span>대진표 보기</span>
      </button>

      <MatchDayTacticsRoom
        opponent={club}
        opponentRoster={oppStarters}
        opponentHistory={
          roundLine ? (
            <p
              id="tourney-round-line"
              className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-slate-300 break-keep tabular-nums"
            >
              {roundLine}
            </p>
          ) : undefined
        }
        opponentManagerOverride={{ name: tie.manager.name, ovr: tie.manager.ovr, traitId: tie.manager.traitId }}
        isHome
        neutralVenue
        isolateFromGameContext
        headerBadge={tie.label}
        headerAccent="cup"
        bigKnockout={tie.bigMatch}
        activeTactic={match.tactic}
        defaultTactic={match.tactic}
        formation={match.formation}
        starters={match.starters}
        bench={match.bench}
        chemistry={chemistry}
        managerTraitId={run.squad.manager.traitId}
        opponentRolePlan={rolePlan}
        playerTactics={run.squad.playerTactics ?? NOTHING_SET}
        roleFamiliarity={run.squad.roleFamiliarity}
        onSetPlayerIndividualRole={(playerId, roleId) => match.editPlayerTactics({ kind: 'role', playerId, roleId })}
        onSetFocalPoint={(focalPoint) => match.editPlayerTactics({ kind: 'focal', focalPoint })}
        onSetSetPieceTaker={(setPiece, playerId) => match.editPlayerTactics({ kind: 'set_piece', setPiece, playerId })}
        onSetSubstitutionPolicy={(patch) => match.editPlayerTactics({ kind: 'sub_policy', patch })}
        onResetPlayerTactics={() => match.editPlayerTactics({ kind: 'reset' })}
        teamStyleControl={{
          tweaks: run.squad.teamStyle,
          onSetAxis: match.setStyleAxis,
          onReset: match.resetStyle,
        }}
        onSelectTactic={match.selectTactic}
        onChangeFormation={match.changeFormation}
        onSwapSquad={match.swapSquad}
        onAutoOptimize={match.autoOptimize}
        onInspectPlayer={inspectMine}
        onClickOpponentPlayerName={(playerId, ctx) => {
          if (ctx) {
            setInspected(ctx);
            return;
          }
          const found = match.playersById.get(playerId);
          if (found) inspectOpponent(found);
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="tourney-live-btn"
            type="button"
            onClick={match.start}
            className="btn-primary min-h-11 gap-2 px-5 py-2.5 text-xs sm:text-sm"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>2D 실황</span>
          </button>
          <button
            id="tourney-skip-btn"
            type="button"
            onClick={match.skip}
            className="btn-ghost min-h-11 border-amber-400/50 px-4 py-2.5 text-xs text-amber-200 hover:bg-amber-500/10 sm:text-sm"
          >
            <Zap className="h-4 w-4 text-amber-300" />
            <span>경기 스킵</span>
          </button>
        </div>
      </MatchDayTacticsRoom>

      {oppBench.length > 0 && (
        <div className="space-y-2.5 rounded-lg border border-line bg-panel p-4">
          <h4 className="hud-title hud-title--gold text-xs break-keep">
            {club.name} 벤치 ({oppBench.length}명)
          </h4>
          <div className="flex flex-wrap gap-2">
            {oppBench.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => inspectOpponent(p)}
                className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-slate-200 transition-colors duration-150 hover:border-amber-400/50 hover:bg-hover hover:text-amber-200 cursor-pointer"
              >
                <span className="rounded bg-slate-400/10 px-1 py-px font-mono text-[10px] font-bold text-slate-400">
                  {p.mainPositions[0]}
                </span>
                <span className="font-bold">{p.name}</span>
                <span className="font-mono font-black tabular-nums text-amber-300">{p.ovr}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {inspected && (
        <PlayerDetailModal {...inspected} ignoreSeasonCondition onClose={() => setInspected(null)} />
      )}
    </div>
  );
}
