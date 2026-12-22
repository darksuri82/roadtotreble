import { describe, expect, it } from 'vitest';
import growthTabSrc from '../components/league/SquadGrowthHistoryTab.tsx?raw';
import kickoffSrc from '../components/league/SeasonKickoffModal.tsx?raw';
import midSeasonModalSrc from '../components/league/MidSeasonReviewModal.tsx?raw';
import monthlyAwardSrc from '../components/league/MonthlyAwardModal.tsx?raw';
import offseasonWizardSrc from '../components/dynasty/OffseasonWizard.tsx?raw';
import phoneClubSrc from '../components/phone/PhoneClubTab.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import teamArchiveSrc from '../components/common/TeamSeasonArchiveTab.tsx?raw';
import tierPickerSrc from '../components/setup/ClubTierPicker.tsx?raw';
import titleSrc from '../components/setup/TitleScreen.tsx?raw';
import marketSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import marketWidgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import celebrationSrc from '../components/common/AwakeningCelebrationModal.tsx?raw';
import premonitionSrc from '../components/common/AwakeningPremonitionModal.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import cashEngineSrc from '../engine/cashTransferEngine.ts?raw';
import hintEngineSrc from '../engine/transferHintEngine.ts?raw';
import { FORMATIONS } from '../data/formations';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { computeMatchesOnlyAnalytics } from '../engine/analyticsEngine';
import { UNCAPPED_BUDGET_M } from '../engine/budgetEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { homegrownGrowthReason } from '../engine/dynastyAgingEngine';
import { buildCompactMatchHistory, computeSeasonScore, shownScoreDetail } from '../engine/legacyEngine';
import type { SeasonScoreInput } from '../engine/legacyEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { buildMidSeasonReviewAnalytics } from '../engine/midSeasonAnalytics';
import { formatUclNewsRoundLabel, newsTimeOrder } from '../engine/newsEngine';
import { resolveOpeningExpectedRank } from '../engine/oddsEngine';
import { bidVsMarketLabel, grossSquadUpkeepM, shownBaseGateM, summerBidPitch } from '../engine/offseasonEngine';
import { insertPlayerIntoFluidSquad } from '../engine/rosterIntegrity';
import { carryTransferLogToSeason, getSeasonTransferLog, transferLogKindLabel, transferLogTimeLabel } from '../engine/seasonTransferLog';
import { generateMpClubTeamStory, generateSoloSeasonTeamStory } from '../engine/teamStoryEngine';
import type { SoloSeasonStoryInput } from '../engine/teamStoryEngine';
import { createInitialState, gameReducer, loadSavedGameState, readCareerSaveSummary } from '../store/GameContext';
import type { GameState, SeasonState } from '../types/game';
import type { Club, MatchResult, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import type { UclTournamentState } from '../types/ucl';
import { formatEuroM } from '../utils/numberFormat';
import { cupStageNameAt, describeMatchStage, uclStageNameAt } from '../utils/matchStage';
import { effectiveTeamOvr, starterAverageOvr } from '../utils/teamOvr';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p-1',
    name: '한중원',
    nationality: 'England',
    nationalityCode: 'ENG',
    club: 'Test FC',
    leagueId: 'epl',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: ['CDM'],
    ovr: 80,
    att: 78,
    mid: 82,
    def: 76,
    stamina: 85,
    playstyles: ['box_to_box'],
    scoutNote: '테스트',
    isLegend: false,
    ...overrides,
  };
}

function makeClub(id: string, name: string, strength = 80): Club {
  return {
    id,
    name,
    shortName: name.slice(0, 3),
    primaryColor: '#ef4444',
    secondaryColor: '#ffffff',
    pattern: 'solid',
    att: strength,
    mid: strength,
    def: strength,
    formation: '4-3-3',
    defaultTactic: 'balanced',
    topScorers: ['가', '나', '다'],
  } as Club;
}

function makeMatch(
  round: number,
  ug: number,
  og: number,
  extra: Partial<MatchResult> = {},
): MatchResult {
  return {
    fixtureId: `fx-${extra.competition ?? 'league'}-${round}`,
    round,
    competition: 'league',
    homeTeamId: USER_CLUB_ID,
    awayTeamId: 'rival',
    homeGoals: ug,
    awayGoals: og,
    halftimeHomeGoals: 0,
    halftimeAwayGoals: 0,
    homeXg: 1.2,
    awayXg: 0.8,
    homePossession: 50,
    homeShots: 10,
    awayShots: 8,
    homeShotsOnTarget: 4,
    awayShotsOnTarget: 3,
    homeTactic: 'balanced',
    awayTactic: 'balanced',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    homeTacticBonus: 0,
    awayTacticBonus: 0,
    events: [],
    playerRatings: [],
    momPlayerId: 'p-1',
    momPlayerName: '한중원',
    momRating: 7.4,
    ...extra,
  };
}

