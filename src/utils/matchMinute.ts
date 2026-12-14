import type { MatchEvent } from '../types/league';

/** v12.56 an event's clock as the board shows it: `45+2'` in added time, `31'` otherwise. */
export function formatMatchEventMinute(ev: Pick<MatchEvent, 'minute' | 'addedMinute'>): string {
  const added = ev.addedMinute ?? 0;
  return added > 0 ? `${ev.minute}+${added}'` : `${ev.minute}'`;
}
