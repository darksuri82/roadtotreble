import { describe, expect, it } from 'vitest';
import eraBestXiSrc from '../data/eraBestXiTeams.ts?raw';
import historicalSquadsSrc from '../data/historicalSquadsData.ts?raw';
import historicalTeamsSrc from '../data/historicalTeams.ts?raw';
import legendPlayersSrc from '../data/legendPlayers.json?raw';
import storyRegistrySrc from '../data/story/storyRegistry.ts?raw';
import dynastyHallOfFameSrc from '../engine/dynastyHallOfFameEngine.ts?raw';
import {
  buildDynastyEpilogueChapters,
  type DynastyEpilogueChapter,
  type DynastyEpilogueInput,
} from '../engine/dynastyEpilogueEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  generateSoloSeasonTeamStory,
  resolveHofTeamStory,
  type SoloSeasonStoryInput,
} from '../engine/teamStoryEngine';
import { UCL_STAGE_LABELS } from '../engine/uclEngine';
import type { DomesticCupState } from '../types/cup';
import type { DynastySeasonSnapshot } from '../types/dynasty';
import type { Club, MatchResult, StandingRow } from '../types/league';
import type { HallOfFameEntry, SeasonScoreBreakdown, TeamStoryHighlight } from '../types/legacy';
import type { UclKnockoutTie, UclTournamentState } from '../types/ucl';
import { currentStageLabel } from '../utils/matchStage';

function club(id: string, name: string): Club {
  return {
    id,
    name,
    shortName: id.slice(0, 3).toUpperCase(),
    primaryColor: '#ef4444',
    secondaryColor: '#ffffff',
    pattern: 'solid',
    att: 83,
    mid: 83,
    def: 83,
    formation: '4-3-3',
    defaultTactic: 'balanced',
    topScorers: ['상대 공격수', '상대 윙어', '상대 미드필더'],
  };
}

const RIVAL = club('rival', '라이벌 FC');
const ARSENAL = club('arsenal', '아스널');
const LIVERPOOL = club('liverpool', '리버풀');

interface MatchSpec {
  id: string;
  round: number;
  us: number;
  them: number;
  half?: [number, number];
  opponent?: Club;
  away?: boolean;
  competition?: 'league' | 'cup' | 'ucl';
  label?: string;
}

function match(spec: MatchSpec): MatchResult {
  const opponent = spec.opponent ?? RIVAL;
  const [halfUs, halfThem] = spec.half ?? [Math.min(spec.us, 1), Math.min(spec.them, 1)];
  const pick = <T,>(us: T, them: T): [T, T] => (spec.away ? [them, us] : [us, them]);
  const [homeTeamId, awayTeamId] = pick(USER_CLUB_ID, opponent.id);
  const [homeGoals, awayGoals] = pick(spec.us, spec.them);
  const [halftimeHomeGoals, halftimeAwayGoals] = pick(halfUs, halfThem);
  return {
    fixtureId: spec.id,
    round: spec.round,
    competition: spec.competition ?? 'league',
    ...(spec.label ? { matchLabel: spec.label } : {}),
    homeTeamId,
    awayTeamId,
    homeGoals,
    awayGoals,
    halftimeHomeGoals,
    halftimeAwayGoals,
    events: [],
    playerRatings: [],
  } as unknown as MatchResult;
}

function row(id: string, name: string, points: number, won: number, drawn: number, lost: number): StandingRow {
  return {
    teamId: id,
    teamName: name,
    shortName: name.slice(0, 3),
    primaryColor: '#10b981',
    secondaryColor: '#ffffff',
    isUser: id === USER_CLUB_ID,
    played: won + drawn + lost,
    won,
    drawn,
    lost,
    goalsFor: 20,
    goalsAgainst: 14,
    goalDifference: 6,
    points,
    form: [],
  };
}

