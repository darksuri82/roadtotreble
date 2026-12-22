import { describe, expect, it } from 'vitest';
import academySrc from '../components/common/AcademyPanel.tsx?raw';
import faMarketSrc from '../components/common/FreeAgentMarketModal.tsx?raw';
import clubhouseSrc from '../components/clubhouse/ClubhouseCampusView.tsx?raw';
import dreamSrc from '../components/dream/DreamMatchArena.tsx?raw';
import draftScreenSrc from '../components/draft/DraftScreen.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import midSeasonModalSrc from '../components/league/MidSeasonReviewModal.tsx?raw';
import kickoffSrc from '../components/league/SeasonKickoffModal.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import trainingSrc from '../components/league/TrainingGroundTab.tsx?raw';
import dynastyDetailSrc from '../components/legacy/DynastyArchiveDetailView.tsx?raw';
import legacyHubSrc from '../components/legacy/LegacyHubModal.tsx?raw';
import blindDraftSrc from '../components/multiplayer/MultiplayerBlindDraft.tsx?raw';
import mpDashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import mpTransferSrc from '../components/multiplayer/league/MpLeagueTransferModal.tsx?raw';
import rouletteSrc from '../components/setup/ManagerRouletteScreen.tsx?raw';
import roleGuideSrc from '../components/tactics/playerRoleGuideData.ts?raw';
import marketWidgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import marketSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import agingSrc from '../engine/dynastyAgingEngine.ts?raw';
import midSeasonEngineSrc from '../engine/midSeasonAnalytics.ts?raw';
import newsEngineSrc from '../engine/newsEngine.ts?raw';
import roleEngineSrc from '../engine/playerRoleTacticsEngine.ts?raw';
import transferEngineSrc from '../engine/transferEngine.ts?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import dynastyReducerSrc from '../store/dynastyReducerHelpers.ts?raw';
import tacticsTypesSrc from '../types/tactics.ts?raw';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  AWAKENING_PACE_MATCHES,
  evaluatePostMatchAwakening,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
  HOMEGROWN_FOCUSED_DEV_ACCEL_MULT,
  HOMEGROWN_FOCUSED_DEV_ACCEL_PCT,
} from '../engine/awakeningEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { computePlayerOffseasonUpkeepBreakdown, computeActiveRenewalCostM } from '../engine/offseasonEngine';
import { computePlayerDraftCostM } from '../engine/budgetEngine';
import { archiveSeasonToHallOfFame } from '../engine/legacyEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { computeBaseMarketValueM, computePlayerMarketValueM } from '../engine/transferEngine';
import { buildGlobalSubmissionPayload } from '../services/globalRankingService';
import type { ManagerTraitId, PlayerSlotSynergy } from '../types/game';
import type { Player } from '../types/player';
import { starterAverageOvr } from '../utils/teamOvr';

/** 주석을 뺀 소스 (화면 글자만 본다) */
const shown = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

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
    ovr: 82,
    att: 78,
    mid: 82,
    def: 76,
    stamina: 80,
    playstyles: ['box_to_box'],
    scoutNote: '테스트',
    isLegend: false,
    ...overrides,
  };
}

/** 제자리 선발의 한 경기 평균 숙련도로 셈한 '꿈틀까지 걸리는 경기 수' */
function matchesToPremonition(player: Player, lineCount: number, managerTraitId: ManagerTraitId): number {
  const starters: (Player | null)[] = Array(11).fill(null);
  starters[6] = player;
  const syn: PlayerSlotSynergy = {
    slotIndex: 6,
    playerId: player.id,
    neighborBonus: lineCount >= 4 ? 2 : 1,
    managerBonus: 1,
    totalBonus: 3,
    lineCount,
    baseEffectiveOvr: player.ovr,
    effectiveOvrWithSynergy: player.ovr + 3,
    reasons: [],
  };
  // 평점 여섯 경기에 공격포인트 두 번: 꾸준한 주전
  const games = [6.8, 7.0, 7.1, 7.3, 7.4, 7.6].map((rating, i) => ({ rating, goals: i >= 4 ? 1 : 0 }));
  const total = games.reduce((sum, g) => {
    const res = evaluatePostMatchAwakening({
      starters,
      bench: [],
      formation: '4-3-3',
      matchPlayedNumber: 12,
      round: 12,
      competition: 'league',
      ratingsByPlayerId: { [player.id]: g.rating },
      goalsByPlayerId: { [player.id]: g.goals },
      assistsByPlayerId: {},
      minutesByPlayerId: { [player.id]: 90 },
      cleanSheet: false,
      allPlayerStats: {},
      slotSynergies: { 6: syn },
      managerTraitId,
      focusedPlayerIds: [player.id],
      awakeningProgressByPlayerId: { [player.id]: 20 },
      rng: () => 0.99,
    });
    return sum + ((res.nextProgressByPlayerId?.[player.id] ?? 20) - 20);
  }, 0);
  return 100 / (total / games.length);
}

