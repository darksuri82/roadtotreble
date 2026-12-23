import { getClubManager } from '../data/aiManagers';
import {
  AFTER_REPLY,
  EX_FOLLOW_UPS,
  EX_PLAYER_SCRIPTS,
  HURT_THEM,
  HURT_US,
  PHONE_SCRIPT_CHANNEL,
  PRESS_OUTLETS,
  PRESS_SCRIPTS,
  RIVAL_FOLLOW_UPS,
  RIVAL_SCENES,
  RIVAL_SCRIPTS,
  type ExAfterCase,
  type ExPhoneCase,
  type PhoneFacts,
  type PhoneFollowUpScript,
  type PhonePressTopic,
  type PhoneScript,
  type PhoneStance,
  type PhoneStoryChannel,
  type PressPhoneCase,
  type RivalAfterCase,
  type RivalPhoneCase,
} from '../data/phoneScripts';
import { interpolateEventText } from '../data/managerEvents';
import { isTitleSettled } from '../data/managerEventGuards';
import type { ActiveManagerEvent, ManagerEventResolution, ManagerEventTemplate, PlayerConditionMap } from '../types/condition';
import type { DynastyCareerState } from '../types/dynasty';
import type { SeasonState } from '../types/game';
import type { Club, MatchResult } from '../types/league';
import type { ManagerMomentContext, MatchCompetition, NextFixtureContext } from '../types/managerMoment';
import type { ManagerInboxItem, ManagerInboxState, PhoneMood, PhoneNewsCue } from '../types/managerPhone';
import type { Player } from '../types/player';
import type { RivalryLastMeeting, RivalryMoment, RivalryMomentKind } from '../types/rivalry';
import type { StoryExPlayer, StoryRivalry } from '../types/storyContext';
import { pickSeededIndex } from '../utils/uiRandom';
import { clampMorale, getPlayerCondition } from './conditionEngine';
import { getPlayerAge } from './dynastyAgingEngine';
import { pushInboxItem, recordInboxAnswer, toPhoneText } from './managerPhoneEngine';
import { USER_CLUB_ID } from './matchEngine';
import { resolveOpponentMatchdayRoster } from './opponentMatchdayRoster';
import {
  describeRivalry,
  exPlayersInMatch,
  exPlayersInSquad,
  findCatalogClub,
  recordDynastyNarrative,
  recordedRound,
  resolveDuel,
  resolveRivalManager,
  tableBeforeRound,
} from './rivalryEngine';
import { sortStandings } from './standingsEngine';

/**
 * v13.1.0 who writes to the manager besides his own people: the next opponent's manager, an old pupil and the
 * papers. Rare on purpose, seeded by the match, and every number comes from the save.
 */
export const STORY_SEASON_CAP = 6;
export const STORY_CHANNEL_CAP: Readonly<Record<PhoneStoryChannel, number>> = { rival_manager: 3, former_player: 2, press: 3 };
/** Matches between two conversations; the one text after the match belongs to the conversation before it and only minds the season cap */
export const STORY_MIN_GAP = 3;
/** After this many matches without any of them, the first one with a reason writes */
const STORY_LONG_SILENCE = 12;
/** A reporter does not ask right after somebody else did */
const PRESS_QUESTION_GAP = 2;
/** From this part of the league on, papers that have asked nothing all season go before everybody else */
const PRESS_DUE_FROM = 2 / 3;
/** The table says little before this */
const TABLE_FROM_ROUND = 6;
const WIN_RUN = 4;
const LOSS_RUN = 3;
/** Runs worth a question when the papers have had none */
const DUE_WIN_RUN = 3;
const DUE_LOSS_RUN = 2;
const BIG_DEAL_M = 25;
const SMALL_CLUB_FROM_ROUND = 8;
const TITLE_RUN_IN = 6;
const YOUTH_MAX_AGE = 21;

/* ------------------------------------------------------------------------------------------- what was told */

// one entry per text: script, whom or what it was about, season
const toldKey = (id: string, about: string, season: number): string => `${id}|${about}|${season}`;
const toldParts = (state: ManagerInboxState): string[][] => (state.toldStories ?? []).map((s) => s.split('|'));

function isScriptTold(state: ManagerInboxState, id: string): boolean {
  return (state.toldStories ?? []).some((s) => s.startsWith(`${id}|`));
}

/** Has this channel already asked about `about` (in `season`, or ever) */
function wasAsked(state: ManagerInboxState, channel: PhoneStoryChannel, about: string, season?: number): boolean {
  return toldParts(state).some(
    ([id, who, s]) => PHONE_SCRIPT_CHANNEL.get(id) === channel && who === about && (season === undefined || Number(s) === season),
  );
}

function note(state: ManagerInboxState, channel: PhoneStoryChannel, key: string, matchIndex: number): ManagerInboxState {
  return {
    ...state,
    storyCount: { ...state.storyCount, [channel]: (state.storyCount?.[channel] ?? 0) + 1 },
    lastStoryAt: matchIndex,
    toldStories: [...(state.toldStories ?? []), key],
  };
}

const sentBy = (state: ManagerInboxState, channel: PhoneStoryChannel): number => state.storyCount?.[channel] ?? 0;
const sentInAll = (state: ManagerInboxState): number =>
  sentBy(state, 'rival_manager') + sentBy(state, 'former_player') + sentBy(state, 'press');

const isSeasonFull = (state: ManagerInboxState): boolean => sentInAll(state) >= STORY_SEASON_CAP;

/** Room for a new conversation */
function hasRoom(state: ManagerInboxState, channel: PhoneStoryChannel): boolean {
  // one of the six stays with the papers, or managers and old pupils would fill a season on their own
  const papers = channel !== 'press' && sentBy(state, 'press') === 0 ? 1 : 0;
  // a manager who wrote before the match has something to say after it
  const lastWord = channel === 'rival_manager' ? 1 : 0;
  return sentInAll(state) + papers + lastWord < STORY_SEASON_CAP && sentBy(state, channel) < STORY_CHANNEL_CAP[channel];
}

/* ----------------------------------------------------------------------------------------- choosing a script */

/** Two short picks from one seed would hang together (the last bit of the hash follows its letters): a long list first */
export const pickSpread = (length: number, seed: string): number => (length <= 1 ? 0 : pickSeededIndex(9973, seed) % length);

const BLANK = /\{(\w+)\}/g;
const BASE_WORDS = new Set(['teamName', 'managerName', 'opponentName']);

const blanksOf = (texts: readonly string[]): string[] => [
  ...new Set(texts.flatMap((t) => [...t.matchAll(BLANK)].map((m) => m[1]))),
];
const isTellable = (texts: readonly string[], facts: PhoneFacts): boolean =>
  blanksOf(texts).every((key) => BASE_WORDS.has(key) || facts[key] !== undefined);

interface ChosenScript {
  id: string;
  variantId?: string;
  mood: PhoneMood;
  facts: PhoneFacts;
}

