import type {
  ChronicleCard,
  ChronicleCardId,
  ChronicleExFact,
  ChronicleLateFact,
  ChronicleMatchFact,
  ChronicleRivalFact,
  ChronicleSigningFact,
  SeasonChronicleFacts,
} from '../types/chronicle';
import type { ClubTier } from '../types/clubBusiness';
import type {
  DynastyCareerState,
  DynastyPlayerCareerRecord,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
} from '../types/dynasty';
import type { SeasonState } from '../types/game';
import type { MatchCompetitionType, MatchEvent, MatchResult } from '../types/league';
import type { RivalryMoment, RivalryMomentKind } from '../types/rivalry';
import { josa, josaOf } from '../utils/josa';
import { pressManagerTitle } from '../utils/managerTitle';
import { cupLeagueRoundOf } from '../utils/matchStage';
import { getBoardTarget, isClubTier } from './clubTierEngine';
import { isStrictFranchiseStar } from './dynastyHallOfFameEngine';
import { USER_CLUB_ID } from './matchEngine';
import {
  findCatalogClub,
  findCatalogClubByName,
  isOwnGoal,
  listRivals,
  meetingStageText,
  readMeeting,
  recordedRound,
  resolveRivalManager,
  type MeetingFacts,
} from './rivalryEngine';

/**
 * v13.1.0 「기행록」. A season leaves a few facts in its snapshot (`collectSeasonChronicleFacts`); the cards are
 * written from them and from the career ledger when the screen opens (`buildChronicleCards`). The epilogue reads the
 * same picks (`findChronicleStories`), so the two never tell one story in two ways.
 */

const LATE_MINUTE = 85;
/** Lists this short are complete: a player who is not on one had no such goal that season */
const LATE_CAP = 5;
const BIG_CAP = 6;
const FACTS_BUDGET = 2000;

/* ------------------------------------------------------------------------------------- collecting a season */

export interface CollectChronicleParams {
  season: SeasonState;
  dynasty?: DynastyCareerState | null;
  /** starters and bench at the end of the season */
  squad: readonly ({ id: string } | null | undefined)[];
  clubTier?: ClubTier | null;
}

interface PlayedMatch {
  match: MatchResult;
  meeting: MeetingFacts;
  order: number;
  oppName: string;
  isFinal: boolean;
  isKnockout: boolean;
  stage?: string;
  /** the second leg of a tie that sent us out, whatever this one match ended in */
  wentOut: boolean;
}

function stageTextOf(match: MatchResult, meeting: MeetingFacts, cupName: string, isFinal: boolean): string | undefined {
  if (meeting.competition === 'league') return undefined;
  if (isFinal) return meeting.competition === 'cup' ? `${cupName} 결승` : 'UCL 결승';
  const leg = /leg([12])$/.exec(match.fixtureId)?.[1];
  return `${meetingStageText(meeting.competition, match.round, cupName)}${leg ? ` ${leg}차전` : ''}`;
}

/** Did a two-legged tie end against us on this night */
function wentOutHere(season: SeasonState, match: MatchResult, opponentId: string): boolean {
  if (!/^ucl-.*leg2$/.test(match.fixtureId)) return false;
  const ties = Object.values(season.ucl?.ties ?? {}).flat();
  const tie = ties.find(
    (t) => match.fixtureId.startsWith(`ucl-${t.stage}-`) && [t.teamAId, t.teamBId].includes(USER_CLUB_ID) && [t.teamAId, t.teamBId].includes(opponentId),
  );
  return Boolean(tie?.winnerId) && tie!.winnerId !== USER_CLUB_ID;
}

/** Every match of ours this season, in the order it was played */
function readSeasonMatches(season: SeasonState): PlayedMatch[] {
  const cupName = season.cup?.meta.koreanName ?? '컵대회';
  const names = new Map([...(season.ucl?.clubs ?? []), ...season.clubs].map((c) => [c.id, c.name]));
  const lists: MatchResult[] = [
    ...(season.userMatchHistory ?? []),
    ...(season.userCupMatchHistory ?? []),
    ...(season.userUclMatchHistory ?? []),
  ];
  return lists
    .flatMap((match) => {
      const meeting = readMeeting(match);
      const oppName = meeting ? names.get(meeting.opponentId) ?? findCatalogClub(meeting.opponentId)?.club.name : undefined;
      if (!meeting || !oppName) return [];
      const isFinal = meeting.competition !== 'league' && /-final-/.test(match.fixtureId);
      const isKnockout = meeting.competition === 'cup' || (meeting.competition === 'ucl' && !match.fixtureId.startsWith('ucl-lp-'));
      const order =
        meeting.competition === 'league'
          ? match.round
          : meeting.competition === 'cup'
            ? cupLeagueRoundOf(match.round, season.cup?.triggerRounds) + 0.6
            : 1000 + match.round + (isFinal ? 0.5 : 0);
      const stage = stageTextOf(match, meeting, cupName, isFinal);
      const wentOut = wentOutHere(season, match, meeting.opponentId);
      return [{ match, meeting, order, oppName, isFinal, isKnockout, wentOut, ...(stage ? { stage } : {}) }];
    })
    .sort((a, b) => a.order - b.order);
}