const inRange = (value: number, range: string) => {
  const [lo, hi] = range.split('~').map(Number);
  expect(value).toBeGreaterThanOrEqual(lo - 1);
  expect(value).toBeLessThanOrEqual(hi + 1);
};

describe('각성 조건 안내 (textB-1)', () => {
  it('the printed match counts are what the engine gives', () => {
    const FIT: ManagerTraitId = 'midfield_maestro';
    inRange(matchesToPremonition(makePlayer({ ovr: 83 }), 4, FIT), AWAKENING_PACE_MATCHES.full);
    inRange(matchesToPremonition(makePlayer({ ovr: 83 }), 4, 'catenaccio'), AWAKENING_PACE_MATCHES.pair);
    inRange(matchesToPremonition(makePlayer({ ovr: 83, isHomegrownYouth: true }), 4, FIT), AWAKENING_PACE_MATCHES.homegrownFull);
    // 옛 가이드가 말한 셋(제자리·시너지 4선·감독 궁합)을 다 맞춰도 OVR 85면 두 조건 속도다
    inRange(matchesToPremonition(makePlayer({ ovr: 85, isHomegrownYouth: true }), 4, FIT), AWAKENING_PACE_MATCHES.homegrownPair);
    expect(HOMEGROWN_FOCUSED_DEV_ACCEL_PCT).toBe(Math.round((HOMEGROWN_FOCUSED_DEV_ACCEL_MULT - 1) * 100));
    expect([AWAKENING_FULL_SYNERGY_MIN_LINES, FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR]).toEqual([4, 84]);
  });

  it('every guide names the same three conditions and reads the numbers from the engine', () => {
    expect(academySrc).not.toContain('주포지션 · 시너지');
    for (const src of [academySrc, kickoffSrc, trainingSrc, systemGuideSrc, tutorialSrc]) {
      expect(src).toContain('AWAKENING_PACE_MATCHES');
      expect(src).toContain('FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR');
      expect(src).not.toMatch(/30~38|66~89|24~31|47~65/);
    }
    // 이 경기 수는 꿈틀까지이지 각성까지가 아니다
    for (const src of [academySrc, kickoffSrc, trainingSrc]) expect(src).toMatch(/꿈틀까지/);
    expect(kickoffSrc).not.toContain('경기쯤에 각성');
    expect(academySrc).not.toContain('경기 만에 각성');
  });
});

describe('선발 OVR (textB-4)', () => {
  it('the Hall of Fame keeps the one-decimal starter average, and the ranking payload carries it', () => {
    const starters = ACTIVE_PLAYERS.slice(0, 11).map((p, i) => makePlayer({ ...p, id: `s-${i}`, ovr: i < 1 ? 83 : 82 }));
    const avg = starterAverageOvr(starters);
    expect(avg).toBe(82.1);
    const store = new Map<string, string>();
    const orig = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      },
      configurable: true,
      writable: true,
    });
    try {
      const { hallOfFame } = archiveSeasonToHallOfFame({
        runId: 'run-ovr',
        userClub: { name: 'FC 한강', shortName: 'HAN', primaryColor: '#10b981', secondaryColor: '#0f172a', pattern: 'solid' },
        managerName: '감독',
        managerTraitId: 'tiki_taka',
        leagueId: 'epl',
        formation: '4-3-3',
        defaultTactic: 'possession',
        standings: [
          {
            teamId: USER_CLUB_ID,
            teamName: 'FC 한강',
            shortName: 'HAN',
            primaryColor: '#10b981',
            secondaryColor: '#0f172a',
            isUser: true,
            played: 38,
            won: 20,
            drawn: 8,
            lost: 10,
            goalsFor: 60,
            goalsAgainst: 40,
            goalDifference: 20,
            points: 68,
            form: ['W'],
          },
        ],
        totalRounds: 38,
        cup: null,
        ucl: null,
        teamAvgOvr: avg,
        chemistry: 80,
        seasonScore: { totalScore: 1000, grade: 'B', details: [] } as never,
        starters,
        bench: ACTIVE_PLAYERS.slice(11, 16),
        combinedPlayerStats: {},
        unlockedAchievementIds: [],
      });
      expect(hallOfFame[0].teamAvgOvr).toBe(82.1);
      expect(buildGlobalSubmissionPayload(hallOfFame[0]).team_avg_ovr).toBe(82.1);
    } finally {
      Object.defineProperty(globalThis, 'window', { value: orig, configurable: true, writable: true });
    }
  });

  it('stored and shown values use the same average, name and decimal', () => {
    expect(gameContextSrc).toMatch(/teamAvgOvr: starterAverageOvr\(state\.starters\),\s+chemistry: chemistry\.total,\s+avgSynergyOvrBonus/);
    expect(dynastyReducerSrc).toContain('finalTeamAvgOvr: starterAverageOvr(state.starters)');
    expect(seasonSummarySrc).not.toContain('ratings.rawOvr');
    for (const src of [legacyHubSrc, dreamSrc, dynastyDetailSrc, blindDraftSrc]) {
      expect(src).toContain('선발 OVR');
      expect(src).not.toMatch(/평균 OVR|[^발] OVR \$?\{\w+\.teamAvgOvr/);
    }
    // 소수 없이 그대로 찍는 곳이 없다
    for (const src of [legacyHubSrc, dreamSrc]) expect(src).not.toMatch(/\{\w+\.teamAvgOvr\}/);
    expect(blindDraftSrc).not.toContain('Math.round(ratings.ovr');
  });
});

