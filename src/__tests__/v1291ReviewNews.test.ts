import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as cupTemplates from '../data/cupTitleRaceTemplates';
import type { CupStoryContext, TitleRaceContext } from '../data/cupTitleRaceTemplates';
import * as newsTemplates from '../data/newsTemplates';
import type { CommunityPostTemplate, CommunityTemplateContext } from '../data/newsTemplates';
import { computeClubDirectBuyPriceM, evaluateSellingClubStance } from '../engine/cashTransferEngine';
import {
  computeUclNewsStep,
  formatUclNewsRoundLabel,
  generateRoundNewsFeed,
  newsTimeOrder,
  resolveNewsStakes,
} from '../engine/newsEngine';
import type { GenerateRoundNewsParams } from '../engine/newsEngine';
import {
  findAnnouncedBuyout,
  generateBigClubCashBids,
  isContractNewsRound,
  settleExpiringContractIds,
} from '../engine/offseasonEngine';
import { computePlayerMarketValueM } from '../engine/transferEngine';
import { ensureUpcomingTransferHints } from '../engine/transferHintEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState, SeededMegaOfferHint } from '../types/game';
import type { MatchPlayerRating, MatchResult } from '../types/league';
import type { Player } from '../types/player';
import type { UclKnockoutTie, UclTournamentState } from '../types/ucl';

const USER = 'user-club';
type Action = Parameters<typeof gameReducer>[1];
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => gameReducer(acc, a), s);
const players = (list: readonly (Player | null)[]) => list.filter((p): p is Player => p !== null);

let state: GameState;

function openSeason(): GameState {
  return run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
}

interface MatchOptions {
  us?: number;
  them?: number;
  home?: boolean;
  oppId?: string;
  /** Our best rated player; the opponent's man of the match when `oppMom` is set */
  hero?: Player;
  oppMom?: boolean;
  /** Minutes the hero played */
  heroMinutes?: number;
  /** Position he played on the day */
  heroPosition?: Player['position'];
}

function match(o: MatchOptions = {}): MatchResult {
  const { us = 1, them = 0, home = true, oppMom = false, heroMinutes = 90 } = o;
  const season = state.season!;
  const oppId = o.oppId ?? season.clubs.filter((c) => c.id !== USER).slice(-1)[0].id;
  const hero = o.hero ?? players(state.starters).find((p) => p.position === 'FW')!;
  const rate = (p: Player, teamId: string, rating: number, isMom = false): MatchPlayerRating =>
    ({
      playerId: p.id,
      name: p.name,
      teamId,
      position: p.id === hero.id ? (o.heroPosition ?? p.position) : p.position,
      rating,
      goals: 0,
      assists: 0,
      isMom,
      minutesPlayed: p.id === hero.id ? heroMinutes : 90,
    }) as unknown as MatchPlayerRating;
  const oppStar = season.aiRosters[oppId].find((p) => p.position !== 'GK')!;
  const mom = oppMom ? oppStar : hero;
  return {
    fixtureId: 'fx',
    round: 10,
    competition: 'league',
    homeTeamId: home ? USER : oppId,
    awayTeamId: home ? oppId : USER,
    homeGoals: home ? us : them,
    awayGoals: home ? them : us,
    homeXg: 1,
    awayXg: 1,
    homePossession: 50,
    homeShots: 10,
    awayShots: 10,
    homeShotsOnTarget: 5,
    awayShotsOnTarget: 5,
    homeTactic: 'balanced',
    awayTactic: 'balanced',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    homeTacticBonus: 0,
    awayTacticBonus: 0,
    events: [],
    playerRatings: [
      ...players(state.starters).map((p) => rate(p, USER, p.id === hero.id ? 8.1 : 6.6, !oppMom && p.id === hero.id)),
      rate(oppStar, oppId, oppMom ? 8.8 : 6.5, oppMom),
    ],
    momPlayerId: mom.id,
    momPlayerName: mom.name,
    momRating: oppMom ? 8.8 : 8.1,
  } as unknown as MatchResult;
}