/** The script that knows the most, or one nearly as good: two runs with the same story still read differently */
function pickScript<C>(
  state: ManagerInboxState,
  scripts: ReadonlyArray<PhoneScript<C, never>>,
  c: C,
  facts: PhoneFacts,
  seed: string,
): ChosenScript | null {
  const open = scripts
    .filter((s) => !isScriptTold(state, s.id) && s.fits(c))
    .map((s) => {
      const replies = Object.values(s.replies as Record<string, string>);
      return { s, replies, wordings: s.wordings.map((text, i) => ({ text, i })).filter((w) => isTellable([w.text, ...replies], facts)) };
    })
    .filter((o) => o.wordings.length > 0);
  if (open.length === 0) return null;
  const top = Math.max(...open.map((o) => o.s.weight));
  const pool = open.filter((o) => o.s.weight >= Math.max(1, top - 1));
  const { s, replies, wordings } = pool[pickSpread(pool.length, `${seed}|script`)];
  const wording = wordings[pickSpread(wordings.length, `${seed}|${s.id}`)];
  const used = blanksOf([wording.text, ...replies]).filter((key) => !BASE_WORDS.has(key));
  return {
    id: s.id,
    ...(wording.i > 0 ? { variantId: `w${wording.i + 1}` } : {}),
    mood: s.mood,
    facts: Object.fromEntries(used.map((key) => [key, facts[key]])),
  };
}

function pickFollowUp<C>(
  state: ManagerInboxState,
  scripts: ReadonlyArray<PhoneFollowUpScript<C>>,
  c: C,
  facts: PhoneFacts,
  seed: string,
): PhoneFollowUpScript<C> | null {
  const open = scripts.filter((s) => !isScriptTold(state, s.id) && s.fits(c) && isTellable([s.text], facts));
  if (open.length === 0) return null;
  const top = Math.max(...open.map((s) => s.weight));
  const pool = open.filter((s) => s.weight === top);
  return pool[pickSpread(pool.length, `${seed}|after`)];
}

/* --------------------------------------------------------------------------------------------- reading a case */

export interface PhoneStoryParams {
  inbox: ManagerInboxState;
  /** the season with the match just played already in it */
  season: SeasonState;
  dynasty: DynastyCareerState | null | undefined;
  match: MatchResult;
  competition: MatchCompetition;
  round: number;
  /** 'UCL 8강' under a text of the Champions League */
  roundLabel?: string;
  /** user matches played this season, the one just played included */
  matchIndex: number;
  outcome: 'W' | 'D' | 'L';
  context: ManagerMomentContext;
  squad: readonly Player[];
  isSmallClub: boolean;
  teamName: string;
  managerName: string;
  /** a regular question is due after this match: only what cannot wait goes first */
  isQuestionDue: boolean;
  /** knocks and form after the match just played; the season still holds those from before it */
  conditions?: PlayerConditionMap;
  seed: string;
}

/** Where the news stands today */
type PhoneNewsNow = Pick<PhoneNewsCue, 'season' | 'competition' | 'round'>;

const seasonOf = (p: Pick<PhoneStoryParams, 'season'>): number => p.season.seasonNumber ?? 1;

function clubOf(season: SeasonState | null | undefined, clubId: string | undefined): Club | undefined {
  if (!clubId) return undefined;
  return season?.clubs.find((c) => c.id === clubId) ?? season?.ucl?.clubs.find((c) => c.id === clubId);
}

/** The club a rival manager or an old player writes from; one that left our league or Europe is still a club */
export const findSenderClub = (season: SeasonState | null | undefined, clubId: string | undefined): Club | undefined =>
  clubOf(season, clubId) ?? (clubId ? findCatalogClub(clubId)?.club : undefined);

const opponentOf = (match: MatchResult): string => (match.homeTeamId === USER_CLUB_ID ? match.awayTeamId : match.homeTeamId);

/** '2 - 1' from our side, '1-2' from theirs */
const flipped = (score: string): string => score.split(' - ').reverse().join('-');
const FLIPPED_RESULT = { W: 'L', D: 'D', L: 'W' } as const;

/** '2승 1무', or '전승' when there is nothing else to count */
function recordText(w: number, d: number, l: number): string {
  if (d + l === 0) return '전승';
  if (w + d === 0) return '전패';
  if (w + l === 0) return '전부 무승부';
  return [w > 0 ? `${w}승` : '', d > 0 ? `${d}무` : '', l > 0 ? `${l}패` : ''].filter(Boolean).join(' ');
}

/** A transfer is worth a word only while the man still plays for them: not once he has moved on, or come (back) to us */
function withoutOldTransfers(p: PhoneStoryParams, dynasty: DynastyCareerState, clubId: string): DynastyCareerState {
  const { rivalries } = dynasty;
  const record = rivalries?.clubs[clubId];
  if (!rivalries || !record?.moments?.some((m) => m.k === 'hijack' || m.k === 'betrayal')) return dynasty;
  const roster = p.season.aiRosters[clubId] ?? p.season.ucl?.aiRosters[clubId];
  const isTheirs = (name: string | undefined): boolean =>
    !p.squad.some((pl) => pl.name === name) && (!roster || roster.some((pl) => pl.name === name));
  const moments = record.moments.filter((m) => (m.k !== 'hijack' && m.k !== 'betrayal') || isTheirs(m.n));
  return { ...dynasty, rivalries: { ...rivalries, clubs: { ...rivalries.clubs, [clubId]: { ...record, moments } } } };
}

/** Before a second leg the first one is half of the same story, not the last time they met */
function secondLegOf(next: NextFixtureContext, seasonNumber: number, last: RivalryLastMeeting | undefined): { c: 'ucl'; r: number } | undefined {
  const isFirstLeg = next.leg === 'second' && last?.c === 'ucl' && last.s === seasonNumber && last.r >= 9 && last.r % 2 === 1;
  return isFirstLeg ? { c: 'ucl', r: last.r + 1 } : undefined;
}

interface NextMatch {
  next: NextFixtureContext;
  club: Club;
  rivalry: StoryRivalry | undefined;
  /** every meeting of the run is on record (false in a save that is older than these records) */
  counted: boolean;
  /** the match just played was against this club too, and no first leg: nobody calls that night 'this season' */
  isAgain?: true;
  duel?: 'title' | 'top4';
  ourRank?: number;
  theirRank?: number;
  /** points between the two */
  gap?: number;
  /** league matches after it */
  left?: number;
}

function readNextMatch(p: PhoneStoryParams, dynasty: DynastyCareerState): NextMatch | null {
  const { season } = p;
  const next = p.context.next;
  const club = clubOf(season, next?.opponentId);
  if (!next || !club) return null;
  const about = secondLegOf(next, seasonOf(p), dynasty.rivalries?.clubs[club.id]?.last);
  const rivalry = describeRivalry({
    dynasty: withoutOldTransfers(p, dynasty, club.id),
    clubId: club.id,
    seasonNumber: seasonOf(p),
    cupName: season.cup?.meta.koreanName,
    ...(about ? { about } : {}),
  });
  const nextRound = season.currentRound + 1;
  const isLeague = next.kind === 'league';
  const duel = isLeague
    ? resolveDuel({
        table: tableBeforeRound(season.fixtures, nextRound),
        round: nextRound,
        totalRounds: season.totalRounds,
        opponentId: club.id,
      })
    : undefined;
  const table = sortStandings(season.standings);
  const ours = table.findIndex((r) => r.teamId === USER_CLUB_ID);
  const theirs = table.findIndex((r) => r.teamId === club.id);
  const hasTable = ours >= 0 && theirs >= 0 && table[ours].played >= TABLE_FROM_ROUND && p.competition !== 'ucl';
  return {
    next,
    club,
    rivalry,
    counted: dynasty.rivalries?.since === undefined,
    ...(!about && opponentOf(p.match) === club.id ? { isAgain: true as const } : {}),
    ...(duel === 'title' || duel === 'top4' ? { duel } : {}),
    ...(hasTable ? { ourRank: ours + 1, theirRank: theirs + 1, gap: Math.abs(table[ours].points - table[theirs].points) } : {}),
    ...(isLeague ? { left: Math.max(0, season.totalRounds - nextRound) } : {}),
  };
}

