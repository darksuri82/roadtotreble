import { beforeAll, describe, expect, it } from 'vitest';
import offseasonWizardSrc from '../components/dynasty/OffseasonWizard.tsx?raw';
import legacyHubSrc from '../components/legacy/LegacyHubModal.tsx?raw';
import liveMatchSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import midSeasonSrc from '../components/league/MidSeasonReviewModal.tsx?raw';
import marketWidgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import marketSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import faModalSrc from '../components/common/FreeAgentMarketModal.tsx?raw';
import spotlightSrc from '../engine/bigMatchSpotlightEngine.ts?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import { compareWithUserStarter, describeVeteranFa } from '../components/transfer/marketUiUtils';
import { FORMATIONS } from '../data/formations';
import { formatManagerFitCount } from '../data/managerTraits';
import { RIVAL_BETRAYAL_TEMPLATES } from '../data/newsTemplates';
import { getAlwaysFaMarketListings } from '../engine/alwaysFaMarketEngine';
import { detectWeakSquadPositions, pickTargetsForNeeds } from '../engine/cashTransferEngine';
import { computeSeasonScore, shownScoreDetail } from '../engine/legacyEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import {
  addPlayerToFreeAgentPool,
  AI_CLUB_SQUAD_SIZE,
  carryFreshFaReleasesToSeason,
  FA_FRESH_RELEASE_ROUNDS,
  isFreshFaRelease,
  normalizeAllBig5ClubsTo16,
} from '../engine/rosterIntegrity';
import { recordSeasonTransfers, transferLogKindLabel } from '../engine/seasonTransferLog';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { } from '../types/condition';
import type { AiOffseasonTransferLog, OffseasonWizardState, RivalBetrayalTransferEvent } from '../types/dynasty';
import type { GameState, SeasonState } from '../types/game';
import type { Club } from '../types/league';
import type { Player, Position, SubPosition } from '../types/player';

function man(id: string, slot: SubPosition, ovr: number, more: SubPosition[] = []): Player {
  const position: Position =
    slot === 'GK' ? 'GK' : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(slot) ? 'DF' : ['ST', 'LW', 'RW'].includes(slot) ? 'FW' : 'MF';
  return {
    id,
    name: id,
    position,
    mainPositions: [slot, ...more],
    secondaryPositions: [],
    ovr,
    nationality: '스페인',
    nationalityCode: 'ES',
    leagueId: 'laliga',
    club: '테스트',
    att: ovr,
    mid: ovr,
    def: ovr,
    stamina: 80,
    playstyles: [],
    scoutNote: '',
    isLegend: false,
  } as unknown as Player;
}

const slots433 = FORMATIONS['4-3-3'].slots.map((s) => s.subPosition);
/** 4-3-3 with the given OVR per slot; a missing entry (or null) leaves the slot empty */
const eleven = (ovr: Partial<Record<SubPosition, number | null>>, base = 86): (Player | null)[] =>
  slots433.map((slot, i) => {
    const v = ovr[slot];
    return v === null ? null : man(`mine-${slot}-${i}`, slot, v ?? base);
  });

