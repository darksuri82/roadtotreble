import { describe, expect, it } from 'vitest';
import {
  buildDynastyEpilogueChapters,
  buildEpilogueBetrayalFacts,
  containsEpilogueMetaWord,
  type DynastyEpilogueChapter,
  type DynastyEpilogueInput,
} from '../engine/dynastyEpilogueEngine';
import { DYNASTY_EPILOGUE_SCENE_IDS } from '../components/dynasty/PixelDynastyEpilogueSvg';
import type {
  DynastySeasonSnapshot,
  RivalBetrayalTransferEvent,
} from '../types/dynasty';
import type { GlobalSquadSnapshotPlayer, SeasonScoreBreakdown } from '../types/legacy';

const SCORE = {
  leagueConvertedScore: 2000,
  leagueRankBonus: 800,
  cupBonus: 0,
  uclBonus: 0,
  honorsBonus: 0,
  underdogBonus: 0,
  totalScore: 3000,
  grade: 'A',
} as unknown as SeasonScoreBreakdown;

function sp(overrides: Partial<GlobalSquadSnapshotPlayer> & { id: string; name: string }): GlobalSquadSnapshotPlayer {
  return {
    ovr: 82,
    position: 'MF',
    mainPositions: ['CM'],
    isLegend: false,
    age: 26,
    ...overrides,
  };
}