const isDefeat = (score: string): boolean => {
  const [us, them] = score.split(' - ').map(Number);
  return us < them;
};

/** The coming match as the man on the other bench sees it */
export function buildRivalCase(at: NextMatch, seasonNumber: number): { c: RivalPhoneCase; facts: PhoneFacts } {
  const { next, club, rivalry: r, counted } = at;
  const hisLead = next.aggregateLead === undefined ? undefined : 0 - next.aggregateLead;
  // a second leg won by the side that went out, or a shoot-out: the score names the wrong winner
  const prev = r?.prev && (!r.prev.settled || r.prev.result === (r.prev.settled === 'won' ? 'W' : 'L')) ? r.prev : undefined;
  const isHalfScore =
    r?.memory?.kind === 'ko_loss' && (r.memory.stage?.startsWith('UCL') || !r.memory.score || !isDefeat(r.memory.score));
  const hasRecord = r !== undefined && r.p > 0 && counted;
  const justNow = '며칠 전';
  const winsSince = HURT_US.includes(r?.memory?.kind)
    ? r?.memory?.sinceW
    : HURT_THEM.includes(r?.memory?.kind)
      ? r?.memory?.sinceL
      : undefined;
  return {
    c: {
      stage: r?.stage ?? 0,
      counted,
      p: r?.p ?? 0,
      w: r?.l ?? 0,
      d: r?.d ?? 0,
      l: r?.w ?? 0,
      goals: r ? r.gf + r.ga : 0,
      run: counted ? 0 - (r?.streak ?? 0) : 0,
      ...(prev ? { prev: { result: FLIPPED_RESULT[prev.result], isLeague: prev.comp === 'league' } } : {}),
      ...(r?.memory ? { memory: r.memory.kind } : {}),
      ...(winsSince !== undefined ? { isPaid: winsSince > 0 } : {}),
      ...(at.duel ? { duel: at.duel } : {}),
      next: {
        kind: next.kind,
        isFinal: next.isFinal === true,
        ...(next.leg ? { leg: next.leg } : {}),
        ...(hisLead !== undefined ? { hisLead } : {}),
      },
      ...(at.ourRank !== undefined ? { ourRank: at.ourRank, hisRank: at.theirRank } : {}),
      ...(at.left !== undefined ? { left: at.left } : {}),
      season: seasonNumber,
    },
    facts: {
      foe: club.name,
      ...(next.label && next.kind !== 'league' ? { next: next.label } : {}),
      ...(hisLead ? { agg: Math.abs(hisLead) } : {}),
      ...(at.ourRank !== undefined && at.theirRank !== undefined ? { ourRank: at.ourRank, hisRank: at.theirRank } : {}),
      ...(at.gap ? { gap: at.gap } : {}),
      ...(at.left ? { left: at.left } : {}),
      ...(hasRecord ? { p: r.p, nth: r.p + 1, w: r.l, l: r.w, goals: r.gf + r.ga, rec: recordText(r.l, r.d, r.w) } : {}),
      ...(hasRecord && Math.abs(r.streak) >= 2 ? { run: Math.abs(r.streak) } : {}),
      ...(prev ? { pWhen: at.isAgain ? justNow : prev.when, pStage: prev.stage, pScore: flipped(prev.score), pOurs: prev.score.replace(/ /g, '') } : {}),
      ...(r?.memory
        ? {
            mWhen: at.isAgain && r.memory.met === 0 ? justNow : r.memory.when,
            ...(r.memory.stage ? { mStage: r.memory.stage } : {}),
            ...(r.memory.score ? { mScore: flipped(r.memory.score) } : {}),
            ...(r.memory.score && !isHalfScore ? { ourScore: r.memory.score.replace(/ /g, '') } : {}),
            ...(r.memory.minute !== undefined ? { mMin: r.memory.minute } : {}),
            ...(r.memory.player ? { mMan: r.memory.player } : {}),
          }
        : {}),
    },
  };
}

function exFacts(ex: StoryExPlayer, club: Club, next?: NextFixtureContext): PhoneFacts {
  return {
    foe: club.name,
    apps: ex.apps,
    goals: ex.goals,
    assists: ex.assists,
    seasons: ex.seasons,
    gone: ex.leftWhen,
    ...(ex.vsUnknown ? {} : { vsGoals: ex.vsGoals }),
    ...(ex.feeM ? { fee: ex.feeM } : {}),
    ...(next?.label && next.kind !== 'league' ? { next: next.label } : {}),
  };
}

/** League matches in a row won (+) or lost (-), the last one first */
function leagueRun(season: SeasonState): number {
  const history = season.userMatchHistory ?? [];
  let run = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const m = history[i];
    const isHome = m.homeTeamId === USER_CLUB_ID;
    const diff = (isHome ? 1 : -1) * (m.homeGoals - m.awayGoals);
    if (diff === 0 || (run !== 0 && Math.sign(run) !== Math.sign(diff))) break;
    run += Math.sign(diff);
  }
  return run;
}

/** What this match settled between the two clubs, from our side: undefined unless it ended a knockout tie */
function settledTie(p: PhoneStoryParams, dynasty: DynastyCareerState, clubId: string): RivalryMomentKind | undefined {
  return momentsToday(p, dynasty, clubId).find((m) => m.k === 'ko_win' || m.k === 'ko_loss' || m.k === 'final_win' || m.k === 'final_loss')?.k;
}

function momentsToday(p: PhoneStoryParams, dynasty: DynastyCareerState, clubId: string): RivalryMoment[] {
  const round = recordedRound(p.match);
  return (dynasty.rivalries?.clubs[clubId]?.moments ?? []).filter(
    (m) => m.s === seasonOf(p) && m.c === p.competition && m.r === round,
  );
}

/** His score first; nothing when the goals of the night do not say who won (a shoot-out) */
function scoreFact(p: PhoneStoryParams, us: number, them: number): PhoneFacts {
  const onTheNight = us > them ? 'W' : us < them ? 'L' : 'D';
  return onTheNight === p.outcome ? { score: `${them}-${us}` } : {};
}

/* ------------------------------------------------------------------------------------------ sending a text */

type Sender = Pick<ManagerInboxItem, 'channel' | 'senderName' | 'playerId' | 'playerName' | 'clubId'>;

