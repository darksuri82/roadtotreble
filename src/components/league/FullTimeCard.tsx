import { Star } from 'lucide-react';
import { listFullTimeScorers, pickTopRated, resolveFullTimeWord } from '../../engine/fullTimeCard';
import type { MatchEvent, MatchResult } from '../../types/league';
import { MomNameRating } from '../common/MomNameRating';

function ScorerColumn({ events, teamId, right = false }: { events: readonly MatchEvent[]; teamId: string; right?: boolean }) {
  const rows = listFullTimeScorers(events, teamId);
  return (
    <ul className={`min-w-0 space-y-0.5 ${right ? 'text-left' : 'text-right'}`}>
      {rows.map((r) => (
        <li key={`${r.ownGoal}:${r.name}`} className="break-keep text-slate-200">
          <span className="font-semibold">{r.name}</span>
          {r.ownGoal && <span className="text-slate-400"> 자책골</span>}{' '}
          <span className="whitespace-nowrap text-slate-400 tabular-nums">{r.minutes}</span>
        </li>
      ))}
    </ul>
  );
}

/** v15.6 the final whistle on one card: the result, both sides' scorers, the MOM, my best three and what my tactic did. */
export function FullTimeCard({
  homeId,
  awayId,
  homeGoals,
  awayGoals,
  myTeamId,
  events,
  result,
  tacticMark,
}: {
  homeId: string;
  awayId: string;
  homeGoals: number;
  awayGoals: number;
  myTeamId: string;
  events: readonly MatchEvent[];
  result: MatchResult;
  tacticMark?: { label: string; mine: number; theirs: number } | null;
}) {
  const iAmHome = homeId === myTeamId;
  const word = resolveFullTimeWord(
    iAmHome ? homeGoals : awayGoals,
    iAmHome ? awayGoals : homeGoals,
    result.extraTime?.penalties?.winnerTeamId ?? null,
    myTeamId,
  );
  const tone = word.endsWith('승리') ? 'text-emerald-300' : word.endsWith('패배') ? 'text-rose-300' : 'text-slate-200';
  const best = pickTopRated(result.playerRatings, myTeamId);
  return (
    <div id="full-time-card" className="pop-in space-y-2.5 rounded-lg bg-canvas px-3 py-3 text-xs sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className={`text-lg font-black leading-none sm:text-xl ${tone}`}>{word}</span>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-amber-200">
          <Star className="h-3.5 w-3.5 shrink-0 fill-current text-amber-300" aria-hidden />
          <span className="break-keep">
            MOM <MomNameRating name={result.momPlayerName} rating={result.momRating} />
          </span>
        </span>
      </div>
      {homeGoals + awayGoals > 0 && (
        <div className="grid grid-cols-[1fr_1px_1fr] gap-3 text-[11px]">
          <ScorerColumn events={events} teamId={homeId} />
          <span className="bg-line" aria-hidden />
          <ScorerColumn events={events} teamId={awayId} right />
        </div>
      )}
      {best.length > 0 && (
        <div className="flex min-w-0 flex-col gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] sm:flex-row sm:items-center">
          <span className="font-semibold text-slate-400 whitespace-nowrap">내 팀 평점</span>
          {/* three even columns on a phone: the three marks stand on one line under the names */}
          <div className="grid min-w-0 grid-cols-3 gap-x-2 sm:flex sm:gap-x-3">
            {best.map((r) => (
              <span key={r.playerId} className="flex min-w-0 flex-col justify-between break-keep text-slate-200 sm:flex-row sm:gap-x-1">
                <span>{r.playerName}</span>
                <strong className="font-display text-emerald-300 tabular-nums">{r.rating.toFixed(1)}</strong>
              </span>
            ))}
          </div>
        </div>
      )}
      {tacticMark && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px]">
          <span className="font-semibold text-slate-400 whitespace-nowrap">내 전술</span>
          <span className="whitespace-nowrap text-slate-200">
            {tacticMark.label} <strong className="font-display text-emerald-300 tabular-nums">{tacticMark.mine}번</strong>
          </span>
          <span className="whitespace-nowrap text-slate-400 tabular-nums">상대 {tacticMark.theirs}번</span>
        </div>
      )}
    </div>
  );
}