function makeStats(p: Player, apps: number, over: Partial<PlayerSeasonStats> = {}): PlayerSeasonStats {
  return {
    playerId: p.id,
    playerName: p.name,
    teamId: USER_CLUB_ID,
    teamName: 'FC 한강',
    teamShortName: 'HAN',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#ffffff',
    isUserTeam: true,
    position: p.position,
    mainPositions: p.mainPositions,
    ovr: p.ovr,
    appearances: apps,
    starts: apps,
    subAppearances: 0,
    minutesPlayed: apps * 90,
    goals: 2,
    assists: 2,
    xgSum: 2,
    cleanSheets: 0,
    momCount: 0,
    ratingSum: 6.9 * apps,
    avgRating: 6.9,
    positionCounts: {},
    isLegend: false,
    ...over,
  };
}

function row(teamId: string, points: number, over: Partial<StandingRow> = {}): StandingRow {
  const won = Math.floor(points / 3);
  const drawn = points - won * 3;
  return {
    teamId,
    teamName: teamId,
    shortName: teamId.slice(0, 3),
    primaryColor: '#10b981',
    secondaryColor: '#ffffff',
    isUser: teamId === USER_CLUB_ID,
    played: 38,
    won,
    drawn,
    lost: 38 - won - drawn,
    goalsFor: 40,
    goalsAgainst: 50,
    goalDifference: -10,
    points,
    form: [],
    ...over,
  };
}

/** A 20-club table with my club on the given place. */
function tableWithUserAt(place: number, userPoints: number): StandingRow[] {
  const rows = Array.from({ length: 19 }, (_, i) =>
    row(`club-${i + 1}`, i + 1 < place ? userPoints + (place - i) * 2 : userPoints - (i + 2 - place) * 2),
  );
  rows.splice(place - 1, 0, row(USER_CLUB_ID, userPoints));
  return rows;
}

const goalkeeper = makePlayer({ id: 'gk', name: '최수문', position: 'GK', mainPositions: ['GK'], ovr: 79 });
const striker = makePlayer({ id: 'st', name: '박공격', position: 'FW', mainPositions: ['ST'], ovr: 84 });
const midfielder = makePlayer({ id: 'cm', name: '이중원' });

function storyInput(over: Partial<SoloSeasonStoryInput> = {}): SoloSeasonStoryInput {
  return {
    userClubName: 'FC 한강',
    managerName: '정감독',
    managerTraitId: 'midfield_maestro',
    managerRating: 82,
    formation: '4-3-3',
    tactic: 'balanced',
    leagueName: '프리미어리그',
    clubs: [makeClub(USER_CLUB_ID, 'FC 한강'), makeClub('rival', '라이벌 FC')],
    standings: tableWithUserAt(8, 55),
    fixtures: [],
    totalRounds: 38,
    userMatchHistory: Array.from({ length: 38 }, (_, i) => makeMatch(i + 1, i % 3 === 0 ? 2 : 1, i % 3 === 1 ? 2 : 1)),
    userCupMatchHistory: [],
    userUclMatchHistory: [],
    cup: null,
    ucl: null,
    starters: [striker, midfielder, goalkeeper],
    bench: [],
    combinedStatsMap: {
      st: makeStats(striker, 36, { goals: 14 }),
      cm: makeStats(midfielder, 36),
      gk: makeStats(goalkeeper, 38, { cleanSheets: 9 }),
    },
    baseAvgOvr: 81,
    effectiveOvr: 83,
    chemistry: 70,
    ...over,
  };
}

function storyText(input: SoloSeasonStoryInput): string {
  const story = generateSoloSeasonTeamStory(input);
  return [story.intro, ...story.highlights.map((h) => `${h.title} ${h.detail} ${h.metric ?? ''}`)].join('\n');
}

function careerInLeague(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  const gks = ACTIVE_PLAYERS.filter((p) => p.position === 'GK' && p.ovr <= 78).slice(0, 2);
  const outfield = ACTIVE_PLAYERS.filter((p) => p.position !== 'GK' && p.ovr >= 74 && p.ovr <= 78).slice(0, 14);
  st = { ...st, starters: [gks[0], ...outfield.slice(0, 10)], bench: [gks[1], ...outfield.slice(10)] };
  return gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
}

function withOpenMarket(st: GameState, round: number, cashM = 400): GameState {
  const season = st.season as SeasonState;
  return {
    ...st,
    season: {
      ...season,
      currentRound: round,
      budgetState: { ...season.budgetState!, transferCashM: cashM },
      transferMarket: { ...season.transferMarket, isOpen: true, attemptsRemaining: 3, nfsPlayerIds: [] },
    },
  };
}

function logOf(st: GameState) {
  return getSeasonTransferLog({
    season: st.season!,
    starters: st.starters,
    bench: st.bench,
    userClubName: st.userClub.name,
  });
}

function withSavedCareer<T>(save: unknown, run: () => T): T {
  const memory = new Map([['football_draft_game_state_v5', JSON.stringify(save)]]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (k: string) => memory.get(k) ?? null,
        setItem: (k: string, v: string) => void memory.set(k, v),
        removeItem: (k: string) => void memory.delete(k),
      },
    },
  });
  try {
    return run();
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete (globalThis as { window?: unknown }).window;
  }
}