function send(
  p: PhoneStoryParams,
  channel: PhoneStoryChannel,
  sender: Omit<Sender, 'channel'>,
  about: string,
  content:
    | { script: ChosenScript; opponentName: string; stake?: PhoneFacts }
    | { followUp: { id: string; text: string; mood: PhoneMood }; facts: PhoneFacts; opponentName: string },
): ManagerInboxState {
  const base = {
    seasonNumber: seasonOf(p),
    round: p.round,
    competition: p.competition,
    ...(p.roundLabel ? { roundLabel: p.roundLabel } : {}),
    matchIndex: p.matchIndex,
    channel,
    ...sender,
    unread: true,
  };
  if ('script' in content) {
    const { script, stake } = content;
    const facts = { ...script.facts, ...stake };
    const asked = pushInboxItem(p.inbox, {
      ...base,
      status: 'open',
      mood: script.mood,
      templateId: script.id,
      ...(script.variantId ? { variantId: script.variantId } : {}),
      opponentName: content.opponentName,
      ...(Object.keys(facts).length > 0 ? { facts } : {}),
    });
    return { ...note(asked, channel, toldKey(script.id, about, seasonOf(p)), p.matchIndex), matchesSinceQuestion: 0 };
  }
  const { followUp, facts, opponentName } = content;
  const text = toPhoneText(
    interpolateEventText(followUp.text, {
      teamName: p.teamName,
      managerName: p.managerName,
      opponentName,
      rank: 1,
      streak: 2,
      facts,
    }),
  );
  const told = pushInboxItem(p.inbox, { ...base, status: 'info', mood: followUp.mood, text });
  return note(told, channel, toldKey(followUp.id, about, seasonOf(p)), p.matchIndex);
}

/** The question of `channel` that came right before the match just played */
function askedBefore(p: PhoneStoryParams, channel: PhoneStoryChannel): ManagerInboxItem | undefined {
  return p.inbox.items.find(
    (it) => it.channel === channel && it.templateId && it.seasonNumber === seasonOf(p) && it.matchIndex === p.matchIndex - 1,
  );
}

/* ----------------------------------------------------------------------------------------------- the channels */

function rivalAfterMatch(p: PhoneStoryParams, dynasty: DynastyCareerState): ManagerInboxState | null {
  const asked = askedBefore(p, 'rival_manager');
  const isHome = p.match.homeTeamId === USER_CLUB_ID;
  const oppId = opponentOf(p.match);
  const club = clubOf(p.season, oppId);
  if (!asked || asked.clubId !== oppId || !club || isSeasonFull(p.inbox)) return null;
  const us = isHome ? p.match.homeGoals : p.match.awayGoals;
  const them = isHome ? p.match.awayGoals : p.match.homeGoals;
  const tie = settledTie(p, dynasty, oppId);
  const late = momentsToday(p, dynasty, oppId).find((m) => m.k === (p.outcome === 'W' ? 'late_win' : 'late_loss'))?.m;
  const { pledge } = p.inbox;
  const { tie: askedTie, lead } = asked.facts ?? {};
  const wholeLead = askedTie !== 'second' ? us - them : typeof lead === 'number' ? lead + us - them : undefined;
  const c: RivalAfterCase = {
    // a tie settled by penalties has a winner, whatever the goals say
    result: FLIPPED_RESULT[p.outcome],
    stance: asked.status === 'answered' && pledge?.clubId === oppId && pledge.press === undefined ? pledge.stance : 'none',
    margin: Math.abs(us - them),
    goalless: us === 0 && them === 0,
    isLate: late !== undefined,
    ...(tie ? { tie: tie === 'ko_win' ? 'out' : tie === 'ko_loss' ? 'through' : 'cup' } : {}),
    ...(tie && wholeLead !== undefined ? { tieMargin: Math.abs(wholeLead) } : {}),
  };
  const facts: PhoneFacts = {
    foe: club.name,
    ...scoreFact(p, us, them),
    ...(late !== undefined ? { late } : {}),
  };
  const followUp = pickFollowUp(p.inbox, RIVAL_FOLLOW_UPS, c, facts, p.seed);
  if (!followUp) return null;
  return send(p, 'rival_manager', { senderName: asked.senderName, clubId: oppId }, oppId, { followUp, facts, opponentName: club.name });
}

interface PupilDay {
  club: Club;
  men: StoryExPlayer[];
  us: number;
  them: number;
  /** their result */
  result: 'W' | 'D' | 'L';
}

/** Our old pupils on the other side in the match just played */
function readPupilDay(p: PhoneStoryParams, dynasty: DynastyCareerState): PupilDay | null {
  const isHome = p.match.homeTeamId === USER_CLUB_ID;
  const club = clubOf(p.season, opponentOf(p.match));
  if (!club) return null;
  const result = FLIPPED_RESULT[p.outcome];
  // won on the night and out over two legs, or the other way round: no short text says that well
  const tie = settledTie(p, dynasty, club.id);
  if (tie && result !== (tie === 'ko_win' || tie === 'final_win' ? 'L' : 'W')) return null;
  const squadIds = new Set(p.squad.map((pl) => pl.id));
  return {
    club,
    men: exPlayersInMatch({ match: p.match, dynasty, seasonNumber: seasonOf(p), squadIds, moods: p.inbox.exMoods }),
    us: isHome ? p.match.homeGoals : p.match.awayGoals,
    them: isHome ? p.match.awayGoals : p.match.homeGoals,
    result,
  };
}

function exPlayerLastWord(p: PhoneStoryParams, dynasty: DynastyCareerState): ManagerInboxState | null {
  const asked = askedBefore(p, 'former_player');
  const day = asked && !isSeasonFull(p.inbox) ? readPupilDay(p, dynasty) : null;
  const writer = day?.men.find((e) => e.playerId === asked?.playerId);
  if (!asked || !day || !writer?.match || (writer.match.goals === 0 && writer.match.minutes < 45)) return null;
  const { club, us, them, result } = day;
  const c: ExAfterCase = {
    isGk: writer.isGk,
    isAttacker: writer.positionWord === '공격수' || writer.positionWord === '미드필더',
    goals: writer.match.goals,
    assists: writer.match.assists,
    result,
    conceded: us,
    mood: asked.status === 'answered' ? (p.inbox.exMoods?.[writer.playerId] ?? 'none') : 'none',
  };
  const facts: PhoneFacts = {
    foe: club.name,
    ...scoreFact(p, us, them),
    ...(writer.match.goals > 0 ? { scored: writer.match.goals } : {}),
    ...(us > 0 ? { conceded: us } : {}),
  };
  const followUp = pickFollowUp(p.inbox, EX_FOLLOW_UPS, c, facts, p.seed);
  if (!followUp) return null;
  const sender = { senderName: writer.name, playerId: writer.playerId, playerName: writer.name, clubId: club.id };
  return send(p, 'former_player', sender, writer.playerId, { followUp, facts, opponentName: club.name });
}

/** He had not written, and now he has a reason to */
function exPlayerAfterMatch(p: PhoneStoryParams, dynasty: DynastyCareerState): ManagerInboxState | null {
  const day = mayStart(p, 'former_player') ? readPupilDay(p, dynasty) : null;
  if (!day) return null;
  const { club, men, us, them, result } = day;
  const ex = men.find((e) => e.match && e.match.goals > 0 && !wasAsked(p.inbox, 'former_player', e.playerId)) ??
    men.find((e) => e.match && e.match.minutes >= 60 && e.apps >= 20 && !wasAsked(p.inbox, 'former_player', e.playerId));
  if (!ex?.match || (ex.match.goals === 0 && pickSpread(3, `${p.seed}|ex-after`) > 0)) return null;
  const c: ExPhoneCase = {
    ex,
    after: { goals: ex.match.goals, result, minutes: ex.match.minutes },
    weAreHome: p.match.homeTeamId === USER_CLUB_ID,
    isKnockout: false,
    isFinal: false,
  };
  const facts: PhoneFacts = {
    ...exFacts(ex, club),
    ...scoreFact(p, us, them),
    ...(ex.match.goals > 0 ? { scored: ex.match.goals } : {}),
  };
  const script = pickScript(p.inbox, EX_PLAYER_SCRIPTS, c, facts, p.seed);
  if (!script) return null;
  const sender = { senderName: ex.name, playerId: ex.playerId, playerName: ex.name, clubId: club.id };
  return send(p, 'former_player', sender, ex.playerId, { script, opponentName: club.name });
}