function snap(n: 1 | 2 | 3, overrides: Partial<DynastySeasonSnapshot> = {}): DynastySeasonSnapshot {
  return {
    seasonNumber: n,
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    finalLeagueRank: 3,
    leaguePoints: 70,
    leagueTotalRounds: 38,
    leagueRecord: '21승 7무 10패',
    cupName: 'FA컵',
    cupResultLabel: '8강',
    cupWon: false,
    uclResultLabel: '16강',
    uclWon: false,
    isLeagueChampion: false,
    isTreble: false,
    trophies: [],
    teamAvgOvr: 84,
    chemistry: 80,
    seasonScore: SCORE,
    awakenedCountThisSeason: 0,
    topScorerSummary: '-',
    completedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

const veteran = sp({ id: 'vet-1', name: '토마스 뮐러', ovr: 85, age: 36, position: 'FW' });
const ace = sp({
  id: 'ace-1',
  name: '부카요 사카',
  ovr: 90,
  position: 'FW',
  awakening: {
    originalOvr: 84,
    ovrGain: 6,
    round: 20,
    competition: 'league',
    awakenedSeasonNumber: 2,
    statDeltas: [],
  },
});
const aceS1 = sp({ id: 'ace-1', name: '부카요 사카', ovr: 84, position: 'FW' });
const youth = sp({ id: 'youth-7', name: '김유망', ovr: 74, age: 18, isYouthAcademy: true, goals: 6, assists: 3 });

function richTrebleInput(): DynastyEpilogueInput {
  const s1 = snap(1, {
    finalLeagueRank: 1,
    isLeagueChampion: true,
    leaguePoints: 88,
    cupWon: true,
    cupResultLabel: '우승',
    uclWon: true,
    uclResultLabel: '우승',
    isTreble: true,
    startersSnapshot: [aceS1, veteran],
    retiredAfterSeasonIds: ['vet-1'],
    epilogueFacts: {
      titleRivalName: '맨체스터 시티',
      titleRivalPrimaryColor: '#6cabdd',
      titleRivalPoints: 86,
      rivalH2HScores: ['2-1', '1-1'],
      cupFinalOpponentName: '첼시',
      cupFinalScore: '2-2',
      cupFinalDecidedBy: 'penalties',
      cupFinalPenaltyScore: '4-3',
      uclFinalOpponentName: '레알 마드리드',
      uclFinalScore: '2-1',
      uclFinalDecidedBy: 'regular',
    },
  });
  const s2 = snap(2, {
    finalLeagueRank: 1,
    isLeagueChampion: true,
    leaguePoints: 90,
    startersSnapshot: [ace, youth],
    awakenedCountThisSeason: 1,
  });
  const s3 = snap(3, {
    finalLeagueRank: 1,
    isLeagueChampion: true,
    leaguePoints: 85,
    uclWon: true,
    uclResultLabel: '우승',
    startersSnapshot: [ace, { ...youth, ovr: 79 }],
  });
  return {
    id: 'dyn-hof-test-rich',
    clubName: '아스널',
    managerName: '홍길동',
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    seasonSnapshots: [s1, s2, s3],
    totalTrophies: 6,
    leagueTitles: 3,
    cupTitles: 1,
    uclTitles: 2,
    trebleCount: 1,
    hasLeagueThreepeat: true,
    hasUclThreepeat: false,
    betrayals: [
      {
        playerName: '마르틴 외데고르',
        position: 'MF',
        ovr: 88,
        toClubName: '맨체스터 시티',
        toClubPrimaryColor: '#6cabdd',
        seasonNumber: 3,
        appearancesWithUser: 60,
        goalsWithUser: 14,
        wonTrophyWithUser: true,
      },
    ],
    grade: 'S+',
  };
}

function allText(chapters: readonly DynastyEpilogueChapter[]): string[] {
  return chapters.flatMap((c) => [
    c.kicker,
    c.title,
    c.caption,
    ...c.chips.flatMap((ch) => [ch.label, ch.value]),
  ]);
}

function expectUnique(chapters: readonly DynastyEpilogueChapter[]) {
  const ids = chapters.map((c) => c.sceneId);
  expect(new Set(ids).size).toBe(ids.length);
}

describe('v11.3 dynasty epilogue builder', () => {
  it('exposes 18 distinct scene ids', () => {
    expect(new Set(DYNASTY_EPILOGUE_SCENE_IDS).size).toBe(18);
  });

  it('rich data → 4~5 unique scenes, genesis first, 2~3 chips each', () => {
    const chapters = buildDynastyEpilogueChapters(richTrebleInput());
    expect(chapters.length).toBeGreaterThanOrEqual(4);
    expect(chapters.length).toBeLessThanOrEqual(5);
    expectUnique(chapters);
    expect(chapters[0].sceneId).toBe('dynasty_genesis');
    for (const c of chapters) {
      expect(c.chips.length).toBeGreaterThanOrEqual(2);
      expect(c.chips.length).toBeLessThanOrEqual(3);
      expect(c.caption.length).toBeGreaterThan(10);
      expect(DYNASTY_EPILOGUE_SCENE_IDS).toContain(c.sceneId);
    }
  });

  it('treble / three-peat dynasty closes with parade or trophy hall', () => {
    const chapters = buildDynastyEpilogueChapters(richTrebleInput());
    const last = chapters[chapters.length - 1].sceneId;
    expect(['dynasty_threepeat_parade', 'dynasty_trophy_hall']).toContain(last);
    // UCL summit uses real final data
    const summit = chapters.find((c) => c.sceneId === 'dynasty_ucl_summit');
    if (summit) expect(summit.caption).toContain('레알 마드리드');
  });

  it('awakening chapter only uses players whose awakenedSeasonNumber matches', () => {
    const input = richTrebleInput();
    const chapters = buildDynastyEpilogueChapters({ ...input, betrayals: [], trophyCabinet: [] });
    const all = buildDynastyEpilogueChapters({
      ...input,
      totalTrophies: 1,
      leagueTitles: 1,
      cupTitles: 0,
      uclTitles: 0,
      trebleCount: 0,
      hasLeagueThreepeat: false,
      seasonSnapshots: input.seasonSnapshots?.map((s) => ({ ...s, isTreble: false, uclWon: false, cupWon: false })),
    });
    for (const list of [chapters, all]) {
      const brk = list.find((c) => c.sceneId === 'dynasty_breakout');
      if (brk) {
        expect(brk.seasonNumber).toBe(2);
        expect(brk.caption).toContain('사카');
        expect(brk.caption).toContain('84');
        expect(brk.caption).toContain('90');
      }
    }
    // Same awakened player carried into S3 must not create a "S3 awakening"
    const onlyS3 = buildDynastyEpilogueChapters({
      ...input,
      seasonSnapshots: [snap(3, { startersSnapshot: [ace] })],
    });
    const brk3 = onlyS3.find((c) => c.sceneId === 'dynasty_breakout');
    expect(brk3).toBeUndefined();
  });

  it('trophyless dynasty includes the bittersweet sunset', () => {
    const chapters = buildDynastyEpilogueChapters({
      id: 'dyn-hof-zero',
      clubName: '에버턴',
      managerName: '김감독',
      leagueId: 'epl',
      leagueKoreanName: '프리미어리그',
      seasonSnapshots: [
        snap(1, { finalLeagueRank: 6 }),
        snap(2, { finalLeagueRank: 2, leaguePoints: 80, startersSnapshot: [veteran], retiredAfterSeasonIds: ['vet-1'] }),
        snap(3, { finalLeagueRank: 4, startersSnapshot: [youth] }),
      ],
      totalTrophies: 0,
      leagueTitles: 0,
      cupTitles: 0,
      uclTitles: 0,
      trebleCount: 0,
      hasLeagueThreepeat: false,
      hasUclThreepeat: false,
    });
    expectUnique(chapters);
    expect(chapters.length).toBeGreaterThanOrEqual(4);
    expect(chapters[0].sceneId).toBe('dynasty_genesis');
    expect(chapters.map((c) => c.sceneId)).toContain('dynasty_bittersweet_sunset');
    expect(chapters[chapters.length - 1].sceneId).toBe('dynasty_bittersweet_sunset');
    expect(chapters.map((c) => c.sceneId)).not.toContain('dynasty_threepeat_parade');
    expect(chapters.map((c) => c.sceneId)).not.toContain('dynasty_ucl_summit');
  });

  it('old archive shape (no snapshots / cabinet) → safe short epilogue', () => {
    const legacyShape = {
      id: 'dyn-hof-legacy',
      clubName: '레거시 FC',
      managerName: '',
      leagueId: 'laliga',
      leagueKoreanName: '라리가',
      seasonSnapshots: undefined,
      totalTrophies: 2,
    } as DynastyEpilogueInput;
    const chapters = buildDynastyEpilogueChapters(legacyShape);
    expect(chapters.length).toBe(3);
    expect(chapters[0].sceneId).toBe('dynasty_genesis');
    expect(chapters[1].sceneId).toBe('dynasty_trophy_hall');
    expect(chapters[2].sceneId).toBe('dynasty_monument');
    expectUnique(chapters);

    const zero = buildDynastyEpilogueChapters({ ...legacyShape, totalTrophies: 0 });
    expect(zero.map((c) => c.sceneId)).toEqual([
      'dynasty_genesis',
      'dynasty_bittersweet_sunset',
      'dynasty_monument',
    ]);

    // v11.0 snapshots without squads / facts must not crash either
    const v110 = buildDynastyEpilogueChapters({
      ...legacyShape,
      seasonSnapshots: [snap(1), snap(2, { cupWon: true, cupResultLabel: '우승' }), snap(3)],
      totalTrophies: 1,
    });
    expect(v110.length).toBeGreaterThanOrEqual(3);
    expectUnique(v110);
  });

  it('is deterministic for the same archive', () => {
    const a = buildDynastyEpilogueChapters(richTrebleInput());
    const b = buildDynastyEpilogueChapters(richTrebleInput());
    expect(a).toEqual(b);
  });

  it('never emits meta words and applies Korean particles', () => {
    const inputs = [
      richTrebleInput(),
      { ...richTrebleInput(), id: 'other-seed', clubName: '바르셀로나', managerName: '박지성' },
    ];
    for (const input of inputs) {
      const chapters = buildDynastyEpilogueChapters(input);
      for (const t of allText(chapters)) {
        expect(containsEpilogueMetaWord(t)).toBe(false);
        expect(t).not.toMatch(/\(이\)|은\(는\)|이\(가\)|을\(를\)/);
      }
    }
    const genesis = buildDynastyEpilogueChapters(richTrebleInput())[0];
    expect(genesis.caption).toContain('홍길동 감독은');
    expect(genesis.caption).toContain('아스널은');
  });

  it('compacts rival betrayal events', () => {
    const ev = {
      id: 'b1',
      playerId: 'p1',
      playerName: '테스트',
      position: 'DF',
      ovr: 84,
      age: 27,
      fromClubName: '아스널',
      toClubName: '첼시',
      toLeagueId: 'epl',
      transferKind: 'direct_sale',
      feeM: 40,
      round: 0,
      seasonNumber: 2,
      formerRecord: {
        playerId: 'p1',
        playerName: '테스트',
        position: 'DF',
        ovrAtDeparture: 84,
        departedSeason: 2,
        departureType: 'big_club_sale',
        appearances: 30,
        goals: 2,
        assists: 1,
        cleanSheets: 9,
        wonTrophyWithUser: false,
        wasAwakenedByUser: false,
        wasYouthGraduate: false,
      },
    } as RivalBetrayalTransferEvent;
    const facts = buildEpilogueBetrayalFacts([ev, ev]);
    expect(facts).toHaveLength(1);
    expect(facts?.[0]).toMatchObject({ toClubName: '첼시', appearancesWithUser: 30, seasonNumber: 2 });
    expect(buildEpilogueBetrayalFacts(undefined)).toBeUndefined();
  });
});