describe('v12.91 새로고침해도 남는 것', () => {
  const change = (st: GameState, slot: number, patch: (p: Player) => Player): GameState => ({
    ...st,
    starters: st.starters.map((p, i) => (i === slot && p ? patch(p) : p)),
  });

  it('a refresh keeps how a player joined and whose loan he is on', () => {
    const base = careerInLeague();
    const loaned = base.starters[4]!;
    const signed = base.starters[5]!;
    let st = change(base, 4, (p) => ({
      ...p,
      isLoanedIn: true,
      loanOriginClubId: 'rival',
      loanOriginClubName: '라이벌 FC',
      loanFeeM: 7,
      acquiredVia: 'transfer',
      acquiredSeasonNumber: 1,
    }));
    st = change(st, 5, (p) => ({ ...p, acquiredVia: 'fa', acquiredSeasonNumber: 1 }));
    st = {
      ...st,
      phase: 'season',
      season: {
        ...st.season!,
        loanedIn: [
          { playerId: loaned.id, originClubId: 'rival', originClubName: '라이벌 FC', loanFeeM: 7, loanedRound: 19 },
        ] as unknown as SeasonState['loanedIn'],
      },
    };
    const loaded = withSavedCareer(st, () => loadSavedGameState());
    const back = loaded.starters.find((p) => p?.id === loaned.id)!;
    expect(back).toMatchObject({ isLoanedIn: true, loanOriginClubName: '라이벌 FC', loanFeeM: 7 });
    // without the flag the loan record was dropped and he stayed for good
    expect(loaded.season!.loanedIn?.map((l) => l.playerId)).toEqual([loaned.id]);
    expect(logOf(loaded).map((e) => [e.playerId, e.kind])).toEqual(
      expect.arrayContaining([
        [loaned.id, 'loan'],
        [signed.id, 'free'],
      ]),
    );
  });

  it('a refresh in season 1 keeps what role training added', () => {
    const base = careerInLeague();
    const st = change(base, 6, (p) => ({
      ...p,
      ovr: p.ovr + 1,
      att: p.att + 1,
      roleDev: {
        progress: 0.2,
        seasonStatGains: 3,
        seasonStatGainsByKey: { pas: 2, dri: 1 },
        careerStatGains: 3,
        seasonOvrGain: 1,
        unlockedPlaystylesCount: 0,
        masteryByRole: {},
      },
    }));
    const grown = st.starters[6]!;
    const loaded = withSavedCareer({ ...st, phase: 'season' }, () => loadSavedGameState());
    const back = loaded.starters.find((p) => p?.id === grown.id)!;
    expect([back.ovr, back.att, back.roleDev?.careerStatGains]).toEqual([grown.ovr, grown.att, 3]);
    // an untrained player still follows the catalog sheet
    const plain = loaded.starters.find((p) => p?.id === base.starters[7]!.id)!;
    expect(plain.ovr).toBe(base.starters[7]!.ovr);
  });
});