function storyInput(overrides: Partial<SoloSeasonStoryInput> = {}): SoloSeasonStoryInput {
  return {
    userClubName: 'FC 트레블',
    managerName: '정감독',
    managerTraitId: null,
    managerRating: 84,
    formation: '4-3-3',
    tactic: 'balanced',
    leagueName: '프리미어리그',
    clubs: [RIVAL, ARSENAL, LIVERPOOL],
    standings: [
      row(RIVAL.id, RIVAL.name, 26, 8, 2, 2),
      row(USER_CLUB_ID, 'FC 트레블', 20, 6, 2, 4),
    ],
    fixtures: [],
    totalRounds: 12,
    userMatchHistory: [
      match({ id: 'l1', round: 1, us: 1, them: 0 }),
      match({ id: 'l2', round: 2, us: 1, them: 1 }),
      match({ id: 'l3', round: 3, us: 2, them: 1 }),
      match({ id: 'l4', round: 4, us: 0, them: 1 }),
      match({ id: 'l5', round: 5, us: 1, them: 0 }),
    ],
    userCupMatchHistory: [],
    userUclMatchHistory: [],
    cup: null,
    ucl: null,
    starters: [],
    bench: [],
    combinedStatsMap: {},
    baseAvgOvr: 84,
    effectiveOvr: 86,
    chemistry: 80,
    ...overrides,
  };
}

/** Every card that tells the given meeting, found by opponent and score. */
function cardsAbout(highlights: TeamStoryHighlight[], opponent: string, scores: string[]): TeamStoryHighlight[] {
  return highlights.filter((h) => {
    const text = `${h.title} ${h.detail} ${h.metric ?? ''}`;
    return text.includes(opponent) && scores.some((s) => text.includes(s));
  });
}

function cupExit(us: number, them: number, half: [number, number]): Partial<SoloSeasonStoryInput> {
  const lost = match({
    id: 'cup-r16',
    round: 1,
    us,
    them,
    half,
    opponent: ARSENAL,
    competition: 'cup',
    label: 'FA 컵 16강',
  });
  return {
    userCupMatchHistory: [lost],
    cup: {
      meta: { koreanName: 'FA 컵' },
      triggerRounds: [8, 9, 10, 11],
      rounds: {
        r16: [
          {
            id: 'cup-r16',
            stage: 'r16',
            matchIndex: 0,
            homeTeamId: USER_CLUB_ID,
            awayTeamId: ARSENAL.id,
            played: true,
            result: lost,
            winnerId: ARSENAL.id,
          },
        ],
        qf: [],
        sf: [],
        final: [],
      },
      userEliminatedAt: 'r16',
      championTeamId: RIVAL.id,
      completed: true,
    } as unknown as DomesticCupState,
  };
}

function uclSemiExit(): Partial<SoloSeasonStoryInput> {
  const leg1 = match({
    id: 'sf-1',
    round: 15,
    us: 1,
    them: 2,
    opponent: LIVERPOOL,
    away: true,
    competition: 'ucl',
    label: 'UCL 준결승 1차전',
  });
  const leg2 = match({
    id: 'sf-2',
    round: 16,
    us: 0,
    them: 3,
    opponent: LIVERPOOL,
    competition: 'ucl',
    label: 'UCL 준결승 2차전',
  });
  const tie: UclKnockoutTie = {
    id: 'sf',
    stage: 'sf',
    tieIndex: 0,
    teamAId: USER_CLUB_ID,
    teamBId: LIVERPOOL.id,
    leg1,
    leg2,
    aggTeamA: 1,
    aggTeamB: 5,
    winnerId: LIVERPOOL.id,
    decidedBy: 'regular',
  };
  return {
    userUclMatchHistory: [leg1, leg2],
    ucl: {
      stage: 'completed',
      clubs: [LIVERPOOL],
      teams: [],
      standings: [],
      userParticipated: true,
      completed: true,
      championTeamId: LIVERPOOL.id,
      ties: { playoff: [], r16: [], qf: [], sf: [tie], final: [] },
    } as unknown as UclTournamentState,
  };
}