/** Nothing comes after it that a question could be answered before */
const isLastMatch = (p: PhoneStoryParams): boolean =>
  !p.context.next || (p.competition === 'league' && p.round >= p.season.totalRounds);

/** Room left, enough matches since the last conversation, and not everything told before the season is half over */
function mayStart(p: PhoneStoryParams, channel: PhoneStoryChannel, isBig = false): boolean {
  const { inbox, matchIndex } = p;
  if (!hasRoom(inbox, channel)) return false;
  if (inbox.lastStoryAt !== undefined && matchIndex - inbox.lastStoryAt < STORY_MIN_GAP) return false;
  const progress = Math.min(1, matchIndex / (p.season.totalRounds + 8));
  return sentInAll(inbox) < Math.floor(1.6 + progress * 5) + (isBig ? 1 : 0);
}

/** One chance in `odds`, or none left to chance when the phone has been silent for long */
function isWilling(p: PhoneStoryParams, odds: number, who: string): boolean {
  if (p.matchIndex - (p.inbox.lastStoryAt ?? 0) >= STORY_LONG_SILENCE) return true;
  return pickSpread(odds, `${p.seed}|${who}`) === 0;
}

function rivalBeforeMatch(p: PhoneStoryParams, at: NextMatch): ManagerInboxState | null {
  const { next, club, rivalry, duel } = at;
  const stage = rivalry?.stage ?? 0;
  const isKnockout = next.kind === 'ucl_knockout' || next.kind === 'cup';
  if (stage < 2 && !duel && !isKnockout) return null;
  if (wasAsked(p.inbox, 'rival_manager', club.id, seasonOf(p))) return null;
  const isBig = stage === 3 || next.isFinal === true || duel === 'title';
  if (!mayStart(p, 'rival_manager', isBig)) return null;
  // an early cup tie against a club that means nothing yet is no reason to write, now and then it is
  const odds = isBig ? 1 : stage === 2 || duel || next.isLateRound ? 2 : 4;
  if (!isWilling(p, odds, 'rival')) return null;
  const { c, facts } = buildRivalCase(at, seasonOf(p));
  const script = pickScript(p.inbox, RIVAL_SCRIPTS, c, facts, p.seed);
  if (!script) return null;
  const tie = next.isFinal ? 'final' : next.leg === 'second' ? 'second' : next.kind === 'cup' ? 'cup' : undefined;
  return send(p, 'rival_manager', { senderName: resolveRivalManager(club).title, clubId: club.id }, club.id, {
    script,
    opponentName: club.name,
    // what a bold answer is about: the league match, the tie or the trophy
    ...(tie ? { stake: { tie, ...(tie === 'second' && next.aggregateLead !== undefined ? { lead: next.aggregateLead } : {}) } } : {}),
  });
}

/** The eleven the engine would send out against us today */
const likelyEleven = (p: PhoneStoryParams, { next, club }: NextMatch): Player[] =>
  resolveOpponentMatchdayRoster({
    season: p.conditions ? { ...p.season, playerConditions: p.conditions } : p.season,
    competition: next.kind === 'league' ? 'league' : next.kind === 'cup' ? 'cup' : 'ucl',
    club,
    userStarters: p.squad,
    userBench: [],
  }).slice(0, 11);

function exPlayerBeforeMatch(p: PhoneStoryParams, at: NextMatch, dynasty: DynastyCareerState): ManagerInboxState | null {
  if (!mayStart(p, 'former_player')) return null;
  const { next, club } = at;
  // a man on their bench has nothing to announce: the talk is about facing each other
  const ex = exPlayersInSquad({
    roster: likelyEleven(p, at),
    dynasty,
    seasonNumber: seasonOf(p),
    squadIds: new Set(p.squad.map((pl) => pl.id)),
    moods: p.inbox.exMoods,
  }).find((e) => !wasAsked(p.inbox, 'former_player', e.playerId));
  if (!ex) return null;
  const isDear = ex.homegrown || ex.wonWithUs || ex.apps >= 30 || ex.goals >= 8;
  if (!isWilling(p, isDear ? 2 : 3, 'ex')) return null;
  const c: ExPhoneCase = {
    ex,
    weAreHome: next.isHome && next.isFinal !== true,
    isKnockout: next.isFinal !== true && (next.kind === 'cup' || (next.kind === 'ucl_knockout' && next.leg !== 'first')),
    isFinal: next.isFinal === true,
  };
  const script = pickScript(p.inbox, EX_PLAYER_SCRIPTS, c, exFacts(ex, club, next), p.seed);
  if (!script) return null;
  const sender = { senderName: ex.name, playerId: ex.playerId, playerName: ex.name, clubId: club.id };
  return send(p, 'former_player', sender, ex.playerId, { script, opponentName: club.name });
}

interface PressMoment {
  topic: PhonePressTopic;
  c: PressPhoneCase;
  facts: PhoneFacts;
  /** cannot wait for a quieter day */
  isEve: boolean;
}

/** Nobody from the papers has asked anything this season, and it is late in the league */
const isPressDue = (p: PhoneStoryParams): boolean =>
  sentBy(p.inbox, 'press') === 0 && p.season.currentRound >= p.season.totalRounds * PRESS_DUE_FROM;

