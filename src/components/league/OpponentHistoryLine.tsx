import { useMemo } from 'react';
import { describeRivalry, exPlayersInSquad } from '../../engine/rivalryEngine';
import { useGame } from '../../store/GameContext';
import type { Club } from '../../types/league';
import type { Player } from '../../types/player';
import type { RivalryStage } from '../../types/rivalry';
import type { StoryMeeting } from '../../types/storyContext';
import { keepScoreTogether } from '../../utils/numberFormat';

const STAGE_CHIP: Readonly<Record<RivalryStage, string>> = {
  0: '',
  1: 'border-sky-400/40 bg-sky-500/12 text-sky-200',
  2: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  3: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
};
const RESULT_WORD = { W: '승', D: '무', L: '패' } as const;

/** '2 - 1 승' · '2 - 2 승부차기 4 - 5 패': a shoot-out is no draw to the fans */
function previousResult({ score, result, settled, pens }: StoryMeeting): string {
  return pens && settled ? `${score} 승부차기 ${pens} ${settled === 'won' ? '승' : '패'}` : `${score} ${RESULT_WORD[result]}`;
}

/** v13.1.0: what lies between the two clubs, under the opponent's name (nothing when they are just another club) */
export function OpponentHistoryLine({ opponent, roster }: { opponent: Club; roster: readonly Player[] }) {
  const { state } = useGame();
  const { storyMode, dynasty, season, starters, bench } = state;
  const history = useMemo(() => {
    if (storyMode || !dynasty || !season) return null;
    const seasonNumber = season.seasonNumber ?? dynasty.currentSeasonNumber;
    const rivalry = describeRivalry({ dynasty, clubId: opponent.id, seasonNumber, cupName: season.cup?.meta.koreanName });
    const exPlayers = exPlayersInSquad({
      roster,
      dynasty,
      seasonNumber,
      squadIds: new Set([...starters, ...bench].flatMap((p) => (p ? [p.id] : []))),
      moods: season.managerInbox?.exMoods,
    });
    return rivalry && rivalry.stage > 0 ? { rivalry, exPlayers } : exPlayers.length > 0 ? { rivalry: null, exPlayers } : null;
  }, [storyMode, dynasty, season, starters, bench, opponent.id, roster]);
  if (!history) return null;
  const { rivalry, exPlayers } = history;
  const ex = exPlayers[0];
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-line bg-panel px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 tabular-nums">
      {rivalry && (
        <>
          <span className={`rounded border px-1.5 py-0.5 font-black whitespace-nowrap ${STAGE_CHIP[rivalry.stage]}`}>
            {rivalry.label}
          </span>
          <span className="whitespace-nowrap">
            {rivalry.since ? `시즌 ${rivalry.since}부터 ` : '상대 전적 '}
            <strong className="text-white">{`${rivalry.w}승 ${rivalry.d}무 ${rivalry.l}패`}</strong>
          </span>
          {rivalry.prev && (
            <span className="break-keep">
              {`${rivalry.prev.when} ${rivalry.prev.stage} `}
              <strong className="text-white">{keepScoreTogether(previousResult(rivalry.prev))}</strong>
            </span>
          )}
        </>
      )}
      {ex && (
        <span className="break-keep">
          옛 제자 <strong className="text-white">{ex.name}</strong>
          {` 우리 팀 ${ex.apps}경기${ex.goals > 0 ? ` ${ex.goals}골` : ''}${exPlayers.length > 1 ? ` 외 ${exPlayers.length - 1}명` : ''}`}
        </span>
      )}
    </div>
  );
}
