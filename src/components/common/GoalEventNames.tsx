import type { MatchEvent } from '../../types/league';
import { PlayerNameButton } from './PlayerNameButton';
import { ResponsivePlayerName } from './ResponsivePlayerName';

interface GoalNameProps {
  event: MatchEvent;
  onSelectPlayer?: (playerId: string) => void;
  className?: string;
  squad?: readonly string[];
}

/**
 * The scorer sits right above the assist, closer than the 36px each of them takes on touch screens. The text
 * is lifted over those invisible areas, so a tap on a name always opens that name.
 */
function NameText({ name, squad }: { name: string; squad?: readonly string[] }) {
  return (
    <span className="relative z-[1]">
      <ResponsivePlayerName name={name} squad={squad} />
    </span>
  );
}

function GoalScorerName({ event, onSelectPlayer, className = '', squad }: GoalNameProps) {
  if (!event.scorerName) return null;
  return event.scorerId && onSelectPlayer ? (
    <PlayerNameButton onClick={() => onSelectPlayer(event.scorerId!)} className={className}>
      <NameText name={event.scorerName} squad={squad} />
    </PlayerNameButton>
  ) : (
    <span className={className}>
      <ResponsivePlayerName name={event.scorerName} squad={squad} />
    </span>
  );
}

function GoalAssistName({ event, onSelectPlayer, className = '', squad }: GoalNameProps) {
  if (!event.assistName) return null;
  return event.assistId && onSelectPlayer ? (
    <PlayerNameButton onClick={() => onSelectPlayer(event.assistId!)} className={className}>
      <NameText name={event.assistName} squad={squad} />
    </PlayerNameButton>
  ) : (
    <span className={className}>
      <ResponsivePlayerName name={event.assistName} squad={squad} />
    </span>
  );
}

/**
 * v12.91.0 one goal of the two-column scorer lists (last-match card, match record window): the minute, the
 * scorer, and "도움 이름" under the scorer on the same edge. The away column mirrors the home column.
 */
export function GoalEventLine({
  event,
  minute,
  side,
  minuteClass,
  scorerClass,
  assistClass,
  onSelectPlayer,
  squad,
}: {
  event: MatchEvent;
  minute: string;
  side: 'home' | 'away';
  minuteClass: string;
  scorerClass: string;
  assistClass: string;
  onSelectPlayer?: (playerId: string) => void;
  /** Names of the scoring side, to tell two players with one family name apart. */
  squad?: readonly string[];
}) {
  const minuteEl = <span className={`shrink-0 tabular-nums ${minuteClass}`}>{minute}</span>;
  return (
    <div className={`flex items-baseline gap-1.5 leading-4 ${side === 'away' ? 'justify-end text-right' : ''}`}>
      {side === 'home' && minuteEl}
      <div className="min-w-0">
        <div>
          <GoalScorerName event={event} onSelectPlayer={onSelectPlayer} className={scorerClass} squad={squad} />
        </div>
        {event.assistName && (
          <div className={`break-keep ${assistClass}`}>
            도움 <GoalAssistName event={event} onSelectPlayer={onSelectPlayer} className={assistClass} squad={squad} />
          </div>
        )}
      </div>
      {side === 'away' && minuteEl}
    </div>
  );
}