describe('v12.91 시즌 이적 내역 (solo-1)', () => {
  it('a cash sale lands in the list with its buyer, round and agreed fee', () => {
    const open = withOpenMarket(careerInLeague(), 19);
    const sold = open.bench[2]!;
    const buyer = open.season!.clubs.find((c) => !c.isUser && c.id !== USER_CLUB_ID)!;
    const after = gameReducer(open, {
      type: 'CASH_SELL_PLAYER',
      payload: { playerId: sold.id, buyingClub: buyer, buyingLeagueId: 'epl', cashM: 20 },
    });
    expect([...after.starters, ...after.bench].some((p) => p?.id === sold.id)).toBe(false);
    const line = logOf(after).find((e) => e.playerId === sold.id);
    expect(line).toMatchObject({ direction: 'out', kind: 'sell', round: 19, clubName: buyer.name });
    expect(line!.feeM).toBeGreaterThan(0);
    expect(transferLogKindLabel(line!)).toBe('매각');
    expect(transferLogTimeLabel(line!)).toBe('19R');
  });

  it('a released player and a free agent are both written down', () => {
    const open = withOpenMarket(careerInLeague(), 19);
    const released = open.bench[3]!;
    const afterRelease = gameReducer(open, { type: 'CASH_RELEASE_PLAYER', payload: { playerId: released.id } });
    expect(logOf(afterRelease).find((e) => e.playerId === released.id)).toMatchObject({
      direction: 'out',
      kind: 'release',
    });
    // the free agent waiting in the pool (put there by hand: the pool of a new career is random)
    const waiting = makePlayer({ id: 'fa-test-1', name: '김무적', ovr: 75, club: '무소속' });
    const season = afterRelease.season!;
    const pooled: GameState = { ...afterRelease, season: { ...season, freeAgentPool: [waiting] } };
    const afterFa = gameReducer(pooled, { type: 'CASH_SIGN_FREE_AGENT', payload: { playerId: waiting.id, feeM: 3 } });
    expect([...afterFa.starters, ...afterFa.bench].some((p) => p?.id === waiting.id)).toBe(true);
    expect(logOf(afterFa).find((e) => e.playerId === waiting.id)).toMatchObject({
      direction: 'in',
      kind: 'free',
      round: 19,
    });
  });

  it('a cash signing is written down with the club and the fee', () => {
    const open = withOpenMarket(careerInLeague(), 19);
    const freed = gameReducer(open, { type: 'CASH_RELEASE_PLAYER', payload: { playerId: open.bench[3]!.id } });
    const seller = freed.season!.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const target = [...freed.season!.aiRosters[seller.id]]
      .filter((p) => p.position !== 'GK' && !p.isLegend)
      .sort((a, b) => a.ovr - b.ovr)[0];
    const bought = gameReducer(freed, {
      type: 'CASH_BUY_PLAYER',
      payload: { targetPlayer: target, sellingClub: seller, sellingLeagueId: 'epl', feeM: 90, skipHijackCheck: true },
    });
    expect([...bought.starters, ...bought.bench].some((p) => p?.id === target.id)).toBe(true);
    expect(logOf(bought).find((e) => e.playerId === target.id)).toMatchObject({
      direction: 'in',
      kind: 'buy',
      clubName: seller.name,
      feeM: 90,
    });
  });

  it('a save made before the list existed is completed from what it kept', () => {
    const st = withOpenMarket(careerInLeague(), 24);
    const bought = { ...st.bench[1]!, acquiredVia: 'transfer' as const, acquiredSeasonNumber: 1, formerClubs: ['옛 구단'] };
    const old: GameState = {
      ...st,
      bench: st.bench.map((p, i) => (i === 1 ? bought : p)),
      season: {
        ...st.season!,
        transferLog: undefined,
        recentMarketNewsCues: [
          { kind: 'big_cash_sale', playerId: 'gone-1', playerName: '떠난이', position: 'FW', ovr: 84, round: 19, clubName: '첼시', feeM: 60 },
        ] as unknown as SeasonState['recentMarketNewsCues'],
      },
    };
    const log = logOf(old);
    expect(log.find((e) => e.playerId === 'gone-1')).toMatchObject({ kind: 'sell', clubName: '첼시', feeM: 60 });
    const rebuilt = log.find((e) => e.playerId === bought.id)!;
    expect(rebuilt).toMatchObject({ direction: 'in', clubName: '옛 구단' });
    // the round was never saved, so none is invented
    expect(transferLogTimeLabel(rebuilt)).toBe('');
  });

  it('summer deals open the list of the season they were made for', () => {
    const base = { round: 0, direction: 'in' as const, kind: 'buy' as const, playerName: 'x', position: 'FW' as const, ovr: 80 };
    const log = [
      { ...base, seasonNumber: 1, playerId: 'a' },
      { ...base, seasonNumber: 2, playerId: 'b' },
    ];
    expect(carryTransferLogToSeason(log, 2).map((e) => e.playerId)).toEqual(['b']);
  });
});

