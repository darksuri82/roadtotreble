import { getClubManager } from '../data/aiManagers';
import type { SeasonNewsFeedState } from '../types/dynasty';
import type { GameState, SeasonState } from '../types/game';
import type { MatchResult } from '../types/league';
import type { PhoneNewsCue } from '../types/managerPhone';
import type { Player } from '../types/player';
import type { StoryContext, StoryQuote } from '../types/storyContext';
import { pressManagerTitle } from '../utils/managerTitle';
import { USER_CLUB_ID } from './matchEngine';
import { addCupRelationStory, addPhoneQuoteStory, computeUclNewsStep, formatUclNewsRoundLabel, type RoundStoryInput } from './newsEngine';
import { queuePhoneNews } from './narrativePhoneEngine';
import { confirmIntroductions } from './sideStoryEngine';
import { buildStoryContext, buildStoryPreview } from './storyContextEngine';
import { StoryDesk } from './storyDeskEngine';

/** v13.1.0 reads the save for the round's news: the match just played, the next one and what was said on the phone */

/** An answer nobody printed within this many rounds is no news any more */
const PHONE_QUOTE_ROUNDS = 2;

const squadOf = (state: GameState): Player[] => [...state.starters, ...state.bench].filter((p): p is Player => p !== null);

/** What our manager told this rival or a reporter, if this is the match it was about */
function wordOn(season: SeasonState, match: MatchResult, seasonNumber: number): Pick<StoryContext, 'pledge' | 'pressWord'> {
  const pledge = season.managerInbox?.pledge;
  const opponentId = match.homeTeamId === USER_CLUB_ID ? match.awayTeamId : match.homeTeamId;
  if (!pledge || pledge.clubId !== opponentId || pledge.season !== seasonNumber) return {};
  const { settled } = pledge;
  if (settled && (settled.competition !== (match.competition ?? 'league') || settled.round !== match.round)) return {};
  return pledge.press === undefined ? { pledge: pledge.stance } : { pressWord: pledge.press };
}

function contextOf(state: GameState, season: SeasonState, match: MatchResult, seasonNumber: number): StoryContext | null {
  const inUcl = match.competition === 'ucl' && season.ucl;
  const isLeague = (match.competition ?? 'league') === 'league';
  return buildStoryContext({
    match,
    clubName: state.userClub.name,
    managerName: state.manager.name,
    leagueId: season.leagueId,
    tier: state.clubTier,
    seasonNumber,
    totalRounds: season.totalRounds,
    standings: inUcl ? inUcl.standings : season.standings,
    fixtures: isLeague ? season.fixtures : undefined,
    clubs: inUcl ? inUcl.clubs : season.clubs,
    squad: squadOf(state),
    ucl: season.ucl,
    dynasty: state.dynasty,
    cupName: season.cup?.meta.koreanName,
    cup: season.cup,
    cupHistory: season.userCupMatchHistory,
    ...wordOn(season, match, seasonNumber),
    exMoods: season.managerInbox?.exMoods,
  });
}

function quoteOf(state: GameState, season: SeasonState, cue: PhoneNewsCue): RoundStoryInput['quotes'][number] {
  const rank = season.standings.findIndex((r) => r.teamId === USER_CLUB_ID) + 1;
  const quote: StoryQuote = {
    club: state.userClub.name,
    manager: pressManagerTitle(state.manager.name, state.userClub.name, cue.season),
    season: Math.min(3, Math.max(1, cue.season)) as 1 | 2 | 3,
    channel: cue.channel,
    stance: cue.stance,
    quote: cue.quote,
    who: cue.who,
    ...(cue.clubName ? { opp: cue.clubName } : {}),
    ...(cue.topic ? { topic: cue.topic } : {}),
    ...(cue.light ? { light: true as const } : {}),
    ...(rank > 0 ? { rank } : {}),
  };
  const rivalClub =
    cue.channel === 'rival_manager'
      ? [...season.clubs, ...(season.ucl?.clubs ?? [])].find((c) => c.id === cue.clubId)
      : undefined;
  const rival = rivalClub ? getClubManager(rivalClub)?.name : undefined;
  return { id: cue.id, quote, ...(rival ? { rivalManager: rival } : {}) };
}

/**
 * What our manager just said is in the papers at once, before the match it is about. `season` is the one after his
 * answer. A season without news yet keeps the words until its first round.
 */
