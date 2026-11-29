import { describe, expect, it } from 'vitest';
import { USER_CLUB_ID } from '../engine/matchEngine';
import {
  generateCompactTeamIntro,
  generateSoloSeasonTeamStory,
} from '../engine/teamStoryEngine';
import type { SoloSeasonStoryInput } from '../engine/teamStoryEngine';
import type { Club, MatchResult, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player } from '../types/player';
import type { TeamSeasonStory } from '../types/legacy';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: overrides.id ?? 'p-test',
    name: overrides.name ?? '테스트',
    nationality: 'England',
    nationalityCode: 'ENG',
    club: 'Test FC',
    leagueId: 'epl',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: ['CDM'],
    ovr: 82,
    att: 80,
    mid: 82,
    def: 76,
    stamina: 85,
    playstyles: ['box_to_box'],
    scoutNote: '테스트',
    isLegend: false,
    ...overrides,
  };
}

function makeStats(
  p: Player,
  s: { apps: number; goals: number; assists: number; rating: number; cs?: number },
): PlayerSeasonStats {
  return {
    playerId: p.id,
    playerName: p.name,
    teamId: USER_CLUB_ID,
    teamName: 'FC 트레블',
    teamShortName: 'TRB',
    teamPrimaryColor: '#10b981',
    teamSecondaryColor: '#ffffff',
    isUserTeam: true,
    position: p.position,
    mainPositions: p.mainPositions,
    ovr: p.ovr,
    appearances: s.apps,
    starts: s.apps,
    subAppearances: 0,
    minutesPlayed: s.apps * 90,
    goals: s.goals,
    assists: s.assists,
    xgSum: s.goals,
    cleanSheets: s.cs ?? 0,
    momCount: 1,
    ratingSum: s.rating * s.apps,
    avgRating: s.rating,
    positionCounts: {},
    isLegend: false,
  };
}