function pressMoments(p: PhoneStoryParams, at: NextMatch | null, dynasty: DynastyCareerState): PressMoment[] {
  const { season, context, competition, match } = p;
  const isLeague = competition === 'league';
  const s = seasonOf(p);
  const rank = context.userRank;
  const next = context.next;
  const stage = at?.rivalry?.stage ?? 0;
  const past = (dynasty.seasonSnapshots ?? []).filter((snap) => snap.seasonNumber < s);
  const lastSeason = past.find((snap) => snap.seasonNumber === s - 1);
  const base = {
    season: s,
    stage,
    ...(at?.duel ? { duel: at.duel } : {}),
    met: at?.rivalry?.p ?? 0,
    run: 0,
    rank,
    ...(lastSeason ? { lastRank: lastSeason.finalLeagueRank } : {}),
    ...(next
      ? {
          next: {
            kind: next.kind,
            isFinal: next.isFinal === true,
            ...(next.leg ? { leg: next.leg } : {}),
            ...(next.aggregateLead !== undefined ? { ourLead: next.aggregateLead } : {}),
          },
        }
      : {}),
  };
  const ahead: PhoneFacts = {
    ...(at ? { foe: at.club.name } : {}),
    ...(next?.label && next.kind !== 'league' ? { next: next.label } : {}),
    ...(next?.aggregateLead ? { agg: Math.abs(next.aggregateLead) } : {}),
  };
  const out: PressMoment[] = [];
  const add = (topic: PhonePressTopic, c: Partial<PressPhoneCase>, facts: PhoneFacts, isEve = false): void => {
    out.push({ topic, c: { ...base, topic, ...c }, facts: { ...ahead, ...facts }, isEve });
  };

  if (next?.kind === 'ucl_knockout' || (next?.kind === 'cup' && (next.isLateRound || next.label?.endsWith('8강')))) {
    add('knockout', {}, {}, true);
  }
  if (at && (stage === 3 || at.duel) && next?.kind === 'league') {
    const r = at.rivalry;
    add(
      'rival_eve',
      {},
      {
        ...(at.ourRank !== undefined && at.theirRank !== undefined ? { rank: at.ourRank, foeRank: at.theirRank } : {}),
        ...(at.gap ? { gap: at.gap } : {}),
        ...(r && r.p >= 3 && at.counted ? { p: r.p, ourRec: recordText(r.w, r.d, r.l) } : {}),
      },
      true,
    );
  }
  const left = season.totalRounds - p.round;
  if (isLeague && left >= 1 && left <= TITLE_RUN_IN && rank <= 3 && !isTitleSettled(context)) {
    const gap = rank === 1 ? context.leadOverSecond : context.pointsBehindLeader;
    if (gap !== undefined && gap <= 6) add('title', { gap }, { left, ...(gap > 0 ? { gap } : {}) }, true);
  }
  // champions are no surprise any more, whatever the size of the ground
  const isSurprise = rank <= 4 && !past.some((snap) => snap.isLeagueChampion);
  if (isLeague && p.isSmallClub && p.round >= SMALL_CLUB_FROM_ROUND && isSurprise) add('small_club', {}, { rank });
  const pupils = p.squad.filter((pl) => (pl.isHomegrownYouth || pl.isYouthAcademy) && getPlayerAge(pl) <= YOUTH_MAX_AGE);
  for (const row of match.playerRatings ?? []) {
    const pupil = row.teamId === USER_CLUB_ID ? pupils.find((pl) => pl.id === row.playerId) : undefined;
    const isMom = match.momPlayerId === row.playerId;
    if (!pupil || !(row.goals >= 2 || isMom || (row.goals >= 1 && row.rating >= 7.8))) continue;
    add('youth', { youth: { goals: row.goals, isMom } }, { who: pupil.name, age: getPlayerAge(pupil), goals: row.goals });
    break;
  }
  if (isLeague) {
    const deal = [...(season.transferLog ?? [])]
      .filter((e) => e.seasonNumber === s && e.round === p.round - 1 && (e.kind === 'buy' || e.kind === 'sell') && (e.feeM ?? 0) >= BIG_DEAL_M)
      .sort((a, b) => (b.feeM ?? 0) - (a.feeM ?? 0))[0];
    if (deal) add('window', { deal: deal.direction }, { who: deal.playerName, fee: deal.feeM ?? 0 });
    const run = leagueRun(season);
    const isDue = isPressDue(p);
    if (run >= (isDue ? DUE_WIN_RUN : WIN_RUN)) add('win_run', { run }, { n: run });
    if (run <= -(isDue ? DUE_LOSS_RUN : LOSS_RUN)) add('slump', { run: -run }, { n: -run, rank });
  }
  return out;
}

function pressAsks(p: PhoneStoryParams, at: NextMatch | null, dynasty: DynastyCareerState): ManagerInboxState | null {
  if (!mayStart(p, 'press') || p.inbox.matchesSinceQuestion < PRESS_QUESTION_GAP) return null;
  const s = seasonOf(p);
  // two of three belong to the quiet weeks, the last one waits for a day that matters
  const isLastOne = sentBy(p.inbox, 'press') >= STORY_CHANNEL_CAP.press - 1;
  const isDue = isPressDue(p);
  const moments = pressMoments(p, at, dynasty).filter(
    (m) => !wasAsked(p.inbox, 'press', m.topic, s) && (m.isEve || isDue || (!p.isQuestionDue && !isLastOne)),
  );
  if (moments.length === 0 || (!isDue && !isWilling(p, 2, 'press'))) return null;
  const [asked] = moments.flatMap(({ topic, c, facts }) => {
    const script = pickScript(p.inbox, PRESS_SCRIPTS, c, facts, p.seed);
    return script ? [{ topic, script }] : [];
  });
  if (!asked) return null;
  const outlets = PRESS_OUTLETS[p.season.leagueId];
  const outlet = outlets[pickSpread(outlets.length, `${p.seed}|paper`)];
  return send(p, 'press', { senderName: `${outlet} 기자`, ...(at ? { clubId: at.club.id } : {}) }, asked.topic, {
    script: asked.script,
    opponentName: at?.club.name ?? '다음 상대',
  });
}

/** The run's rivals and old pupils with the match just played already counted. Read only: the reducer stores its own. */
function narrativeView(p: Pick<PhoneStoryParams, 'dynasty' | 'season' | 'squad'>): DynastyCareerState | null {
  if (!p.dynasty) return null;
  return recordDynastyNarrative({ dynasty: p.dynasty, season: p.season, squadIds: new Set(p.squad.map((pl) => pl.id)) });
}

/** What a man who had written before the match writes after it. Asks nothing, so it may come beside a scene too. */
export function sendLastWord(p: PhoneStoryParams): ManagerInboxState | null {
  const dynasty = narrativeView(p);
  if (!dynasty || p.context.isStoryMode) return null;
  return rivalAfterMatch(p, dynasty) ?? exPlayerLastWord(p, dynasty);
}

/** One text after a match without a scene, or null. After the last match only what was begun is finished: no questions. */
export function sendPhoneStory(p: PhoneStoryParams): ManagerInboxState | null {
  const dynasty = narrativeView(p);
  if (!dynasty || p.context.isStoryMode) return null;
  const answer = rivalAfterMatch(p, dynasty) ?? exPlayerLastWord(p, dynasty);
  if (answer || isLastMatch(p)) return answer;
  const at = readNextMatch(p, dynasty);
  return (
    (isPressDue(p) ? pressAsks(p, at, dynasty) : null) ??
    exPlayerAfterMatch(p, dynasty) ??
    (at ? (rivalBeforeMatch(p, at) ?? exPlayerBeforeMatch(p, at, dynasty)) : null) ??
    pressAsks(p, at, dynasty)
  );
}

/* ------------------------------------------------------------------------------------------ face to face */

/** What can be said to a man one has met twice, and who is no old enemy yet */
const THIRD_TIME_SCENES: ReadonlySet<string> = new Set(['rs_tunnel', 'rs_one_word']);

