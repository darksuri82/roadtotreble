import { X } from 'lucide-react';
import { TOURNEY_STAGE_LABEL } from '../../engine/mixedTournamentEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { UserClubProfile } from '../../types/game';
import type { TourneyMatchRecord, TourneyScorer } from '../../types/mixedTournament';
import { formatManagerTitle } from '../../utils/managerTitle';
import { JerseySvg } from '../common/JerseySvg';
import { ResponsivePlayerName } from '../common/ResponsivePlayerName';
import { getTourneyTeamLabel, tourneyDecidedText } from './tourneyTeamLabel';
import type { TourneyTeamLabel } from './tourneyTeamLabel';

interface TourneyRecordProps {
  record: TourneyMatchRecord;
  userClub: UserClubProfile | null;
  userManagerName?: string | null;
}

function TeamSide({ team, won }: { team: TourneyTeamLabel | null; won: boolean }) {
  if (!team) return <div />;
  const isUser = team.id === USER_CLUB_ID;
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <JerseySvg {...team.kit} label={team.shortName} size={48} />
      <span
        className={`mt-1.5 break-keep text-sm font-extrabold leading-tight ${
          isUser ? 'text-emerald-300' : won ? 'text-white' : 'text-slate-300'
        }`}
      >
        {team.name}
      </span>
      <span className="mt-1 inline-flex flex-wrap items-center justify-center gap-1">
        {team.season && <span className="text-xs font-bold tabular-nums text-slate-300">{team.season}</span>}
        <span className={`hud-chip ${team.chipClass}`}>{team.chip}</span>
      </span>
      {team.managerName && (
        <span className="mt-1 break-keep text-[11px] text-slate-400">{formatManagerTitle(team.managerName)}</span>
      )}
    </div>
  );
}

/** Kits, names, managers and the score; a tie that went on shows how it was settled under the score. */
export function TourneyScoreboard({ record, userClub, userManagerName }: TourneyRecordProps) {
  const label = (id: string) => getTourneyTeamLabel(id, userClub, userManagerName);
  const decided = tourneyDecidedText(record);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-4">
      <TeamSide team={label(record.homeId)} won={record.winnerId === record.homeId} />
      <div className="flex flex-col items-center pt-1">
        <div className="font-display whitespace-nowrap text-4xl font-bold tabular-nums text-white">
          {record.homeGoals} <span className="text-slate-600">:</span> {record.awayGoals}
        </div>
        {decided && (
          <span className="mt-1 whitespace-nowrap rounded bg-purple-500/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-purple-200">
            {decided}
          </span>
        )}
      </div>
      <TeamSide team={label(record.awayId)} won={record.winnerId === record.awayId} />
    </div>
  );
}

function ScorerLine({ scorer, side, squad }: { scorer: TourneyScorer; side: 'home' | 'away'; squad: string[] }) {
  const isAway = side === 'away';
  return (
    <li className={`flex items-baseline gap-1.5 text-xs leading-5 ${isAway ? 'flex-row-reverse text-right' : ''}`}>
      <span
        className={`min-w-8 shrink-0 text-[11px] font-bold tabular-nums ${isAway ? 'text-sky-400' : 'text-emerald-400'}`}
      >
        {scorer.minute}'
      </span>
      <span className="min-w-0 break-keep font-bold text-slate-100">
        {scorer.name && <ResponsivePlayerName name={scorer.name} squad={squad} />}
        {scorer.ownGoal && (
          <span className="ml-1 whitespace-nowrap text-[11px] font-semibold text-rose-300">자책골</span>
        )}
        {scorer.penalty && (
          <span className="ml-1 whitespace-nowrap text-[11px] font-semibold text-slate-400">페널티킥</span>
        )}
      </span>
    </li>
  );
}

/** Both sides' goals in the order they fell. Nothing at all for a tie without goals. */
export function TourneyScorers({ record }: { record: TourneyMatchRecord }) {
  if (record.scorers.length === 0) return null;
  const of = (id: string) => record.scorers.filter((s) => s.teamId === id);
  return (
    <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
      {(['home', 'away'] as const).map((side) => {
        const goals = of(side === 'home' ? record.homeId : record.awayId);
        // two scorers with one family name are told apart on a phone
        const squad = [...new Set(goals.map((s) => s.name))];
        return (
          <ul key={side} className="min-w-0 space-y-0.5">
            {goals.map((s, i) => (
              <ScorerLine key={i} scorer={s} side={side} squad={squad} />
            ))}
          </ul>
        );
      })}
    </div>
  );
}

/** v14.0 the record of one finished tie, opened from the bracket or from a list of results. */
export function TourneyMatchDetailModal({
  record,
  userClub,
  userManagerName,
  onClose,
}: TourneyRecordProps & { onClose: () => void }) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[58] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${TOURNEY_STAGE_LABEL[record.stage]} 경기 기록`}
        className="modal-panel flex w-full max-w-md flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title modal-title--gold">{TOURNEY_STAGE_LABEL[record.stage]} · 경기 기록</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="modal-close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="modal-scroll min-h-0 flex-1 space-y-3 p-4">
          <TourneyScoreboard record={record} userClub={userClub} userManagerName={userManagerName} />
          <TourneyScorers record={record} />
        </div>
      </div>
    </div>
  );
}