/** The man of the match on our side: who scored the deciding goal, or who scored most */
function heroOf(meeting: MeetingFacts): { hero?: string; hg?: number } {
  const ours = meeting.goals.filter((g) => g.teamId === USER_CLUB_ID && !isOwnGoal(g) && g.scorerName);
  const count = new Map<string, number>();
  for (const g of ours) count.set(g.scorerName!, (count.get(g.scorerName!) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  const { decider } = meeting;
  const decisive =
    decider && decider.teamId === USER_CLUB_ID && !isOwnGoal(decider) && (decider.minute >= LATE_MINUTE || meeting.gf - meeting.ga === 1)
      ? decider.scorerName
      : undefined;
  if (decisive) return { hero: decisive, ...((count.get(decisive) ?? 0) >= 2 ? { hg: count.get(decisive)! } : {}) };
  return top && top[1] >= 2 ? { hero: top[0], hg: top[1] } : {};
}

function matchFactOf(played: PlayedMatch, next?: PlayedMatch): ChronicleMatchFact {
  const { match, meeting, oppName, isFinal, stage } = played;
  const { gf, ga, decider, pens } = meeting;
  const halfUs = (meeting.isHome ? match.halftimeHomeGoals : match.halftimeAwayGoals) ?? 0;
  const halfThem = (meeting.isHome ? match.halftimeAwayGoals : match.halftimeHomeGoals) ?? 0;
  const turned = (gf > ga && halfUs < halfThem) || (gf < ga && halfUs > halfThem);
  return {
    c: meeting.competition,
    r: recordedRound(match),
    ...(stage ? { stage } : {}),
    opp: oppName,
    oppId: meeting.opponentId,
    gf,
    ga,
    ...(match.neutralVenue || isFinal ? {} : { home: meeting.isHome }),
    ...(gf >= ga ? heroOf(meeting) : {}),
    ...(gf > ga && decider && decider.minute >= LATE_MINUTE ? { late: decider.minute } : {}),
    ...(gf <= ga && meeting.ledBy > 0 ? { led: meeting.ledBy } : {}),
    ...(gf >= ga && meeting.trailedBy > 0 ? { trailed: meeting.trailedBy } : {}),
    ...(pens ? { pf: pens.us, pa: pens.them } : {}),
    ...(isFinal ? { final: true as const } : {}),
    ...(turned ? { ht: [halfUs, halfThem] as [number, number] } : {}),
    ...(next && (gf < ga || (pens && pens.us < pens.them)) ? { next: { opp: next.oppName, gf: next.meeting.gf, ga: next.meeting.ga } } : {}),
  };
}

/** A shoot-out speaks last: the second leg may have been won by then */
const wonIt = (f: ChronicleMatchFact): boolean => (f.pf !== undefined && f.pa !== undefined ? f.pf > f.pa : f.gf > f.ga);
const lostIt = (f: ChronicleMatchFact): boolean => (f.pf !== undefined && f.pa !== undefined ? f.pf < f.pa : f.gf < f.ga);
const isKnockoutFact = (f: ChronicleMatchFact): boolean => f.c === 'cup' || (f.c === 'ucl' && f.r > 8);
export const cameBack = (f: ChronicleMatchFact): boolean => f.gf > f.ga && ((f.trailed ?? 0) >= 2 || Boolean(f.ht && f.trailed));

/** How much of a story a win is */
function classicWeight(f: ChronicleMatchFact): number {
  const margin = f.gf - f.ga;
  return (
    (f.final ? 78 : isKnockoutFact(f) ? 8 : 0) +
    (f.pf !== undefined ? 12 : 0) +
    ((f.trailed ?? 0) >= 2 && margin > 0 ? 42 : cameBack(f) ? 28 : 0) +
    (f.late !== undefined ? 26 + (f.late >= 90 ? 4 : 0) : 0) +
    (margin >= 4 ? margin * 7 - 10 : 0) +
    ((f.hg ?? 0) >= 3 ? 8 : 0) +
    margin +
    f.gf * 0.5
  );
}

/** How much a defeat hurt */
function nightmareWeight(f: ChronicleMatchFact): number {
  return (
    Math.max(0, f.ga - f.gf) * 12 + (f.final ? 46 : isKnockoutFact(f) ? 10 : 0) + (f.pf !== undefined ? 14 : 0) + ((f.led ?? 0) >= 2 ? 22 : f.ht ? 12 : 0) + (f.home ? 5 : 0) + f.ga
  );
}

const MOMENT_RANK: Readonly<Record<RivalryMomentKind, number>> = {
  final_win: 10,
  final_loss: 10,
  ko_loss: 7,
  ko_win: 7,
  collapse: 6,
  comeback: 6,
  late_loss: 5,
  late_win: 5,
  hijack: 4,
  betrayal: 4,
  heavy_loss: 3,
  heavy_win: 3,
  red: 1,
};

/** The strongest memories, one per match */
function keepMoments(moments: readonly RivalryMoment[], cap: number): RivalryMoment[] {
  const byMatch = new Map<string, RivalryMoment>();
  for (const m of moments) {
    const key = m.c ? `${m.s}|${m.c}|${m.r}` : `${m.s}|${m.k}|${m.n}`;
    const known = byMatch.get(key);
    if (!known || MOMENT_RANK[m.k] > MOMENT_RANK[known.k]) byMatch.set(key, m);
  }
  return [...byMatch.values()].sort((a, b) => MOMENT_RANK[b.k] - MOMENT_RANK[a.k] || b.s - a.s).slice(0, cap);
}

function collectRivals(dynasty: DynastyCareerState, matches: readonly PlayedMatch[]): ChronicleRivalFact[] {
  return listRivals(dynasty.rivalries, 1)
    .slice(0, 3)
    .flatMap(({ clubId, stage, record }, i) => {
      const club = findCatalogClub(clubId)?.club;
      if (!club) return [];
      const boss = resolveRivalManager(club);
      const met = matches.filter((m) => m.meeting.opponentId === clubId);
      const count = (test: (m: MeetingFacts) => boolean) => met.filter((m) => test(m.meeting)).length;
      const duels = Object.values(record.duels ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
      // where a memory stood among the meetings matters to the running season only
      const moments = keepMoments(record.moments ?? [], i === 0 ? 3 : 1).map(({ i: _at, ...m }) => m);
      return [
        {
          id: clubId,
          name: club.name,
          ...(i === 0 && boss.known ? { manager: boss.title } : {}),
          stage,
          p: record.p,
          w: record.w,
          d: record.d,
          l: record.l,
          gf: record.gf,
          ga: record.ga,
          ...(duels > 0 ? { duels } : {}),
          ...(record.ko ? { ko: { ...record.ko } } : {}),
          ...(moments.length > 0 ? { moments } : {}),
          ...(met.length > 0
            ? { now: [count((m) => m.gf > m.ga), count((m) => m.gf === m.ga), count((m) => m.gf < m.ga)] as [number, number, number] }
            : {}),
        },
      ];
    });
}

/** Only a match on their ground is marked */
const awayMark = (m: PlayedMatch): { away?: true } => (m.meeting.isHome || m.match.neutralVenue || m.isFinal ? {} : { away: true });

/** Matches it takes to be remembered as one of ours (as in the rivalry engine) */
const EX_MIN_APPS = 5;

function collectExes(
  dynasty: DynastyCareerState,
  matches: readonly PlayedMatch[],
  squadIds: ReadonlySet<string>,
  s: number,
): ChronicleExFact[] {
  const earlier = (dynasty.seasonSnapshots ?? []).flatMap((snap) => (snap.seasonNumber < s ? snap.chronicleFacts?.exes ?? [] : []));
  return Object.entries(dynasty.alumni ?? {})
    .flatMap(([id, rec]): ChronicleExFact[] => {
      const career = dynasty.dynastyPlayerLedger?.[id];
      if (!career || career.apps < EX_MIN_APPS || squadIds.has(id) || !rec.vs || rec.vs.p < 1) return [];
      const { last } = rec.vs;
      const lastMatch = last?.s === s ? matches.find((m) => m.meeting.competition === last.c && recordedRound(m.match) === last.r) : undefined;
      const club = lastMatch?.oppName ?? [...earlier].reverse().find((e) => e.id === id)?.club ?? rec.to;
      if (!club) return [];
      const goalsIn = (m: PlayedMatch) => m.meeting.goals.filter((g) => g.scorerId === id && g.teamId !== USER_CLUB_ID && !isOwnGoal(g)).length;
      const hit = matches
        .map((m) => ({ m, g: goalsIn(m) }))
        .filter((x) => x.g > 0)
        .sort((a, b) => b.g - a.g || a.m.meeting.gf - a.m.meeting.ga - (b.m.meeting.gf - b.m.meeting.ga))[0];
      return [
        {
          id,
          name: career.name,
          club,
          via: rec.via,
          ...(rec.feeM ? { feeM: Math.round(rec.feeM) } : {}),
          left: rec.s,
          ...(rec.r > 0 ? { mid: true as const } : {}),
          apps: career.apps,
          goals: career.goals,
          ...(career.isHomegrownYouth ? { homegrown: true as const } : {}),
          ...(rec.open || rec.seeded ? { open: true as const } : {}),
          vsP: rec.vs.p,
          vsG: rec.vs.g,
          vsA: rec.vs.a,
          ...(hit
            ? {
                hit: {
                  c: hit.m.meeting.competition,
                  r: recordedRound(hit.m.match),
                  ...(hit.m.stage ? { stage: hit.m.stage } : {}),
                  gf: hit.m.meeting.gf,
                  ga: hit.m.meeting.ga,
                  g: hit.g,
                  ...awayMark(hit.m),
                },
              }
            : {}),
        },
      ];
    })
    .sort((a, b) => exWeight(b) - exWeight(a))
    .slice(0, 3);
}

const exWeight = (e: ChronicleExFact): number =>
  e.vsG * 10 + e.vsA * 4 + (e.vsG === 0 && e.vsP >= 3 && e.goals >= 8 ? 14 : 0) + e.vsP * 0.5 + e.goals * 0.2 + (e.homegrown ? 3 : 0);

/** Goals from 85' on that won or saved a match, and goals in the matches that count double */
function collectGoalStories(
  matches: readonly PlayedMatch[],
  bigClubIds: ReadonlySet<string>,
  nameOf: (id: string, fallback: string) => string,
): Pick<SeasonChronicleFacts, 'late' | 'big'> {
  if (matches.length === 0 || matches.some((m) => !m.meeting.goalsComplete)) return {};
  type Late = NonNullable<SeasonChronicleFacts['late']>[number];
  const late = new Map<string, Late & { topWeight: number }>();
  const big = new Map<string, { id: string; name: string; goals: number; ko: number; fin: number; vs: Map<string, number> }>();
  for (const m of matches) {
    const { meeting } = m;
    const ours = (g: MatchEvent | undefined): g is MatchEvent =>
      g !== undefined && g.teamId === USER_CLUB_ID && !isOwnGoal(g) && Boolean(g.scorerId && g.scorerName);
    const last = meeting.goals[meeting.goals.length - 1];
    const turning = meeting.gf > meeting.ga ? meeting.decider : meeting.gf === meeting.ga ? last : undefined;
    if (ours(turning) && turning.minute >= LATE_MINUTE) {
      const id = turning.scorerId!;
      const won = meeting.gf > meeting.ga;
      const entry = late.get(id) ?? { id, name: nameOf(id, turning.scorerName!), won: 0, saved: 0, topWeight: -1 };
      if (won) entry.won += 1;
      else entry.saved += 1;
      const weight = (won ? 10 : 4) + (m.isFinal ? 20 : m.isKnockout ? 6 : 0) + (bigClubIds.has(meeting.opponentId) ? 5 : 0) + turning.minute / 100;
      if (weight > entry.topWeight) {
        entry.topWeight = weight;
        entry.top = {
          c: meeting.competition,
          r: recordedRound(m.match),
          ...(m.stage ? { stage: m.stage } : {}),
          m: turning.minute,
          opp: m.oppName,
          gf: meeting.gf,
          ga: meeting.ga,
          ...awayMark(m),
        };
      }
      late.set(id, entry);
    }
    const vsBig = bigClubIds.has(meeting.opponentId);
    if (!vsBig && !m.isKnockout) continue;
    for (const g of meeting.goals) {
      if (!ours(g)) continue;
      const id = g.scorerId!;
      const entry = big.get(id) ?? { id, name: nameOf(id, g.scorerName!), goals: 0, ko: 0, fin: 0, vs: new Map<string, number>() };
      entry.goals += 1;
      if (m.isKnockout) entry.ko += 1;
      if (m.isFinal) entry.fin += 1;
      if (vsBig) entry.vs.set(m.oppName, (entry.vs.get(m.oppName) ?? 0) + 1);
      big.set(id, entry);
    }
  }
  return {
    late: [...late.values()]
      .sort((a, b) => b.won * 2 + b.saved - (a.won * 2 + a.saved) || b.topWeight - a.topWeight)
      .slice(0, LATE_CAP)
      .map(({ id, name, won, saved, top }, i) => ({ id, name, won, saved, ...(top && i < 3 ? { top } : {}) })),
    big: [...big.values()]
      .sort((a, b) => b.goals - a.goals || b.fin - a.fin || b.ko - a.ko)
      .slice(0, BIG_CAP)
      .map(({ id, name, goals, ko, fin, vs }, i) => {
        const victim = [...vs.entries()].sort((a, b) => b[1] - a[1])[0];
        return {
          id,
          name,
          goals,
          ...(ko > 0 ? { ko } : {}),
          ...(fin > 0 ? { fin } : {}),
          ...(i < 3 && victim && victim[1] >= 2 ? { vs: victim } : {}),
        };
      }),
  };
}

function collectDeals(
  season: SeasonState,
  ledger: Readonly<Record<string, DynastyPlayerCareerRecord>>,
  s: number,
): Pick<SeasonChronicleFacts, 'signings' | 'money'> {
  // no list at all: an older save, or nothing was ever written down
  if (!season.transferLog) return {};
  const deals = season.transferLog.filter((e) => e.seasonNumber === s);
  const sum = (direction: 'in' | 'out') =>
    Math.round(deals.filter((e) => e.direction === direction).reduce((total, e) => total + (e.feeM ?? 0), 0));
  const ins = deals
    // a fee is written on the first man of a package only, so a purchase without one says nothing about its price
    .filter((e) => e.direction === 'in' && (e.kind === 'free' || (e.kind === 'buy' && (e.feeM ?? 0) > 0)))
    .map((e): ChronicleSigningFact => ({
      id: e.playerId,
      name: ledger[e.playerId]?.name ?? e.playerName,
      kind: e.kind as 'buy' | 'free',
      ...(e.feeM ? { feeM: Math.round(e.feeM) } : {}),
      ...(e.clubName && e.kind === 'buy' ? { from: e.clubName } : {}),
      ovr: e.ovr,
      r: Math.max(0, e.round),
    }));
  const byFee = ins.filter((x) => x.feeM && x.kind === 'buy').sort((a, b) => b.feeM! - a.feeM!).slice(0, 2);
  const worth = (x: ChronicleSigningFact) => {
    const career = ledger[x.id];
    return career ? contribution(career, s) / ((x.feeM ?? 0) + 15) : 0;
  };
  const byWorth = ins.filter((x) => !byFee.includes(x)).sort((a, b) => worth(b) - worth(a)).slice(0, 4 - byFee.length);
  const signings = [...byFee, ...byWorth];
  return { ...(signings.length > 0 ? { signings } : {}), money: { spentM: sum('in'), soldM: sum('out') } };
}

const isBack = (rec: Pick<DynastyPlayerCareerRecord, 'position'>): boolean => rec.position === 'GK' || rec.position === 'DF';

/** What a player gave us from season `from` on, in one number: only ever compared, never printed */
function contribution(rec: DynastyPlayerCareerRecord, from: number): number {
  const out = outputFrom(rec, from);
  const goalPart = rec.position === 'GK' ? 0 : out.goals * 3 + out.assists * 2;
  const wallPart = rec.position === 'GK' ? out.cleanSheets * 2.2 : rec.position === 'DF' ? out.cleanSheets * 1.6 : 0;
  return goalPart + wallPart + out.apps * 0.3 + Math.max(-20, (out.rating - 6.6) * out.apps * 0.4);
}

function trimToBudget(facts: SeasonChronicleFacts): SeasonChronicleFacts {
  let out = facts;
  const steps: Array<(f: SeasonChronicleFacts) => SeasonChronicleFacts> = [
    (f) => ({ ...f, rivals: f.rivals?.slice(0, 2) }),
    (f) => ({ ...f, exes: f.exes?.slice(0, 2) }),
    (f) => ({ ...f, signings: f.signings?.slice(0, 3) }),
    (f) => ({ ...f, rivals: f.rivals?.slice(0, 1) }),
    (f) => ({ ...f, exes: f.exes?.slice(0, 1) }),
    (f) => ({ ...f, late: f.late?.map(({ top, ...l }, i) => (i === 0 && top ? { ...l, top } : l)) }),
  ];
  for (const step of steps) {
    if (JSON.stringify(out).length < FACTS_BUDGET) break;
    out = step(out);
  }
  return out;
}

/** What is worth remembering of the season that just ended. Works on a live season too (the bridge to the next one). */
export function collectSeasonChronicleFacts(params: CollectChronicleParams): SeasonChronicleFacts | undefined {
  const { season, dynasty, squad, clubTier } = params;
  const s = season.seasonNumber ?? dynasty?.currentSeasonNumber ?? 1;
  const matches = readSeasonMatches(season);
  const ledger = dynasty?.dynastyPlayerLedger ?? {};
  const squadIds = new Set(squad.flatMap((p) => (p ? [p.id] : [])));
  const bigClubIds = new Set(season.standings.slice(0, 4).map((r) => r.teamId).filter((id) => id !== USER_CLUB_ID));
  const facts = matches.map((m, i) => matchFactOf(m, matches[i + 1]));
  // a night won that still put us out is nobody's favourite
  const best = facts.filter((f, i) => wonIt(f) && !matches[i].wentOut).sort((a, b) => classicWeight(b) - classicWeight(a))[0];
  const worst = facts.filter(lostIt).sort((a, b) => nightmareWeight(b) - nightmareWeight(a))[0];
  const rivals = dynasty ? collectRivals(dynasty, matches) : [];
  const exes = dynasty ? collectExes(dynasty, matches, squadIds, s) : [];
  const out: SeasonChronicleFacts = {
    ...(best ? { best } : {}),
    ...(worst ? { worst } : {}),
    ...(rivals.length > 0 ? { rivals } : {}),
    ...(exes.length > 0 ? { exes } : {}),
    ...collectDeals(season, ledger, s),
    ...collectGoalStories(matches, bigClubIds, (id, fallback) => ledger[id]?.name ?? fallback),
    ...(isClubTier(clubTier) ? { boardTarget: getBoardTarget(clubTier, season.leagueId).rank } : {}),
  };
  return Object.keys(out).length > 0 ? trimToBudget(out) : undefined;
}

/** What the page between two seasons can say beyond the table */
export interface SeasonBridgeStory {
  rival?: {
    name: string;
    stage: ChronicleRivalFact['stage'];
    /** this season's meetings: won, drawn, lost */
    now: [number, number, number];
    /** the knockout match or final we met in this season */
    tie?: { stage: string; through: boolean; final: boolean; /** a shoot-out decided it */ pens?: true };
    /** same league, so two more meetings are certain */
    again: boolean;
  };
  leaver?: {
    name: string;
    club?: string;
    summer: boolean;
    /** a man of his position came in when he went, or later: nobody is missing any more */
    replaced: boolean;
    apps: number;
    /** '22골 5도움' */
    made?: string;
    /** matches without a goal against: only for a man of the back line who made no goals */
    blanks?: number;
  };
}

function careerFacts(rec: DynastyPlayerCareerRecord) {
  const { apps, goals, assists, cleanSheets } = rec;
  if (isBack(rec) && goals + assists < 4 && cleanSheets > 0) return { apps, blanks: cleanSheets };
  const made = [goals > 0 ? `${goals}골` : '', assists > 0 ? `${assists}도움` : ''].filter(Boolean).join(' ');
  return { apps, ...(made ? { made } : {}) };
}

export function collectSeasonBridgeStory(
  params: Omit<CollectChronicleParams, 'squad'> & { squad: ReadonlyArray<{ id: string; ovr: number } | null> },
): SeasonBridgeStory | undefined {
  const { season, dynasty, squad } = params;
  const s = season.seasonNumber ?? dynasty?.currentSeasonNumber ?? 1;
  const [rival] = collectSeasonChronicleFacts(params)?.rivals ?? [];
  const tie = rival?.moments?.find((m) => m.s === s && m.c && m.c !== 'league' && /^(final|ko)_/.test(m.k));
  const cupName = season.cup?.meta.koreanName ?? '컵대회';
  const squadIds = new Set(squad.flatMap((p) => (p ? [p.id] : [])));
  const deals = (season.transferLog ?? []).filter((e) => e.seasonNumber === s);
  const [leaver] = deals
    .filter((e) => e.direction === 'out' && !squadIds.has(e.playerId) && ['sell', 'release', 'expire'].includes(e.kind))
    .flatMap((e) => {
      const career = dynasty?.dynastyPlayerLedger?.[e.playerId];
      if (!career || career.apps < 10) return [];
      // he did a lot here, or few of those who stayed were better
      const worth = contribution(career, 1);
      return worth >= 18 || squad.filter((p) => p && p.ovr > e.ovr).length < 4 ? [{ e, career, worth: worth * (e.round > 0 ? 1.5 : 1) }] : [];
    })
    .sort((a, b) => b.worth - a.worth);
  const out: SeasonBridgeStory = {
    ...(rival?.now
      ? {
          rival: {
            name: rival.name,
            stage: rival.stage,
            now: rival.now,
            ...(tie
              ? {
                  tie: {
                    stage: tie.k.startsWith('final') ? (tie.c === 'cup' ? `${cupName} 결승` : 'UCL 결승') : meetingStageText(tie.c!, tie.r ?? 1, cupName),
                    through: tie.k.endsWith('_win'),
                    final: tie.k.startsWith('final'),
                    ...(tie.pf !== undefined ? { pens: true as const } : {}),
                  },
                }
              : {}),
            again: season.clubs.some((c) => c.id === rival.id),
          },
        }
      : {}),
    ...(leaver
      ? {
          leaver: {
            name: leaver.career.name,
            ...(leaver.e.clubName && leaver.e.kind === 'sell' ? { club: leaver.e.clubName } : {}),
            summer: leaver.e.round <= 0,
            replaced: deals.some((e) => e.direction === 'in' && e.position === leaver.e.position && e.round >= leaver.e.round && squadIds.has(e.playerId)),
            ...careerFacts(leaver.career),
          },
        }
      : {}),
  };
  return out.rival || out.leaver ? out : undefined;
}

/* --------------------------------------------------------------------------------------- reading an archive */

export interface ChronicleInput {
  /** the archive's id: the wording depends on nothing else but the facts */
  id: string;
  clubName: string;
  managerName: string;
  clubTier?: ClubTier | null;
  seasonSnapshots?: readonly DynastySeasonSnapshot[] | null;
  ledger?: Readonly<Record<string, DynastyPlayerCareerRecord>> | null;
}

interface SeasonPage {
  s: DynastySeasonNumber;
  snap: DynastySeasonSnapshot;
  facts?: SeasonChronicleFacts;
}

interface PlayerOutput {
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  rating: number;
  seasons: number[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const COMPETITIONS: ReadonlySet<unknown> = new Set<unknown>(['league', 'cup', 'ucl']);
const EXITS: ReadonlySet<unknown> = new Set<unknown>(['sell', 'release', 'expire']);
const MOMENT_KINDS: ReadonlySet<unknown> = new Set<unknown>(Object.keys(MOMENT_RANK));

type Loose = Record<string, unknown>;
const listOf = <T>(raw: unknown, read: (v: Loose) => T | undefined): T[] =>
  Array.isArray(raw) ? raw.flatMap((v) => (isObj(v) ? read(v) ?? [] : [])) as T[] : [];
/** The fields of `keys` that pass, under their own names */
const fields = (v: Loose, keys: readonly string[], ok: (x: unknown) => boolean): Loose =>
  Object.fromEntries(keys.flatMap((k) => (ok(v[k]) ? [[k, v[k]]] : [])));
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isNum);
const isTrue = (v: unknown): boolean => v === true;

/** A match is told with its competition, its round (or stage) and its score, or not at all */
const isMeeting = (v: Loose): boolean => COMPETITIONS.has(v.c) && [v.r, v.gf, v.ga].every(isNum) && (v.c === 'league' || isStr(v.stage));

function readMatch(raw: unknown): ChronicleMatchFact | undefined {
  if (!isObj(raw) || !isStr(raw.opp) || !isMeeting(raw)) return undefined;
  const { next } = raw;
  const nextOk = isObj(next) && isStr(next.opp) && isNum(next.gf) && isNum(next.ga);
  return {
    ...fields(raw, ['c', 'r', 'opp', 'gf', 'ga'], () => true),
    oppId: isStr(raw.oppId) ? raw.oppId : '',
    ...fields(raw, ['stage', 'color', 'hero'], isStr),
    ...fields(raw, ['late', 'led', 'trailed'], isNum),
    ...(isStr(raw.hero) ? fields(raw, ['hg'], isNum) : {}),
    ...fields(raw, ['home'], (x) => typeof x === 'boolean'),
    ...fields(raw, ['final'], isTrue),
    ...(isNum(raw.pf) && isNum(raw.pa) ? { pf: raw.pf, pa: raw.pa } : {}),
    ...fields(raw, ['ht'], isPair),
    ...(nextOk ? { next } : {}),
  } as unknown as ChronicleMatchFact;
}

const readMoment = (v: Loose): RivalryMoment | undefined =>
  isNum(v.s) && MOMENT_KINDS.has(v.k) && (v.c === undefined || (COMPETITIONS.has(v.c) && isNum(v.r)))
    ? ({ s: v.s, k: v.k, ...fields(v, ['c'], isStr), ...fields(v, ['r', 'gf', 'ga', 'm', 'pf', 'pa'], isNum), ...fields(v, ['n'], isStr) } as unknown as RivalryMoment)
    : undefined;

/** A record may come from another player's upload: what does not look like a fact is not told */
function readFacts(raw: unknown): SeasonChronicleFacts | undefined {
  if (!isObj(raw)) return undefined;
  const named = (v: Loose) => isStr(v.id) && isStr(v.name);
  const best = readMatch(raw.best);
  const worst = readMatch(raw.worst);
  const money = isObj(raw.money) && isNum(raw.money.spentM) && isNum(raw.money.soldM) ? (raw.money as SeasonChronicleFacts['money']) : undefined;
  return {
    ...(best ? { best } : {}),
    ...(worst ? { worst } : {}),
    rivals: listOf(raw.rivals, (v) =>
      named(v) && [0, 1, 2, 3].includes(v.stage as number) && [v.p, v.w, v.d, v.l, v.gf, v.ga].every(isNum)
        ? ({
            ...fields(v, ['id', 'name', 'stage', 'p', 'w', 'd', 'l', 'gf', 'ga'], () => true),
            ...fields(v, ['manager'], isStr),
            ...(isObj(v.ko) && isNum(v.ko.w) && isNum(v.ko.l) ? { ko: v.ko } : {}),
            ...fields(v, ['now'], (x) => Array.isArray(x) && x.length === 3 && x.every(isNum)),
            moments: listOf(v.moments, readMoment),
          } as unknown as ChronicleRivalFact)
        : undefined,
    ),
    exes: listOf(raw.exes, (v) =>
      named(v) && isStr(v.club) && EXITS.has(v.via) && [v.left, v.apps, v.goals, v.vsP, v.vsG, v.vsA].every(isNum)
        ? ({
            ...fields(v, ['id', 'name', 'club', 'via', 'left', 'apps', 'goals', 'vsP', 'vsG', 'vsA'], () => true),
            ...fields(v, ['feeM'], isNum),
            ...fields(v, ['mid', 'homegrown', 'open'], isTrue),
            ...(isObj(v.hit) && isMeeting(v.hit) && isNum(v.hit.g) ? { hit: v.hit } : {}),
          } as unknown as ChronicleExFact)
        : undefined,
    ),
    signings: listOf(raw.signings, (v) =>
      named(v) && (v.kind === 'buy' || v.kind === 'free') && isNum(v.r) && (v.feeM === undefined || isNum(v.feeM))
        ? ({ ...fields(v, ['id', 'name', 'kind', 'r', 'ovr'], () => true), ...fields(v, ['feeM'], isNum), ...fields(v, ['from'], isStr) } as unknown as ChronicleSigningFact)
        : undefined,
    ),
    ...(Array.isArray(raw.late)
      ? {
          late: listOf(raw.late, (v) =>
            named(v) && isNum(v.won) && isNum(v.saved)
              ? {
                  id: v.id as string,
                  name: v.name as string,
                  won: v.won,
                  saved: v.saved,
                  ...(isObj(v.top) && isMeeting(v.top) && isStr(v.top.opp) && isNum(v.top.m) ? { top: v.top as unknown as ChronicleLateFact } : {}),
                }
              : undefined,
          ),
        }
      : {}),
    ...(Array.isArray(raw.big)
      ? {
          big: listOf(raw.big, (v) =>
            named(v) && isNum(v.goals)
              ? {
                  id: v.id as string,
                  name: v.name as string,
                  goals: v.goals,
                  ...(isNum(v.ko) ? { ko: v.ko } : {}),
                  ...(isNum(v.fin) ? { fin: v.fin } : {}),
                  ...(Array.isArray(v.vs) && isStr(v.vs[0]) && isNum(v.vs[1]) ? { vs: [v.vs[0], v.vs[1]] as [string, number] } : {}),
                }
              : undefined,
          ),
        }
      : {}),
    ...(money ? { money } : {}),
    ...(isNum(raw.boardTarget) ? { boardTarget: raw.boardTarget } : {}),
  };
}

function outputFrom(rec: DynastyPlayerCareerRecord, from: number, to = 3): PlayerOutput {
  const rows = Object.values(rec.bySeason ?? {}).filter((b) => b && b.season >= from && b.season <= to && b.apps > 0);
  const sum = (key: 'apps' | 'goals' | 'assists' | 'cleanSheets' | 'ratingSum' | 'ratedApps') =>
    rows.reduce((total, b) => total + (Number(b![key]) || 0), 0);
  const rated = sum('ratedApps');
  return {
    apps: sum('apps'),
    goals: sum('goals'),
    assists: sum('assists'),
    cleanSheets: sum('cleanSheets'),
    rating: rated > 0 ? sum('ratingSum') / rated : 0,
    seasons: rows.map((b) => b!.season).sort((a, b) => a - b),
  };
}

/* ------------------------------------------------------------------------------------------------ the picks */

export interface BargainStory {
  rec: DynastyPlayerCareerRecord;
  signing: ChronicleSigningFact;
  s: number;
  out: PlayerOutput;
  /** he scored more than anybody else here in that time */
  topScorer: boolean;
}

export interface FlopStory {
  rec: DynastyPlayerCareerRecord;
  signing: ChronicleSigningFact;
  s: number;
  out: PlayerOutput;
  /** picked for fewer than four matches in ten */
  seldom: boolean;
  /** every match we played since he came, when that is known */
  clubMatches?: number;
  dearest: boolean;
}

export interface LateStory {
  id: string;
  name: string;
  won: number;
  saved: number;
  seasons: number[];
  /** the best of these goals that no other card tells */
  top?: ChronicleLateFact & { s: number };
}

export interface BigGameStory {
  id: string;
  name: string;
  goals: number;
  ko: number;
  fin: number;
  seasons: number[];
  /** all his goals in those seasons */
  all?: number;
  vs?: [string, number];
  /** a goal of his in a final we won */
  wonFinal: boolean;
  /** set for a man whose job is another one, when he scored but a few of these */
  job?: string;
}

export interface RivalStory {
  fact: ChronicleRivalFact;
  /** the memories no other card tells */
  told: RivalryMoment[];
  /** the record covers the whole run */
  whole: boolean;
  /** the seasons counted: '3시즌 동안' · '시즌 2부터' · '시즌 3에' */
  span: string;
  /** the same on a chip: '3시즌' · '시즌 2부터' · '시즌 3' */
  tag: string;
  /** one per season; empty when a season is not known */
  splits: Array<{ s: number; w: number; d: number; l: number }>;
}

export interface ExStory {
  fact: ChronicleExFact;
  /** `club`: whose shirt he wore that season */
  hit?: ExHit;
  wall: boolean;
  /** every meeting since he left was counted */
  whole: boolean;
}

type ExHit = NonNullable<ChronicleExFact['hit']> & { s: number; club: string };

export interface MatchStory {
  f: ChronicleMatchFact;
  s: number;
  weight: number;
}

export interface MiracleStory {
  s: number;
  rank: number;
  target: number;
  points: number;
  champion: boolean;
  cup?: string;
  ucl: boolean;
  money?: { spentM: number; soldM: number };
}

export interface CareerStory {
  rec: DynastyPlayerCareerRecord;
  out: PlayerOutput;
}

export interface ChronicleStories {
  bargain?: BargainStory;
  flop?: FlopStory;
  late?: LateStory;
  big?: BigGameStory;
  rival?: RivalStory;
  ex?: ExStory;
  classic?: MatchStory;
  nightmare?: MatchStory;
  miracle?: MiracleStory;
  homegrown?: CareerStory;
  oneClub?: CareerStory;
  uncrowned?: CareerStory;
  /** cards about a man another card tells about already, because nobody else qualified */
  repeats: ChronicleCardId[];
}

function readPages(input: Pick<ChronicleInput, 'seasonSnapshots'>): SeasonPage[] {
  return [...(input.seasonSnapshots ?? [])]
    .filter((snap): snap is DynastySeasonSnapshot => isObj(snap) && isNum(snap.seasonNumber))
    .sort((a, b) => a.seasonNumber - b.seasonNumber)
    .map((snap) => {
      const facts = readFacts(snap.chronicleFacts);
      return { s: snap.seasonNumber, snap, ...(facts ? { facts } : {}) };
    });
}

const wonSomething = (snap: DynastySeasonSnapshot): boolean => snap.isLeagueChampion || snap.cupWon || snap.uclWon;

/** Below this average nobody is called a find, whatever he cost */
const BARGAIN_RATING = 6.6;
/** From this many goals in big matches on, a man of any position is their scorer */
const MARKSMAN_GOALS = 6;
const POSITION_WORD: Readonly<Record<DynastyPlayerCareerRecord['position'], string>> = { GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수' };

interface Candidate {
  who: string;
  score: number;
  tell: () => void;
}
interface Pool {
  id: ChronicleCardId;
  ranked: Candidate[];
}

/**
 * Every story about a man gets a man of its own as long as somebody qualifies: the story with the fewest candidates
 * chooses first, and a man already taken is set free when his story has another one. Returns the stories that had to repeat.
 */
function castStories(pools: readonly Pool[]): ChronicleCardId[] {
  const open = pools
    .filter((p) => p.ranked.length > 0)
    .map((p) => ({ ...p, ranked: [...p.ranked].sort((a, b) => b.score - a.score || a.who.localeCompare(b.who)) }))
    .sort((a, b) => a.ranked.length - b.ranked.length);
  const holder = new Map<string, Pool>();
  const chosen = new Map<ChronicleCardId, Candidate>();
  const place = (pool: Pool, tried: Set<string>): boolean => {
    const take = (c: Candidate): true => {
      holder.set(c.who, pool);
      chosen.set(pool.id, c);
      return true;
    };
    const free = pool.ranked.find((c) => !holder.has(c.who) && !tried.has(c.who));
    if (free) return take(free);
    for (const c of pool.ranked) {
      if (tried.has(c.who)) continue;
      tried.add(c.who);
      if (place(holder.get(c.who)!, tried)) return take(c);
    }
    return false;
  };
  const repeats = open.filter((pool) => !place(pool, new Set()));
  for (const pool of open) (chosen.get(pool.id) ?? pool.ranked[0]).tell();
  return repeats.map((p) => p.id);
}

/** One match, whatever kept it: the final of the Champions League is known by its name, not by its round */
const matchKey = (s: number, m: { c?: MatchCompetitionType; r?: number; stage?: string }): string =>
  `${s}|${m.c}|${m.c === 'ucl' && (m.stage === 'UCL 결승' || (m.r ?? 0) >= 17) ? 'final' : m.r}`;

/** '시즌 2부터': the seasons a running count covers */
function countedSpan(pages: readonly SeasonPage[]): Pick<RivalStory, 'whole' | 'span' | 'tag'> {
  const counted = pages.flatMap((p) => (p.facts ? [p.s as number] : []));
  const [from] = counted;
  const whole = counted.length === pages.length && from === 1;
  if (whole && counted.length === 3) return { whole, span: '3시즌 동안', tag: '3시즌' };
  if (counted.length === 1) return { whole, span: `시즌 ${from}에`, tag: `시즌 ${from}` };
  if (whole) return { whole, span: chronicleSpan(counted), tag: `시즌 ${counted.join('·')}` };
  return { whole, span: `시즌 ${from}부터`, tag: `시즌 ${from}부터` };
}

export function findChronicleStories(input: ChronicleInput): ChronicleStories {
  const pages = readPages(input);
  const ledger = input.ledger ?? {};
  const careers = Object.values(ledger).filter((r) => r && isObj(r.bySeason) && isStr(r.name));
  const last = [...pages].reverse().find((p) => p.facts);
  const span = countedSpan(pages);
  const stories: ChronicleStories = { repeats: [] };
  const rival = last?.facts?.rivals?.find((r) => r.stage >= 1 && r.p >= 3);

  /* clubs */
  const matchesOf = (kind: 'best' | 'worst', weigh: (f: ChronicleMatchFact) => number, floor: number): MatchStory[] =>
    pages
      // the rival has a card of his own: another club comes first among equals
      .flatMap((p) => (p.facts?.[kind] ? [{ s: p.s as number, f: p.facts[kind], w: weigh(p.facts[kind]) - (p.facts[kind].oppId === rival?.id ? 8 : 0) }] : []))
      .filter((m) => m.w >= floor)
      .sort((a, b) => b.w - a.w || b.s - a.s)
      .map(({ s, f, w }) => ({ s, f, weight: w }));
  const [classic] = matchesOf('best', classicWeight, 12);
  if (classic) stories.classic = classic;

  if (input.clubTier === 'small') {
    const best = pages
      .map((p) => {
        const target = p.facts?.boardTarget ?? getBoardTarget('small', p.snap.leagueId).rank;
        const rank = p.snap.finalLeagueRank;
        return { p, target, rank, weight: target - rank + (p.snap.isLeagueChampion ? 8 : 0) + (p.snap.uclWon ? 9 : 0) + (p.snap.cupWon ? 4 : 0) };
      })
      .filter((x) => x.rank > 0 && (wonSomething(x.p.snap) || x.target - x.rank >= 3))
      .sort((a, b) => b.weight - a.weight || b.p.s - a.p.s)[0];
    if (best) {
      const { p, target, rank } = best;
      stories.miracle = {
        s: p.s,
        rank,
        target,
        points: p.snap.leaguePoints,
        champion: p.snap.isLeagueChampion,
        ...(p.snap.cupWon ? { cup: p.snap.cupName } : {}),
        ucl: p.snap.uclWon,
        ...(p.facts?.money ? { money: p.facts.money } : {}),
      };
    }
  }

  /* men */
  const marksOf = (position: DynastyPlayerCareerRecord['position']) =>
    careers.filter((c) => c.position === position && c.apps >= 20).map((c) => c.avgRating).sort((a, b) => a - b);
  const markAt = (rec: DynastyPlayerCareerRecord, share: number) => {
    const marks = marksOf(rec.position);
    return marks[Math.floor((marks.length - 1) * share)] ?? 6.6;
  };
  const signings = pages.flatMap((p) => (p.facts?.signings ?? []).map((signing) => ({ s: p.s as number, signing })));
  const dearest = Math.max(0, ...signings.map((x) => (x.signing.kind === 'buy' ? x.signing.feeM ?? 0 : 0)));
  const bargains = signings.flatMap(({ s, signing }): Candidate[] => {
    const rec = ledger[signing.id];
    const fee = signing.feeM ?? 0;
    if (!rec || (signing.kind === 'buy' && fee <= 0) || fee > 45) return [];
    const out = outputFrom(rec, s);
    const worth = contribution(rec, s);
    const topScorer =
      out.goals >= 5 && careers.every((c) => c.playerId === rec.playerId || outputFrom(c, s).goals < out.goals);
    const score = worth / (fee + 18) + (topScorer ? 0.4 : 0);
    if (out.apps < 20 || out.rating < BARGAIN_RATING || score < 1.6 || (!topScorer && out.rating < markAt(rec, 0.5) - 0.05)) return [];
    return [{ who: rec.playerId, score, tell: () => { stories.bargain = { rec, signing, s, out, topScorer }; } }];
  });

  const flops = signings.flatMap(({ s, signing }): Candidate[] => {
    const rec = ledger[signing.id];
    const fee = signing.feeM ?? 0;
    if (!rec || signing.kind !== 'buy' || fee < 30 || fee < dearest * 0.6 || bargains.some((b) => b.who === rec.playerId)) return [];
    const out = outputFrom(rec, s);
    const gone = rec.statusAtEnd !== 'active';
    // full seasons only: not the one he joined or left halfway
    const full = pages.filter(
      (p) => p.snap.allCompRecord && p.s >= (signing.r === 0 ? s : s + 1) && out.seasons.includes(p.s) && !(gone && p.s === out.seasons[out.seasons.length - 1]),
    );
    const clubMatches = full.reduce((n, p) => n + (p.snap.allCompRecord?.played ?? 0), 0);
    const played = full.reduce((n, p) => n + (rec.bySeason[p.s]?.apps ?? 0), 0);
    const seldom = clubMatches >= 25 && played < clubMatches * 0.4;
    const back = isBack(rec);
    const quiet = out.rating < 6.45 && out.rating <= markAt(rec, 0.25) && (back || out.goals + out.assists < out.apps * 0.15);
    if (!seldom && !(quiet && out.apps >= (gone ? 12 : 25))) return [];
    const story: FlopStory = {
      rec,
      signing,
      s,
      out,
      seldom,
      ...(seldom && signing.r === 0 && played === out.apps && full.length === pages.filter((p) => p.s >= s).length ? { clubMatches } : {}),
      dearest: fee === dearest && pages.length === 3 && pages.every((p) => p.facts?.money),
    };
    return [{ who: rec.playerId, score: fee, tell: () => { stories.flop = story; } }];
  });

  const exIds = new Map<string, { fact: ChronicleExFact; s: number }>();
  for (const p of pages) for (const fact of p.facts?.exes ?? []) exIds.set(fact.id, { fact, s: p.s });
  let exHits: ExHit[] = [];
  const exes = [...exIds.values()].flatMap(({ fact, s }): Candidate[] => {
    const hits = pages
      .flatMap((p) => (p.facts?.exes ?? []).flatMap((e): ExHit[] => (e.id === fact.id && e.hit ? [{ ...e.hit, s: p.s, club: e.club }] : [])))
      .filter((h) => !classic || matchKey(h.s, h) !== matchKey(classic.s, classic.f))
      .sort((a, b) => b.g - a.g || a.gf - a.ga - (b.gf - b.ga));
    // counted from the day he left to the last page, with no meeting missing
    const whole = !fact.open && s === last?.s && pages.every((p) => p.s < fact.left || p.facts);
    const wall = whole && fact.vsG === 0 && fact.vsA === 0 && fact.vsP >= 3 && fact.goals >= 8;
    if (hits.length === 0 && !wall && !(whole && fact.vsG + fact.vsA >= 2)) return [];
    return [
      {
        who: fact.id,
        score: exWeight(fact),
        tell: () => {
          exHits = hits;
          stories.ex = { fact, ...(hits[0] ? { hit: hits[0] } : {}), wall, whole };
        },
      },
    ];
  });

  /** Only the seasons he played for us: a man who came in the winter of season 2 has no '3시즌 동안' */
  const seasonsHere = (key: 'late' | 'big', cap: number, id: string): number[] => {
    const rec = ledger[id];
    return completeSpan(pages, key, cap, id).filter((s) => !rec || (rec.bySeason?.[s as DynastySeasonNumber]?.apps ?? 0) > 0);
  };

  const lateBy = new Map<string, LateStory & { tops: Array<NonNullable<LateStory['top']>> }>();
  for (const p of pages) {
    for (const l of p.facts?.late ?? []) {
      const entry = lateBy.get(l.id) ?? { id: l.id, name: l.name, won: 0, saved: 0, seasons: [], tops: [] };
      entry.won += l.won;
      entry.saved += l.saved;
      if (l.top) entry.tops.push({ ...l.top, s: p.s });
      lateBy.set(l.id, entry);
    }
  }
  let lateTops: Array<NonNullable<LateStory['top']>> = [];
  const lates = [...lateBy.values()]
    .filter((l) => l.won + l.saved >= 2)
    // a full list may have left him out in another season: then only what is on paper is told
    .map(({ tops, ...l }): Candidate => ({
      who: l.id,
      score: l.won * 2 + l.saved,
      tell: () => {
        lateTops = tops;
        stories.late = { ...l, seasons: seasonsHere('late', LATE_CAP, l.id) };
      },
    }));

  const bigBy = new Map<string, BigGameStory>();
  for (const p of pages) {
    // which final a goal fell in is not kept: it counts as won only when we lost none that season
    const lostFinal = [p.snap.cupResultLabel, p.snap.uclResultLabel].includes('준우승');
    for (const b of p.facts?.big ?? []) {
      const entry = bigBy.get(b.id) ?? { id: b.id, name: b.name, goals: 0, ko: 0, fin: 0, seasons: [], wonFinal: false };
      entry.goals += b.goals;
      entry.ko += b.ko ?? 0;
      entry.fin += b.fin ?? 0;
      entry.wonFinal ||= Boolean(b.fin) && !lostFinal && (p.snap.cupWon || p.snap.uclWon);
      if (b.vs && (!entry.vs || b.vs[1] > entry.vs[1])) entry.vs = b.vs;
      bigBy.set(b.id, entry);
    }
  }
  const bigs = [...bigBy.values()]
    .map((b): BigGameStory => {
      const seasons = seasonsHere('big', BIG_CAP, b.id);
      const rec = ledger[b.id];
      const all = rec ? seasons.reduce((n, s) => n + (rec.bySeason[s as DynastySeasonNumber]?.goals ?? 0), 0) : undefined;
      const job = rec && rec.position !== 'FW' && b.goals < MARKSMAN_GOALS ? POSITION_WORD[rec.position] : undefined;
      return { ...b, seasons, ...(all !== undefined && all >= b.goals ? { all } : {}), ...(job ? { job } : {}) };
    })
    .filter((b) => b.goals >= 4 && (b.fin > 0 || (b.all !== undefined && b.goals >= b.all * 0.3)))
    .map((b): Candidate => ({ who: b.id, score: b.goals + b.fin * 3 + b.ko * 0.3, tell: () => { stories.big = b; } }));

  const whole = careers.map((rec) => ({ rec, out: outputFrom(rec, 1) }));
  const homegrown = whole
    .filter(({ rec, out }) => rec.isHomegrownYouth && out.apps >= 15)
    .map((c): Candidate => ({
      who: c.rec.playerId,
      score: contribution(c.rec, 1) + Math.max(0, c.rec.ovrGrowth) * 2 + 20,
      tell: () => { stories.homegrown = c; },
    }));
  const uncrowned = pages.length < 3 ? [] : whole
    .filter(
      ({ rec, out }) =>
        out.apps >= 40 &&
        out.rating >= 6.7 &&
        (out.seasons.length >= 2 || rec.statusAtEnd !== 'active') &&
        (rec.seasonsPresent ?? []).every((s) => pages.some((p) => p.s === s && !wonSomething(p.snap))),
    )
    .map((c): Candidate => ({ who: c.rec.playerId, score: contribution(c.rec, 1) + (c.rec.motm ?? 0) * 1.5, tell: () => { stories.uncrowned = c; } }));
  const oneClub = pages.length < 3 ? [] : whole
    .filter(({ rec, out }) => isStrictFranchiseStar(rec) && out.apps >= 60)
    .map((c): Candidate => ({ who: c.rec.playerId, score: c.out.apps + c.out.rating * 2, tell: () => { stories.oneClub = c; } }));

  stories.repeats = castStories([
    { id: 'homegrown', ranked: homegrown },
    { id: 'ex_player', ranked: exes },
    { id: 'flop', ranked: flops },
    { id: 'bargain', ranked: bargains },
    { id: 'late_hero', ranked: lates },
    { id: 'big_game', ranked: bigs },
    { id: 'uncrowned', ranked: uncrowned },
    { id: 'one_club', ranked: oneClub },
  ]);

  /* a match is told once: the best one, the worst one, the old pupil's, the late goal, and what is left for the rival */
  const told = new Set<string>(classic ? [matchKey(classic.s, classic.f)] : []);
  const worsts = matchesOf('worst', nightmareWeight, 34);
  const isExHit = (m: MatchStory) => stories.ex?.hit !== undefined && matchKey(m.s, m.f) === matchKey(stories.ex.hit.s, stories.ex.hit);
  let nightmare: MatchStory | undefined = worsts[0];
  if (nightmare && isExHit(nightmare)) {
    const { ex } = stories;
    const otherHit = exHits.find((h) => matchKey(h.s, h) !== matchKey(nightmare!.s, nightmare!.f));
    const canTurn = otherHit !== undefined || (ex!.whole && ex!.fact.vsG + ex!.fact.vsA >= 2);
    const otherNight = worsts.find((m) => !isExHit(m));
    // a lost final stays the worst night of all as long as the old pupil has something else to tell
    if (otherNight && !(nightmare.f.final && canTurn)) nightmare = otherNight;
    else if (canTurn) stories.ex = { ...ex!, hit: otherHit };
    else nightmare = undefined;
  }
  if (nightmare) {
    stories.nightmare = nightmare;
    told.add(matchKey(nightmare.s, nightmare.f));
  }
  if (stories.ex?.hit) told.add(matchKey(stories.ex.hit.s, stories.ex.hit));
  if (stories.late) {
    const [top] = lateTops
      .filter((x) => !told.has(matchKey(x.s, x)))
      .sort((a, b) => Number(b.gf > b.ga) - Number(a.gf > a.ga) || b.m - a.m || b.s - a.s);
    if (top) {
      stories.late.top = top;
      told.add(matchKey(top.s, top));
    }
  }
  if (nightmare?.f.next) {
    // the night after is a story of its own when another card tells it
    const { next } = nightmare.f;
    const elsewhere = [classic && { s: classic.s, ...classic.f }, stories.late?.top].some(
      (m) => m && m.s === nightmare!.s && m.opp === next.opp && m.gf === next.gf && m.ga === next.ga,
    );
    if (elsewhere) stories.nightmare = { ...nightmare, f: { ...nightmare.f, next: undefined } };
  }
  if (rival) {
    const splits = pages.flatMap((p) => {
      const now = p.facts?.rivals?.find((r) => r.id === rival.id)?.now;
      return now ? [{ s: p.s, w: now[0], d: now[1], l: now[2] }] : [];
    });
    stories.rival = {
      fact: rival,
      told: (rival.moments ?? []).filter((m) => (m.c ? !told.has(matchKey(m.s, m)) : m.n !== stories.ex?.fact.name)),
      ...span,
      splits: span.whole && splits.length === pages.length ? splits : [],
    };
  }
  return stories;
}

/** The seasons for which a player's line in a capped list is known, a season without him included */
function completeSpan(pages: readonly SeasonPage[], key: 'late' | 'big', cap: number, id: string): number[] {
  return pages.flatMap((p) => {
    const list = p.facts?.[key];
    if (!list) return [];
    return list.some((x) => x.id === id) || list.length < cap ? [p.s] : [];
  });
}

/* ------------------------------------------------------------------------------------------------- the words */

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

type Line = string | false | undefined;

/** What happened decides which lines fit; only among those does the seed choose */
function tell(seed: string, ...groups: ReadonlyArray<readonly [boolean, () => ReadonlyArray<Line>]>): string {
  const lines = (groups.find(([fits]) => fits)?.[1]() ?? []).filter((l): l is string => Boolean(l));
  return lines.length > 0 ? lines[stableHash(seed) % lines.length] : '';
}

const say = (...parts: Line[]): string => parts.filter(Boolean).join(' ');
const eur = (m: number): string => `€${Math.round(m * 10) / 10}M`;
const by = (value: string): string => josa(value, '으로/로');
/** '3-2였다' · '3-0이었다' */
export const was = (value: string): string => `${value}${josaOf(value, '이라/라') === '이라' ? '이었다' : '였다'}`;
/** '3-2다' · '3-0이다' */
export const is = (value: string): string => `${value}${josaOf(value, '이라/라') === '이라' ? '이다' : '다'}`;
const scoreOf = (f: { gf: number; ga: number }): string => `${f.gf}-${f.ga}`;
/** the same score as the boards of the news pictures read it */
const boardOf = (f: { gf: number; ga: number }): string => `${f.gf} - ${f.ga}`;

/** '88분' · '연장 후반 7분': whatever comes after the 90th minute was played in extra time */
export const chronicleMinute = (m: number): string => (m <= 90 ? `${m}분` : m <= 105 ? `연장 전반 ${m - 90}분` : `연장 후반 ${m - 105}분`);

/** '3시즌 동안' · '시즌 1과 시즌 3에' */
export function chronicleSpan(seasons: readonly number[]): string {
  if (seasons.length === 0) return '';
  if (seasons.length >= 3) return '3시즌 동안';
  return `${seasons.length === 1 ? `시즌 ${seasons[0]}` : `${josa(`시즌 ${seasons[0]}`, '와/과')} 시즌 ${seasons[1]}`}에`;
}

export const chronicleWhen = (s: number, f: { r: number; stage?: string }): string => `시즌 ${s} ${f.stage ?? `${f.r}라운드`}`;
const venueOf = (f: ChronicleMatchFact): string =>
  f.home === false ? `${f.opp} 원정` : f.home ? `${josa(f.opp, '와/과')}의 안방 경기` : `${f.opp}전`;
/** '시즌 1 12라운드 첼시 원정' */
export const chronicleMatchName = (s: number, f: ChronicleMatchFact): string => `${chronicleWhen(s, f)} ${venueOf(f)}`;

/** '24골 9도움' · '무실점 21경기, 3골' */
export function chronicleLine(rec: DynastyPlayerCareerRecord, out: PlayerOutput): string {
  const goals = [out.goals > 0 ? `${out.goals}골` : '', out.assists > 0 ? `${out.assists}도움` : ''].filter(Boolean).join(' ');
  const wall = out.cleanSheets > 0 ? `무실점 ${out.cleanSheets}경기` : '';
  if (rec.position === 'GK') return wall;
  if (rec.position === 'DF' && out.goals + out.assists < 15) return [wall, goals].filter(Boolean).join(', ');
  return goals;
}

/** What he did, as the end of a sentence: '14골 3도움을 남겼다' · '35경기를 무실점으로 마쳤다'. Empty when there is nothing to praise. */
export function chronicleDeed(rec: DynastyPlayerCareerRecord, out: PlayerOutput): string {
  if (isBack(rec) && out.cleanSheets > 0 && (rec.position === 'GK' || out.goals + out.assists < 15)) return `${out.cleanSheets}경기를 무실점으로 마쳤다`;
  if (rec.position !== 'GK' && out.goals + out.assists > 0) return `${josa(chronicleLine({ ...rec, position: 'FW' }, out), '을/를')} 남겼다`;
  return out.rating >= 6.6 ? `평균 평점 ${josa(out.rating.toFixed(1), '을/를')} 받았다` : '';
}
/** '77경기에 나서 14골 3도움을 남겼다' */
export const chroniclePlayed = (rec: DynastyPlayerCareerRecord, out: PlayerOutput, apps = `${out.apps}경기`): string => {
  const deed = chronicleDeed(rec, out);
  return deed ? `${apps}에 나서 ${deed}` : `${apps}에 나섰다`;
};

/** When a signing came in: '시즌 1 개막 전' · '시즌 2 겨울' */
export function chronicleArrival(s: number, signing: ChronicleSigningFact): string {
  if (signing.r < 0) return `시즌 ${s}`;
  if (signing.r === 0) return s === 1 ? '시즌 1 개막 전' : `시즌 ${s} 개막을 앞둔 여름`;
  // the winter market opens halfway through the league, after round 17 or 19
  return signing.r >= 15 && signing.r <= 22 ? `시즌 ${s} 겨울` : `시즌 ${s} ${signing.r}라운드 무렵`;
}

/** When an old pupil left: only as exact as the record is */
export const chronicleLeft = (e: ChronicleExFact): string =>
  e.mid ? `시즌 ${e.left} 도중` : e.open ? `시즌 ${e.left}에` : `시즌 ${josa(e.left, '을/를')} 앞두고`;

export interface MemoryPen {
  cupName: string;
  club: string;
  rival: string;
  /** the text before it has said who they are, so the match needs no name */
  named: boolean;
}

/** One memory with a rival */
export function rivalMomentText(m: RivalryMoment, { cupName, club, rival, named }: MemoryPen): string {
  const { m: minute, n: who } = m;
  if (m.k === 'hijack') return who ? `시즌 ${m.s}에는 계약 직전이던 ${josa(who, '을/를')} ${rival}에 빼앗겼다.` : '';
  if (m.k === 'betrayal') return who ? `시즌 ${m.s}에는 ${josa(who, '이/가')} ${josa(club, '을/를')} 떠나 ${by(rival)} 갔다.` : '';
  if (m.gf === undefined || m.ga === undefined || !m.c || m.r === undefined) return '';
  const isFinal = m.k === 'final_win' || m.k === 'final_loss';
  const isTie = isFinal || m.k === 'ko_win' || m.k === 'ko_loss';
  const stage = isFinal ? (m.c === 'cup' ? `${cupName} 결승` : 'UCL 결승') : meetingStageText(m.c, m.r, cupName, !isTie);
  const at = `시즌 ${m.s} ${stage}`;
  const on = `${at}${named ? '' : ` ${rival}전`}에서는`;
  const score = scoreOf({ gf: m.gf, ga: m.ga });
  const pens = m.pf !== undefined && m.pa !== undefined ? `승부차기 ${m.pf}-${m.pa}` : '';
  // the score kept for a tie over two legs is the second leg's
  const twoLegs = m.c === 'ucl' && !isFinal;
  const against = named ? '' : `${josa(rival, '을/를')} `;
  const to = named ? '' : `${rival}에 `;
  const with_ = named ? '' : `${josa(rival, '와/과')} `;
  switch (m.k) {
    case 'final_win':
      return pens ? `${at}에서는 ${with_}${by(score)} 비긴 뒤 ${by(pens)} 이겨 우승컵을 들었다.` : `${at}에서는 ${against}${by(score)} 이겨 우승컵을 들었다.`;
    case 'final_loss':
      return pens ? `${at}에서는 ${with_}${by(score)} 비긴 뒤 ${by(pens)} 져 우승컵을 내줬다.` : `${at}에서는 ${to}${by(score)} 져 우승컵을 내줬다.`;
    case 'ko_win':
      if (twoLegs) return pens ? `${at}에서는 ${with_}승부차기까지 간 끝에 올라갔다.` : `${at}에서는 1, 2차전을 거쳐 ${josa(rival, '을/를')} 제치고 올라갔다.`;
      return pens ? `${at}에서는 ${with_}${by(score)} 비긴 뒤 ${by(pens)} 이겨 올라갔다.` : `${at}에서는 ${against}${by(score)} 이겨 올라갔다.`;
    case 'ko_loss':
      if (twoLegs) return pens ? `${at}에서는 ${with_}승부차기까지 간 끝에 떨어졌다.` : `${at}에서는 ${named ? '1, 2차전 합계에서 밀려' : `${rival}에 막혀`} 떨어졌다.`;
      return pens ? `${at}에서는 ${with_}${by(score)} 비긴 뒤 ${by(pens)} 져 거기서 멈췄다.` : `${at}에서는 ${to}${by(score)} 져 거기서 멈췄다.`;
    case 'late_win':
      return minute === undefined ? '' : `${on} ${chronicleMinute(minute)}에 나온 ${who ? `${who}의 ` : ''}결승골로 ${score} 승리를 챙겼다.`;
    case 'late_loss':
      return minute === undefined ? '' : `${on} ${chronicleMinute(minute)}에 ${who ? `${who}에게 ` : ''}결승골을 맞고 ${by(score)} 졌다.`;
    case 'comeback':
      return `${on} 끌려가던 경기를 ${by(score)} 뒤집었다.`;
    case 'collapse':
      return `${on} 앞서던 경기를 ${by(score)} 내줬다.`;
    case 'heavy_win':
      return `${on} ${by(score)} 크게 이겼다.`;
    case 'heavy_loss':
      return `${on} ${by(score)} 크게 졌다.`;
    case 'red':
      return who && minute !== undefined ? `${on} ${chronicleMinute(minute)}에 ${josa(who, '이/가')} 퇴장당했다.` : '';
    default:
      return '';
  }
}

const TIMES = ['', '한', '두', '세', '네', '다섯', '여섯'];

/**
 * Memories of one kind in one breath: told one by one they would be the same sentence twice.
 * `exits`: how often they put us out of a cup, when that is known; only a full list is counted.
 */
function rivalMomentsText(memories: readonly RivalryMoment[], pen: MemoryPen, exits?: number): string {
  const [strongest] = memories;
  if (memories.length < 2) return strongest ? rivalMomentText(strongest, pen) : '';
  const { cupName, club, rival, named } = pen;
  const list = [...memories].sort((a, b) => a.s - b.s || (a.r ?? 0) - (b.r ?? 0));
  const { k } = strongest;
  if (k === 'betrayal' || k === 'hijack') {
    const seasons = [...new Set(list.map((m) => m.s))];
    const men = (s: number) => {
      const names = list.flatMap((m) => (m.s === s && m.n ? [m.n] : []));
      return names.length === 2 ? `${josa(names[0], '와/과')} ${names[1]}` : names.join(', ');
    };
    return k === 'betrayal'
      ? `${seasons.map((s) => `시즌 ${s}에는 ${josa(men(s), '이/가')}`).join(', ')} ${josa(club, '을/를')} 떠나 ${by(rival)} 갔다.`
      : `${seasons.map((s) => `시즌 ${s}에는 ${josa(men(s), '을/를')}`).join(', ')} 계약 직전에 ${rival}에 빼앗겼다.`;
  }
  if (k === 'ko_loss') {
    const cupOnly = list.every((m) => m.c === 'cup');
    const stageOf = (m: RivalryMoment) => meetingStageText(m.c!, m.r!, cupName);
    const score = (m: RivalryMoment) => (m.pf !== undefined && m.pa !== undefined ? `승부차기 ${m.pf}-${m.pa}` : `${m.gf}-${m.ga}`);
    if (exits === list.length) {
      const head = `${cupOnly ? cupName : '토너먼트'}에서는 ${named ? `${TIMES[exits]} 번 길이 막혔다` : `${rival}에 ${TIMES[exits]} 번 막혔다`}.`;
      const nights = cupOnly
        ? was(list.map((m) => `시즌 ${m.s} ${josa(stageOf(m).replace(`${cupName} `, ''), '은/는')} ${score(m)}`).join(', '))
        : was(list.map((m) => `시즌 ${m.s} ${stageOf(m)}`).join(', '));
      return `${head} ${nights}.`;
    }
    return cupOnly
      ? `${cupName}에서는 ${named ? '' : `${rival}에 `}${by(list.map((m) => `시즌 ${m.s} ${stageOf(m).replace(`${cupName} `, '')}에서 ${score(m)}`).join(', '))} 졌다.`
      : `${list.map((m) => `시즌 ${m.s} ${stageOf(m)}`).join(', ')}에서는 ${named ? '길이' : `${rival}에`} 막혔다.`;
  }
  if (k === 'heavy_loss' || k === 'heavy_win') {
    const nights = list.map((m, i) => `${m.s === list[i - 1]?.s ? '' : `시즌 ${m.s} `}${meetingStageText(m.c!, m.r!, cupName, true)}에는 ${m.gf}-${m.ga}`);
    return `${named ? '' : k === 'heavy_loss' ? `${rival}에 ` : `${josa(rival, '을/를')} `}${by(nights.join(', '))} 크게 ${k === 'heavy_loss' ? '졌다' : '이겼다'}.`;
  }
  return rivalMomentText(strongest, pen);
}

interface Written {
  headline: string;
  body: string;
  chips: Array<{ label: string; value: string }>;
  scene?: ChronicleCard['scene'];
}

type ChipLike = { label: string; value: string } | false | undefined;
const chip = (label: string, value: string) => ({ label, value });
const present = (...chips: ChipLike[]) => chips.filter((c): c is { label: string; value: string } => Boolean(c)).slice(0, 4);

interface Pen {
  seed: string;
  club: string;
  boss: string;
  pages: readonly SeasonPage[];
  careers: readonly DynastyPlayerCareerRecord[];
}

/** How the league ended that season: said when a match has nobody to name and no next match to tell */
function seasonEnd(pen: Pen, s: number, afterDefeat = false): string {
  const snap = pen.pages.find((p) => p.s === s)?.snap;
  if (!snap || !(snap.finalLeagueRank > 0)) return '';
  if (snap.isLeagueChampion) return afterDefeat ? '그래도 그 시즌 리그 우승은 놓치지 않았다.' : '리그 우승도 그 시즌에 나왔다.';
  return `${afterDefeat && snap.finalLeagueRank <= 4 ? '그래도 ' : ''}그 시즌 리그는 ${snap.finalLeagueRank}위로 마쳤다.`;
}

const venueChip = (f: ChronicleMatchFact): ChipLike => f.home !== undefined && chip('장소', f.home ? '안방' : '원정');

/** Up to this fee a signing may be called a small one */
export const SMALL_FEE_M = 10;
/** Above this fee a good signing was worth its price, not a find */
const FAIR_FEE_M = 20;

function writeBargain({ rec, signing, s, out, topScorer }: BargainStory, pen: Pen): Written {
  const { name } = rec;
  const { club } = pen;
  const line = chronicleLine(rec, out);
  const bought = signing.kind === 'buy';
  const fee = eur(signing.feeM ?? 0);
  const from = signing.from ? `${signing.from}에서 ` : '';
  const came = chronicleArrival(s, signing);
  const wall = isBack(rec) && out.cleanSheets > 0 && (rec.position === 'GK' || out.goals < 8);
  const job = rec.position === 'GK' ? '골키퍼' : '수비수';
  const tail = topScorer
    ? '그동안 팀에서 그보다 골을 많이 넣은 선수는 없었다.'
    : rec.statusAtEnd === 'active' && s < 3 && pen.pages.length === 3
      ? '시즌 3을 마칠 때까지 팀에 남았다.'
      : // without goals or clean sheets the average is what he did
        line
        ? `평균 평점은 ${is(out.rating.toFixed(1))}.`
        : '';
  const each = bought && out.goals >= 8 && !wall ? eur((signing.feeM ?? 0) / out.goals) : '';
  const body = tell(
    `${pen.seed}-bargain`,
    [
      Boolean(each),
      () => [
        say(`${came}에 ${from}${josa(name, '을/를')} 데려오며 ${josa(fee, '을/를')} 썼다.`, `그 뒤 ${out.apps}경기에서 ${line}, 한 골에 ${each}꼴이다.`, tail),
        say(`이적료 ${fee}에 산 선수가 ${out.apps}경기를 뛰었다.`, `${came}에 ${from}온 ${name}의 기록은 ${is(line)}.`, tail),
        say(`${came}에 ${josa(club, '은/는')} ${josa(fee, '을/를')} 내고 ${from}${josa(name, '을/를')} 데려왔다.`, `그가 넣은 골이 ${out.goals}개니 골 하나에 ${josa(each, '이/가')} 든 셈이다.`, tail),
        say(`${josa(club, '이/가')} ${name}에게 쓴 이적료는 ${is(fee)}.`, `${came}에 ${from}왔고 그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
      ],
    ],
    [
      bought && wall,
      () => [
        say(`${came}에 ${from}${josa(name, '을/를')} ${fee}에 데려왔다.`, `그가 뛴 ${out.apps}경기 가운데 ${out.cleanSheets}경기가 무실점이었다.`, tail),
        say(`${josa(name, '을/를')} 데려오는 데 ${josa(fee, '이/가')} 들었다.`, `${came}의 일이다. 그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
        say(`이적료 ${fee}짜리 ${josa(job, '이/가')} ${out.apps}경기를 뛰었다.`, `${came}에 ${from}온 ${josa(name, '은/는')} 그중 ${out.cleanSheets}경기를 무실점으로 마쳤다.`, tail),
        say(`${came}에 ${josa(club, '은/는')} ${from}${job} ${josa(name, '을/를')} ${fee}에 샀다.`, `그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
      ],
    ],
    [
      bought,
      () => [
        say(`${came}에 이적료 ${josa(fee, '을/를')} 주고 ${from}데려온 ${josa(name, '은/는')} ${chroniclePlayed(rec, out)}.`, tail),
        say(`${josa(club, '이/가')} ${name}에게 쓴 이적료는 ${is(fee)}.`, `${came}에 왔고 그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
        (signing.feeM ?? 0) <= SMALL_FEE_M
          ? say(`${fee}이면 큰돈은 아니었다.`, `${came}에 ${from}온 ${josa(name, '은/는')} 그 뒤로 ${chroniclePlayed(rec, out)}.`, tail)
          : say(`${josa(name, '을/를')} 데려온 건 ${came}의 일이다. 이적료는 ${was(fee)}.`, `그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
        say(`${josa(name, '은/는')} ${came}에 ${from}온 선수다.`, `이적료는 ${was(fee)}. 그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
      ],
    ],
    [
      true,
      () => [
        say(`${came}에 ${josa(name, '이/가')} 자유계약으로 왔다.`, `그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
        say(`이적료가 들지 않은 영입이다.`, `${came}에 계약한 ${josa(name, '은/는')} ${chroniclePlayed(rec, out)}.`, tail),
        say(`${josa(name, '을/를')} 데려오는 데 이적료는 들지 않았다.`, `${came}에 왔고 그 뒤로 ${chroniclePlayed(rec, out)}.`, tail),
        say(`한 푼도 들이지 않고 데려온 선수가 ${out.apps}경기를 뛰었다.`, `${came}에 온 ${josa(name, '은/는')} ${chronicleDeed(rec, out)}.`, tail),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      bought ? chip('이적료', fee) : chip('영입', '자유계약'),
      chip('출전', `${out.apps}경기`),
      Boolean(line) && chip('기록', line),
      chip('평점', out.rating.toFixed(2)),
    ),
    ...(bought ? ((signing.feeM ?? 0) > FAIR_FEE_M ? { scene: { dear: true as const } } : {}) : { scene: { free: true as const } }),
  };
}

function writeFlop({ rec, signing, out, s, clubMatches, seldom, dearest }: FlopStory, pen: Pen): Written {
  const { name } = rec;
  const { club } = pen;
  const fee = eur(signing.feeM ?? 0);
  const from = signing.from ? `${signing.from}에서 ` : '';
  const came = chronicleArrival(s, signing);
  const line = chronicleLine(rec, out);
  const lastSeason = out.seasons[out.seasons.length - 1];
  const gone = (rec.statusAtEnd === 'sold' || rec.statusAtEnd === 'released') && lastSeason !== undefined;
  const tail = gone ? `이 팀에서 뛴 건 시즌 ${lastSeason}까지다.` : !dearest
      ? ''
      : tell(`${pen.seed}-flop-fee`, [true, () => ['3시즌을 통틀어 그보다 비싼 영입은 없었다.', '구단이 3시즌 동안 더 큰돈을 쓴 선수는 없었다.', `${club}의 3시즌 영입 가운데 이보다 비싼 계약은 없었다.`]]);
  const mark = out.rating.toFixed(1);
  const deal = `${came}에 ${josa(club, '은/는')} ${josa(fee, '을/를')} 내고 ${from}${josa(name, '을/를')} 데려왔다.`;
  const wall = isBack(rec) && out.cleanSheets > 0;
  const output = wall
    ? `${out.apps}경기를 뛰었고 그중 무실점은 ${out.cleanSheets}경기였다. 평균 평점은 ${mark}에 그쳤다.`
    : out.goals + out.assists > 0 && !isBack(rec)
      ? `${out.apps}경기에서 ${line}에 그쳤고 평균 평점은 ${was(mark)}.`
      : `${out.apps}경기를 뛰었지만 ${isBack(rec) ? '' : '골도 도움도 없었고 '}평균 평점은 ${mark}에 그쳤다.`;
  const body = tell(
    `${pen.seed}-flop`,
    [
      clubMatches !== undefined,
      () => [
        say(`${came}에 ${josa(club, '은/는')} ${name}에게 ${josa(fee, '을/를')} 썼다.`, `그 뒤 팀이 치른 ${clubMatches}경기에서 그가 나선 건 ${out.apps}경기다.`, tail),
        say(`${came}에 온 ${fee}짜리 선수 ${josa(name, '은/는')} 좀처럼 그라운드를 밟지 못했다.`, `팀이 치른 ${clubMatches}경기 중 출전은 ${out.apps}경기였다.`, tail),
        say(`${josa(name, '을/를')} 데려올 때 ${josa(club, '은/는')} ${josa(fee, '을/를')} 냈다.`, `자리는 좀처럼 나지 않았다. ${clubMatches}경기 가운데 ${out.apps}경기를 뛰었다.`, tail),
        say(`${came}에 ${from}온 ${name}, 이적료는 ${was(fee)}.`, `팀이 ${clubMatches}경기를 치르는 동안 출전은 ${out.apps}번이었다.`, tail),
      ],
    ],
    [
      seldom,
      () => [
        say(deal, `그가 나선 경기는 ${out.apps}경기에 그쳤다.`, tail),
        say(`${came}에 온 ${fee}짜리 선수 ${josa(name, '은/는')} 자리를 잡지 못했다.`, `출전은 ${out.apps}경기에 머물렀다.`, tail),
        say(`${fee}짜리 계약이었다.`, `${came}에 ${from}온 ${josa(name, '은/는')} 좀처럼 선택을 받지 못했고 ${out.apps}경기를 뛰었다.`, tail),
      ],
    ],
    [
      true,
      () => [
        say(deal, output, tail),
        say(`${josa(name, '이/가')} 온 건 ${came}, 이적료는 ${was(fee)}.`, output, tail),
        say(`${fee}짜리 계약이었다.`, `${came}에 ${from}온 ${josa(name, '은/는')} ${out.apps}경기에 나섰고 평균 평점은 ${mark}에 그쳤다.`, tail),
        say(`몸값을 하지 못한 영입이다.`, `${came}에 ${from}${fee}에 데려온 ${josa(name, '은/는')} ${out.apps}경기에서 평균 평점 ${josa(mark, '을/를')} 받았다.`, tail),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      chip('이적료', fee),
      chip('출전', clubMatches !== undefined ? `${clubMatches}경기 중 ${out.apps}경기` : `${out.apps}경기`),
      Boolean(line) && chip('기록', line),
      out.rating > 0 && chip('평점', out.rating.toFixed(2)),
    ),
    scene: { ...(out.apps >= 20 ? { worn: true as const } : {}), ...(gone ? { gone: true as const } : {}), ...(seldom ? { bench: true as const } : {}) },
  };
}

function writeLate({ name, won, saved, seasons, top }: LateStory, pen: Pen): Written {
  const { club } = pen;
  const span = chronicleSpan(seasons);
  const all = won + saved;
  const list = [won > 0 ? `결승골 ${won}개` : '', saved > 0 ? `동점골 ${saved}개` : ''].filter(Boolean).join(', ');
  const counted = [won > 0 ? `결승골이 ${won}개` : '', saved > 0 ? `동점골이 ${saved}개` : ''].filter(Boolean).join(', ');
  const topWon = top !== undefined && top.gf > top.ga;
  const where = top ? `${chronicleWhen(top.s, top)} ${top.opp}전` : '';
  const at = top ? chronicleMinute(top.m) : '';
  const late = top?.m === 85 ? '경기 막판에' : '85분 이후';
  const scene = !top
    ? ''
    : topWon
      ? `${josa(where, '은/는')} ${at} 그의 골로 갈렸고 스코어는 ${was(scoreOf(top))}.`
      : `${where}에서는 ${at} 그의 골로 ${scoreOf(top)} 동점이 됐다.`;
  const body = tell(
    `${pen.seed}-late`,
    [
      topWon,
      () => [
        say(`${josa(name, '은/는')} ${span} ${late} ${josa(list, '을/를')} 넣었다.`, scene),
        say(`${where}, ${at}에 ${josa(name, '이/가')} 결승골을 넣었다. 경기는 ${by(scoreOf(top!))} 끝났다.`, say(span, `이렇게 늦게 결과를 바꾼 골이 ${all}개다.`)),
        say(`경기가 끝나 갈 때 ${name}의 골이 결과를 바꾼 날이 ${span} ${all}번 있었다.`, scene),
        say(`${josa(club, '은/는')} 늦은 시간에 ${name} 덕을 봤다.`, say(span, `${late} 넣은 ${is(counted)}.`), scene),
      ],
    ],
    [
      top !== undefined,
      () => [
        say(`${josa(name, '은/는')} ${span} ${late} ${josa(list, '을/를')} 넣었다.`, scene),
        say(`지고 끝날 뻔한 경기를 ${name}의 골이 붙들었다.`, scene, say(span, `${late} 넣은 ${is(counted)}.`)),
        say(`경기가 끝나 갈 때 ${name}의 골이 결과를 바꾼 날이 ${span} ${all}번 있었다.`, scene),
      ],
    ],
    [
      true,
      () => [
        say(`${josa(name, '은/는')} ${span} ${late} ${josa(list, '을/를')} 넣었다.`, '모두 경기 결과를 바꾼 골이다.'),
        say(`${josa(club, '은/는')} 늦은 시간에 ${name} 덕을 봤다.`, say(span, `${late} 넣은 ${is(counted)}.`)),
        say(`경기가 끝나 갈 때 ${name}의 골이 결과를 바꾼 날이 ${span} ${all}번 있었다.`, `${late} 넣은 ${is(counted)}.`),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      won > 0 && chip('85분 이후 결승골', `${won}개`),
      saved > 0 && chip('85분 이후 동점골', `${saved}개`),
      top !== undefined && chip(`시즌 ${top.s} ${top.opp}전`, `${at} ${scoreOf(top)}`),
      !top && seasons.length > 0 && chip('기간', seasons.length === 3 ? '3시즌' : `시즌 ${seasons.join('·')}`),
    ),
    ...(top
      ? {
          scene: {
            minute: top.m,
            score: boardOf(top),
            ...(topWon ? {} : { level: true as const }),
            ...(top.stage?.endsWith(' 결승') ? { neutral: true as const } : top.away ? { away: true as const } : {}),
          },
        }
      : {}),
  };
}

function writeBig({ name, goals, ko, fin, seasons, all, vs, wonFinal, job }: BigGameStory, pen: Pen): Written {
  const span = chronicleSpan(seasons);
  // two goals over a whole season against one club are no feat
  const prey =
    vs && vs[1] >= 3
      ? seasons.length === 1
        ? `${vs[0]}에만 ${josa(`${vs[1]}골`, '을/를')} 넣었다.`
        : `${vs[0]}에만 ${josa(`${vs[1]}골`, '을/를')} 넣은 시즌도 있다.`
      : ko >= 2 && ko < goals
        ? `토너먼트 골만 세면 ${ko}골이다.`
        : '';
  const share = all !== undefined && all > goals;
  const kinds = fin > 0 ? '상위 4팀전과 토너먼트에서 넣은 골만 센 숫자다.' : '상위 4팀전과 토너먼트만 센 숫자다.';
  const collected =
    goals >= MARKSMAN_GOALS
      ? say(`큰 경기만 모아도 ${josa(name, '은/는')} ${span} ${goals}골이다.`, kinds, fin > 0 && `결승전 골도 ${fin}개 있다.`, prey)
      : say(`${josa(name, '이/가')} ${span} 큰 경기에서 ${josa(`${goals}골`, '을/를')} 넣었다.`, kinds, fin > 0 && `결승전 골도 ${fin}개 있다.`, prey);
  const body = tell(
    `${pen.seed}-big`,
    [
      fin > 0,
      () => [
        say(`${josa(name, '은/는')} 결승전에서 ${josa(`${fin}골`, '을/를')} 넣었다.`, say(span, `상위 4팀전과 토너먼트에서 넣은 골을 모으면 ${goals}골이다.`), prey),
        collected,
        say(say(span, josa(name, '은/는'), `상위 4팀전과 토너먼트에서 ${josa(`${goals}골`, '을/를')} 넣었다.`), `결승전에서 나온 골도 ${fin}개다.`, prey),
        say(`결승전에서도 골을 넣은 선수다.`, say(span, `${josa(name, '이/가')} ${share ? `넣은 ${all}골 가운데 ${goals}골이` : `넣은 ${goals}골이`} 상위 4팀과의 경기나 토너먼트에서 나왔다.`), prey),
      ],
    ],
    [
      Boolean(job) && share,
      () => [
        say(`${job} ${josa(name, '이/가')} ${span} 넣은 ${all}골 가운데 ${josa(`${goals}골`, '은/는')} 상위 4팀과의 경기나 토너먼트에서 나왔다.`, prey),
        say(`${josa(name, '은/는')} ${job}다. 그래도 ${span} ${josa(`${all}골`, '을/를')} 넣었고, ${goals}골이 상위 4팀전과 토너먼트에서 나왔다.`, prey),
        collected,
      ],
    ],
    [
      share,
      () => [
        say(say(span, `${josa(name, '이/가')} 넣은 ${all}골 가운데 ${josa(`${goals}골`, '은/는')} 상위 4팀과의 경기나 토너먼트에서 나왔다.`), prey),
        goals > ko && say(`순위표 위쪽 팀을 만나도 ${josa(name, '은/는')} 골을 넣었다.`, say(span, `${all}골 중 ${goals}골이 상위 4팀전과 토너먼트에서 나왔다.`), prey),
        collected,
        goals * 2 >= all! && say(`${name}의 골은 약한 상대에게 몰리지 않았다.`, say(span, `${all}골 중 ${goals}골이 상위 4팀이나 토너먼트 상대의 골문에 들어갔다.`), prey),
      ],
    ],
    [
      true,
      () => [
        say(`${josa(name, '은/는')} ${span} 상위 4팀전과 토너먼트에서 ${josa(`${goals}골`, '을/를')} 넣었다.`, prey),
        collected,
        all === goals && say(say(span, `${josa(name, '이/가')} 넣은 ${josa(`${goals}골`, '은/는')} 모두 상위 4팀전과 토너먼트에서 나왔다.`), prey),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      chip('상위 4팀·토너먼트', `${goals}골`),
      ko > 0 && chip('토너먼트', `${ko}골`),
      fin > 0 && chip('결승전', `${fin}골`),
      share && chip('같은 기간 전체', `${all}골`),
    ),
    scene: { ...(wonFinal ? { won: true as const } : {}), ...(fin > 0 ? { final: true as const } : {}) },
  };
}

/** '2승 1무 5패' without the zeros */
export const chronicleRecord = (r: { w: number; d: number; l: number }): string =>
  [r.w > 0 ? `${r.w}승` : '', r.d > 0 ? `${r.d}무` : '', r.l > 0 ? `${r.l}패` : ''].filter(Boolean).join(' ');

/** A tie they or we lost on penalties is a draw in the record: 'never' would not be the whole truth */
export const chronicleTies = (r: ChronicleRivalFact) => {
  const onPens = (k: string) => (r.moments ?? []).some((m) => m.k.endsWith(k) && m.pf !== undefined);
  return {
    winless: r.w === 0 && !r.ko?.w,
    unbeaten: r.l === 0 && !r.ko?.l,
    through: r.w === 0 && r.ko?.w ? (onPens('_win') ? `승부차기에서는 ${r.ko.w}번 이겼다` : `토너먼트에서는 ${r.ko.w}번 올라갔다`) : '',
    out: r.l === 0 && r.ko?.l ? (onPens('_loss') ? `승부차기에서 ${r.ko.l}번 졌다` : `토너먼트에서 ${r.ko.l}번 떨어졌다`) : '',
  };
};

/** '7번 만나 7번 다 졌다' · '7번 만나 1승 1무 5패였다' */
export const chronicleMet = (r: { p: number; w: number; d: number; l: number }): string =>
  r.p > 1 && (r.l === r.p || r.w === r.p) ? `${r.p}번 만나 ${r.p}번 다 ${r.l === r.p ? '졌다' : '이겼다'}` : `${r.p}번 만나 ${was(chronicleRecord(r))}`;

const OUR_WINS: ReadonlySet<RivalryMomentKind> = new Set<RivalryMomentKind>(['late_win', 'comeback', 'heavy_win']);

function writeRival({ fact: r, told, whole, span, tag, splits }: RivalStory, pen: Pen): Written {
  const { club } = pen;
  const { name } = r;
  const cupName = pen.pages[0]?.snap.cupName || '컵대회';
  const record = chronicleRecord(r);
  const goals =
    r.gf === 0 && r.ga === 0
      ? '골은 나오지 않았다'
      : r.gf === 0
        ? `한 골도 넣지 못하고 ${r.ga}골을 내줬다`
        : r.ga === 0
          ? `${r.gf}골을 넣고 한 골도 내주지 않았다`
          : `${r.gf}골을 넣고 ${r.ga}골을 내줬다`;
  const finals = (k: RivalryMomentKind) => (r.moments ?? []).filter((m) => m.k === k).length;
  const lostFinals = Math.min(r.ko?.l ?? 0, finals('final_loss'));
  const wonFinals = Math.min(r.ko?.w ?? 0, finals('final_win'));
  const outs = (r.ko?.l ?? 0) - lostFinals;
  const throughs = (r.ko?.w ?? 0) - wonFinals;
  const memoryPen = (named: boolean): MemoryPen => ({ cupName, club, rival: name, named });
  // the second memory is always of another kind than the first
  const byKind = new Map<RivalryMomentKind, RivalryMoment[]>();
  for (const m of told) if (rivalMomentText(m, memoryPen(true))) byKind.set(m.k, [...(byKind.get(m.k) ?? []), m]);
  const [strongest, second] = [...byKind.values()];
  const memory = (kin: readonly RivalryMoment[] | undefined, named: boolean) => (kin ? rivalMomentsText(kin, memoryPen(named), whole ? outs : undefined) : '');
  const opener = memory(strongest, false);
  const first = memory(strongest, true);
  const boss = r.manager ? `맞은편 벤치에는 늘 ${josa(r.manager, '이/가')} 있었다.` : '';
  const more = memory(second, true) || boss;
  const lastWin = [...splits].reverse().find((sp) => sp.w > 0);
  const latest =
    !lastWin || r.ko?.w
      ? ''
      : r.w > 1
        ? `마지막으로 이긴 건 시즌 ${lastWin.s}의 일이다.`
        : strongest && OUR_WINS.has(strongest[0].k)
          ? '이긴 경기는 그 하나다.'
          : `유일한 승리는 시즌 ${lastWin.s}에 나왔다.`;
  const [one, , three] = splits;
  const ties = chronicleTies(r);
  const turned = splits.length === 3 && one.w === 0 && one.l > 0 && three.w > three.l && !r.ko?.w;
  // the wins of season 3 may be all there were: then the rest is counted without them
  const whole3 = `3시즌을 합치면 ${r.p}경기 ${is(record)}.`;
  const rest = r.d === 0 ? '모두 졌다' : r.l === 0 ? '모두 비겼다' : was(chronicleRecord({ ...r, w: 0 }));
  const sum = turned && three.w === r.w ? `나머지 ${r.p - r.w}경기는 ${rest}.` : whole3;
  const with_ = josa(name, '와/과');
  const met = chronicleMet(r);
  const swept = r.l === r.p || r.w === r.p;
  const body = tell(
    `${pen.seed}-rival`,
    [
      // the seasons before are not on paper: the count is named with its first season and nothing is 'never'
      !whole,
      () => [
        say(`기록이 남은 ${span} ${with_} ${met}.`, `${goals}.`, first || boss),
        say(`${span} ${name}전 성적은 ${r.p}경기 ${is(record)}.`, `${goals}.`, first || boss),
        opener ? say(opener, `${span} ${with_} 치른 ${r.p}경기는 ${record}, ${goals}.`, more) : say(`${span} ${with_} ${r.p}번 만났다.`, `${record}, ${goals}.`, boss),
        ties.winless && say(`${span}는 ${name}전 승리가 없다.`, `${r.p}경기 ${record}, ${goals}.`, first || boss),
      ],
    ],
    [
      ties.winless,
      () => [
        say(`${with_} ${span} ${swept ? met : `${r.p}번 만나 한 번도 이기지 못했다`}.`, swept ? `${goals}.` : `${record}, ${goals}.`, first || boss),
        say(`${josa(name, '은/는')} ${josa(club, '이/가')} 끝내 이겨 보지 못한 팀이다.`, `${met}.`, first || boss),
        say(`${name}전 승리는 끝내 나오지 않았다.`, `${span} ${met}.`, first, more),
        say(opener, `${josa(with_, '은/는')} ${met}.`, `${goals}.`, more),
      ],
    ],
    [
      Boolean(ties.through),
      () => [
        say(`${with_} ${span} ${met}.`, `경기에서는 이기지 못했지만 ${ties.through}.`, first || boss),
        say(`${name}전 ${r.p}경기에 승리는 없다.`, `성적은 ${record}, 그래도 ${ties.through}.`, first || boss),
      ],
    ],
    [
      ties.unbeaten,
      () => [
        say(`${with_} ${span} ${swept ? met : `${r.p}번 만나 한 번도 지지 않았다`}.`, swept ? `${goals}.` : `${record}, ${goals}.`, first || boss),
        say(`${josa(name, '은/는')} ${josa(club, '을/를')} 끝내 이겨 보지 못했다.`, `${josa(club, '은/는')} ${met}.`, first || boss),
        say(opener, `${josa(with_, '은/는')} ${met}.`, `${goals}.`, more),
        say(`${name}전 성적은 ${r.p}경기 ${is(record)}.`, `${goals}.`, first, more),
      ],
    ],
    [
      Boolean(ties.out),
      () => [
        say(`${with_} ${span} ${met}.`, `경기에서는 지지 않았는데 ${ties.out}.`, first || boss),
        say(`${name}전 ${r.p}경기에 패배는 없다.`, `성적은 ${record}, 그런데 ${ties.out}.`, first || boss),
      ],
    ],
    [
      turned,
      () => [
        say(`시즌 1에는 ${josa(name, '을/를')} 한 번도 이기지 못했다. 시즌 3에는 ${three.w}번 이겼다.`, sum, first),
        say(`시즌 1에는 ${name}에 ${one.l}번 졌고 승리는 없었다. 시즌 3에${three.w === r.w ? ' 첫 승이 나왔다' : `는 ${three.w}번 이겼다`}.`, first, whole3),
        say(`${with_} 만난 ${r.p}경기는 ${is(record)}.`, three.w === r.w ? `이긴 경기는 ${r.w === 1 ? '' : '모두 '}시즌 3에 나왔다.` : '시즌 1에는 승리가 없었고, 이긴 경기는 모두 그 뒤에 나왔다.', first),
        say(opener, `시즌 1에 승리가 없던 상대에게 시즌 3에는 ${three.w}번 이겼다.`, sum),
      ],
    ],
    [
      r.l >= r.w + 2,
      () => [
        say(`${with_} ${span} ${met}.`, `${goals}.`, first || boss),
        say(`일정표에서 ${name}의 이름이 보이면 쉽지 않은 날이었다.`, `맞대결 ${r.p}경기는 ${is(record)}.`, first, more),
        say(opener, `${with_} 치른 ${r.p}경기는 ${record}, ${goals}.`, more),
        say(`${name}전 성적은 ${r.p}경기 ${is(record)}.`, first, latest || more),
      ],
    ],
    [
      r.w >= r.l + 2,
      () => [
        say(`${with_} ${span} ${met}.`, `${goals}.`, first || boss),
        say(`맞대결에서 앞선 쪽은 ${is(club)}.`, `${name}전 성적은 ${r.p}경기 ${is(record)}.`, first, more),
        say(opener, `${with_} 치른 ${r.p}경기는 ${record}, ${goals}.`, more),
        say(`${name}에는 ${josa(club, '이/가')} 까다로운 상대였다.`, `${r.p}경기 ${record}, 골은 ${r.gf}대 ${is(String(r.ga))}.`, first),
      ],
    ],
    [
      true,
      () => [
        say(`${with_} ${span} ${met}.`, `${goals}.`, first || boss),
        // level on wins can still be 9:19 on goals
        say(`${name}전 ${r.p}경기는 ${record}, ${Math.abs(r.gf - r.ga) <= 3 ? '어느 쪽도 크게 앞서지 못했다' : goals}.`, first, more),
        say(opener, `${name}전 성적은 ${r.p}경기 ${record}, 골은 ${r.gf}대 ${is(String(r.ga))}.`, more),
        r.w > 0 && r.l > 0 && say(`맞대결 ${r.p}경기에서 ${r.w === r.l ? `${josa(club, '와/과')} ${josa(name, '이/가')} ${r.w}번씩` : `${josa(club, '은/는')} ${r.w}번, ${josa(name, '은/는')} ${r.l}번`} 이겼다.`, first, more),
      ],
    ],
  );
  const ko = whole
    ? [
        [wonFinals, '우승'],
        [throughs, '통과'],
        [lostFinals, '준우승'],
        [outs, '탈락'],
      ]
        .filter(([n]) => (n as number) > 0)
        .map(([n, word]) => `${word} ${n}번`)
        .join(' · ')
    : '';
  return {
    headline: name,
    body,
    chips: present(
      chip(whole ? `맞대결 ${r.p}경기` : `${tag} ${r.p}경기`, record),
      chip(whole ? '득점·실점' : `${tag} 득점·실점`, `${r.gf} · ${r.ga}`),
      Boolean(ko) && chip('토너먼트', ko),
      Boolean(r.manager) && chip('상대 감독', r.manager!.replace(/ 감독$/, '')),
    ),
    ...(r.w === r.l ? {} : { scene: { edge: r.w > r.l ? ('ours' as const) : ('theirs' as const) } }),
  };
}

/** '€40M에 떠난' · '계약이 끝나 떠난': a swap has no fee and is not called a sale */
export const chronicleExit = (e: ChronicleExFact): string =>
  e.via === 'sell' && e.feeM ? `${eur(e.feeM)}에 떠난` : e.via === 'expire' ? '계약이 끝나 떠난' : '팀을 떠난';

function writeEx({ fact: e, hit, wall, whole }: ExStory, pen: Pen): Written {
  const { club } = pen;
  const { name } = e;
  const left = chronicleLeft(e);
  const how = chronicleExit(e);
  const ours = say(`${e.apps}경기`, e.goals > 0 && `${e.goals}골`);
  // '20경기를 남기고 떠났다' would be a man who left before the last twenty
  const gave = `${josa(ours, '을/를')} ${e.goals > 0 ? (e.mid ? '남기고' : '남긴 뒤') : e.mid ? '뛰고' : '뛴 뒤'}`;
  const here = `${club}에서는 ${josa(ours, '을/를')} ${e.goals > 0 ? '남겼다' : '뛰었다'}.`;
  const theirs = say(e.vsG > 0 && `${e.vsG}골`, e.vsA > 0 && `${e.vsA}도움`);
  const sceneWith = (subject: string) =>
    hit
      ? `${chronicleWhen(hit.s, hit)} ${hit.club}전에서 ${subject} ${hit.g >= 2 ? josa(`${hit.g}골`, '을/를') : '골을'} 넣었고 ${josa(club, '은/는')} ${by(scoreOf(hit))} ${hit.gf < hit.ga ? '졌다' : hit.gf === hit.ga ? '비겼다' : '이겼다'}.`
      : '';
  const scene = sceneWith('그가');
  const did = `${josa(theirs, '을/를')} ${e.vsA > 0 ? '올렸다' : '넣었다'}`;
  const meetings = e.vsP === 1 ? '한 번' : `${e.vsP}번`;
  // the match just told may hold all he did against us
  const onlyThen = hit !== undefined && e.vsA === 0 && e.vsG === hit.g;
  const total =
    !whole || !theirs || e.vsP < 2
      ? ''
      : !onlyThen
        ? `옛 팀과는 ${e.vsP}번 만나 ${did}.`
        : hit.g === 1
          ? `옛 팀을 ${e.vsP}번 만나 넣은 골은 그 하나다.`
          : `옛 팀을 ${e.vsP}번 만났고 골은 모두 그날 나왔다.`;
  const body = tell(
    `${pen.seed}-ex`,
    [
      wall,
      () => [
        say(`${left} ${how} ${josa(name, '은/는')} ${club}에서 ${josa(ours, '을/를')} 남긴 선수다.`, `다른 유니폼을 입고 옛 팀을 ${e.vsP}번 만났지만 골은 없었다.`),
        say(`${josa(name, '이/가')} 상대로 나온 경기가 ${e.vsP}번 있었지만 그의 골은 없었다.`, `${club}에서 ${gave} ${left} 떠난 선수다.`),
        say(`${josa(name, '은/는')} ${club}에서 ${gave} ${left} 떠났다.`, `그 뒤로 옛 팀을 ${e.vsP}번 만나 한 골도 넣지 못했다.`),
        say(`${josa(name, '은/는')} 옛 팀을 ${e.vsP}번 만나 골 없이 돌아갔다.`, `${left} ${how} 선수로, ${club} 시절 기록은 ${is(ours)}.`),
      ],
    ],
    [
      Boolean(hit),
      () => [
        say(`${left} ${how} ${josa(name, '이/가')} 상대 선수로 돌아왔다.`, scene, total || here),
        say(`${josa(name, '은/는')} ${club}에서 ${gave} ${left} 떠났다.`, scene, total),
        say(sceneWith(`옛 제자 ${josa(name, '이/가')}`), `${left} ${how} 선수다.`, total || here),
        say(`훈련장에서 매일 보던 ${josa(name, '을/를')} 막지 못한 날이 있다.`, scene, `${left} ${how} 선수다.`, total),
      ],
    ],
    [
      true,
      () => [
        say(`${left} ${how} ${josa(name, '은/는')} 옛 팀과 ${meetings} 만나 ${did}.`, here),
        say(`${josa(name, '은/는')} ${club}에서 ${gave} ${left} 떠났다.`, total || `다시 만난 날 그는 ${did}.`),
        say(`${josa(name, '이/가')} 상대로 나온 경기가 ${meetings} 있었고, 그는 ${did}.`, `${club}에서 ${gave} ${left} 떠난 선수다.`),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      chip('함께한 기록', ours),
      e.feeM !== undefined && e.via === 'sell' && chip('이적료', eur(e.feeM)),
      whole && chip('옛 팀 상대', `${e.vsP}경기 ${theirs || '무득점'}`),
      hit !== undefined && chip(chronicleWhen(hit.s, hit), `${hit.g}골`),
    ),
    scene: {
      ...(hit ? { score: boardOf(hit), ...(hit.stage?.endsWith(' 결승') ? { neutral: true as const } : hit.away ? { away: true as const } : {}) } : {}),
      ...(e.vsG > 0 ? { scored: true as const } : wall ? { silent: true as const } : {}),
    },
  };
}

function writeHomegrown({ rec, out }: CareerStory, pen: Pen): Written {
  const { name } = rec;
  const { club } = pen;
  const span = chronicleSpan(out.seasons);
  const line = chronicleLine(rec, out);
  const appsIn = (s: number) => rec.bySeason[s as DynastySeasonNumber]?.apps ?? 0;
  const firstS = out.seasons[0];
  const lastS = out.seasons[out.seasons.length - 1];
  const rising = out.seasons.length >= 2 && appsIn(lastS) > appsIn(firstS);
  const stayed = rec.statusAtEnd === 'active' && pen.pages.length === 3;
  const path = rising
    ? `시즌 ${firstS}에 ${appsIn(firstS)}경기였던 출전은 시즌 ${lastS}에 ${appsIn(lastS)}경기로 늘었다.`
    : stayed
      ? '시즌 3을 마칠 때까지 팀에 남았다.'
      : '';
  const did = `${chroniclePlayed(rec, out)}.`;
  const body = tell(
    `${pen.seed}-homegrown`,
    [
      out.rating < 6.6,
      () => [
        say(`${club} 유스가 기른 ${josa(name, '은/는')} ${span} ${out.apps}경기를 뛰었다.`, stayed && '아직 배우는 중이다.', rising && path),
        say(`${josa(name, '은/는')} ${club} 유스에서 올라온 선수다.`, `${span} ${did}`, path),
        say(`유스에서 올라온 ${josa(name, '이/가')} ${span} ${out.apps}번 그라운드를 밟았다.`, path),
      ],
    ],
    [
      true,
      () => [
        say(`${club} 유스 출신 ${josa(name, '이/가')} ${span} ${did}`, path),
        say(`${josa(name, '은/는')} 이적료 없이 얻은 선수다. ${club} 유스가 길렀다.`, `${span} ${did}`, path),
        say(`유스 출신에게 자리를 주면 이렇게 된다.`, `${josa(name, '은/는')} ${span} ${did}`, path),
        say(`${club} 유스가 키운 선수가 ${span} ${out.apps}경기를 뛰었다.`, `${josa(name, '은/는')} ${chronicleDeed(rec, out)}.`, path),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      chip('출전', `${out.apps}경기`),
      Boolean(line) && chip('기록', line),
      rec.ovrGrowth > 0 && rec.initialOvr > 0 && chip('성장', `${rec.initialOvr}→${rec.finalOvr}`),
      out.rating > 0 && chip('평점', out.rating.toFixed(2)),
    ),
  };
}

function writeOneClub({ rec, out }: CareerStory, pen: Pen): Written {
  const { name } = rec;
  const { club } = pen;
  const line = chronicleLine(rec, out);
  const matches = pen.pages.every((p) => p.snap.allCompRecord) ? pen.pages.reduce((n, p) => n + p.snap.allCompRecord!.played, 0) : 0;
  const total = matches >= out.apps ? matches : 0;
  const missed = total - out.apps;
  const share = missed === 0 ? `${total}경기 모두` : `${total}경기 중 ${out.apps}경기`;
  const loyal = pen.careers.filter((c) => isStrictFranchiseStar(c) && c.apps > 0);
  const most = loyal.length >= 2 && loyal.every((c) => c.playerId === rec.playerId || c.apps < out.apps);
  const stayed =
    loyal.length < 2
      ? '시즌 1부터 끝까지 남은 선수는 그뿐이다.'
      : most
        ? `시즌 1부터 끝까지 남은 ${loyal.length}명 가운데 가장 많이 뛰었다.`
        : `시즌 1부터 끝까지 남은 선수는 그를 포함해 ${loyal.length}명이다.`;
  const deed = chronicleDeed(rec, out);
  const seldomMissed = missed > 0 && missed <= total * 0.12;
  const body = tell(
    `${pen.seed}-one-club`,
    [
      total > 0,
      () => [
        say(missed === 0 ? `팀이 3시즌 동안 치른 ${total}경기에 ${josa(name, '은/는')} 한 번도 빠지지 않았다.` : `팀이 3시즌 동안 치른 ${total}경기 가운데 ${josa(name, '은/는')} ${out.apps}경기를 뛰었다.`, stayed),
        seldomMissed
          ? say(`3시즌 동안 ${josa(name, '이/가')} 빠진 경기는 ${total}경기 중 ${missed}경기뿐이다.`, deed && `그사이 ${deed}.`, stayed)
          : say(`${josa(name, '은/는')} 3시즌 동안 ${total}경기${missed === 0 ? '를 모두' : ` 중 ${out.apps}경기를`} ${deed ? `뛰며 ${deed}` : '뛰었다'}.`, stayed),
        say(`시즌 1 첫 달에도 시즌 3 마지막 달에도 ${josa(name, '은/는')} ${club} 선수였다.`, `${chroniclePlayed(rec, out, share)}.`, most && stayed),
        say(
          loyal.length <= 8
            ? `3시즌이 지나는 동안 떠난 선수도 새로 온 선수도 많았다. ${josa(name, '은/는')} 남았다.`
            : `${name}의 라커 이름표는 3시즌 내내 그대로였다.`,
          `${chroniclePlayed(rec, out, share)}.`,
          most && stayed,
        ),
      ],
    ],
    [
      true,
      () => [
        say(`${josa(name, '은/는')} 3시즌 동안 ${chroniclePlayed(rec, out)}.`, stayed),
        say(`${josa(name, '이/가')} 3시즌 동안 ${club} 유니폼을 입고 뛴 경기는 ${out.apps}경기다.`, stayed),
      ],
    ],
  );
  return {
    headline: name,
    body,
    chips: present(
      chip('출전', total > 0 ? share : `${out.apps}경기`),
      Boolean(line) && chip('기록', line),
      out.rating > 0 && chip('평점', out.rating.toFixed(2)),
      loyal.length > 0 && chip('3시즌 함께한 선수', `${loyal.length}명`),
    ),
    scene: {
      ...(pen.pages.some((p) => wonSomething(p.snap)) ? { won: true as const } : {}),
      ...(total > 0 && missed === 0 ? { everpresent: true as const } : {}),
      ...(loyal.length > 0 && loyal.length <= 8 ? { changed: true as const } : {}),
    },
  };
}

function writeUncrowned({ rec, out }: CareerStory, pen: Pen): Written {
  const { name } = rec;
  const { club } = pen;
  const span = chronicleSpan(out.seasons);
  const line = chronicleLine(rec, out);
  const here = pen.pages.filter((p) => (rec.seasonsPresent as number[]).includes(p.s));
  // the finals come in May: a season he left in January is not a final he lost
  const stayed = here.filter(({ snap }) => {
    const squad = [...(snap.startersSnapshot ?? []), ...(snap.benchSnapshot ?? [])];
    return squad.length === 0 || squad.some((p) => p?.id === rec.playerId);
  });
  const lost = stayed.find((p) => p.snap.uclResultLabel === '준우승') ?? stayed.find((p) => p.snap.cupResultLabel === '준우승');
  const bestRank = [...here].filter((p) => p.snap.finalLeagueRank > 0).sort((a, b) => a.snap.finalLeagueRank - b.snap.finalLeagueRank)[0];
  const top = bestRank?.snap.finalLeagueRank;
  const near = lost
    ? `가장 가까웠던 건 시즌 ${lost.s} ${lost.snap.uclResultLabel === '준우승' ? 'UCL' : lost.snap.cupName} 준우승이다.`
    : !bestRank
      ? ''
      : top === 2
        ? `시즌 ${bestRank.s}에는 리그 2위까지 갔다.`
        : here.length === 3 && here.every((p) => p.snap.finalLeagueRank === top)
          ? `리그에서는 3시즌 내내 ${top}위였다.`
          : here.length === 1
            ? `그 시즌 리그 순위는 ${top}위였다.`
            : tell(`${pen.seed}-uncrowned-rank`, [true, () => [`리그에서는 시즌 ${bestRank.s}의 ${top}위가 가장 높았다.`, `가장 높이 오른 자리는 시즌 ${bestRank.s}의 리그 ${top}위다.`]]);
  const lastHere = here[here.length - 1]?.s ?? 3;
  const after = pen.pages.find((p) => p.s > lastHere && wonSomething(p.snap));
  const before = pen.pages.find((p) => p.s < (here[0]?.s ?? 1) && wonSomething(p.snap));
  const prizeOf = (snap: DynastySeasonSnapshot) => (snap.uclWon ? 'UCL 우승' : snap.isLeagueChampion ? '리그 우승' : `${snap.cupName} 우승`);
  const missed = after
    ? `${josa(prizeOf(after.snap), '은/는')} 그가 떠난 뒤인 시즌 ${after.s}에 나왔다.`
    : before
      ? `${josa(prizeOf(before.snap), '은/는')} 그가 오기 전인 시즌 ${before.s}의 일이다.`
      : near;
  const did = `${chroniclePlayed(rec, out)}.`;
  const body = tell(`${pen.seed}-uncrowned`, [
    true,
    () => [
      say(`${josa(name, '은/는')} ${span} ${did}`, `그가 있는 동안 ${club}에 우승은 없었다.`, missed),
      after || before
        ? say(`우승 사진에 ${name}의 얼굴은 없다.`, `${span} ${did}`, missed)
        : say(`${josa(name, '은/는')} ${span} ${did}`, '그에게 모자란 건 우승컵뿐이다.', missed),
      say(`${josa(name, '이/가')} 여기서 받지 못한 건 우승 메달뿐이다.`, `${span} ${did}`, missed),
      say(`${josa(name, '은/는')} 제 몫을 했다. ${span} ${did}`, `함께 든 우승컵은 없다.`, missed),
    ],
  ]);
  return {
    headline: name,
    body,
    chips: present(
      chip('출전', `${out.apps}경기`),
      Boolean(line) && chip('기록', line),
      chip('평점', out.rating.toFixed(2)),
      lost
        ? chip(`시즌 ${lost.s} ${lost.snap.uclResultLabel === '준우승' ? 'UCL' : lost.snap.cupName}`, '준우승')
        : bestRank && chip('리그 최고 순위', `${bestRank.snap.finalLeagueRank}위`),
    ),
    scene: {
      ...(lost ? { runnerUp: true as const } : {}),
      ...(lost || top === 2 ? { near: true as const } : {}),
      ...(pen.pages.some((p) => wonSomething(p.snap)) ? {} : { bare: true as const }),
    },
  };
}

function writeClassic({ f, s }: MatchStory, pen: Pen): Written {
  const { club } = pen;
  const { hero, late, hg } = f;
  const score = scoreOf(f);
  const margin = f.gf - f.ga;
  const where = chronicleMatchName(s, f);
  const when = chronicleWhen(s, f);
  const pens = f.pf !== undefined && f.pa !== undefined ? `${f.pf}-${f.pa}` : '';
  const at = late !== undefined ? chronicleMinute(late) : '';
  const heroText = !hero
    ? ''
    : hg && hg >= 2
      ? `${josa(hero, '이/가')} ${hg}골을 넣었다.`
      : late
        ? `${at}에 나온 ${hero}의 골이 결승골이었다.`
        : `결승골은 ${josa(hero, '이/가')} 넣었다.`;
  const ended = seasonEnd(pen, s);
  const behind = f.ht && f.ht[0] < f.ht[1] ? `전반을 ${f.ht[0]}-${by(String(f.ht[1]))} 뒤진 채 마쳤다` : `한때 ${f.trailed}골 차로 끌려갔다`;
  const body = tell(
    `${pen.seed}-classic`,
    [
      Boolean(f.final) && Boolean(pens),
      () => [
        say(`${josa(when, '은/는')} 120분으로 끝나지 않았다.`, `${josa(f.opp, '와/과')} ${by(score)} 비긴 뒤 승부차기에서 ${by(pens)} 이겼다.`, `우승컵은 ${josa(club, '이/가')} 들었다.`),
        say(`${josa(f.opp, '와/과')} 만난 ${when}, ${score}에서 승부가 나지 않았다.`, `승부차기 ${pens}, 우승컵은 ${club}의 것이 됐다.`),
        say(`우승컵이 승부차기에 걸렸다.`, `${when} 상대는 ${f.opp}, 경기는 ${score}에서 멈췄고 승부차기는 ${was(pens)}. 이긴 쪽은 ${is(club)}.`),
        say(`${when}, ${f.opp}전. ${score} 뒤 승부차기 ${pens}.`, `키커들이 차례로 걸어 나갔고 ${josa(club, '이/가')} 우승했다.`),
      ],
    ],
    [
      Boolean(f.final),
      () => [
        say(`${when} 상대는 ${f.opp}, 스코어는 ${was(score)}.`, heroText, `우승컵은 ${josa(club, '이/가')} 들었다.`),
        say(`${when}에서 ${josa(f.opp, '을/를')} ${by(score)} 이겼다.`, heroText, `이 경기로 우승컵 하나가 진열장에 들어왔다.`),
        say(`우승컵까지 한 경기가 남은 날, 상대는 ${was(f.opp)}.`, heroText, `${josa(when, '은/는')} ${score} 승리로 끝났다.`),
        say((f.trailed ?? 0) > 0 ? `끌려가던 결승전을 뒤집었다.` : `${josa(when, '을/를')} 가져온 팀은 ${is(club)}.`, `${(f.trailed ?? 0) > 0 ? `${when}, ` : ''}상대는 ${f.opp}, 스코어는 ${was(score)}.`, heroText),
      ],
    ],
    [
      cameBack(f),
      () => [
        say(`${where}, 팀은 ${behind}.`, `끝났을 때 스코어는 ${was(score)}.`, heroText),
        say(`${where}에서 팀은 ${behind}.`, heroText, `경기는 ${score} 역전승으로 끝났다.`),
        say(`뒤집은 경기 가운데 하나를 고르라면 ${is(where)}.`, `팀은 ${behind}. 최종 스코어는 ${is(score)}.`, heroText),
        say(`스코어만 보면 ${score} 승리지만, 팀은 ${behind}.`, `${where}에서 있었던 일이다.`, heroText),
      ],
    ],
    [
      late !== undefined && late > 90,
      () => [
        say(`${where}, 90분 안에 승부가 나지 않았다.`, `${at}에 ${hero ? `${josa(hero, '이/가')} 결승골을 넣었고` : '결승골이 나왔고'} 경기는 ${by(score)} 끝났다.`),
        say(`${josa(where, '은/는')} 연장까지 갔다.`, `${at}에 나온 ${hero ? `${hero}의 골이` : '골이'} 결승골이 됐고 ${josa(club, '이/가')} ${by(score)} 이겼다.`),
        say(`90분으로 모자란 경기였다.`, `${where}, ${at}에 나온 ${hero ? `${hero}의 골로` : '골로'} ${score} 승리를 챙겼다.`),
        say(hero ? `${hero}, ${at}.` : `${at}의 결승골.`, `이 골로 ${josa(where, '을/를')} ${by(score)} 이겼다.`),
      ],
    ],
    [
      late !== undefined,
      () => [
        say(`${josa(where, '은/는')} ${at}에 갈렸다.`, `${hero ? `${josa(hero, '이/가')} 결승골을 넣었고` : '그때 결승골이 나왔고'} 경기는 ${by(score)} 끝났다.`),
        say(`${josa(at, '이/가')} 될 때까지 승부가 나지 않았다.`, `${where}, ${hero ? `${hero}의 골로` : '그때 나온 골로'} ${score} 승리를 챙겼다.`),
        say(hero ? `${hero}, ${at}.` : `${at}의 결승골.`, `이 골로 ${josa(where, '을/를')} ${by(score)} 이겼다.`),
        !isKnockoutFact(f) && say(`${where}, 무승부로 끝나 가던 경기였다.`, `${at}에 ${hero ? `${josa(hero, '이/가')} 골을 넣어` : '골이 들어가'} ${by(score)} 이겼다.`),
      ],
    ],
    [
      Boolean(pens),
      () => [
        say(f.gf === f.ga ? `${when}에서 ${josa(f.opp, '와/과')} ${by(score)} 비긴 뒤 승부차기로 갔다.` : `${when} ${f.opp}전은 ${by(score)} 끝났지만 두 경기 합계가 같았다.`, `승부차기 ${pens}, 다음 단계로 올라간 쪽은 ${is(club)}.`),
        say(`${when}의 승부는 승부차기로 넘어갔다.`, `${f.opp}전 스코어는 ${score}, 승부차기는 ${was(pens)}. 올라간 쪽은 ${is(club)}.`),
        say(`${where}, 스코어는 ${was(score)}.`, `120분으로 모자라 승부차기를 했고 ${by(pens)} 이겼다.`),
      ],
    ],
    [
      margin >= 4,
      () => [
        say(`${where}, 스코어는 ${was(score)}.`, heroText || ended),
        say(`${where}에서 ${josa(`${f.gf}골`, '을/를')} 넣${f.ga === 0 ? '고 한 골도 내주지 않았다' : f.ga === 1 ? '는 동안 한 골만 내줬다' : `고 ${josa(`${f.ga}골`, '을/를')} 내줬다`}.`, heroText || ended),
        say(`한 경기를 고르라면 ${is(where)}.`, `${josa(club, '이/가')} ${by(score)} 크게 이겼다.`, heroText || ended),
        say(heroText, `${josa(where, '은/는')} ${score} 대승으로 끝났다.`, !heroText && ended),
      ],
    ],
    [
      true,
      () => [
        say(`${where}, 팀은 ${by(score)} 이겼다.`, heroText || ended),
        say(heroText, `${josa(where, '은/는')} ${score} 승리로 끝났다.`, !heroText && ended),
        say(`${when}에서 ${josa(f.opp, '을/를')} ${by(score)} 이겼다.`, heroText || ended),
        say(`한 경기를 고르라면 ${is(where)}.`, `스코어는 ${was(score)}.`, heroText || ended),
      ],
    ],
  );
  return {
    headline: `${f.opp}전 ${score}`,
    body,
    chips: present(
      chip('경기', when),
      pens ? chip('승부차기', pens) : cameBack(f) && (f.ht ? chip('전반', `${f.ht[0]}-${f.ht[1]}`) : chip('최대 열세', `${f.trailed}골 차`)),
      late !== undefined && chip('결승골', at),
      Boolean(hero) && chip('주인공', hg && hg >= 2 ? `${hero} ${hg}골` : hero!),
      !pens && !cameBack(f) && late === undefined && !hero && (venueChip(f) || chip('결과', '승리')),
    ),
    scene: {
      score: boardOf(f),
      ...(f.final ? { neutral: true as const } : f.home === false ? { away: true as const } : {}),
      ...(late !== undefined ? { minute: late } : {}),
      ...(cameBack(f) ? { turned: true as const } : {}),
      ...(pens ? { shootout: true as const } : {}),
      ...(margin >= 4 ? { rout: true as const } : {}),
    },
  };
}

function writeNightmare({ f, s }: MatchStory, pen: Pen): Written {
  const { club } = pen;
  const { next } = f;
  const score = scoreOf(f);
  const where = chronicleMatchName(s, f);
  const when = chronicleWhen(s, f);
  const pens = f.pf !== undefined && f.pa !== undefined ? `${f.pf}-${f.pa}` : '';
  const margin = f.ga - f.gf;
  const ahead = f.ht && f.ht[0] > f.ht[1] ? `전반을 ${f.ht[0]}-${by(String(f.ht[1]))} 앞선 채 마쳤지만` : `${f.led}골 차로 앞섰지만`;
  const secondLeg = Boolean(next && next.opp === f.opp && f.stage?.endsWith(' 1차전'));
  const fate = !next ? '' : `${by(scoreOf(next))} ${next.gf > next.ga ? '이겼다' : next.gf === next.ga ? '비겼다' : '졌다'}`;
  const lostAgain = Boolean(next && next.gf < next.ga);
  const after = !next
    ? seasonEnd(pen, s, true)
    : secondLeg
      ? `2차전${lostAgain ? '도' : '은'} ${fate}.`
      : next.opp === f.opp
        ? `다음 경기에서 다시 만나 ${lostAgain ? '또 ' : ''}${fate}.`
        : lostAgain
          ? `다음 경기인 ${next.opp}전도 ${fate}.`
          : `다음 경기에서는 ${josa(next.opp, next.gf > next.ga ? '을/를' : '와/과')} ${fate}.`;
  const body = tell(
    `${pen.seed}-nightmare`,
    [
      Boolean(f.final),
      () => [
        say(`${when}까지 갔지만 ${f.opp}에 졌다.`, pens ? `경기는 ${score}, 승부차기는 ${was(pens)}.` : `스코어는 ${was(score)}.`, `우승컵은 상대의 것이 됐다.`),
        say(`우승컵까지 한 경기였다.`, `${when}에서 ${f.opp}에 ${pens ? `승부차기 ${by(pens)}` : by(score)} 졌다.`, f.led ? `한때 ${f.led}골 차로 앞섰던 경기다.` : ''),
        say(`${when}, 상대는 ${was(f.opp)}.`, pens ? `${by(score)} 비긴 뒤 승부차기에서 ${by(pens)} 졌다.` : `${by(score)} 졌다.`, `준우승 메달을 받았다.`),
        say(`우승까지 한 계단이 모자랐다.`, `${when}, ${f.opp}전 ${pens ? `승부차기 ${pens}` : score} 패배.`),
      ],
    ],
    [
      Boolean(pens),
      () => [
        say(`${where}, 스코어는 ${was(score)}.`, `승부차기에서 ${by(pens)} 져 대회를 마쳤다.`, after),
        say(`${when}에서 ${f.opp}에 승부차기 ${by(pens)} 졌다.`, `키커들이 나서기 전까지의 스코어는 ${was(score)}.`, after),
        say(f.gf > f.ga ? `이기고도 떨어진 경기다.` : `120분을 버티고도 떨어졌다.`, `${where}, ${score}에 승부차기 ${pens}.`, after),
      ],
    ],
    [
      (f.led ?? 0) >= 2 || Boolean(f.ht),
      () => [
        say(`${where}, 팀은 ${ahead} ${by(score)} 뒤집혔다.`, after),
        say(`${(f.led ?? 0) >= 2 ? '이긴 줄 알았던' : '앞서 가던'} 경기를 내줬다.`, `${where}, ${ahead} ${by(score)} 졌다.`, after),
        say(`${where}에서 팀은 ${ahead} 지키지 못했다.`, `최종 스코어는 ${was(score)}.`, after),
      ],
    ],
    [
      margin >= 3,
      () => [
        say(`${where}에서 ${by(score)} 졌다.`, after),
        say(`${where}, 골문이 ${f.ga}번 열렸다.`, f.gf > 1 ? `팀은 ${josa(`${f.gf}골`, '을/를')} 넣었다.` : f.gf === 1 ? '팀이 넣은 골은 하나였다.' : '팀은 한 골도 넣지 못했다.', after),
        say(`${josa(pen.boss, '이/가')} 다시 보고 싶지 않을 스코어, ${score}.`, `${where}에서 나왔다.`, after),
        say(`${where}에서 ${f.gf > 0 ? `${josa(`${f.gf}골`, '을/를')} 넣는 동안 ${josa(`${f.ga}골`, '을/를')} 내줬다` : `한 골도 넣지 못하고 ${josa(`${f.ga}골`, '을/를')} 내줬다`}.`, after),
      ],
    ],
    [
      true,
      () => [
        say(`${where}, ${by(score)} 졌다.`, after),
        say(`시즌 ${s}에 가장 쓰렸던 패배는 ${f.stage ?? `${f.r}라운드`} ${is(venueOf(f))}.`, `스코어는 ${was(score)}.`, after),
        say(`${josa(f.opp, '이/가')} ${josa(club, '을/를')} 멈춰 세웠다.`, `${where}, 스코어는 ${was(score)}.`, after),
      ],
    ],
  );
  const told = present(
    chip('경기', when),
    Boolean(pens) && chip('승부차기', pens),
    f.ht ? chip('전반', `${f.ht[0]}-${f.ht[1]}`) : (f.led ?? 0) >= 2 && chip('최대 리드', `${f.led}골 차`),
    next && chip(secondLeg ? '2차전' : `다음 ${next.opp}전`, scoreOf(next)),
  );
  return {
    headline: `${f.opp}전 ${score}`,
    body,
    chips: told.length > 1 ? told : present(...told, f.final ? chip('결과', '준우승') : venueChip(f) || chip('결과', '패배')),
    scene: {
      score: boardOf(f),
      ...(f.final ? { neutral: true as const } : f.home === false ? { away: true as const } : {}),
      ...((f.led ?? 0) >= 2 || f.ht ? { turned: true as const } : {}),
      ...(pens ? { shootout: true as const } : {}),
      ...(margin >= 3 ? { rout: true as const } : {}),
    },
  };
}

function writeMiracle({ s, rank, target, points, champion, cup, ucl, money }: MiracleStory, pen: Pen): Written {
  const { club } = pen;
  const cups = [ucl ? 'UCL' : '', cup ?? ''].filter(Boolean).join('과 ');
  const place = champion ? '우승' : `${rank}위`;
  const did = champion ? '리그 우승을 했다' : `리그 ${rank}위를 했다`;
  const spent = money ? (money.spentM > 0 ? `시즌 ${s} 영입에 쓴 이적료는 ${is(eur(money.spentM))}.` : `시즌 ${s}에는 이적료를 한 푼도 쓰지 않았다.`) : '';
  const spentToo = money ? (money.spentM > 0 ? `영입에 쓴 이적료는 ${is(eur(money.spentM))}.` : '이적료는 한 푼도 쓰지 않았다.') : '';
  const extra = cups ? `${cups} 우승컵도 들었다.` : '';
  const goal = `구단이 내건 목표는 ${target}위였다.`;
  const beaten = champion || rank < target;
  const body = tell(
    `${pen.seed}-miracle`,
    [
      beaten,
      () => [
        say(`시즌 ${josa(s, '을/를')} 앞두고 구단이 내건 목표는 리그 ${target}위였다.`, `${josa(club, '은/는')} 승점 ${points}점으로 ${champion ? '리그 우승을 했다' : `리그 ${rank}위에 올랐다`}.`, extra, spentToo),
        say(`구단의 목표는 ${target}위, 결과는 ${was(place)}.`, `시즌 ${s}의 ${josa(club, '은/는')} 승점 ${points}점을 쌓았다.`, extra, spentToo),
        say(`시즌 ${s}에 구단이 바란 건 리그 ${target}위였다.`, `${josa(club, '은/는')} ${champion ? '순위표 맨 위에서' : `${rank}위로`} 시즌을 마쳤다.`, extra, spentToo),
        spent
          ? say(spent, `${money!.spentM > 0 ? '그렇게 짠 팀이' : '있던 선수들로'} ${did}.`, goal, extra)
          : say(`시즌 ${s}, ${josa(club, '은/는')} 승점 ${points}점을 쌓아 ${did}.`, goal, extra),
      ],
    ],
    [
      true,
      () => [
        say(`시즌 ${s}, ${josa(club, '이/가')} ${cups} 우승컵을 들었다.`, `리그는 ${rank}위로 마쳤다.`, spentToo),
        say(`시즌 ${s}의 리그 순위는 ${rank}위였다. 그래도 ${cups} 우승컵을 들었다.`, spentToo),
      ],
    ],
  );
  return {
    headline: beaten ? `시즌 ${s}, 리그 ${place}` : `시즌 ${s}, ${cups} 우승`,
    body,
    chips: present(
      chip('구단 목표', `리그 ${target}위`),
      chip('결과', `리그 ${place}`),
      Boolean(cups) && chip('우승컵', cups),
      money && chip('쓴 이적료', money.spentM > 0 ? eur(money.spentM) : '없음'),
    ),
    scene: {
      ...(champion || cups ? { won: true as const } : {}),
      ...(money && money.spentM <= 0 ? { thrift: true as const } : {}),
      ...(champion || target - rank >= 3 ? { beaten: true as const } : {}),
    },
  };
}

/* ------------------------------------------------------------------------------------------------ the cards */

const MAX_CARDS = 10;
/** Down to this many cards a man may fill two of them; above it the second one goes */
const MIN_CARDS = 6;

/** The stories of a run, the strongest first */
export function buildChronicleCards(input: ChronicleInput): ChronicleCard[] {
  const stories = findChronicleStories(input);
  const pen: Pen = {
    seed: input.id,
    club: input.clubName,
    boss: pressManagerTitle(input.managerName, input.clubName, 2),
    pages: readPages(input),
    careers: Object.values(input.ledger ?? {}).filter((r) => r && isObj(r.bySeason)),
  };
  const cards: Array<{ weight: number; card: ChronicleCard }> = [];
  const add = (
    weight: number,
    id: ChronicleCardId,
    label: string,
    { scene, ...written }: Written,
    rest: Pick<ChronicleCard, 'person' | 'rival'> = {},
  ) => cards.push({ weight, card: { id, label, ...written, ...rest, ...(scene && Object.keys(scene).length > 0 ? { scene } : {}) } });
  const clubOf = (name: string, id?: string, manager?: string): ChronicleCard['rival'] => {
    const club = (id ? findCatalogClub(id) : undefined)?.club ?? findCatalogClubByName(name)?.club;
    return {
      name,
      ...(club ? { primary: club.primaryColor, secondary: club.secondaryColor } : {}),
      // the picture knows a man's look by his bare name
      ...(manager ? { manager: manager.replace(/ 감독$/, '') } : {}),
    };
  };
  const man = (rec: DynastyPlayerCareerRecord) => ({ person: { id: rec.playerId, name: rec.name } });

  const { bargain, flop, late, big, rival, ex, classic, nightmare, miracle, homegrown, oneClub, uncrowned, repeats } = stories;
  if (miracle) add(92, 'small_miracle', '목표를 넘은 시즌', writeMiracle(miracle, pen));
  if (classic) {
    add(74 + (classic.f.final ? 14 : cameBack(classic.f) || classic.f.late ? 6 : 0), 'classic', '최고의 경기', writeClassic(classic, pen), {
      ...(classic.f.hero ? { person: { name: classic.f.hero } } : {}),
      rival: clubOf(classic.f.opp, classic.f.oppId),
    });
  }
  if (rival) {
    const label = rival.fact.stage === 3 ? '숙적' : rival.fact.stage === 2 ? '라이벌' : '신경전';
    add(62 + rival.fact.stage * 7, 'rival', label, writeRival(rival, pen), { rival: clubOf(rival.fact.name, rival.fact.id, rival.fact.manager) });
  }
  if (bargain) add(68 + (bargain.topScorer ? 8 : 0), 'bargain', (bargain.signing.feeM ?? 0) > FAIR_FEE_M ? '제값을 한 영입' : '알짜 영입', writeBargain(bargain, pen), man(bargain.rec));
  if (ex) {
    add(63 + Math.min(12, (ex.hit?.g ?? 0) * 4), 'ex_player', ex.wall ? '막아 낸 옛 제자' : '적으로 만난 옛 제자', writeEx(ex, pen), {
      person: { id: ex.fact.id, name: ex.fact.name, away: true },
      rival: clubOf(ex.hit?.club ?? ex.fact.club),
    });
  }
  if (homegrown) add(64, 'homegrown', '유스 출신', writeHomegrown(homegrown, pen), man(homegrown.rec));
  if (late) add(56 + Math.min(16, (late.won + late.saved) * 3), 'late_hero', '늦은 시간의 해결사', writeLate(late, pen), { person: { id: late.id, name: late.name } });
  if (big) add(56 + Math.min(14, big.fin * 7 + big.goals * 0.4), 'big_game', big.job ? '큰 경기에서 넣은 골' : '큰 경기의 골잡이', writeBig(big, pen), { person: { id: big.id, name: big.name } });
  if (uncrowned) add(59, 'uncrowned', '무관의 이름', writeUncrowned(uncrowned, pen), man(uncrowned.rec));
  if (oneClub) add(58, 'one_club', '끝까지 남은 선수', writeOneClub(oneClub, pen), man(oneClub.rec));
  if (nightmare) add(55, 'nightmare', '가장 아픈 경기', writeNightmare(nightmare, pen), { rival: clubOf(nightmare.f.opp, nightmare.f.oppId) });
  if (flop) add(49, 'flop', '아쉬운 영입', writeFlop(flop, pen), man(flop.rec));
  let kept = cards.filter(({ card }) => card.body.length > 0).sort((a, b) => b.weight - a.weight);
  for (const id of repeats) {
    if (kept.length > MIN_CARDS) kept = kept.filter(({ card }) => card.id !== id);
  }
  return kept.slice(0, MAX_CARDS).map(({ card }) => card);
}