describe('2-story-8 탈락 경기는 카드 한 장, 단계 이름은 4강', () => {
  it('컵 16강 2-5 패배는 탈락 카드 한 장으로만 나온다', () => {
    const story = generateSoloSeasonTeamStory(storyInput(cupExit(2, 5, [1, 2])));
    const cards = cardsAbout(story.highlights, '아스널', ['2-5']);
    expect(cards.map((h) => h.tag)).toEqual(['컵대회 탈락']);
    expect(story.highlights.some((h) => h.tag === '완패')).toBe(false);
  });

  it('앞서다 뒤집혀 탈락한 경기도 한 장이고, 전반 점수는 그 카드에 남는다', () => {
    const story = generateSoloSeasonTeamStory(storyInput(cupExit(1, 3, [1, 0])));
    const cards = cardsAbout(story.highlights, '아스널', ['1-3']);
    expect(cards).toHaveLength(1);
    expect(cards[0].tag).toBe('컵대회 탈락');
    expect(cards[0].detail).toContain('전반까지는 1-0으로 이기고 있었다');
  });

  it('UCL 4강 탈락은 두 경기 점수를 담은 카드 한 장이다', () => {
    const story = generateSoloSeasonTeamStory(storyInput(uclSemiExit()));
    const cards = cardsAbout(story.highlights, '리버풀', ['1-2', '0-3', '1-5']);
    expect(cards).toHaveLength(1);
    expect(cards[0].detail).toContain('1차전 1-2, 2차전 0-3');
    expect(cards[0].metric).toContain('1-5');
    expect(JSON.stringify(story)).not.toContain('준결승');
    expect(cards[0].period).toBe('UCL 4강');
  });

  it('탈락과 상관없는 리그 완패는 그대로 카드가 된다', () => {
    const base = storyInput(cupExit(0, 1, [0, 0]));
    const story = generateSoloSeasonTeamStory({
      ...base,
      userMatchHistory: [...base.userMatchHistory, match({ id: 'l6', round: 6, us: 0, them: 4 })],
    });
    expect(cardsAbout(story.highlights, RIVAL.name, ['0-4'])).toHaveLength(1);
    expect(story.highlights.filter((h) => h.tag === '완패')).toHaveLength(1);
  });

  it('대회 단계 이름은 16강·8강·4강·결승이고, 예전 기록도 그렇게 읽는다', () => {
    expect([UCL_STAGE_LABELS.r16, UCL_STAGE_LABELS.qf, UCL_STAGE_LABELS.sf, UCL_STAGE_LABELS.final]).toEqual([
      '16강',
      '8강',
      '4강',
      '결승',
    ]);
    expect(currentStageLabel('UCL 준결승 1차전')).toBe('UCL 4강 1차전');
    expect(currentStageLabel('UCL 16강 토너먼트 2차전')).toBe('UCL 16강 2차전');
    expect(currentStageLabel('UCL 결승전')).toBe('UCL 결승');
    expect(currentStageLabel('UCL 16강 플레이오프 1차전')).toBe('UCL 16강 플레이오프 1차전');
    expect(currentStageLabel('12R')).toBe('12R');
  });

  it('명예의 전당 예전 기록의 "UCL 준결승"을 결승으로 읽지 않는다', () => {
    const summary = (label: string, opponentName: string, userGoals: number, oppGoals: number) => ({
      competition: 'ucl',
      label,
      opponentName,
      userGoals,
      oppGoals,
      outcome: userGoals > oppGoals ? 'W' : 'L',
      scorers: [],
    });
    const entry = {
      id: 'hof-old',
      userClub: { name: 'FC 트레블' },
      managerName: '정감독',
      managerTraitId: null,
      leagueKoreanName: '프리미어리그',
      formation: '4-3-3',
      defaultTactic: 'balanced',
      finalLeagueRank: 3,
      leaguePoints: 70,
      leagueTotalRounds: 38,
      leagueRecord: '21승 7무 10패',
      cupName: 'FA 컵',
      cupResultLabel: '8강',
      cupWon: false,
      uclResultLabel: '준우승',
      uclWon: false,
      isTreble: false,
      isLeagueChampion: false,
      teamAvgOvr: 84,
      chemistry: 80,
      seasonScore: { totalScore: 3000 },
      trophies: [],
      topScorerSummary: '-',
      matchHistory: [
        summary('UCL 준결승 1차전', '첼시', 2, 1),
        summary('UCL 준결승 2차전', '첼시', 3, 0),
        summary('UCL 결승전', '바이에른 뮌헨', 0, 1),
      ],
      starters: [],
      bench: [],
      unlockedAchievementIds: [],
    } as unknown as HallOfFameEntry;
    const story = resolveHofTeamStory(entry);
    const final = story.highlights.find((h) => h.period === 'UCL 결승');
    expect(final?.title).toContain('바이에른 뮌헨');
    expect(final?.title).toContain('0-1');
    expect(JSON.stringify(story)).not.toContain('준결승');
  });
});