function feedParams(over: Partial<GenerateRoundNewsParams> = {}): GenerateRoundNewsParams {
  const season = state.season!;
  const round = over.round ?? 10;
  return {
    prevFeed: undefined,
    seasonNumber: 1,
    round,
    totalRounds: season.totalRounds,
    competition: 'league',
    leagueId: season.leagueId,
    userClubName: state.userClub!.name,
    userClubPrimaryColor: '#123456',
    formation: '4-3-3',
    activeTactic: 'balanced',
    starters: state.starters,
    bench: state.bench,
    clubs: season.clubs,
    aiRosters: season.aiRosters,
    standings: season.standings.map((r, i) => ({ ...r, played: round, points: 40 - i })),
    transferWindows: season.transferWindows,
    completedWindows: season.transferWindows.map((w, i) => (w <= round ? i + 1 : 0)).filter((n) => n > 0),
    lastUserMatch: match(),
    allPlayerStats: season.allPlayerStats,
    otherLeagues: season.otherLeagues,
    ...over,
  };
}
const feedOf = (over: Partial<GenerateRoundNewsParams> = {}) => generateRoundNewsFeed(feedParams(over));

function textsOf(over: Partial<GenerateRoundNewsParams> = {}): string[] {
  const feed = feedOf(over);
  return [
    ...feed.items.map((it) => [it.headline, it.body, it.spoilerTag, ...(it.comments ?? []).map((c) => c.text)].join(' / ')),
    ...(feed.communityPosts ?? []).map((p) => [p.title, p.body, ...p.comments.map((c) => c.text)].join(' / ')),
  ];
}

/** Every template id, so a seed that already used half of them reaches the rest of the pool */
const EVERY_ID = Object.values(newsTemplates)
  .filter((v): v is readonly CommunityPostTemplate[] => Array.isArray(v) && typeof v[0] === 'object')
  .flat()
  .map((t) => t.id);

/** The same situation told many times over with a different set of already used posts */
function manyTexts(over: Partial<GenerateRoundNewsParams>, times = 24): string[] {
  const out: string[] = [];
  for (let i = 0; i < times; i += 1) {
    out.push(...textsOf({ ...over, dynastyUsedTemplateIds: EVERY_ID.filter((_, k) => (k * 7 + i * 13) % 5 < 2) }));
  }
  return out;
}
const none = (texts: string[], pattern: RegExp) => expect(texts.filter((t) => pattern.test(t))).toEqual([]);

beforeAll(() => {
  // the draft and the season are played with one fixed series of rolls
  let seed = 1291;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x80000000;
  });
  state = openSeason();
}, 120_000);
afterAll(() => {
  vi.restoreAllMocks();
});

const bareCtx = (over: Partial<CommunityTemplateContext> = {}): CommunityTemplateContext =>
  ({
    club: '우리 팀',
    opp: '상대 팀',
    score: '1 - 0',
    mom: '김하나',
    momRating: 7.8,
    player: '김하나',
    playerOvr: 85,
    playerRating: 7.4,
    goals: 5,
    assists: 3,
    otherClub: '다른 팀',
    otherPlayer: '박둘',
    otherGoals: 5,
    otherRank: 15,
    formation: '4-3-3',
    tactic: '밸런스',
    rank: 5,
    points: 30,
    round: 20,
    streak: 1,
    lead: 0,
    ...over,
  }) as unknown as CommunityTemplateContext;

describe('v12.91 news templates only say what the context says', () => {
  /** Situations a round can end in; each pool must keep one post that fits all of them */
  const HARD: Partial<CommunityTemplateContext>[] = [
    { remainingRounds: 0, isLastSeason: true, result: 'L', goalDiff: -4, ourGoals: 0, oppGoals: 4, rank: 18, streak: 0, momIsGk: true, venue: 'away' },
    { remainingRounds: 0, isLastSeason: true, result: 'D', goalDiff: 0, ourGoals: 3, oppGoals: 3, rank: 9, streak: 0, momIsGk: true, venue: 'home' },
    { remainingRounds: 0, isLastSeason: true, result: 'W', goalDiff: 1, ourGoals: 5, oppGoals: 4, rank: 1, streak: 0, momIsGk: true, venue: 'away' },
  ];

  it('a pool never runs dry: something neutral fits even the last day of the last season', () => {
    const pools: [string, readonly CommunityPostTemplate[], number[]][] = [
      ['BIG_WIN_TEMPLATES', newsTemplates.BIG_WIN_TEMPLATES, [2]],
      ['LOSS_TEMPLATES', newsTemplates.LOSS_TEMPLATES, [0]],
      ['NORMAL_MATCH_TEMPLATES', newsTemplates.NORMAL_MATCH_TEMPLATES, [1, 2]],
      ['UNSUNG_HERO_TEMPLATES', newsTemplates.UNSUNG_HERO_TEMPLATES, [0, 1, 2]],
      ['TITLE_RACE_TEMPLATES', newsTemplates.TITLE_RACE_TEMPLATES, [0, 1, 2]],
      ['TICKET_SELLOUT_TEMPLATES', newsTemplates.TICKET_SELLOUT_TEMPLATES, [0, 1, 2]],
      ['TICKET_SLUMP_TEMPLATES', newsTemplates.TICKET_SLUMP_TEMPLATES, [0, 1]],
      ['SQUAD_EXODUS_TEMPLATES', newsTemplates.SQUAD_EXODUS_TEMPLATES, [0, 1, 2]],
      ['RIVAL_BETRAYAL_TEMPLATES', newsTemplates.RIVAL_BETRAYAL_TEMPLATES, [0, 1, 2]],
      ['FINAL_ROUND_TEMPLATES', newsTemplates.FINAL_ROUND_TEMPLATES, [0, 1, 2]],
    ];
    for (const [name, pool, situations] of pools) {
      for (const i of situations) {
        const ctx = bareCtx(HARD[i]);
        const left = pool.filter((t) => !t.fits || t.fits(ctx));
        expect(left.length, `${name} #${i}`).toBeGreaterThan(0);
      }
    }
  });

  it('no two posts share an id', () => {
    expect(new Set(EVERY_ID).size).toBe(EVERY_ID.length);
  });
});