/** A scene of its own for a match against a club both sides remember, once a season */
export function pickRivalScene(p: PhoneStoryParams): { template: ManagerEventTemplate; facts: PhoneFacts; rivalBench?: ActiveManagerEvent['rivalBench'] } | null {
  const dynasty = narrativeView(p);
  if (!dynasty || p.context.isStoryMode || isLastMatch(p)) return null;
  const at = readNextMatch(p, dynasty);
  if (!at) return null;
  const stage = at.rivalry?.stage ?? 0;
  if (toldParts(p.inbox).some(([id, , s]) => id.startsWith('rs_') && Number(s) === seasonOf(p))) return null;
  const record = dynasty.rivalries?.clubs[at.club.id];
  const last = record?.last;
  // the last time they met, one of the two went out or lost a final
  const lastTie = (record?.moments ?? []).find(
    (m) => /^(final|ko)_/.test(m.k) && last && m.s === last.s && m.c === last.c && m.r === last.r,
  )?.k;
  const isKnockout = at.next.kind === 'cup' || at.next.kind === 'ucl_knockout';
  const isDue =
    lastTie?.startsWith('final') ||
    (stage >= 2 && (seasonOf(p) >= 2 || isKnockout || lastTie !== undefined)) ||
    (stage === 3 && at.duel !== undefined);
  // in the first season nobody is an old enemy yet, but the third meeting of a year is one to talk about
  const isThirdTime = seasonOf(p) === 1 && at.counted && (at.rivalry?.p ?? 0) >= 2;
  if (!isDue && !isThirdTime) return null;
  const { c, facts } = buildRivalCase(at, seasonOf(p));
  const lostFinal = record?.moments?.filter((m) => m.k === 'final_loss').at(-1);
  // the shelf is empty no longer once the same trophy has come home
  const isShelfFull = (dynasty.seasonSnapshots ?? []).some(
    (snap) => lostFinal && snap.seasonNumber > lostFinal.s && (lostFinal.c === 'ucl' ? snap.uclWon : snap.cupWon),
  );
  const open = RIVAL_SCENES.filter(
    (scene) =>
      (isDue || THIRD_TIME_SCENES.has(scene.template.id)) &&
      !(isShelfFull && scene.template.id === 'rs_empty_shelf') &&
      !isScriptTold(p.inbox, scene.template.id) &&
      scene.fits(c) &&
      isTellable([scene.template.prompt, ...scene.template.choices.map((choice) => choice.quote)], facts),
  );
  if (open.length === 0) return null;
  // a memory goes before everything that could be said to any old enemy
  const chosen = open.find((scene) => scene.isMemory) ?? open[pickSpread(open.length, `${p.seed}|scene`)];
  const openings = [chosen.template.prompt, ...(chosen.openings ?? [])].filter((text) => isTellable([text], facts));
  const template = { ...chosen.template, prompt: openings[pickSpread(openings.length, `${p.seed}|${chosen.template.id}`)] };
  // in the tunnel the other manager does the talking, so he is in the picture
  const rivalBench =
    template.id === 'rs_tunnel'
      ? {
          manager: getClubManager(at.club).name,
          primary: at.club.primaryColor,
          secondary: at.club.secondaryColor,
          ...(at.next.isFinal ? { neutral: true as const } : at.next.isHome ? {} : { away: true as const }),
        }
      : undefined;
  return { template, facts, ...(rivalBench ? { rivalBench } : {}) };
}

export function noteRivalScene(inbox: ManagerInboxState, templateId: string, clubId: string, seasonNumber: number): ManagerInboxState {
  return { ...inbox, toldStories: [...(inbox.toldStories ?? []), toldKey(templateId, clubId, seasonNumber)] };
}

/** What was said at the press conference before a rival is quoted like an answer on the phone */
export function quoteFromRivalScene(
  season: SeasonState,
  event: Pick<ActiveManagerEvent, 'templateId' | 'category'>,
  choiceId: string,
  resolution: ManagerEventResolution,
  now: PhoneNewsNow,
): (PhoneNewsCue & { light?: true }) | null {
  if (event.category !== 'press_conference' || !event.templateId.startsWith('rs_') || !season.managerInbox) return null;
  const told = toldParts(season.managerInbox).find(([id, , s]) => id === event.templateId && Number(s) === now.season);
  const club = clubOf(season, told?.[1]);
  if (!club) return null;
  const outlets = PRESS_OUTLETS[season.leagueId];
  return {
    id: `scene-${event.templateId}-${now.season}`,
    ...now,
    channel: 'press',
    stance: choiceId === 'bold' ? 'bold' : 'calm',
    ...(choiceId === 'light' ? { light: true as const } : {}),
    quote: toPhoneText(resolution.chosenQuote),
    who: outlets[pickSpread(outlets.length, `${event.templateId}|${club.id}|${now.season}`)],
    clubId: club.id,
    clubName: club.name,
    topic: 'rival_eve',
  };
}

/* ------------------------------------------------------------------------------- a word given, a word kept */

/** Team morale after the match a bold word was about */
export const PLEDGE_STAKES = { win: 2, loss: -1 } as const;
/** A kept word lifts a squad, but only a big answer of its own sets it on fire (+5) */
const PLEDGE_MORALE_CAP = 4;

function moveMorale(morale: number, delta: number): number {
  if (delta <= 0) return clampMorale(morale + delta);
  return Math.max(morale, Math.min(PLEDGE_MORALE_CAP, morale + delta));
}

export interface PledgeSettlement {
  inbox: ManagerInboxState;
  conditions: PlayerConditionMap;
  teamMorale: number;
}

type Side = 'W' | 'D' | 'L';
const SIDE_WORD: Readonly<Record<Side, string>> = { W: '승', D: '무', L: '패' };
const TIE_WORD: Readonly<Record<string, Readonly<Record<'W' | 'L', string>>>> = {
  second: { W: '진출', L: '탈락' },
  cup: { W: '진출', L: '탈락' },
  final: { W: '우승', L: '준우승' },
};

const sideOf = (diff: number): Side => (diff > 0 ? 'W' : diff < 0 ? 'L' : 'D');

/** The word was about the tie, when there was one: a second leg can be won on the night and lost over two */
function readPledgeResult(
  match: MatchResult,
  outcome: Side,
  asked: ManagerInboxItem | undefined,
  us: number,
  them: number,
): { side: Side; text: string } {
  const { tie, lead } = asked?.facts ?? {};
  const night = sideOf(us - them);
  const side = tie === 'second' && typeof lead === 'number' && !match.extraTime ? sideOf(lead + us - them) : outcome;
  const how = match.extraTime?.penalties ? '승부차기 ' : tie === 'second' ? '합계 ' : '';
  if (side === 'D' || !TIE_WORD[tie ?? '']) return { side, text: `${us}-${them} ${night === 'D' ? how : ''}${SIDE_WORD[side]}` };
  return { side, text: `${us}-${them} ${SIDE_WORD[night]} · ${how}${TIE_WORD[tie ?? ''][side]}` };
}

/**
 * The match a rival had been told about is over. Only a bold answer has a price: the squad heard it too.
 * Runs after every match, skipped ones included, so a word never waits for the wrong meeting.
 */
export function settlePledge(params: {
  inbox: ManagerInboxState;
  match: MatchResult;
  competition: MatchCompetition;
  outcome: Side;
  seasonNumber: number;
  squad: readonly Player[];
  conditions: PlayerConditionMap;
  teamMorale: number;
}): PledgeSettlement | null {
  const { inbox, match, competition, outcome, seasonNumber, squad, conditions, teamMorale } = params;
  const { pledge } = inbox;
  const isHome = match.homeTeamId === USER_CLUB_ID;
  const oppId = isHome ? match.awayTeamId : match.homeTeamId;
  if (!pledge || pledge.settled || pledge.season !== seasonNumber || pledge.clubId !== oppId) return null;
  const settled = { ...inbox, pledge: { ...pledge, settled: { competition, round: match.round } } };
  // a word to a reporter has had its price the moment it was said
  if (pledge.stance !== 'bold' || pledge.press !== undefined) return { inbox: settled, conditions, teamMorale };
  const us = isHome ? match.homeGoals : match.awayGoals;
  const them = isHome ? match.awayGoals : match.homeGoals;
  const asked = settled.items.find((it) => it.channel === 'rival_manager' && it.clubId === oppId && it.status === 'answered');
  const { side, text: result } = readPledgeResult(match, outcome, asked, us, them);
  const delta = side === 'W' ? PLEDGE_STAKES.win : side === 'L' ? PLEDGE_STAKES.loss : 0;
  const nextConditions: PlayerConditionMap = { ...conditions };
  let moved = 0;
  if (delta !== 0) {
    for (const player of squad) {
      const before = getPlayerCondition(conditions, player.id);
      const morale = moveMorale(before.morale, delta);
      moved += morale - before.morale;
      nextConditions[player.id] = { ...before, morale };
    }
  }
  const mean = squad.length > 0 ? moved / squad.length : 0;
  const applied = Math.round(mean) || Math.sign(mean);
  const items = settled.items.map((it) =>
    it === asked
      ? {
          ...it,
          facts: { ...it.facts, result },
          ...(delta !== 0 ? { outcomes: [{ label: '팀', delta: applied, ...(applied === 0 ? { note: '이미 최고' } : {}) }] } : {}),
        }
      : it,
  );
  return { inbox: { ...settled, items }, conditions: nextConditions, teamMorale: moveMorale(teamMorale, delta) };
}