describe('말 맞추기 (textB-5 · 7 · 8 · 10)', () => {
  it('급매 is only selling; a cheap player to buy is a 할인 매물 everywhere', () => {
    expect(midSeasonEngineSrc).not.toContain('급매');
    expect(midSeasonEngineSrc).toContain('할인 매물이나 임대로');
    expect(shown(transferEngineSrc)).not.toContain("급매 (-35%)");
    for (const src of [marketSrc, systemGuideSrc, midSeasonModalSrc, mpTransferSrc, newsEngineSrc]) {
      expect(shown(src)).not.toContain('바겐세일');
      expect(src).toContain('할인 매물');
    }
    expect(shown(mpTransferSrc)).not.toContain('급매');
    expect(marketWidgetsSrc).toContain('급매로 팔기');
  });

  it('the ability is 스태미나, never 체력', () => {
    expect(agingSrc.match(/reason = [^\n]*체력/g)).toBeNull();
    expect(agingSrc).toContain('30대에 들어 스태미나와 속도 하락');
  });

  it('스리백 · 하나뿐인 골키퍼 · 명예의 전당 · 꿈틀', () => {
    for (const src of [roleGuideSrc, roleEngineSrc, tacticsTypesSrc]) expect(shown(src)).not.toContain('3백');
    expect(dynastyReducerSrc).not.toContain('유일한 골키퍼');
    expect(dreamSrc).not.toContain('명전');
    expect(mpDashboardSrc).not.toContain('각성 조짐');
  });

  it('money for transfers is 이적 자금 or 자금', () => {
    for (const src of [clubhouseSrc, kickoffSrc, midSeasonModalSrc]) expect(src).not.toMatch(/이적 예산|개막 예산/);
    for (const src of [marketSrc, marketWidgetsSrc, faMarketSrc]) expect(shown(src)).not.toContain('예산');
    expect(marketSrc.match(/내 자금으로 가능/g)?.length).toBeGreaterThanOrEqual(4);
    expect(systemGuideSrc).toContain('[내 자금으로 가능]');
  });
});

describe('안내 숫자 (newbie-2 · 6 · 9)', () => {
  it('the Galactico chip reads the rule', () => {
    expect(rouletteSrc).toContain('OVR {GALACTICO_MIN_OVR}+');
    expect(rouletteSrc).not.toMatch(/OVR \d\d\+/);
  });

  it('the guide prints the draft cost and the market value side by side', () => {
    for (const ovr of [78, 82, 85, 88, 92]) {
      // 스태미나 71~83, 자리 둘인 선수의 시장가가 표의 값이다
      expect(computePlayerMarketValueM(makePlayer({ ovr }))).toBe(computeBaseMarketValueM({ ovr, isLegend: false }));
      expect(computeBaseMarketValueM({ ovr, isLegend: false })).toBeGreaterThan(computePlayerDraftCostM({ ovr, isLegend: false }));
    }
    expect(systemGuideSrc).toContain('computeBaseMarketValueM({ ovr, isLegend: false })');
    // 유지비는 드래프트 몸값, 재계약은 시장가로 셈한다
    const p = makePlayer({ ovr: 82 });
    expect(computePlayerOffseasonUpkeepBreakdown(p).grossUpkeepM / computePlayerDraftCostM(p)).toBeCloseTo(0.16, 1);
    expect(computeActiveRenewalCostM({ player: p }).renewalCostM / computePlayerMarketValueM(p)).toBeCloseTo(0.48, 1);
    expect(systemGuideSrc).toMatch(/드래프트 몸값의 \{Math\.round\(getProgressiveUpkeepRate/);
    expect(systemGuideSrc).toMatch(/시장가의 \{Math\.round\(getActiveRenewalRatio/);
  });

  it('the draft synergy help lists all five lines', () => {
    const help = draftScreenSrc.slice(draftScreenSrc.indexOf('title="시너지와 팀 케미"'));
    for (const label of ['같은 팀', '같은 국적', '스타일 궁합', 'ELITE_PAIR_MIN_OVR', '성골 선']) expect(help).toContain(label);
  });
});