describe('v12.91 돈 (solo-4, solo-5, solo-16, critic-21, story-9, textB-2·6, newbie-12)', () => {
  it('the upkeep line minus every discount line is the final upkeep', () => {
    const finance = { finalSquadUpkeepM: 61, awakeningUpkeepDiscountM: 4, homegrownUpkeepSavedM: 7, upkeepSupportM: 12 };
    const gross = grossSquadUpkeepM(finance);
    expect(gross - 4 - 7 - 12).toBe(finance.finalSquadUpkeepM);
    expect(offseasonWizardSrc).toContain('지난 시즌에 밀린 적자');
    expect(offseasonWizardSrc).not.toContain('16명 유지비');
  });

  it('a stored season score no longer shows a second 실효 number', () => {
    expect(shownScoreDetail('선발 전력 OVR 82.0 → 실효 84.3 +301')).toBe('선발 전력 +301');
    expect(shownScoreDetail('벤치 전력 79.0 +150')).toBe('벤치 전력 79.0 +150');
    expect(shownScoreDetail('선발 전력 +301')).toBe('선발 전력 +301');
    expect(shownScoreDetail('월드베스트 XI 1명 +90', true)).toBe('시즌 베스트 11 1명 +90');
    expect(shownScoreDetail('월드베스트 XI 1명 +90')).toBe('월드 베스트 11 1명 +90');
    expect(shownScoreDetail('발롱도르 수상 (밀리토) +350', true)).toBe('시즌 최우수 선수 (밀리토) +350');
    expect(shownScoreDetail('발롱도르 수상 (밀리토) +350')).toBe('발롱도르 수상 (밀리토) +350');
  });

  it('an unsigned classic is not promised as a rival: he joins no other club', () => {
    expect(offseasonWizardSrc).toMatch(/item\.player\.isLegend\)[\s\S]{0,60}클래식 선수는 다른 구단으로 가지 않고 그대로 떠납니다/);
  });

  it('the ticket lines add up to the ticket total, also when the total was capped', () => {
    const md = {
      baseHomeGateM: 11,
      bigMatchBonusM: 6,
      attackEntertainmentBonusM: -1,
      starPowerBonusM: 3,
      commercialTicketDeltaM: 2,
      squadIdentityPenaltyM: -2,
      totalMatchdayRevenueM: 17,
    } as Parameters<typeof shownBaseGateM>[0];
    expect(shownBaseGateM(md) + 6 - 1 + 3 + 2 - 2).toBe(17);
    expect(seasonSummarySrc).toContain('shownBaseGateM(md)');
    expect(offseasonWizardSrc).toContain('shownBaseGateM(off.finance.matchdayBreakdown)');
  });

  it('a raised bid tells the raised price and the real distance from the market value', () => {
    expect(bidVsMarketLabel({ offerCashM: 77, marketValueM: 70 })).toBe('10% 높음');
    expect(bidVsMarketLabel({ offerCashM: 50, marketValueM: 67 })).toBe('25% 낮음');
    expect(bidVsMarketLabel({ offerCashM: 70, marketValueM: 70 })).toBe('');
    const pitch = summerBidPitch({ pitch: '첼시가 계약 만료를 앞둔 한중원에게 몸값 그대로 €71M을 제안했습니다.', offerCashM: 77 });
    expect(pitch).toContain('€77M');
    expect(pitch).not.toContain('€71M');
    expect(pitch).not.toContain('몸값 그대로');
  });

  it('the draft carry-over is shown in season 1 only, never in the summer market', () => {
    expect(marketSrc).toContain('isWinter && (season.seasonNumber ?? 1) === 1');
  });

  it('a pre-season signing can be sold in the winter market', () => {
    const st = careerInLeague();
    const signedId = st.bench[2]!.id;
    const before: GameState = { ...st, season: { ...st.season!, acquiredInCurrentWindowIds: [signedId] } };
    expect(before.season!.currentRound).toBe(0);
    const after = gameReducer(before, {
      type: 'SIMULATE_ONE_FAST_ROUND',
      payload: { stopAtTransfer: true, stopAtCup: false },
    });
    expect(after.season!.currentRound).toBe(1);
    expect(after.season!.acquiredInCurrentWindowIds ?? []).not.toContain(signedId);
  });

  it('a shortfall puts the minus before the currency sign', () => {
    expect(formatEuroM(-196)).toMatch(/^[-−]€196M$/);
    expect(marketSrc).not.toMatch(/€\s*\{availableCashM \+ effectiveBudgetPreview\.deltaM\}M/);
  });

  it('the story mode placeholder cap is never printed as money', () => {
    expect(UNCAPPED_BUDGET_M).toBe(9999);
    expect(teamArchiveSrc).toContain('budgetState.capM >= UNCAPPED_BUDGET_M');
    expect(teamArchiveSrc).toContain('남은 이적 자금');
  });

  it('three kinds of money carry three names', () => {
    expect(kickoffSrc).toContain('개막 지원금');
    expect(kickoffSrc).not.toContain('기본 지원금');
    expect(phoneClubSrc).toContain('이사회 지원금');
    expect(phoneClubSrc).toContain('(목표 순위면 €');
    expect(tierPickerSrc).toContain("'개막 지원금'");
    expect(tierPickerSrc).toContain("'시즌 뒤 기본 스폰서'");
  });
});