export function printPhoneNews(state: GameState, season: SeasonState, cue: PhoneNewsCue): GameState {
  const feed = season.newsFeed;
  if (!feed?.lastGeneratedKey || state.storyMode) {
    return { ...state, season: { ...season, pendingPhoneNews: queuePhoneNews(season.pendingPhoneNews, cue) } };
  }
  const desk = new StoryDesk(state.dynasty?.newsDeck, cue.season);
  const inUcl = cue.competition === 'ucl' && season.ucl;
  const clubs = [...season.clubs, ...(season.ucl?.clubs ?? [])];
  const newsFeed = addPhoneQuoteStory(feed, {
    desk,
    quote: quoteOf(state, season, cue),
    round: inUcl ? computeUclNewsStep(season.ucl) : season.currentRound,
    ...(inUcl ? { roundLabel: formatUclNewsRoundLabel(inUcl) } : {}),
    competition: cue.competition === 'ucl' ? 'ucl' : 'league',
    leagueId: season.leagueId,
    userClubName: state.userClub.name,
    userClubColor: state.userClub.primaryColor,
    oppColor: clubs.find((c) => c.id === cue.clubId)?.primaryColor,
  });
  const newsDeck = desk.save();
  return {
    ...state,
    ...(state.dynasty && newsDeck ? { dynasty: { ...state.dynasty, newsDeck } } : {}),
    season: { ...season, newsFeed },
  };
}

export interface OpenRoundStory {
  input: RoundStoryInput;
  /** adds the cup night to a feed, when the opponent there was a rival or fielded an old pupil */
  withCupNight: (feed: SeasonNewsFeedState) => SeasonNewsFeedState;
  /** the deck to save, or null when no line was printed */
  savedDeck: () => Record<string, string> | null;
  /** the answers still waiting for their article */
  quotesLeft: (feed: SeasonNewsFeedState) => PhoneNewsCue[];
}

export function openRoundStory(
  state: GameState,
  season: SeasonState,
  now: {
    seasonNumber: number;
    competition: 'league' | 'ucl';
    round: number;
    match: MatchResult | null;
    /** the round already has its news: only a cup night can still be added */
    isWritten: boolean;
  },
): OpenRoundStory {
  const { seasonNumber, competition, round, match, isWritten } = now;
  const desk = new StoryDesk(state.dynasty?.newsDeck, seasonNumber);
  confirmIntroductions(desk, season.newsFeed?.items ?? []);
  const isStale = (cue: PhoneNewsCue): boolean =>
    cue.season !== seasonNumber || (cue.competition === competition && round - cue.round > PHONE_QUOTE_ROUNDS);
  const waiting = (season.pendingPhoneNews ?? []).filter((cue) => !isStale(cue));
  const rivalries = state.dynasty?.rivalries;
  const input: RoundStoryInput = {
    desk,
    match: match && !isWritten ? contextOf(state, season, match, seasonNumber) : null,
    preview:
      competition === 'league' && !isWritten && season.fixtures && round < season.totalRounds
        ? buildStoryPreview({
            clubName: state.userClub.name,
            managerName: state.manager.name,
            leagueId: season.leagueId,
            tier: state.clubTier,
            seasonNumber,
            round,
            totalRounds: season.totalRounds,
            standings: season.standings,
            fixtures: season.fixtures,
            clubs: season.clubs,
            aiRosters: season.aiRosters,
            squad: squadOf(state),
            dynasty: state.dynasty,
            cupName: season.cup?.meta.koreanName,
            cup: season.cup,
            cupHistory: season.userCupMatchHistory,
            exMoods: season.managerInbox?.exMoods,
          })
        : null,
    quotes: waiting.map((cue) => quoteOf(state, season, cue)),
    // a man on loan who went back is in the ledger only
    ...(state.dynasty
      ? { wasOurs: (playerId: string) => state.dynasty?.alumni?.[playerId] !== undefined || (state.dynasty?.dynastyPlayerLedger?.[playerId]?.apps ?? 0) > 0 }
      : {}),
    // a run older than these records may have met anybody before they began
    ...(rivalries && (rivalries.since ?? 1) === 1 ? { hasMet: (clubId: string) => (rivalries.clubs[clubId]?.p ?? 0) > 0 } : {}),
  };
  return {
    input,
    withCupNight: (feed) => {
      const cupMatch = season.userCupMatchHistory?.[season.userCupMatchHistory.length - 1];
      // the last cup match of the season is news on its own night only
      if (competition !== 'league' || !cupMatch || season.cup?.triggerRounds[cupMatch.round - 1] !== round) return feed;
      const story = contextOf(state, season, cupMatch, seasonNumber);
      if (!story) return feed;
      const opponentId = cupMatch.homeTeamId === USER_CLUB_ID ? cupMatch.awayTeamId : cupMatch.homeTeamId;
      return addCupRelationStory(feed, {
        desk,
        story,
        round,
        leagueId: season.leagueId,
        fixtureId: `s${seasonNumber}-${cupMatch.fixtureId}`,
        userClubColor: state.userClub.primaryColor,
        oppColor: season.clubs.find((c) => c.id === opponentId)?.primaryColor,
        squad: squadOf(state),
      });
    },
    savedDeck: () => desk.save(),
    quotesLeft: (feed) => {
      const printed = new Set(feed.items.map((it) => it.topicKey));
      return waiting.filter((cue) => !printed.has(`phone-quote-${cue.id}`));
    },
  };
}