function snap(n: 1 | 2 | 3, overrides: Partial<DynastySeasonSnapshot> = {}): DynastySeasonSnapshot {
  return {
    seasonNumber: n,
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    finalLeagueRank: 5,
    leaguePoints: 70,
    leagueTotalRounds: 38,
    leagueRecord: '21승 7무 10패',
    cupName: 'FA 컵',
    cupResultLabel: '8강',
    cupWon: false,
    uclResultLabel: '미진출',
    uclWon: false,
    isLeagueChampion: false,
    isTreble: false,
    trophies: [],
    teamAvgOvr: 84,
    chemistry: 80,
    seasonScore: { totalScore: 3000 } as unknown as SeasonScoreBreakdown,
    awakenedCountThisSeason: 0,
    topScorerSummary: '-',
    completedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

function epilogue(id: string, snapshots: DynastySeasonSnapshot[]): DynastyEpilogueChapter[] {
  const input: DynastyEpilogueInput = {
    id,
    clubName: '아스널',
    managerName: '홍길동',
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    seasonSnapshots: snapshots,
  };
  return buildDynastyEpilogueChapters(input);
}

const IDS = Array.from({ length: 24 }, (_, i) => `dyn-r2-${i}`);
const TITLE_SCENES = ['dynasty_title_clash', 'dynasty_trophy_hall', 'dynasty_threepeat_parade'];

describe('2-story-9 왕조 에필로그: 준우승은 한 번, 우승한 시즌은 장면으로', () => {
  const second = (n: 1 | 2 | 3) =>
    snap(n, {
      finalLeagueRank: 2,
      leaguePoints: 80,
      epilogueFacts: { titleRivalName: '첼시', titleRivalPoints: 83 },
    });

  it('6위 → 2위 → 우승: 시즌 2의 리그 이야기는 최대 한 장, 시즌 3 우승 장면이 있다', () => {
    for (const gap of [3, 20]) {
      for (const id of IDS) {
        const chapters = epilogue(id, [
          snap(1, { finalLeagueRank: 6 }),
          second(2),
          snap(3, {
            finalLeagueRank: 1,
            isLeagueChampion: true,
            leaguePoints: 88,
            epilogueFacts: { titleRivalName: '리버풀', titleRivalPoints: 88 - gap },
          }),
        ]);
        const aboutSecond = chapters.filter((c) => c.seasonNumber === 2 && /2위|승점 3점 차/.test(c.caption));
        expect(aboutSecond.length, id).toBeLessThanOrEqual(1);
        const title = chapters.filter((c) => c.seasonNumber === 3 && TITLE_SCENES.includes(c.sceneId));
        expect(title, id).toHaveLength(1);
        expect(title[0].chips.some((chip) => chip.value === '1위'), id).toBe(true);
      }
    }
  });

  it('라이벌 기록이 없는 예전 저장도 우승 장면을 보여 준다', () => {
    for (const id of IDS) {
      const chapters = epilogue(id, [
        snap(1),
        snap(2, { finalLeagueRank: 1, isLeagueChampion: true, leaguePoints: 90 }),
        snap(3),
      ]);
      expect(chapters.some((c) => c.seasonNumber === 2 && TITLE_SCENES.includes(c.sceneId)), id).toBe(true);
    }
  });

  it('같은 컵 결승을 두 장으로 나누어 말하지 않는다', () => {
    for (const cupWon of [true, false]) {
      for (const id of IDS) {
        const chapters = epilogue(id, [
          snap(1),
          snap(2, {
            cupWon,
            cupResultLabel: cupWon ? '우승' : '준우승',
            epilogueFacts: {
              cupFinalOpponentName: '첼시',
              cupFinalScore: cupWon ? '3-2' : '2-3',
              cupFinalDecidedBy: 'et',
            },
          }),
          snap(3),
        ]);
        const told = chapters.filter(
          (c) => c.seasonNumber === 2 && `${c.caption} ${c.chips.map((x) => x.value).join(' ')}`.includes('FA 컵'),
        );
        expect(told, `${id} ${cupWon}`).toHaveLength(1);
      }
    }
  });

  it('시상식 장면은 상 이름을 문장에 맞게 쓴다', () => {
    const cases = [
      ['ballon_dor', '발롱도르 수상', '발롱도르를 받은 밤'],
      ['league_mvp', '프리미어리그 올해의 선수 (MVP)', '리그 MVP에 뽑힌 밤'],
      ['best_defender', '최우수 수비수상', '최우수 수비수에 뽑힌 밤'],
      ['golden_boot', '공동 득점왕 (골든 부트)', '공동 득점왕에 오른 밤'],
      ['playmaker', '도움왕 (플레이메이커)', '도움왕에 오른 밤'],
      ['golden_glove', '골든 글러브 (최고 GK)', '골든 글러브를 받은 밤'],
    ] as const;
    for (const [variant, title, told] of cases) {
      const gala = buildDynastyEpilogueChapters({
        id: 'dyn-award',
        clubName: '아스널',
        managerName: '홍길동',
        leagueId: 'epl',
        leagueKoreanName: '프리미어리그',
        seasonSnapshots: [snap(1), snap(2), snap(3)],
        trophyCabinet: [
          {
            id: `s2-${variant}`,
            seasonNumber: 2,
            category: 'individual',
            variant,
            title,
            recipientName: '부카요 사카',
            recordSummary: '',
            competitionLabel: '',
          },
        ],
      }).find((c) => c.sceneId === 'dynasty_golden_gala');
      expect(gala?.caption).toContain(`부카요 사카가 ${told}`);
      expect(gala!.chips[0].value.length).toBeLessThanOrEqual(7);
    }
  });

  it('빈손으로 끝난 3년에는 0회·0개를 우승 칩으로 내세우지 않는다', () => {
    for (const id of IDS) {
      const chapters = epilogue(id, [snap(1), snap(2), snap(3)]);
      const text = chapters.map((c) => `${c.caption} ${c.chips.map((x) => `${x.label} ${x.value}`).join(' ')}`).join(' ');
      expect(text, id).not.toMatch(/우승 0[회개]/);
    }
  });
});

describe('2-textB-9 "연패"는 진 경기에만 쓴다', () => {
  it('역대 팀·선수 소개와 왕조 기록은 "N년 연속"으로 쓴다', () => {
    const sources: Record<string, string> = {
      historicalTeams: historicalTeamsSrc,
      historicalSquads: historicalSquadsSrc,
      eraBestXi: eraBestXiSrc,
      storyRegistry: storyRegistrySrc,
      legendPlayers: legendPlayersSrc,
      dynastyHallOfFame: dynastyHallOfFameSrc,
    };
    for (const [name, src] of Object.entries(sources)) {
      expect(src.match(/[^\n]{0,20}\d+연패/g), name).toBeNull();
    }
    expect(historicalTeamsSrc).toContain('유럽 2년 연속 우승');
    expect(dynastyHallOfFameSrc).toContain('득점왕 3년 연속');
  });
});

describe('2-textB-13 역전승 문단', () => {
  it('두 문장이 모두 "뒤집었다"로 끝나지 않는다', () => {
    const details = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      const base = storyInput();
      const story = generateSoloSeasonTeamStory({
        ...base,
        userClubName: `FC 트레블 ${i}`,
        userMatchHistory: [
          ...base.userMatchHistory,
          match({ id: 'l6', round: 6, us: 3, them: 2, half: [0, 1], opponent: ARSENAL }),
        ],
      });
      const card = story.highlights.find((h) => h.tag === '역전승');
      expect(card, `${i}`).toBeDefined();
      details.add(card!.detail);
      expect((card!.detail.match(/뒤집/g) ?? []).length, card!.detail).toBeLessThanOrEqual(1);
    }
    expect(details.size).toBeGreaterThan(1);
  });

  it('한 번 이겼을 때 "1번뿐"이라고 쓰지 않고, 모두 이겼을 때 "6경기 중 6경기"라고 쓰지 않는다', () => {
    const texts: string[] = [];
    for (const after of [
      ['W', 'L', 'L', 'D', 'L', 'D'],
      ['W', 'W', 'W', 'W', 'W', 'W'],
    ]) {
      for (let i = 0; i < 30; i += 1) {
        const base = storyInput();
        const story = generateSoloSeasonTeamStory({
          ...base,
          userClubName: `FC 트레블 ${i}`,
          userMatchHistory: [
            ...base.userMatchHistory,
            match({ id: 'l6', round: 6, us: 0, them: 1 }),
            match({ id: 'l7', round: 7, us: 0, them: 1 }),
            match({ id: 'l8', round: 8, us: 0, them: 1 }),
            ...after.map((r, k) =>
              match({ id: `a${k}`, round: 9 + k, us: r === 'W' ? 1 : 0, them: r === 'L' ? 1 : 0 }),
            ),
          ],
          totalRounds: 14,
        });
        texts.push(...story.highlights.map((h) => h.detail));
      }
    }
    const all = texts.join('\n');
    expect(all).not.toContain('1번뿐');
    expect(all).toContain('한 번뿐이었다');
    expect(all).not.toMatch(/(\d+)경기 중 \1경기를|(\d+)경기에서 \2(?:승|번)/);
    expect(all).toMatch(/경기를 모두 (?:이기며|이겼다|잡았다)/);
  });
});