describe('v12.91 팀 스토리는 기록만 말한다 (solo-13, solo-14, modes-4, story-1, story-25)', () => {
  const injury = {
    round: 10,
    playerId: 'st',
    playerName: '박공격',
    injuryLabel: '햄스트링',
    matchesMissed: 2,
  };
  const withInjury = (actualMissed: number | undefined) =>
    storyInput({
      storyCrisisLog: {
        keyInjuries: [{ ...injury, ...(actualMissed === undefined ? {} : { actualMissed }) }],
        tacticalWarnings: [],
      } as unknown as SoloSeasonStoryInput['storyCrisisLog'],
    });

  it('a player who never missed a match is not told as absent', () => {
    expect(storyText(withInjury(0))).not.toMatch(/경기 결장/);
    expect(storyText(withInjury(4))).toMatch(/4경기/);
    // an older save holds only the diagnosis: nobody is said to have taken his place
    expect(storyText(withInjury(undefined))).toContain('2경기 결장');
    expect(storyText(withInjury(undefined))).not.toMatch(/벤치에 있던 선수들|빠졌다|채울 선수/);
  });

  it('a story season has no "첫 시즌", "세 시즌" or "다음 시즌"', () => {
    for (const place of [1, 2, 9, 18]) {
      const text = storyText(storyInput({ seasonNumber: undefined, standings: tableWithUserAt(place, 90 - place * 4) }));
      expect(text).not.toMatch(/첫 시즌|두 번째 시즌|세 시즌|두 시즌|다음 시즌/);
    }
  });

  it('a relegated club is not praised for its shape or its balance', () => {
    const text = storyText(
      storyInput({
        standings: tableWithUserAt(20, 21),
        userMatchHistory: Array.from({ length: 38 }, (_, i) => makeMatch(i + 1, i % 6 === 0 ? 1 : 0, i % 6 === 0 ? 0 : 2)),
      }),
    );
    expect(text).not.toMatch(/교과서|완성도|균형 잡힌|지키며 이겼|돈을 무리하게/);
    const mp = generateMpClubTeamStory({
      clubName: 'FC 한강',
      managerName: '정감독',
      managerTraitId: 'midfield_maestro',
      formation: '4-3-3',
      tactic: 'balanced',
      leagueName: '프리미어리그',
      leagueRank: 19,
      standingRow: row(USER_CLUB_ID, 24),
      starters: [striker, midfielder, goalkeeper],
      bench: [],
      baseAvgOvr: 80,
      effectiveOvr: 81,
      chemistry: 60,
      teamStats: [],
    });
    expect(mp.intro).not.toMatch(/교과서|완성도|균형 잡힌/);
  });

  it('the season is told in calendar order: the cup tie of round 16 comes before the round-30 match', () => {
    const cup = {
      meta: { koreanName: 'FA 컵' },
      triggerRounds: [8, 16, 24, 32],
      championTeamId: 'rival',
      rounds: { r16: [], qf: [], sf: [], final: [] },
    } as unknown as SoloSeasonStoryInput['cup'];
    const story = generateSoloSeasonTeamStory(
      storyInput({
        cup,
        userCupMatchHistory: [makeMatch(2, 0, 4, { competition: 'cup', competitionLabel: 'FA 컵 8강' })],
        userMatchHistory: Array.from({ length: 38 }, (_, i) =>
          i + 1 === 30 ? makeMatch(30, 6, 0) : makeMatch(i + 1, 1, 1),
        ),
      }),
    );
    const cupIdx = story.highlights.findIndex((h) => /FA 컵 8강/.test(`${h.period}${h.title}${h.detail}${h.metric}`));
    const lateIdx = story.highlights.findIndex((h) => /30R/.test(`${h.period}${h.title}${h.detail}${h.metric}`));
    expect(cupIdx).toBeGreaterThanOrEqual(0);
    expect(lateIdx).toBeGreaterThan(cupIdx);
  });

  it('a round-13 defeat does not mention an awakening of round 15', () => {
    const chapterOf = (awakenedRound: number) => {
      const ember = makePlayer({
        id: 'st',
        name: '박공격',
        position: 'FW',
        mainPositions: ['ST'],
        ovr: 88,
        awakening: { originalOvr: 83, ovrGain: 5, round: awakenedRound, competition: 'league', statDeltas: [] },
      });
      // 0-3 in round 13, then two wins and a defeat in six: neither a turn-around nor a wall
      const story = generateSoloSeasonTeamStory(
        storyInput({
          starters: [ember, midfielder, goalkeeper],
          userMatchHistory: Array.from({ length: 38 }, (_, i) =>
            i + 1 === 13 ? makeMatch(13, 0, 3) : [14, 17].includes(i + 1) ? makeMatch(i + 1, 1, 0) : makeMatch(i + 1, 1, i + 1 === 15 ? 2 : 1),
          ),
        }),
      );
      return story.highlights.find((h) => /13R/.test(h.title) && /0-3/.test(h.title))!;
    };
    expect(chapterOf(15).detail).not.toContain('각성');
    expect(chapterOf(13).detail).toContain('박공격의 각성');
  });
});

describe('v12.91 중간결산 (solo-19)', () => {
  const analyticsAt = (place: number, points: number) => {
    const st = careerInLeague();
    const season = st.season!;
    const others = season.clubs.filter((c) => c.id !== USER_CLUB_ID);
    const rows = others.map((c, i) => row(c.id, i + 1 < place ? points + 8 : Math.max(3, points - 5), { played: 19 }));
    rows.splice(place - 1, 0, row(USER_CLUB_ID, points, { played: 19 }));
    return buildMidSeasonReviewAnalytics({
      state: { ...st, season: { ...season, currentRound: 19, standings: rows } },
      ratings: { ovr: 80, rawOvr: 80 } as Parameters<typeof buildMidSeasonReviewAnalytics>[0]['ratings'],
      titleOddsHistory: [],
    })!;
  };

  it('one place below the target is below it, on the chip and in the comment alike', () => {
    const good = analyticsAt(1, 45);
    expect(good.boardStatus).not.toBe('below');
    const bad = analyticsAt(19, 14);
    expect(bad.boardStatus).toBe('below');
    expect(bad.managerComment).not.toMatch(/순위 안|지켰/);
    expect(midSeasonModalSrc).not.toContain('순항 중');
    expect(midSeasonModalSrc).toContain('무실점 경기');
    expect(midSeasonModalSrc).toContain('최다 연속 무패');
  });

  it('the opening forecast of a club outside the listed top five keeps its own place', () => {
    const history = [
      { round: 0, entries: [{ teamId: 'a', isUser: false }, { teamId: USER_CLUB_ID, isUser: true, oddsRank: 13 }] },
    ] as unknown as Parameters<typeof resolveOpeningExpectedRank>[0];
    expect(resolveOpeningExpectedRank(history)).toBe(13);
    expect(resolveOpeningExpectedRank([])).toBeUndefined();
  });
});

