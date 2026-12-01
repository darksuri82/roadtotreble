import { describe, expect, it } from 'vitest';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import type { GenerateRoundNewsParams } from '../engine/newsEngine';
import {
  getRivalBetrayalNewsKey,
  getWorldTransferNewsKey,
  isTransferNewsTimely,
  markTransferNewsPublished,
} from '../engine/transferNewsTiming';
import { createInitialState, gameReducer } from '../store/GameContext';
import type {
  AiOffseasonTransferLog,
  RivalBetrayalTransferEvent,
  SeasonNewsFeedState,
} from '../types/dynasty';

function setupStartedSeason() {
  let s = createInitialState();
  s = gameReducer(s, { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return s;
}

const BASE = setupStartedSeason();
const SEASON = BASE.season!;

function makeBetrayal(overrides: Partial<RivalBetrayalTransferEvent> = {}): RivalBetrayalTransferEvent {
  return {
    id: 'betrayal-sale-s2-calafiori',
    playerId: 'test-calafiori',
    playerName: '리카르도 칼라피오리',
    position: 'DF',
    ovr: 87,
    age: 24,
    fromClubName: BASE.userClub.name,
    toClubName: '바이에른 뮌헨 (테스트)',
    toLeagueId: 'bundesliga',
    transferKind: 'direct_sale',
    feeM: 70,
    formerRecord: {
      playerId: 'test-calafiori',
      playerName: '리카르도 칼라피오리',
      position: 'DF',
      ovrAtDeparture: 87,
      departedSeason: 1,
      departureType: 'big_club_sale',
      appearances: 34,
      goals: 3,
      assists: 5,
      cleanSheets: 14,
      wonTrophyWithUser: true,
      wasAwakenedByUser: false,
      wasYouthGraduate: false,
    },
    round: 1,
    seasonNumber: 2,
    occurredPhase: 'offseason',
    occurredRound: 0,
    ...overrides,
  };
}

function makeWorldLog(overrides: Partial<AiOffseasonTransferLog> = {}): AiOffseasonTransferLog {
  return {
    playerId: 'test-world-star',
    playerName: '테스트 월드 스타',
    ovr: 88,
    age: 25,
    position: 'FW',
    fromClubName: '테스트 판매 구단',
    toClubName: '테스트 영입 구단',
    leagueId: 'laliga',
    feeM: 80,
    ...overrides,
  };
}

function baseParams(round: number, prevFeed?: SeasonNewsFeedState): GenerateRoundNewsParams {
  return {
    prevFeed,
    seasonNumber: 2,
    round,
    totalRounds: 38,
    competition: 'league',
    leagueId: SEASON.leagueId,
    userClubName: BASE.userClub.name,
    formation: BASE.formation,
    activeTactic: SEASON.defaultTactic,
    starters: BASE.starters,
    bench: BASE.bench,
    clubs: SEASON.clubs,
    aiRosters: SEASON.aiRosters,
    standings: SEASON.standings,
    transferWindows: SEASON.transferWindows,
    completedWindows: [],
    lastUserMatch: null,
    allPlayerStats: SEASON.allPlayerStats,
    otherLeagues: SEASON.otherLeagues,
  };
}

const isBetrayalItem = (id: string) => id.includes('rival-betrayal');
const isWorldItem = (id: string) => id.includes('world-bigdeal');
const isAnyTransferItem = (id: string) => isWorldItem(id) || isBetrayalItem(id);

/** Plays rounds [from..to] sequentially and returns the rounds in which a matching article was newly published. */
function runRounds(params: {
  from: number;
  to: number;
  betrayals?: RivalBetrayalTransferEvent[];
  worldLogs?: AiOffseasonTransferLog[];
  match: (id: string) => boolean;
  prevFeed?: SeasonNewsFeedState;
}): { publishedRounds: number[]; feed: SeasonNewsFeedState | undefined } {
  let feed = params.prevFeed;
  const publishedRounds: number[] = [];
  for (let r = params.from; r <= params.to; r += 1) {
    const prevIds = new Set((feed?.items ?? []).map((it) => it.id));
    feed = generateRoundNewsFeed({
      ...baseParams(r, feed),
      rivalBetrayalEvents: params.betrayals ?? [],
      recentAiTransfers: params.worldLogs ?? [],
    });
    if (feed.items.some((it) => !prevIds.has(it.id) && params.match(it.id))) {
      publishedRounds.push(r);
    }
  }
  return { publishedRounds, feed };
}

describe('v11.5.0 transfer / rival-move news strict timing gate', () => {
  it('1. offseason sale to a rival is reported once in the opening rounds and never again (R3+, R20)', () => {
    const { publishedRounds, feed } = runRounds({
      from: 1,
      to: 24,
      betrayals: [makeBetrayal()],
      match: isBetrayalItem,
    });
    expect(publishedRounds).toEqual([1]);
    expect(feed!.publishedTransferNewsKeys).toContain(getRivalBetrayalNewsKey(makeBetrayal()));
  });

  it('2. offseason event first seen at round 2 still publishes, but is dropped from round 3 on', () => {
    expect(
      runRounds({ from: 2, to: 6, betrayals: [makeBetrayal()], match: isBetrayalItem }).publishedRounds,
    ).toEqual([2]);
    for (const startRound of [3, 4, 20]) {
      expect(
        runRounds({
          from: startRound,
          to: startRound + 3,
          betrayals: [makeBetrayal()],
          match: isBetrayalItem,
        }).publishedRounds,
      ).toEqual([]);
    }
  });

  it('3. offseason world transfer log is reported once by round 2 and never in mid-season', () => {
    const offLog = makeWorldLog({ seasonNumber: 2, occurredPhase: 'offseason', occurredRound: 0, round: 0 });
    expect(
      runRounds({ from: 1, to: 24, worldLogs: [offLog], match: isWorldItem }).publishedRounds,
    ).toEqual([1]);
    expect(
      runRounds({ from: 3, to: 22, worldLogs: [offLog], match: isWorldItem }).publishedRounds,
    ).toEqual([]);
  });

  it('4. mid-season window transfers are reported once within 2 rounds, then never', () => {
    const midLog = makeWorldLog({
      seasonNumber: 2,
      occurredPhase: 'mid_season',
      occurredRound: 19,
      round: 19,
    });
    const midBetrayal = makeBetrayal({
      id: 'betrayal-mid-s2-r19-x',
      transferKind: 'subsequent_rival_move',
      round: 19,
      occurredPhase: 'mid_season',
      occurredRound: 19,
    });
    // Not before the deal happened
    expect(
      runRounds({
        from: 1,
        to: 18,
        worldLogs: [midLog],
        betrayals: [midBetrayal],
        match: isAnyTransferItem,
      }).publishedRounds,
    ).toEqual([]);
    expect(
      runRounds({ from: 19, to: 38, worldLogs: [midLog], match: isWorldItem }).publishedRounds,
    ).toEqual([19]);
    expect(
      runRounds({ from: 21, to: 38, betrayals: [midBetrayal], match: isBetrayalItem }).publishedRounds,
    ).toEqual([21]);
    // TTL expired (3+ rounds after the window)
    expect(
      runRounds({
        from: 22,
        to: 38,
        worldLogs: [midLog],
        betrayals: [midBetrayal],
        match: isAnyTransferItem,
      }).publishedRounds,
    ).toEqual([]);
  });

  it('5. legacy untimed events never publish after round 3, and other-season events never publish', () => {
    const legacyBetrayal = makeBetrayal({ occurredPhase: undefined, occurredRound: undefined });
    const legacyOffLog = makeWorldLog();
    const legacyMidLog = makeWorldLog({ playerId: 'test-legacy-mid', round: 19 });
    for (const startRound of [4, 19, 20]) {
      expect(
        runRounds({
          from: startRound,
          to: startRound + 4,
          betrayals: [legacyBetrayal],
          worldLogs: [legacyOffLog, legacyMidLog],
          match: isAnyTransferItem,
        }).publishedRounds,
      ).toEqual([]);
    }
    // Previous-season event carried over by mistake
    const lastSeason = makeBetrayal({ seasonNumber: 1 });
    expect(
      runRounds({ from: 1, to: 6, betrayals: [lastSeason], match: isBetrayalItem }).publishedRounds,
    ).toEqual([]);

    expect(isTransferNewsTimely({ round: 0 }, { seasonNumber: 2, round: 2 })).toBe(true);
    expect(isTransferNewsTimely({ round: 0 }, { seasonNumber: 2, round: 3 })).toBe(false);
    expect(isTransferNewsTimely({ round: 19 }, { seasonNumber: 2, round: 20 })).toBe(false);
  });

  it('6. newsPublished flag / published key list block a repeat even inside the window', () => {
    expect(
      runRounds({
        from: 1,
        to: 2,
        betrayals: [makeBetrayal({ newsPublished: true })],
        worldLogs: [
          makeWorldLog({
            occurredPhase: 'offseason',
            occurredRound: 0,
            seasonNumber: 2,
            newsPublished: true,
          }),
        ],
        match: isAnyTransferItem,
      }).publishedRounds,
    ).toEqual([]);

    // Consumed key list alone (article already evicted from the rolling item buffer)
    const consumedFeed: SeasonNewsFeedState = {
      items: [],
      communityPosts: [],
      lastGeneratedKey: 'v3-s2-league-r1',
      unreadCount: 0,
      publishedTransferNewsKeys: [getRivalBetrayalNewsKey(makeBetrayal())],
    };
    expect(
      runRounds({
        from: 2,
        to: 2,
        betrayals: [makeBetrayal()],
        match: isBetrayalItem,
        prevFeed: consumedFeed,
      }).publishedRounds,
    ).toEqual([]);

    const logs = [makeWorldLog(), makeWorldLog({ playerId: 'other' })];
    const marked = markTransferNewsPublished(
      logs,
      [getWorldTransferNewsKey(logs[0])],
      getWorldTransferNewsKey,
    )!;
    expect(marked[0].newsPublished).toBe(true);
    expect(marked[1].newsPublished).toBeUndefined();
    expect(markTransferNewsPublished(logs, [], getWorldTransferNewsKey)).toBe(logs);
  });

  it('7. REFRESH_ROUND_NEWS marks consumed events on the season and never republishes at round 20', () => {
    const ev = makeBetrayal({ id: 'betrayal-sale-s1-calafiori', seasonNumber: 1 });
    const start = {
      ...BASE,
      season: { ...SEASON, currentRound: 1, rivalBetrayalEvents: [ev] },
    };
    const s = gameReducer(start, { type: 'REFRESH_ROUND_NEWS' });
    const headline = s.season!.newsFeed?.items.find((it) => isBetrayalItem(it.id));
    expect(headline).toBeDefined();
    expect(s.season!.rivalBetrayalEvents?.[0].newsPublished).toBe(true);
    expect(`${headline!.headline}${headline!.body}`).not.toMatch(/AI|봇|컴퓨터/);

    // Jump to round 20 with the article long gone from the stored feed
    const later = gameReducer(
      {
        ...s,
        season: {
          ...s.season!,
          currentRound: 20,
          newsFeed: { ...s.season!.newsFeed!, items: [], communityPosts: [] },
        },
      },
      { type: 'REFRESH_ROUND_NEWS' },
    );
    expect(later.season!.newsFeed!.items.some((it) => isBetrayalItem(it.id))).toBe(false);
  });
});