/* ---------------------------------------------------------------------------------------------- our answers */

const TOPIC_BY_PREFIX: Readonly<Record<string, PhonePressTopic>> = {
  pr_win_: 'win_run',
  pr_slump_: 'slump',
  pr_window_: 'window',
  pr_eve_: 'rival_eve',
  pr_small_: 'small_club',
  pr_youth_: 'youth',
  pr_title_: 'title',
  pr_ko_: 'knockout',
};

export function pressTopicOf(scriptId: string | undefined): PhonePressTopic | undefined {
  const prefix = Object.keys(TOPIC_BY_PREFIX).find((k) => scriptId?.startsWith(k));
  return prefix ? TOPIC_BY_PREFIX[prefix] : undefined;
}

const MOOD_AFTER: Readonly<Record<PhoneStance, readonly [good: PhoneMood, bad: PhoneMood]>> = {
  calm: ['neutral', 'neutral'],
  silent: ['neutral', 'neutral'],
  bold: ['angry', 'angry'],
  warm: ['pleased', 'pleased'],
  edgy: ['stern', 'troubled'],
};

export const isPhoneStory = (item: Pick<ManagerInboxItem, 'templateId'>): boolean =>
  item.templateId !== undefined && PHONE_SCRIPT_CHANNEL.has(item.templateId);

/** Bold words move how a tier club is seen, up or down by one */
export function reputationMove(item: Pick<ManagerInboxItem, 'channel'>, stance: string, resolution: ManagerEventResolution): number {
  if (item.channel !== 'press' || stance !== 'bold') return 0;
  return resolution.riskSucceeded ? 1 : -1;
}

/** What the reply did in the dressing room: a line not read on this run yet, then the one read longest ago */
function pickReaction(told: readonly string[], key: string, seed: string): { text: string; told: string[] } | null {
  const lines = AFTER_REPLY[key];
  if (!lines) return null;
  const readAt = lines.map((_, i) => told.lastIndexOf(`${key}${i}`));
  const oldest = Math.min(...readAt);
  const open = readAt.flatMap((at, i) => (at === oldest ? [i] : []));
  const at = open[pickSpread(open.length, seed)];
  return { text: lines[at], told: [...told.filter((k) => k !== `${key}${at}`), `${key}${at}`] };
}

/** Stores the reply: the thread, the word to the rival, how the old pupil took it, and what the papers may quote */
export function recordStoryAnswer(params: {
  inbox: ManagerInboxState;
  item: ManagerInboxItem;
  stance: PhoneStance;
  resolution: ManagerEventResolution;
  now: PhoneNewsNow;
  reputationDelta?: number;
}): { inbox: ManagerInboxState; cue: PhoneNewsCue } {
  const { item, stance, now, reputationDelta } = params;
  const fail = params.resolution.riskSucceeded ? '' : '.fail';
  const reaction = pickReaction(params.inbox.toldStories ?? [], `${item.channel}.${stance}${fail}`, `${item.id}|${stance}`);
  const resolution = reaction ? { ...params.resolution, reactionText: reaction.text } : params.resolution;
  const answered = recordInboxAnswer(params.inbox, item.id, resolution);
  const isPress = item.channel === 'press';
  const mood = isPress && stance === 'bold' ? (resolution.riskSucceeded ? 'pleased' : 'stern') : MOOD_AFTER[stance][resolution.riskSucceeded ? 0 : 1];
  const topic = pressTopicOf(item.templateId);
  const quote = toPhoneText(resolution.chosenQuote);
  // a reporter who asked about a run or a youngster did not ask about the next opponent
  const isAboutClub = !isPress || topic === 'rival_eve' || topic === 'knockout';
  const isWordOnMatch =
    isPress && stance === 'bold' && (isAboutClub || quote.includes('다음 경기') || (item.opponentName !== undefined && quote.includes(item.opponentName)));
  const inbox: ManagerInboxState = {
    ...answered,
    ...(reaction ? { toldStories: reaction.told } : {}),
    items: answered.items.map((it) => (it.id === item.id ? { ...it, mood, ...(reputationDelta ? { reputationDelta } : {}) } : it)),
    ...(item.channel === 'rival_manager' && item.clubId && (stance === 'calm' || stance === 'bold' || stance === 'silent')
      ? { pledge: { clubId: item.clubId, stance, season: item.seasonNumber } }
      : isWordOnMatch && item.clubId
        ? { pledge: { clubId: item.clubId, stance: 'bold' as const, season: item.seasonNumber, press: quote } }
        : {}),
    ...(item.channel === 'former_player' && item.playerId && (stance === 'warm' || stance === 'edgy')
      ? { exMoods: { ...answered.exMoods, [item.playerId]: stance } }
      : {}),
  };
  return {
    inbox,
    cue: {
      id: item.id,
      ...now,
      channel: item.channel as PhoneNewsCue['channel'],
      stance,
      quote,
      who: isPress ? item.senderName.replace(/ 기자$/, '') : item.senderName,
      ...(item.clubId ? { clubId: item.clubId } : {}),
      ...(isAboutClub && item.opponentName ? { clubName: item.opponentName } : {}),
      ...(item.playerId ? { playerId: item.playerId } : {}),
      ...(topic ? { topic } : {}),
    },
  };
}

export const PENDING_PHONE_NEWS_LIMIT = 3;
const PHONE_NEWS_CHANNELS: ReadonlySet<unknown> = new Set<unknown>(['rival_manager', 'former_player', 'press']);

/** A save from anywhere: only complete answers wait for their article; undefined when none is left */
export function sanitizePhoneNews(raw: unknown): PhoneNewsCue[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const kept = (raw as unknown[]).filter((c): c is PhoneNewsCue => {
    if (typeof c !== 'object' || c === null) return false;
    const q = c as Record<keyof PhoneNewsCue, unknown>;
    return (
      [q.season, q.round].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
      [q.id, q.competition, q.stance, q.quote, q.who].every((t) => typeof t === 'string') &&
      PHONE_NEWS_CHANNELS.has(q.channel)
    );
  });
  return kept.length > 0 ? kept : undefined;
}

export function queuePhoneNews(waiting: readonly PhoneNewsCue[] | undefined, cue: PhoneNewsCue): PhoneNewsCue[] {
  return [cue, ...(waiting ?? []).filter((c) => c.id !== cue.id)].slice(0, PENDING_PHONE_NEWS_LIMIT);
}