const rival: Club = {
  id: 'rival-fc',
  name: '라이벌 FC',
  shortName: 'RIV',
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

function mkMatch(round: number, ug: number, og: number, scorer: Player): MatchResult {
  return {
    fixtureId: `fx-${round}`,
    round,
    competition: 'league',
    homeTeamId: USER_CLUB_ID,
    awayTeamId: rival.id,
    homeGoals: ug,
    awayGoals: og,
    halftimeHomeGoals: Math.min(ug, 1),
    halftimeAwayGoals: Math.min(og, 1),
    homeXg: ug + 0.2,
    awayXg: og + 0.2,
    homePossession: 55,
    homeShots: 14,
    awayShots: 8,
    homeShotsOnTarget: 6,
    awayShotsOnTarget: 3,
    homeTactic: 'balanced',
    awayTactic: 'balanced',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    homeTacticBonus: 0,
    awayTacticBonus: 0,
    events:
      ug > 0
        ? [
            {
              minute: 30 + round,
              half: 1,
              type: 'goal',
              teamId: USER_CLUB_ID,
              scorerId: scorer.id,
              scorerName: scorer.name,
              description: '골',
            },
          ]
        : [],
    playerRatings: [],
    momPlayerId: scorer.id,
    momPlayerName: scorer.name,
    momRating: 7.8,
  };
}

// Season-1 awakener (franchise star in season 2) and season-2 awakener
const veteranStar = makePlayer({
  id: 'star-s1',
  name: '김기둥',
  position: 'FW',
  mainPositions: ['ST'],
  ovr: 88,
  awakening: {
    originalOvr: 80,
    ovrGain: 8,
    round: 12,
    competition: 'league',
    awakenedSeasonNumber: 1,
    statDeltas: [],
  },
});
const freshAwakener = makePlayer({
  id: 'gem-s2',
  name: '박원석',
  ovr: 84,
  awakening: {
    originalOvr: 78,
    ovrGain: 6,
    round: 9,
    competition: 'league',
    awakenedSeasonNumber: 2,
    statDeltas: [],
  },
});
const plainMid = makePlayer({ id: 'mid-1', name: '이중원' });
const keeper = makePlayer({ id: 'gk-1', name: '최수문', position: 'GK', mainPositions: ['GK'] });

const history: MatchResult[] = [
  mkMatch(1, 2, 0, veteranStar),
  mkMatch(2, 1, 0, veteranStar),
  mkMatch(3, 3, 1, veteranStar),
  mkMatch(4, 2, 1, veteranStar),
  mkMatch(5, 1, 1, veteranStar),
  mkMatch(6, 0, 1, veteranStar),
  mkMatch(7, 0, 2, veteranStar),
  mkMatch(8, 2, 0, veteranStar),
  mkMatch(9, 5, 0, veteranStar),
  mkMatch(10, 2, 1, veteranStar),
  mkMatch(11, 1, 0, veteranStar),
  mkMatch(12, 3, 2, veteranStar),
];

const standings: StandingRow[] = [
  {
    teamId: USER_CLUB_ID,
    teamName: 'FC 트레블',
    shortName: 'TRB',
    primaryColor: '#10b981',
    secondaryColor: '#ffffff',
    isUser: true,
    played: 12,
    won: 9,
    drawn: 1,
    lost: 2,
    goalsFor: 22,
    goalsAgainst: 9,
    goalDifference: 13,
    points: 28,
    form: ['W', 'W', 'W', 'W', 'W'],
  },
  {
    teamId: rival.id,
    teamName: rival.name,
    shortName: rival.shortName,
    primaryColor: rival.primaryColor,
    secondaryColor: rival.secondaryColor,
    isUser: false,
    played: 12,
    won: 7,
    drawn: 2,
    lost: 3,
    goalsFor: 18,
    goalsAgainst: 12,
    goalDifference: 6,
    points: 23,
    form: ['W', 'D', 'W', 'L', 'W'],
  },
];

function buildInput(overrides: Partial<SoloSeasonStoryInput> = {}): SoloSeasonStoryInput {
  return {
    userClubName: 'FC 트레블',
    managerName: '정감독',
    managerTraitId: 'midfield_maestro',
    managerRating: 84,
    formation: '4-3-3',
    tactic: 'balanced',
    leagueName: '프리미어리그',
    clubs: [rival],
    standings,
    fixtures: [],
    totalRounds: 12,
    userMatchHistory: history,
    userCupMatchHistory: [],
    userUclMatchHistory: [],
    cup: null,
    ucl: null,
    starters: [veteranStar, freshAwakener, plainMid, keeper],
    bench: [],
    combinedStatsMap: {
      [veteranStar.id]: makeStats(veteranStar, { apps: 12, goals: 11, assists: 4, rating: 7.6 }),
      [freshAwakener.id]: makeStats(freshAwakener, { apps: 12, goals: 3, assists: 6, rating: 7.1 }),
      [plainMid.id]: makeStats(plainMid, { apps: 12, goals: 1, assists: 3, rating: 6.9 }),
      [keeper.id]: makeStats(keeper, { apps: 12, goals: 0, assists: 0, rating: 7.0, cs: 5 }),
    },
    baseAvgOvr: 84,
    effectiveOvr: 86,
    chemistry: 86,
    ...overrides,
  };
}

function storyText(story: TeamSeasonStory): string {
  return [story.intro, ...story.highlights.map((h) => `${h.title} ${h.detail}`)].join(' ');
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .replace(/[.,!?()·—\-:'"]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
}

describe('v11.3 team story: awakening correctness + dynasty season variety', () => {
  it('(a) compact intro: awakenedCount 0 + franchiseAwakenedNames → no awakening theme, franchise phrasing', () => {
    const intro = generateCompactTeamIntro({
      clubName: 'FC 트레블',
      managerTraitId: 'midfield_maestro',
      formation: '4-3-3',
      tactic: 'balanced',
      baseAvgOvr: 84,
      effectiveOvr: 86,
      chemistry: 86,
      awakenedCount: 0,
      // Stale names must be ignored when the caller says 0 awakenings this season
      awakenedNames: ['김기둥'],
      franchiseAwakenedNames: ['김기둥'],
      leagueName: '프리미어리그',
      finalRank: 1,
      leaguePoints: 85,
      leaguePlayed: 38,
      seasonNumber: 2,
      isTitleDefense: true,
    });
    expect(intro).toContain('김기둥');
    expect(intro).not.toMatch(/각성 군단|명의 각성|각성이 반란|각성까지|각성하며|포텐 각성/);
    expect(intro).toMatch(/기둥|프랜차이즈|얼굴|껍질을 깬/);
    expect(intro).not.toContain('undefined');
  });

  it('(a) solo story season 2: season-1 awakener is a franchise star, never a new awakening', () => {
    const story = generateSoloSeasonTeamStory(buildInput({ seasonNumber: 2 }));
    const awakeningBeats = story.highlights.filter((h) => h.kind === 'awakening');
    expect(awakeningBeats.length).toBe(1);
    expect(awakeningBeats[0].title).toContain('박원석');
    expect(story.highlights.some((h) => h.kind === 'awakening' && h.title.includes('김기둥'))).toBe(false);
    expect(story.highlights.some((h) => /각성/.test(h.detail) && h.detail.includes('김기둥') && h.kind === 'awakening')).toBe(false);

    const franchiseBeat = story.highlights.find((h) => h.tag === '프랜차이즈 스타');
    expect(franchiseBeat).toBeDefined();
    expect(franchiseBeat!.title).toContain('김기둥');
    expect(franchiseBeat!.title).toContain('이미 팀의 기둥');

    // Season with zero this-season awakenings: no awakening chapter at all
    const noFresh = generateSoloSeasonTeamStory(
      buildInput({
        seasonNumber: 2,
        starters: [veteranStar, plainMid, keeper],
      }),
    );
    expect(noFresh.highlights.some((h) => h.kind === 'awakening')).toBe(false);
    expect(noFresh.highlights.some((h) => /인 각성/.test(h.metric ?? ''))).toBe(false);
    expect(noFresh.intro).not.toMatch(/각성 군단|명의 각성|각성까지/);
    expect(storyText(noFresh)).toContain('김기둥');
  });

  it('(b) awakenedCount ≥ 1 → awakening chapter with the given names', () => {
    const intro = generateCompactTeamIntro({
      clubName: 'FC 원석',
      managerTraitId: 'midfield_maestro',
      formation: '4-2-3-1',
      tactic: 'balanced',
      baseAvgOvr: 80.5,
      effectiveOvr: 84,
      chemistry: 80,
      awakenedCount: 3,
      awakenedNames: ['박원석', '한유망', '오기적'],
      leagueName: '프리미어리그',
      finalRank: 2,
      leaguePoints: 80,
      leaguePlayed: 38,
      seasonNumber: 3,
    });
    expect(intro).toContain('각성');
    expect(intro).toContain('박원석');

    const s1Story = generateSoloSeasonTeamStory(
      buildInput({
        seasonNumber: 1,
        starters: [
          makePlayer({
            ...veteranStar,
            awakening: { ...veteranStar.awakening!, awakenedSeasonNumber: 1 },
          }),
          plainMid,
          keeper,
        ],
      }),
    );
    const awk = s1Story.highlights.filter((h) => h.kind === 'awakening');
    expect(awk.length).toBe(1);
    expect(awk[0].title).toContain('김기둥');
    expect(s1Story.highlights.some((h) => h.tag === '프랜차이즈 스타')).toBe(false);
  });

  it('(c) same club, seasons 1/2/3 with identical stats read like three different columns', () => {
    const stories = ([1, 2, 3] as const).map((n) =>
      generateSoloSeasonTeamStory(
        buildInput({
          seasonNumber: n,
          // keep the awakening split neutral: nobody awakened this season in any of the 3 runs
          starters: [
            makePlayer({ ...veteranStar, awakening: undefined }),
            plainMid,
            keeper,
          ],
        }),
      ),
    );
    const openings = stories.map((s) => s.highlights[0].detail);
    expect(new Set(openings).size).toBe(3);
    const introFirstSentences = stories.map((s) => s.intro.split('. ')[0]);
    expect(new Set(introFirstSentences).size).toBe(3);
    const epilogues = stories.map((s) => s.highlights[s.highlights.length - 1].detail);
    expect(new Set(epilogues).size).toBe(3);

    const sets = stories.map((s) => tokenSet(storyText(s)));
    expect(jaccard(sets[0], sets[1])).toBeLessThan(0.6);
    expect(jaccard(sets[1], sets[2])).toBeLessThan(0.6);
    expect(jaccard(sets[0], sets[2])).toBeLessThan(0.6);

    for (const s of stories) {
      const text = storyText(s);
      expect(text).not.toContain('undefined');
      expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
  });

  it('(d) deterministic for identical input', () => {
    const a = generateSoloSeasonTeamStory(buildInput({ seasonNumber: 2, isTitleDefense: true }));
    const b = generateSoloSeasonTeamStory(buildInput({ seasonNumber: 2, isTitleDefense: true }));
    expect(a).toEqual(b);
    const introA = generateCompactTeamIntro({
      clubName: 'FC 트레블',
      managerTraitId: 'tiki_taka',
      formation: '4-3-3',
      tactic: 'possession',
      baseAvgOvr: 84,
      chemistry: 90,
      seasonNumber: 3,
      franchiseAwakenedNames: ['김기둥'],
    });
    const introB = generateCompactTeamIntro({
      clubName: 'FC 트레블',
      managerTraitId: 'tiki_taka',
      formation: '4-3-3',
      tactic: 'possession',
      baseAvgOvr: 84,
      chemistry: 90,
      seasonNumber: 3,
      franchiseAwakenedNames: ['김기둥'],
    });
    expect(introA).toBe(introB);
  });
});