describe('v12.91 유스 (solo-15, solo-23, modes-9)', () => {
  it('29 games off the bench never read as a first-team starter', () => {
    expect(homegrownGrowthReason(29, 0, 4)).not.toContain('주전');
    expect(homegrownGrowthReason(29, 0, 4)).toContain('교체');
    expect(homegrownGrowthReason(30, 28, 5)).toContain('주전');
    expect(homegrownGrowthReason(0, 0, 0)).not.toContain('+0');
  });

  it('a promoted goalkeeper takes a bench seat, never the empty striker slot', () => {
    const slots = FORMATIONS['4-3-3'].slots;
    const starters: (Player | null)[] = slots.map((s, i) =>
      s.position === 'FW' && i === slots.length - 1
        ? null
        : makePlayer({ id: `s${i}`, name: `선발${i}`, position: s.position }),
    );
    const fullBench = Array.from({ length: 5 }, (_, i) => makePlayer({ id: `b${i}`, name: `벤치${i}` }));
    const youthGk = makePlayer({ id: 'ygk', name: '유스키퍼', position: 'GK', mainPositions: ['GK'], ovr: 68 });
    for (const bench of [[...fullBench.slice(0, 4), null], fullBench]) {
      const placed = insertPlayerIntoFluidSquad(starters, bench, youthGk, 18, '4-3-3');
      expect(placed.inserted).toBe(true);
      expect(placed.starters.some((p) => p?.id === 'ygk')).toBe(false);
      expect(placed.bench.some((p) => p?.id === 'ygk')).toBe(true);
    }
  });

  it('the kickoff briefing calls only this season’s arrivals new', () => {
    expect(kickoffSrc).toContain('(y.academyJoinedSeason ?? 1) === seasonNumber');
    expect(kickoffSrc).toContain('아카데미 유스');
  });
});

describe('v12.91 결산의 대회 표시 (solo-21, story-14)', () => {
  const lostOnPens = makeMatch(16, 0, 0, {
    competition: 'cup',
    competitionLabel: 'FA 컵 8강',
    extraTime: {
      homeEtGoals: 0,
      awayEtGoals: 0,
      etEvents: [],
      penalties: { homePenGoals: 4, awayPenGoals: 5, kicks: [], winnerTeamId: 'rival' },
      winnerTeamId: 'rival',
    },
  });
  const cupWin = makeMatch(8, 3, 2, { competition: 'cup', competitionLabel: 'FA 컵 16강' });

  it('a shoot-out loss is a draw with its own note, in the list and in the record', () => {
    const list = buildCompactMatchHistory({
      leagueMatches: [makeMatch(15, 1, 0), makeMatch(16, 1, 0, { competitionLabel: '프리미어리그 16R' })],
      cupMatches: [cupWin, lostOnPens],
      uclMatches: [],
      clubNameById: { rival: '라이벌 FC' },
    });
    expect(list.map((m) => m.label)).toEqual(['리그 15R', '리그 16R', 'FA 컵 16강', 'FA 컵 8강']);
    expect(list[3]).toMatchObject({ outcome: 'D', note: '승부차기 패 4-5' });
    const cup = computeMatchesOnlyAnalytics({
      matches: [lostOnPens, cupWin],
      clubs: [makeClub('rival', '라이벌 FC')],
      competitionScope: 'cup',
    });
    expect([cup.won, cup.drawn, cup.lost]).toEqual([1, 1, 0]);
    expect([cup.shootoutWins, cup.shootoutLosses]).toEqual([0, 1]);
    expect(cup.biggestWin?.roundLabel).toBe('16강');
  });

  it('the season-wide streak follows the calendar, not the raw round numbers', () => {
    const matches = [
      ...Array.from({ length: 10 }, (_, i) => makeMatch(i + 1, 2, 0)),
      // stage 1 = played after league round 8
      makeMatch(1, 0, 3, { competition: 'cup' }),
      makeMatch(1, 2, 0, { competition: 'ucl' }),
    ];
    const all = computeMatchesOnlyAnalytics({ matches, clubs: [], competitionScope: 'combined' });
    expect(all.maxWinStreak).toBe(8);
  });

  it('news runs newest first and a club outside the UCL gets no UCL badge', () => {
    const items = [
      { round: 34, competition: 'league' as const },
      { round: 18, competition: 'ucl' as const },
      { round: 37, competition: 'league' as const },
      { round: 99, competition: 'league' as const },
    ];
    expect([...items].sort((a, b) => newsTimeOrder(b) - newsTimeOrder(a)).map((i) => i.round)).toEqual([99, 18, 37, 34]);
    const ucl = { userParticipated: false, ties: {}, leaguePhaseRound: 8 } as unknown as UclTournamentState;
    expect(formatUclNewsRoundLabel(ucl)).not.toContain('UCL');
  });

  it('a cup moment is named by its stage', () => {
    expect(cupStageNameAt(8)).toBe('16강');
    expect(cupStageNameAt(16)).toBe('8강');
    expect(cupStageNameAt(1)).toBe('16강');
    expect(uclStageNameAt(11)).toBe('16강');
    const cup = { meta: { koreanName: '코파 이탈리아' }, triggerRounds: [8, 16, 24, 32] } as unknown as NonNullable<SeasonState['cup']>;
    expect(describeMatchStage({ competition: 'cup', round: 16 }, { cup })).toBe('코파 이탈리아 8강');
    expect(describeMatchStage({ competition: 'league', round: 14 }, { leagueName: '세리에 A' })).toBe('세리에 A 14R');
    expect(celebrationSrc + premonitionSrc).not.toContain('자국 컵');
  });
});

