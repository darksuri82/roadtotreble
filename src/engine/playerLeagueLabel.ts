import { LEAGUE_LABELS } from '../types/player';
import type { Player } from '../types/player';
import { UCL_EXTERNAL_TEAMS } from './uclEngine';

const COUNTRY_BY_EXTERNAL_PLAYER = new Map<string, string>(
  UCL_EXTERNAL_TEAMS.flatMap((team) => team.roster.map((p) => [p.id, team.country] as const)),
);

/**
 * League a player comes from. Clubs outside the five leagues only play in the Champions League here and
 * their players all carry `epl` in the data, so those read "그리스 리그" from the club's country.
 */
export function playerLeagueLabel(player: Pick<Player, 'id' | 'leagueId'>): string {
  const country = COUNTRY_BY_EXTERNAL_PLAYER.get(player.id);
  return country ? `${country} 리그` : LEAGUE_LABELS[player.leagueId];
}