function career(): GameState {
  let s = gameReducer(createInitialState(), { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  return gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
}

let base: GameState;
let season: SeasonState;
beforeAll(() => {
  base = career();
  season = base.season!;
});

describe('여름 이적시장 수석코치 (2-solo-2)', () => {
  it('reads the coach picked this summer before last season’s', () => {
    expect(marketSrc).toContain('off?.selectedStaffCoachId ?? season.staffCoach?.hiredCoachId ?? null');
    // one value feeds every calculation of the screen
    expect(marketSrc.match(/hiredCoachId/g)).toHaveLength(1);
    // the squad tab of the market reads the numbers the game keeps for every screen
    expect(gameContextSrc).toContain(
      "(state.phase === 'offseason' ? state.dynasty?.offseason?.selectedStaffCoachId : null) ??",
    );
  });
});

describe('최근 방출은 몇 라운드만 (2-solo-6)', () => {
  it('wears off after three rounds, the player stays on the general list', () => {
    const released = man('fa-fresh', 'CM', 80);
    const at10 = addPlayerToFreeAgentPool({ ...season, currentRound: 10 }, released);
    expect(at10.faReleasedRoundById?.['fa-fresh']).toBe(10);
    const listed = (round: number) =>
      getAlwaysFaMarketListings({ ...at10, currentRound: round }).find((l) => l.player.id === 'fa-fresh');
    expect(listed(10)?.isFreshRelease).toBe(true);
    expect(listed(10 + FA_FRESH_RELEASE_ROUNDS)?.isFreshRelease).toBe(true);
    expect(listed(11 + FA_FRESH_RELEASE_ROUNDS)).toBeDefined();
    expect(listed(11 + FA_FRESH_RELEASE_ROUNDS)?.isFreshRelease).toBe(false);
  });

  it('an old save without the round, and a summer release at 22R, are not recent', () => {
    expect(isFreshFaRelease({ currentRound: 22 }, 'x')).toBe(false);
    const carried = carryFreshFaReleasesToSeason({ currentRound: 34, faReleasedRoundById: { summer: 34, winter: 17 } });
    expect(carried).toEqual({ summer: 0 });
    expect(isFreshFaRelease({ currentRound: 1, faReleasedRoundById: carried }, 'summer')).toBe(true);
    expect(isFreshFaRelease({ currentRound: 22, faReleasedRoundById: carried }, 'summer')).toBe(false);
    expect(faModalSrc).not.toContain('방금 시장에 나온 선수');
  });
});

describe('빈자리와 약한 자리 추천 (2-solo-9)', () => {
  const holes = eleven({ ST: null, RB: null, CB: 80, LW: 89 });

  it('an empty slot is called empty instead of being measured against another line', () => {
    const st = compareWithUserStarter(man('t-st', 'ST', 86), holes, [], null, '4-3-3');
    expect(st).toMatchObject({ verdict: 'fill', deltaBadge: '빈자리', lineLabel: '내 선발 ST', compareOvr: null });
    const rb = compareWithUserStarter(man('t-rb', 'RB', 82), holes, [], null, '4-3-3');
    expect(rb).toMatchObject({ verdict: 'fill', lineLabel: '내 선발 RB' });
    // his second position is the empty one: the badge says which
    const wide = compareWithUserStarter(man('t-lw', 'LW', 90, ['ST']), holes, [], null, '4-3-3');
    expect(wide.deltaBadge).toBe('ST 빈자리');
    const lw = compareWithUserStarter(man('t-lw2', 'LW', 87), holes, [], null, '4-3-3');
    expect(lw).toMatchObject({ verdict: 'depth', compareOvr: 89, deltaBadge: '-2' });
  });

  it('recommends the empty spots first and never the strong wing', () => {
    const { needs, summary } = detectWeakSquadPositions(holes, '4-3-3');
    expect(summary).toBe('RB·ST 빈자리');
    expect(needs.slice(0, 2).map((n) => n.slot).sort()).toEqual(['RB', 'ST']);
    expect(needs[2]).toMatchObject({ slot: 'CB', starterOvr: 80 });
    expect(needs.some((n) => n.slot === 'LW')).toBe(false);

    const club = (id: string) => ({ id, name: id }) as Club;
    const pool = (['LW', 'LB', 'CB', 'ST', 'RB'] as SubPosition[]).flatMap((slot) =>
      [87, 85].map((ovr) => ({ player: man(`${slot}-${ovr}`, slot, ovr), club: club(`${slot}-${ovr}`) })),
    );
    const picked = pickTargetsForNeeds(pool, needs).map((t) => t.player.mainPositions[0]);
    expect(picked).toEqual(expect.arrayContaining(['RB', 'ST', 'CB']));
    expect(picked).not.toContain('LW');
  });
});

describe('예고한 할인 선수는 남는다 (2-solo-10)', () => {
  it('cutting a crowded club to 16 never drops a player already on sale', () => {
    const club = season.clubs.find((c) => !c.isUser)!;
    const roster = season.aiRosters[club.id];
    const crowd = Array.from({ length: 4 }, (_, i) => man(`crowd-${i}`, 'CB', 90));
    const sale = [man('sale-hint', 'CB', 60), man('sale-summer', 'CB', 60), man('sale-buyout', 'CB', 60)];
    const plain = man('nobody', 'CB', 60);
    const off = {
      summerBargains: [{ playerId: 'sale-summer' }],
      buyoutTargets: [{ player: sale[2] }],
    } as unknown as OffseasonWizardState;
    const out = normalizeAllBig5ClubsTo16({
      ...base,
      season: {
        ...season,
        aiRosters: { ...season.aiRosters, [club.id]: [...roster.slice(0, AI_CLUB_SQUAD_SIZE), ...crowd, ...sale, plain] },
        upcomingTransferHints: {
          windowType: 'summer',
          seededBargains: [{ playerId: 'sale-hint' }],
        } as unknown as SeasonState['upcomingTransferHints'],
      },
      dynasty: { ...base.dynasty, offseason: off } as unknown as GameState['dynasty'],
    });
    const ids = out.season!.aiRosters[club.id].map((p) => p.id);
    expect(ids).toHaveLength(AI_CLUB_SQUAD_SIZE);
    for (const p of sale) {
      expect(ids, p.id).toContain(p.id);
      expect(out.season!.freeAgentPool!.some((x) => x.id === p.id)).toBe(false);
    }
    expect(ids).not.toContain('nobody');
  });
});

describe('베테랑 FA 문구 (2-modes-12)', () => {
  it('says he starts right away only when he beats the starter or fills a hole', () => {
    const mine = eleven({ CDM: 87 });
    const verdict = (ovr: number) => compareWithUserStarter(man('vet', 'CDM', ovr), mine, [], null, '4-3-3').verdict;
    expect(describeVeteranFa(32, verdict(83))).toBe(
      '32세 베테랑입니다. 교체와 로테이션으로 쓰기 좋습니다. 계약금은 시세의 35~45%입니다.',
    );
    expect(describeVeteranFa(32, verdict(87))).not.toContain('바로 주전');
    expect(describeVeteranFa(32, verdict(88))).toContain('바로 주전으로 뜁니다');
    expect(describeVeteranFa(32, 'fill')).toContain('바로 주전으로 뜁니다');
  });
});

describe('화면마다 같은 숫자 (2-solo-14)', () => {
  it('counts 감독 궁합 against the trait’s own number everywhere', () => {
    expect(formatManagerFitCount(3, 'gegenpress_guru')).toBe('3/9명');
    expect(formatManagerFitCount(3, 'total_football')).toBe('3/6명');
    expect(formatManagerFitCount(3, null)).toBe('3명');
    const score = (managerTraitId: 'gegenpress_guru' | null) =>
      computeSeasonScore({
        leaguePoints: 80,
        leaguePlayed: 38,
        leagueGoalDifference: 30,
        leagueLosses: 5,
        finalLeagueRank: 1,
        cup: null,
        ucl: null,
        teamAvgOvr: 85,
        chemistry: 60,
        managerSynergyCount: 3,
        managerTraitId,
      });
    expect(JSON.stringify(score('gegenpress_guru'))).toContain('감독 궁합 3/9명');
    expect(JSON.stringify(score(null))).not.toContain('/11명');
    // the words changed, the points did not
    expect(score('gegenpress_guru').totalScore).toBe(score(null).totalScore);
    expect(legacyHubSrc).not.toContain('궁합 선수');
    // a season saved with the old line
    expect(shownScoreDetail('감독 궁합 3/11명 +142')).toBe('감독 궁합 3명 +142');
    expect(shownScoreDetail('감독 궁합 3/9명 +142')).toBe('감독 궁합 3/9명 +142');
  });

  it('averages the starters only, to one decimal, like the mid-season review', () => {
    const { summary } = detectWeakSquadPositions(eleven({ GK: 76, LB: 79, CB: 82, RB: 88 }), '4-3-3');
    // (79 + 82 + 82 + 88) / 4 = 82.75
    expect(summary).toBe('골키퍼(76) · 수비진(평균 82.8) 보강 필요');
  });

  it('names the league in a league streak and shows the whole saved rumour list', () => {
    expect(spotlightSrc).toContain('`리그 ${oppStreak.winStreak}연승 중인 ${opponentClub.name}`');
    expect(spotlightSrc).toContain('`내 팀 리그 ${userStreak.winStreak}연승');
    expect(midSeasonSrc).not.toMatch(/seededBargains[^\n]*slice\(0, 2\)/);
  });
});

describe('이적시장 이름과 목록 (2-solo-16 · 2-critic-6)', () => {
  it('uses one name for the preview and the discount list', () => {
    for (const src of [marketSrc, marketWidgetsSrc]) {
      expect(src).not.toMatch(/바겐세일|피치에 세워 보기|피치 미리보기/);
      expect(src).toContain('교체 미리보기');
    }
    expect(marketSrc).toContain('€0 표시가 있는 선수만 무료');
    expect(marketSrc).not.toContain('OVR 76 이하만 €0');
  });

  it('gives every search row the same two lines', () => {
    expect(marketSrc).toContain('mt-0.5 flex h-[18px] items-center gap-x-1 text-[10px] text-slate-400 tabular-nums whitespace-nowrap');
  });
});

describe('이적과 교체 안내 (2-solo-18)', () => {
  it('calls an expired contract by its name and tells who went back from loan', () => {
    expect(transferLogKindLabel({ kind: 'expire' } as Parameters<typeof transferLogKindLabel>[0])).toBe('계약 만료');
    const leaving = base.bench.find((p): p is Player => p !== null)!;
    const without: GameState = { ...base, bench: base.bench.map((p) => (p?.id === leaving.id ? null : p)) };
    const kindOf = (type: string) =>
      recordSeasonTransfers(base, without, { type } as Parameters<typeof recordSeasonTransfers>[2]).season!.transferLog!.at(-1);
    expect(kindOf('OFFSEASON_DECIDE_EXPIRING_CONTRACT')).toMatchObject({ playerId: leaving.id, kind: 'expire' });
    expect(kindOf('CASH_RELEASE_PLAYER')).toMatchObject({ playerId: leaving.id, kind: 'release' });
    expect(offseasonWizardSrc).toContain('off.loanReturns');
    expect(liveMatchSrc).toContain('extraTimeBriefing.exhaustedPlayers.map');
    expect(liveMatchSrc).not.toMatch(/exhaustedPlayers\s*\.slice/);
  });

  it('a well-paid sale is one article, and nobody says the club saved money', () => {
    const betrayal = {
      id: 'betrayal-r2-yildiz',
      playerId: 'r2-yildiz',
      playerName: '테스트 일디즈',
      position: 'FW',
      ovr: 88,
      age: 21,
      fromClubName: base.userClub.name,
      toClubName: '테스트 뮌헨',
      toLeagueId: 'bundesliga',
      transferKind: 'direct_sale',
      feeM: 197,
      formerRecord: {
        playerId: 'r2-yildiz',
        playerName: '테스트 일디즈',
        position: 'FW',
        ovrAtDeparture: 88,
        departedSeason: 1,
        departureType: 'big_club_sale',
        appearances: 34,
        goals: 20,
        assists: 5,
        cleanSheets: 0,
        wonTrophyWithUser: true,
        wasAwakenedByUser: false,
        wasYouthGraduate: false,
      },
      round: 1,
      seasonNumber: 2,
      occurredPhase: 'offseason',
      occurredRound: 0,
    } as RivalBetrayalTransferEvent;
    const log = {
      playerId: 'r2-yildiz',
      playerName: '테스트 일디즈',
      ovr: 88,
      age: 21,
      position: 'FW',
      fromClubName: base.userClub.name,
      toClubName: '테스트 뮌헨',
      leagueId: 'bundesliga',
      feeM: 197,
    } as AiOffseasonTransferLog;
    const feedAt = (round: number, prevFeed?: SeasonState['newsFeed'], events = [betrayal]) =>
      generateRoundNewsFeed({
        prevFeed,
        seasonNumber: 2,
        round,
        totalRounds: 38,
        competition: 'league',
        leagueId: season.leagueId,
        userClubName: base.userClub.name,
        formation: base.formation,
        activeTactic: season.defaultTactic,
        starters: base.starters,
        bench: base.bench,
        clubs: season.clubs,
        aiRosters: season.aiRosters,
        standings: season.standings,
        transferWindows: season.transferWindows,
        completedWindows: [],
        lastUserMatch: null,
        allPlayerStats: season.allPlayerStats,
        otherLeagues: season.otherLeagues,
        rivalBetrayalEvents: events,
        recentAiTransfers: [log],
      });
    const first = feedAt(1);
    const second = feedAt(2, first);
    const ids = new Set([...first.items, ...second.items].filter((it) => JSON.stringify(it).includes('일디즈')).map((it) => it.id));
    expect([...ids].filter((id) => id.includes('rival-betrayal'))).toHaveLength(1);
    expect([...ids].filter((id) => id.includes('world-bigdeal'))).toHaveLength(0);
    // the same move is world news when nobody told it as a betrayal
    expect(feedAt(1, undefined, []).items.some((it) => it.id.includes('world-bigdeal'))).toBe(true);

    for (const tpl of RIVAL_BETRAYAL_TEMPLATES) {
      const ctx = {
        userClub: '내 팀',
        otherClub: '바이에른 뮌헨',
        otherPlayer: '일디즈',
        fromClub: '내 팀',
        feeM: 197,
      } as unknown as Parameters<typeof tpl.body>[0];
      const text = JSON.stringify([tpl.body(ctx), tpl.comments(ctx)]);
      expect(text, tpl.id).not.toContain('돈 아끼다');
    }
  });
});