describe('v12.91 같은 이름, 같은 숫자 (solo-22)', () => {
  it('선발 OVR is the plain starter average and 실효 OVR is another number', () => {
    expect(starterAverageOvr([makePlayer({ ovr: 84 }), makePlayer({ ovr: 83 }), null, makePlayer({ ovr: 83 })])).toBe(83.3);
    expect(starterAverageOvr([])).toBe(0);
    expect(effectiveTeamOvr({ effectiveAtt: 90, effectiveMid: 88, effectiveDef: 85 })).toBe(87.7);
    expect(kickoffSrc).toContain('선발 OVR {formatDecimal1(starterAvgOvr)}');
    expect(teamArchiveSrc).toContain('선발 OVR');
  });
});

describe('v12.91 이어하기 (modes-18)', () => {
  it('between seasons the title screen names the season being prepared', () => {
    const save = {
      phase: 'offseason',
      userClub: { name: 'FC 한강' },
      season: { seasonNumber: 1, currentRound: 38, totalRounds: 38 },
      dynasty: { currentSeasonNumber: 1, offseason: { targetSeasonNumber: 2 } },
    };
    withSavedCareer(save, () => expect(readCareerSaveSummary()?.seasonNumber).toBe(2));
    withSavedCareer({ ...save, phase: 'season_end' }, () => expect(readCareerSaveSummary()?.seasonNumber).toBe(1));
    expect(titleSrc).toContain("summary.phase === 'offseason' ? ' 준비' : ''");
  });
});

describe('v12.91 스토리 결산의 상 이름 (story-15)', () => {
  it('the score lines use the names the story awards use', () => {
    const winner = { stats: { teamId: USER_CLUB_ID, playerName: '박공격' } };
    const input = {
      leaguePoints: 80,
      leaguePlayed: 38,
      leagueGoalDifference: 40,
      leagueLosses: 5,
      finalLeagueRank: 1,
      cup: null,
      ucl: null,
      teamAvgOvr: 84,
      awards: null,
      globalAwards: { ballonDorWinner: winner, ballonDorTop5: [], worldBestXi: [winner] },
    } as unknown as SeasonScoreInput;
    const story = computeSeasonScore({ ...input, isStoryMode: true });
    const career = computeSeasonScore(input);
    expect(story.awardsBonusDetails!.join(' ')).toMatch(/시즌 최우수 선수.*시즌 베스트 11 1명/);
    expect(story.awardsBonusDetails!.join(' ')).not.toMatch(/발롱도르|월드 베스트/);
    expect(career.awardsBonusDetails!.join(' ')).toMatch(/발롱도르 수상.*월드 베스트 11 1명/);
    expect(story.totalScore).toBe(career.totalScore);
    expect(seasonSummarySrc).toContain("{isStoryMode ? '최우수 선수' : '발롱도르'} 배당 추이 →");
    expect(uclDashboardSrc).toContain('awardName={oddsAwardName}');
  });
});

describe('v12.91 화면 글 (textB-7·10·16·17·19, newbie-7)', () => {
  it('the bench counter counts the seats the squad really has', () => {
    expect(marketWidgetsSrc).toContain('벤치 ({benchCount}/{realBench.length})');
    expect(marketWidgetsSrc).not.toContain('{benchCount}/5');
    expect(marketWidgetsSrc).toContain('realBench.map((benchPlayer, idx)');
  });

  it('bargain reasons are plain words', () => {
    for (const src of [cashEngineSrc, hintEngineSrc]) {
      expect(src).not.toMatch(/명단 등재|요청 접수|매각 검토|구단 할인 급매/);
      expect(src).toContain('방출 명단에 오름');
    }
  });

  it('one word per thing: 제안, 각성, 베스트 11, MOM', () => {
    expect(marketSrc + marketWidgetsSrc + midSeasonModalSrc).not.toMatch(/오퍼(?!\w*Offer)/);
    expect(growthTabSrc).not.toMatch(/포텐 각성|누적 스탯/);
    expect(seasonSummarySrc).not.toMatch(/베스트 XI/);
    expect(monthlyAwardSrc).not.toContain('MVP {cand');
    expect(monthlyAwardSrc).toContain('MOM {cand.intervalMom}');
  });
});