describe('v12.91 the round feed matches the match, the table and the calendar', () => {
  it('textA-1: with the winter window behind us nobody waits for it', () => {
    const windowRound = state.season!.transferWindows.slice(-1)[0];
    const texts = manyTexts({ round: windowRound + 8 });
    none(texts, /\d+(R|라운드)\s?(겨울 )?(이적)?시장 (열리면|때)/);
  });

  it('textA-4: after the last round there is no next one', () => {
    for (const [us, them] of [[3, 0], [1, 1], [0, 2]]) {
      const texts = manyTexts({ round: state.season!.totalRounds, lastUserMatch: match({ us, them }) }, 14);
      none(texts, /다음 라운드|다음 경기|시즌은 길|남은 맞대결|다음 상대|남은 \d+경기/);
    }
  });

  it('textA-3: the opponent’s man of the match is never handed to one of ours', () => {
    for (const [us, them] of [[1, 1], [2, 1], [0, 2]]) {
      none(manyTexts({ lastUserMatch: match({ us, them, oppMom: true }) }), /오늘 MOM|MOM은/);
    }
  });

  it('textA-5: a 3-4 defeat is not an attack that was shut out, a 0-4 one is not a goal short', () => {
    none(manyTexts({ lastUserMatch: match({ us: 3, them: 4 }) }), /공격은 다 막히고|골 냄새도/);
    none(manyTexts({ lastUserMatch: match({ us: 0, them: 4 }) }), /한 골만 더/);
  });

  it('textA-7: a back three has no full-backs in its posts', () => {
    const lastUserMatch = { ...match({ us: 3, them: 0 }), homeFormation: '3-4-3' } as MatchResult;
    none(manyTexts({ formation: '3-4-3', lastUserMatch }), /풀백|중원 세 명|중원 셋/);
  });

  it('solo-9: a setup used once is not one we have carried for weeks', () => {
    const tacticalAdaptation = { formation: '4-3-3', tacticId: 'balanced', consecutiveMatches: 1 } as never;
    for (const [us, them] of [[0, 2], [1, 1], [3, 0]]) {
      none(
        manyTexts({ tacticalAdaptation, lastUserMatch: match({ us, them }) }),
        /맨날 똑같이|이제 다 읽힘|이제 상대가 다 읽는|이제 몸에 붙었다|이제 진짜 우리 거|아직 \S+ 고집/,
      );
    }
  });

  it('textA-2: no sell-out is counted when there was none', () => {
    const matchdayBreakdown = {
      baseHomeGateM: 20, bigMatchBonusM: 0, attackEntertainmentBonusM: 0, starPowerBonusM: 0, commercialTicketDeltaM: 0,
      squadIdentityPenaltyM: 0, totalMatchdayRevenueM: 21, avgAttendancePct: 94, homeMatchesPlayed: 6, selloutCount: 0,
      currentSelloutStreak: 0, goalsPerMatch: 2.2, starPowerCount: 2, fanSentiment: 'buzzing',
    } as unknown as GenerateRoundNewsParams['matchdayBreakdown'];
    const texts = manyTexts({ matchdayBreakdown, lastUserMatch: match({ us: 4, them: 0 }) });
    expect(texts.some((t) => t.includes('관중률'))).toBe(true);
    none(texts, /연속 매진|매진 0|매진은 0/);
  });

  it('an angry crowd that still fills the ground is no story about empty seats', () => {
    const base = {
      baseHomeGateM: 20, bigMatchBonusM: 0, attackEntertainmentBonusM: 0, starPowerBonusM: 0, commercialTicketDeltaM: -5,
      squadIdentityPenaltyM: 0, totalMatchdayRevenueM: 12, homeMatchesPlayed: 6, selloutCount: 0,
      currentSelloutStreak: 0, goalsPerMatch: 1.2, starPowerCount: 0, fanSentiment: 'boycott',
    };
    const slump = (avgAttendancePct: number) =>
      feedOf({
        matchdayBreakdown: { ...base, avgAttendancePct } as unknown as GenerateRoundNewsParams['matchdayBreakdown'],
        lastUserMatch: match({ us: 0, them: 1 }),
      }).items.find((it) => it.topicKey === 'ticket-slump');
    expect(slump(92)).toBeUndefined();
    expect(slump(68)?.body).toContain('구단이 벌인 일');
  });

  it('textA-17: two leavers are not called three', () => {
    const departedCorePlayers = ['이공격', '최측면'].map((name, i) => ({
      playerId: `d${i}`, name, position: 'FW', ovr: 86, wasOriginal: true, wasAwakened: false, departureKind: 'big_club_sale', round: 9,
    })) as GenerateRoundNewsParams['departedCorePlayers'];
    const matchdayBreakdown = {
      baseHomeGateM: 20, bigMatchBonusM: 0, attackEntertainmentBonusM: 0, starPowerBonusM: 0, commercialTicketDeltaM: 0,
      squadIdentityPenaltyM: -3, squadIdentityPenaltyReason: 'x', dismantledLine: 'FW', totalMatchdayRevenueM: 14,
      avgAttendancePct: 80, homeMatchesPlayed: 6, selloutCount: 0, currentSelloutStreak: 0, goalsPerMatch: 1.4,
      starPowerCount: 0, fanSentiment: 'boycott',
    } as unknown as GenerateRoundNewsParams['matchdayBreakdown'];
    const texts = manyTexts({ departedCorePlayers, matchdayBreakdown, seasonTurnoverCount: 2 });
    expect(texts.some((t) => t.includes('이공격'))).toBe(true);
    none(texts, /셋이|그 셋|세 명이/);
    // textB-22: money always carries its sign
    none(texts, /티켓 -\d/);
    expect(texts.some((t) => t.includes('티켓 -€3M'))).toBe(true);
  });

  it('solo-6: a free agent does not arrive from a club called FA', () => {
    const buyer = state.season!.clubs.find((c) => c.id !== USER)!;
    const signed = state.season!.aiRosters[buyer.id][3];
    for (const from of ['자유계약 (FA)', '무소속', 'FA']) {
      const recentAiTransfers = [
        {
          playerId: signed.id, playerName: signed.name, ovr: Math.max(86, signed.ovr), age: 27, position: signed.position,
          fromClubName: from, toClubName: buyer.name, leagueId: 'epl', feeM: 0, round: 10,
          occurredPhase: 'mid_season', occurredRound: 10, seasonNumber: 1,
        },
      ] as unknown as GenerateRoundNewsParams['recentAiTransfers'];
      const texts = manyTexts({ recentAiTransfers }, 8);
      expect(texts.some((t) => t.includes(signed.name))).toBe(true);
      none(texts, /(자유계약 \(FA\)|무소속|FA)(에서 뛰던|의 핵심|에서 데려| 팬|과 결별|와 결별|, .*이적료)/);
    }
  });

  it('dot-5: both shields of a deal between two other clubs wear their own colours', () => {
    const [seller, buyer] = state.season!.clubs.filter((c) => c.id !== USER);
    const moved = [...state.season!.aiRosters[buyer.id]].sort((a, b) => b.ovr - a.ovr)[0];
    const items = feedOf({
      recentAiTransfers: [
        {
          playerId: moved.id, playerName: moved.name, ovr: 90, age: 26, position: moved.position,
          fromClubName: seller.name, toClubName: buyer.name, leagueId: 'epl', feeM: 95, round: 10,
          occurredPhase: 'mid_season', occurredRound: 10, seasonNumber: 1,
        },
      ] as unknown as GenerateRoundNewsParams['recentAiTransfers'],
    }).items;
    const deal = items.find((it) => it.visualMeta?.leftLabel === seller.name && it.visualMeta?.rightLabel === buyer.name);
    expect(deal).toBeDefined();
    expect(deal!.visualMeta!.leftColor).toBe(seller.primaryColor);
    expect(deal!.visualMeta!.rightColor).toBe(buyer.primaryColor);
  });

  it('dot-1: half-time orders do not send the report to the medical room, a real injury does and shows him', () => {
    const lastUserMatch = match({ us: 0, them: 2 });
    lastUserMatch.halftimeAdjusted = true;
    lastUserMatch.events = [
      { id: 'e', minute: 46, type: 'tactical_shift', teamId: USER, playerName: '', description: '하프타임 지시로 전술을 바꿨습니다.' } as never,
    ];
    const lossItem = (over: Partial<GenerateRoundNewsParams>) =>
      feedOf({ lastUserMatch, ...over }).items.find((it) => it.topicKey?.startsWith('loss-r'))!;
    expect(lossItem({}).visualMeta!.kind).not.toBe('medical_injury_blow');
    const hurt = players(state.starters).find((p) => p.position === 'DF')!;
    const report = lossItem({ injuredInLastMatch: [hurt.id] });
    expect(report.visualMeta!.kind).toBe('medical_injury_blow');
    expect(report.visualMeta!.playerName).toBe(hurt.name);
    expect(report.body).toContain(hurt.name);
  });

  it('dot-3, textA-8: the save picture carries the goalkeeper’s name and posts treat him as one', () => {
    const keeper = players(state.starters).find((p) => p.position === 'GK')!;
    const striker = players(state.starters).find((p) => p.position === 'FW')!;
    const report = (us: number, hero: Player) =>
      feedOf({ lastUserMatch: match({ us, them: 0, hero }) }).items.find((it) => it.visualMeta?.scoreText)!.visualMeta!;
    for (const us of [1, 3, 5]) {
      expect(report(us, keeper).kind).toBe('gk_heroics');
      expect(report(us, keeper).playerName).toBe(keeper.name);
      expect(report(us, striker).kind).not.toBe('gk_heroics');
      expect(report(us, striker).playerName).toBe(striker.name);
    }
    none(manyTexts({ lastUserMatch: match({ us: 3, them: 0, hero: keeper }) }), new RegExp(`${keeper.name}[^/]{0,14}(드리블|슈팅|돌파|골 넣)`));
  });

  it('textB-21, solo-11: a man taken off did not play to the end', () => {
    const texts = manyTexts({ lastUserMatch: match({ us: 0, them: 1, heroMinutes: 61 }) });
    none(texts, /끝까지 뛰었|끝까지 뛰는|90분 내내 뛰/);
  });

  it('solo-12: posts do not wish for a treble that is gone', () => {
    const gone = { cupAlive: false, trebleAlive: false, hasTrophies: false, round: 30 };
    const texts = [
      ...manyTexts({ ...gone, lastUserMatch: match({ us: 3, them: 0 }) }),
      ...manyTexts({ ...gone, lastUserMatch: match({ us: 1, them: 1 }) }),
    ];
    none(texts, /트레블 들고 와서|컵이랑 리그 같이/);
    // nobody mocks a club without a trophy, far from the top, for boasting about trebles
    const standings = state.season!.standings.map((r, i) => ({ ...r, played: 30, points: r.teamId === USER ? 25 : 70 - i }));
    none(manyTexts({ ...gone, standings: [...standings].sort((a, b) => b.points - a.points), lastUserMatch: match({ us: 0, them: 2 }) }), /맨날 트레블/);
  });

  it('solo-17: the award card shows his real OVR, or none when it is unknown', () => {
    const cue = (ovr: number) => [
      { id: 'm1', kind: 'monthly_potm', round: 10, playerId: 'x1', playerName: '남의에이스', position: 'MF', ovr, clubName: state.season!.clubs[3].name },
    ] as unknown as GenerateRoundNewsParams['recentMarketNewsCues'];
    const card = (ovr: number) => feedOf({ recentMarketNewsCues: cue(ovr) }).items.find((it) => it.visualMeta?.kind === 'awards_gala')!;
    expect(card(91).visualMeta!.playerOvr).toBe(91);
    expect(card(0).visualMeta!.playerOvr).toBeUndefined();
  });

  it('a former player who joins a giant abroad is not our title rival', () => {
    const abroad = state.season!.otherLeagues!.laliga!.clubs[0];
    const rivalBetrayalEvents = [
      {
        id: 'b1', playerId: 'gone-1', playerName: '김떠난', position: 'FW', ovr: 89, age: 27, fromClubName: '우리 팀',
        toClubName: abroad.name, toLeagueId: 'laliga', transferKind: 'direct_sale', feeM: 80, round: 0, seasonNumber: 1,
        occurredPhase: 'offseason',
        formerRecord: { appearances: 40, goals: 22, assists: 6, cleanSheets: 0, wasYouthGraduate: false, wasAwakenedByUser: false },
      },
    ] as unknown as GenerateRoundNewsParams['rivalBetrayalEvents'];
    const texts = manyTexts({ round: 1, rivalBetrayalEvents }, 8).filter((t) => t.includes('김떠난'));
    expect(texts.length).toBeGreaterThan(0);
    none(texts, /라이벌|맞대결|우승 경쟁팀|우승을 다투는|우리 홈에 오는/);
  });
});

