import type { MatchEvent } from '../../types/league';
import { PlayerNameButton } from './PlayerNameButton';
import { ResponsivePlayerName } from './ResponsivePlayerName';

interface GoalNameProps {
  event: MatchEvent;
  onSelectPlayer?: (playerId: string) => void;
  className?: string;
}

/** The scorer of one goal line. Keep it in one unit with the minute so a wrap never parts the two. */
export function GoalScorerName({ event, onSelectPlayer, className = '' }: GoalNameProps) {
  if (!event.scorerName) return null;
  const name = <ResponsivePlayerName name={event.scorerName} />;
  return event.scorerId && onSelectPlayer ? (
    <PlayerNameButton onClick={() => onSelectPlayer(event.scorerId!)} className={className}>
      {name}
    </PlayerNameButton>
  ) : (
    <span className={className}>{name}</span>
  );
}

/** "(assist)" as one piece: the brackets sit inside the touch box, so a short name leaves no hole in them. */
export function GoalAssistName({ event, onSelectPlayer, className = '' }: GoalNameProps) {
  if (!event.assistName) return null;
  const name = (
    <>
      (<ResponsivePlayerName name={event.assistName} />)
    </>
  );
  return event.assistId && onSelectPlayer ? (
    <PlayerNameButton
      onClick={() => onSelectPlayer(event.assistId!)}
      className={className}
      title={`도움 ${event.assistName}`}
    >
      {name}
    </PlayerNameButton>
  ) : (
    <span className={className} title={`도움 ${event.assistName}`}>
      {name}
    </span>
  );
}
