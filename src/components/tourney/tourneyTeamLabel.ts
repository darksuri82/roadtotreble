import { resolveTourneyTeam } from '../../engine/mixedTournamentEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import type { UserClubProfile } from '../../types/game';
import type { Club, JerseyPattern, MatchResult } from '../../types/league';
import type { TourneyMatchRecord, TourneyTeamKind } from '../../types/mixedTournament';

/** v14.0 everything a tournament screen writes about one team, from its id alone. */
export interface TourneyTeamLabel {
  id: string;
  kind: TourneyTeamKind;
  /** for sentences: '14-15 FC 바르셀로나', '1970s 올스타 베스트 11', '아스널' */
  fullName: string;
  /** without the season and without what the chip already says: 'FC 바르셀로나', '올스타' */
  name: string;
  shortName: string;
  /** '14-15', '1970s', or null for a current club and the user */
  season: string | null;
  /** 현역 / 역대 / 베스트 11 / 내 팀 */
  chip: string;
  chipClass: string;
  managerName: string | null;
  kit: { primaryColor: string; secondaryColor: string; pattern: JerseyPattern };
}

const KIND_CHIP: Record<TourneyTeamKind, { chip: string; chipClass: string }> = {
  user: { chip: '내 팀', chipClass: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300' },
  current: { chip: '현역', chipClass: 'border-sky-400/30 bg-sky-500/10 text-sky-300' },
  historical: { chip: '역대', chipClass: 'border-amber-400/35 bg-amber-500/12 text-amber-300' },
  era: { chip: '베스트 11', chipClass: 'border-purple-400/35 bg-purple-500/12 text-purple-300' },
};

const PREVIEW_KIT: TourneyTeamLabel['kit'] = { primaryColor: '#10b981', secondaryColor: '#064e3b', pattern: 'solid' };

const cache = new Map<string, TourneyTeamLabel | null>();

function readOpponent(id: string): TourneyTeamLabel | null {
  const team = resolveTourneyTeam(id);
  if (!team) return null;
  const { club, seasonLabel, kind } = team;
  const afterSeason =
    seasonLabel && club.name.startsWith(`${seasonLabel} `) ? club.name.slice(seasonLabel.length + 1) : club.name;
  return {
    id,
    kind,
    fullName: club.name,
    name: kind === 'era' ? afterSeason.replace(/ 베스트 11$/, '') : afterSeason,
    shortName: club.shortName,
    season: seasonLabel,
    ...KIND_CHIP[kind],
    managerName: team.managerName || null,
    kit: {
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      pattern: club.pattern ?? 'solid',
    },
  };
}

/** `userClub` null (the preview of a draw) writes '내 팀'. `null` only for an id the game does not know. */
export function getTourneyTeamLabel(
  id: string,
  userClub: UserClubProfile | null,
  userManagerName?: string | null,
): TourneyTeamLabel | null {
  if (id === USER_CLUB_ID) {
    const name = userClub?.name.trim() || '내 팀';
    return {
      id,
      kind: 'user',
      fullName: name,
      name,
      shortName: userClub?.shortName ?? '내 팀',
      season: null,
      ...KIND_CHIP.user,
      managerName: userManagerName?.trim() || null,
      kit: userClub
        ? { primaryColor: userClub.primaryColor, secondaryColor: userClub.secondaryColor, pattern: userClub.pattern }
        : PREVIEW_KIT,
    };
  }
  const known = cache.get(id);
  if (known !== undefined) return known;
  const label = readOpponent(id);
  cache.set(id, label);
  return label;
}

/** '연장', '승부차기 4-3' or null: how a tie that went past ninety minutes was settled. */
export function tourneyDecidedText(record: Pick<TourneyMatchRecord, 'extraTime' | 'penalties'>): string | null {
  if (record.penalties) return `승부차기 ${record.penalties.home}-${record.penalties.away}`;
  return record.extraTime ? '연장' : null;
}

/** The two teams of the user's match as the shared match windows look them up (by the ids in the record). */
export function tourneyClubsById(result: MatchResult, opponentId: string, userClub: UserClubProfile): Record<string, Club> {
  const opponent = resolveTourneyTeam(opponentId)?.club;
  if (!opponent) return {};
  const userIsHome = result.homeTeamId === USER_CLUB_ID;
  const user: Club = {
    id: USER_CLUB_ID,
    ...userClub,
    formation: userIsHome ? result.homeFormation : result.awayFormation,
    defaultTactic: userIsHome ? result.homeTactic : result.awayTactic,
    // the windows show the match, not the ratings
    att: 0,
    mid: 0,
    def: 0,
    topScorers: ['', '', ''],
    isUser: true,
  };
  return { [USER_CLUB_ID]: user, [opponent.id]: opponent };
}