describe('v12.91 contracts and the summer market keep what the news announced', () => {
  it('solo-2: the late-season article names a settled player, and nobody when none is settled', () => {
    const named = players(state.starters).find((p) => p.position === 'MF')!;
    // the paper writes about a contract every third round
    const round = 31;
    expect(isContractNewsRound(round, state.season!.totalRounds)).toBe(true);
    const item = (ids: string[]) =>
      feedOf({ round, expiringContractIds: ids }).items.find((it) => it.topicKey?.startsWith('fa-exp-'));
    expect(item([named.id])?.headline).toContain(named.name);
    expect(item([])).toBeUndefined();
  });

  it('solo-3: summer rumours are only spread where a summer market follows', () => {
    const season = { ...state.season!, currentRound: state.season!.totalRounds - 1, upcomingTransferHints: null };
    const hints = (seasonNumber: number) =>
      ensureUpcomingTransferHints({ season: { ...season, seasonNumber } as never, starters: state.starters, bench: state.bench, storyMode: null });
    expect(hints(1)?.windowType).toBe('summer');
    expect(hints(3)).toBeNull();
    expect(
      ensureUpcomingTransferHints({ season: season as never, starters: state.starters, bench: state.bench, storyMode: { storyId: 'x' } as never }),
    ).toBeNull();
  });

  it('solo-3: an announced bargain is sold at the announced discount and its club will talk', () => {
    const club = state.season!.clubs.find((c) => c.id !== USER)!;
    const player = state.season!.aiRosters[club.id][0];
    const price = (summerDiscountPct?: number) =>
      computeClubDirectBuyPriceM({ player, clubRank: 1, leagueSize: 20, isWinter: false, summerDiscountPct });
    const market = computePlayerMarketValueM(player);
    expect(price().askingPriceM).toBe(market);
    expect(price(24).askingPriceM).toBe(Math.max(1, Math.round(market * 0.76)));
    const stance = evaluateSellingClubStance({ player, club, clubRank: 1, leagueSize: 20, isStarter: true, isWinter: false, isListed: true });
    expect(stance.stance).toBe('negotiable');
  });

  it('modes-11: the big club that was announced to pay over the market value does so, expiring contract or not', () => {
    const season = state.season!;
    const star = players(state.starters).filter((p) => !p.isLegend && p.position !== 'GK').sort((a, b) => b.ovr - a.ovr)[0];
    const buyer = season.otherLeagues!.laliga!.clubs[0];
    const seededSummerHint: SeededMegaOfferHint = {
      targetPlayerId: star.id, targetPlayerName: star.name, targetPosition: star.position, targetOvr: star.ovr,
      buyingClubId: buyer.id, buyingClubName: buyer.name, buyingLeagueId: 'laliga', premiumPct: 33, seededAtRound: 34,
    };
    const bid = (announced: string[]) =>
      generateBigClubCashBids({
        squad: [...state.starters, ...state.bench],
        userLeagueId: season.leagueId,
        userLeagueClubs: season.clubs,
        otherLeagues: season.otherLeagues ?? {},
        combinedStats: {},
        seededSummerHint,
        expiringPlayerIds: new Set([star.id]),
        announcedExpiringIds: new Set(announced),
        // never the one-in-four club that ignores the contract
        rng: () => 0.9,
      }).find((b) => b.player.id === star.id)!;
    expect(bid([]).offerCashM).toBeGreaterThan(bid([]).marketValueM ?? 0);
    expect(bid([]).contractExpiringDiscountPct).toBeUndefined();
    expect(bid([star.id]).contractExpiringDiscountPct).toBeGreaterThan(0);
  });

  it('a whole season into the summer: the names, the discount and the buyout are the announced ones', () => {
    let s = run(state, { type: 'SKIP_TO_SEASON_END' });
    const season = s.season!;
    const settled =
      season.expiringContractIds ?? settleExpiringContractIds({ season, starters: s.starters, bench: s.bench, youthGraduateIds: [] });
    // the rumour itself, as the last rounds would have seeded it
    const hints = ensureUpcomingTransferHints({
      season: { ...season, currentRound: season.totalRounds - 1, upcomingTransferHints: null },
      starters: s.starters,
      bench: s.bench,
      storyMode: null,
    })!;
    s = { ...s, season: { ...season, upcomingTransferHints: hints, expiringContractIds: settled } };
    s = run(s, { type: 'ENTER_UCL_MODE' });
    if (s.season?.ucl && !s.season.ucl.completed) s = run(s, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
    const buyout = findAnnouncedBuyout({
      season: s.season!,
      ownedPlayerIds: new Set(players([...s.starters, ...s.bench]).map((p) => p.id)),
    });
    s = run(s, { type: 'ENTER_DYNASTY_OFFSEASON' });
    const off = s.dynasty!.offseason!;
    const listed = new Set((off.expiringContracts ?? []).map((c) => c.player.id));
    for (const id of settled) expect(listed.has(id)).toBe(true);

    expect(off.summerBargains?.length).toBeGreaterThan(0);
    const rosters = [s.season!.aiRosters, ...Object.values(s.season!.otherLeagues ?? {}).map((l) => l!.aiRosters)];
    for (const bargain of off.summerBargains!) {
      const seeded = hints.seededBargains.find((b) => b.playerId === bargain.playerId)!;
      expect(bargain.discountPct).toBe(seeded.discountPct);
      expect(rosters.some((r) => r?.[bargain.clubId]?.some((p) => p.id === bargain.playerId))).toBe(true);
    }
    if (buyout) {
      const onSale = off.buyoutTargets!.find((b) => b.player.id === buyout.player.id)!;
      expect(onSale.buyoutFeeM).toBe(buyout.buyoutFeeM);
    }
  }, 180_000);
});

describe('v12.91 Champions League news keeps its place', () => {
  const tie = (stage: UclKnockoutTie['stage'], legs: 0 | 1 | 2, ours = true): UclKnockoutTie =>
    ({
      id: `${stage}-0`, stage, tieIndex: 0, teamAId: ours ? USER : 'c1', teamBId: 'c2',
      ...(legs >= 1 ? { leg1: {} as MatchResult } : {}), ...(legs >= 2 ? { leg2: {} as MatchResult } : {}),
      aggTeamA: 0, aggTeamB: 0, winnerId: null,
    }) as UclKnockoutTie;
  const ucl = (stage: string, ties: Partial<Record<string, UclKnockoutTie[]>>, over: Partial<UclTournamentState> = {}) =>
    ({ stage, leaguePhaseRound: 8, ties: { playoff: [], r16: [], qf: [], sf: [], final: [], ...ties }, completed: false, userParticipated: true, ...over }) as unknown as UclTournamentState;

  it('every leg has its own step, in order', () => {
    const done = { playoff: [tie('playoff', 2, false)] };
    const steps = [
      ucl('playoff', { playoff: [tie('playoff', 1)] }),
      ucl('playoff', { playoff: [tie('playoff', 2)] }),
      ucl('r16', { ...done, r16: [tie('r16', 1)] }),
      ucl('r16', { ...done, r16: [tie('r16', 2)] }),
      ucl('qf', { ...done, r16: [tie('r16', 2)], qf: [tie('qf', 1)] }),
      ucl('sf', { ...done, r16: [tie('r16', 2)], qf: [tie('qf', 2)], sf: [tie('sf', 1)] }),
    ].map(computeUclNewsStep);
    expect(steps).toEqual([9, 10, 11, 12, 13, 15]);
  });

  it('solo-21: the badge names the round we played, and a club outside Europe has no UCL round', () => {
    expect(formatUclNewsRoundLabel(ucl('qf', { r16: [tie('r16', 2)], qf: [tie('qf', 1, false)] }))).toBe('UCL 16강');
    expect(formatUclNewsRoundLabel(ucl('league_phase', {}, { leaguePhaseRound: 3 }))).toBe('UCL 3R');
    expect(formatUclNewsRoundLabel(ucl('completed', {}, { userParticipated: false }))).toBe('리그 종료 뒤');
  });

  it('European news is newer than the last league round', () => {
    const at = (round: number, competition: 'league' | 'ucl') => newsTimeOrder({ round, competition });
    expect(at(1, 'ucl')).toBeGreaterThan(at(38, 'league'));
    expect(at(99, 'league')).toBeGreaterThan(at(18, 'ucl'));
  });

  it('once we are out, the rounds the others play bring no filler about us', () => {
    const season = state.season!;
    const opp = season.clubs.find((c) => c.id !== USER)!;
    const leg = (us: number, them: number): MatchResult => ({ ...match({ us, them, oppId: opp.id }), competition: 'ucl', round: 9 });
    const r16 = [{ ...tie('r16', 2), teamBId: opp.id, leg1: leg(0, 1), leg2: leg(0, 2), aggTeamA: 0, aggTeamB: 3, winnerId: opp.id }];
    const base = { competition: 'ucl' as const, clubs: season.clubs, standings: season.standings };
    const out = ucl('r16', { r16 }, { userEliminatedAt: 'r16', lastUserMatch: r16[0].leg2 } as Partial<UclTournamentState>);
    const told = feedOf({ ...base, round: 12, ucl: out, lastUserMatch: r16[0].leg2 });
    expect(told.items.length).toBeGreaterThan(0);
    const later = generateRoundNewsFeed(
      feedParams({ ...base, round: 14, prevFeed: told, ucl: { ...out, stage: 'qf' } as UclTournamentState, lastUserMatch: r16[0].leg2 }),
    );
    expect(later.items.length).toBe(told.items.length);
    expect(later.communityPosts?.length).toBe(told.communityPosts?.length);
  });

  it('what is still to win comes from the cup, the table and Europe', () => {
    const season = state.season!;
    const standings = season.standings.map((r, i) => ({ ...r, played: 36, points: r.teamId === USER ? 40 : 80 - i }));
    const cup = { ...season.cup!, completed: false, userEliminatedAt: 'r16' };
    const stakes = resolveNewsStakes({ season: { cup, ucl: null, standings, totalRounds: 38 } as never });
    expect(stakes).toEqual({ cupAlive: false, trebleAlive: false, hasTrophies: false });
  });
});

describe('v12.91 cup and title-race wording', () => {
  it('textA-6, textA-20: particles follow the way a score or a gap is read', () => {
    expect(cupTemplates.withRo('2 - 0')).toBe('2 - 0으로');
    expect(cupTemplates.withRo('3 - 1')).toBe('3 - 1로');
    const t = {
      club: '우리 팀', rival: '맞수', rank: 1, rivalRank: 2, points: 70, rivalPoints: 67, gap: 3, gapTag: '3점 차', gapLine: '우리 팀이 승점 3점 앞서 있습니다.',
      rivalStar: '박둘', rivalStarStat: '리그 12골', ourStar: '김하나', ourStarStat: '리그 14골', form: '3승 1무 1패', rivalForm: '4승 1패',
      score: '2 - 1', hero: '김하나', heroRating: '8.0', round: 33, matchRound: 34, remaining: 5, magic: 3, chaser: '맞수', lead: 3,
      leadTag: '3점 차', prevLeader: '맞수', clinchTag: '4경기 남기고',
    } as TitleRaceContext;
    const lines = Object.values(cupTemplates.TITLE_ARTICLE_TEMPLATES).flat().flatMap((a) => [a.headline(t), a.body(t)]);
    expect(lines.length).toBeGreaterThan(20);
    for (const line of lines) {
      expect(line).not.toMatch(/차으로|동률로로|undefined|에에|라운드에서에/);
      expect(line).not.toMatch(/끝까지 뛰었지만/);
    }
  });

  it('the cup article calls him man of the match only when he was', () => {
    const c = {
      club: '우리 팀', opp: '상대 팀', cup: 'FA컵', cupName: 'FA컵', stage: '8강', nextStage: '4강', score: '2 - 1', hero: '김하나', heroRating: '8.0', heroIsMom: false,
      star: '박둘', starStat: 'OVR 88', oppStar: '박둘', oppRank: 7, rank: 2, ambition: '우승', trophyTag: '더블 달성', rotated: 0, rotatedNames: '',
      winner: '이긴 팀', loser: '진 팀', winnerRank: 15, loserRank: 2,
    } as unknown as CupStoryContext;
    const bodies = Object.values(cupTemplates.CUP_ARTICLE_TEMPLATES).flat().map((a) => `${a.headline(c)} ${a.body(c)}`);
    expect(bodies.filter((b) => /MOM/.test(b))).toEqual([]);
    expect(bodies.filter((b) => /끝까지 뛰었지만/.test(b))).toEqual([]);
  });
});
