import { describe, expect, it } from 'vitest';
import {
  CUP_ARTICLE_TEMPLATES,
  CUP_COMMENT_POOLS,
  STORY_COMMENT_VOICES,
  TITLE_ARTICLE_TEMPLATES,
  TITLE_COMMENT_POOLS,
} from '../data/cupTitleRaceTemplates';
import {
  buildTitleRaceStories,
  computeTitleMagicNumber,
  createUsedTemplateTracker,
  detectCupGiantKilling,
  generateCupStageNewsFeed,
  getMagicNumberStartRound,
  mergeUsedNewsTemplateIds,
  pickFreshTemplate,
} from '../engine/cupTitleRaceNews';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createInitialNewsFeedState, generateRoundNewsFeed } from '../engine/newsEngine';
import type { CupMatchNode, CupStageId, DomesticCupState } from '../types/cup';
import type { SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type {
  Club,
  Fixture,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
} from '../types/league';
import type { Player } from '../types/player';

const META_TERMS = /(^|[^A-Za-z])AI([^A-Za-z]|$)|봇|컴퓨터/;
const USER_NAME = '테스트 FC';

function makePlayer(overrides: Partial<Player> = {}): Player {
  const ovr = overrides.ovr ?? 82;
  return {
    id: overrides.id ?? 'p-test-1',
    name: overrides.name ?? '테스트 선수',
    position: overrides.position ?? 'MF',
    mainPositions: overrides.mainPositions ?? ['CM'],
    secondaryPositions: overrides.secondaryPositions ?? ['CDM'],
    ovr,
    att: overrides.att ?? ovr,
    mid: overrides.mid ?? ovr,
    def: overrides.def ?? ovr,
    stamina: overrides.stamina ?? 84,
    nationality: overrides.nationality ?? '대한민국',
    nationalityCode: overrides.nationalityCode ?? 'KR',
    club: overrides.club ?? USER_NAME,
    leagueId: overrides.leagueId ?? 'epl',
    playstyles: overrides.playstyles ?? [],
    scoutNote: overrides.scoutNote ?? '',
    isLegend: overrides.isLegend ?? false,
    age: overrides.age ?? 26,
    ...overrides,
  };
}

const CLUB_NAMES = [
  USER_NAME,
  '리버풀',
  '아스널',
  '맨체스터 시티',
  '첼시',
  '토트넘',
  '뉴캐슬',
  '애스턴 빌라',
  '브라이턴',
  '웨스트햄',
  '풀럼',
  '브렌트퍼드',
  '크리스털 팰리스',
  '에버턴',
  '본머스',
  '울버햄튼',
  '노팅엄',
  '번리',
  '리즈',
  '선덜랜드',
];

function clubId(idx: number): string {
  return idx === 0 ? USER_CLUB_ID : `c${idx}`;
}

const CLUBS: Club[] = CLUB_NAMES.map((name, idx) => ({
  id: clubId(idx),
  name,
  shortName: name.slice(0, 3),
  primaryColor: '#334455',
  secondaryColor: '#ffffff',
  formation: '4-3-3',
  defaultTactic: 'possession',
  att: 80,
  mid: 80,
  def: 80,
  topScorers: ['a', 'b', 'c'],
  ...(idx === 0 ? { isUser: true } : {}),
}));

function row(idx: number, points: number, played: number, form: ('W' | 'D' | 'L')[] = ['W', 'D', 'W', 'L', 'W']): StandingRow {
  return {
    teamId: clubId(idx),
    teamName: CLUB_NAMES[idx],
    shortName: CLUB_NAMES[idx].slice(0, 3),
    primaryColor: '#334455',
    secondaryColor: '#ffffff',
    isUser: idx === 0,
    played,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 30,
    goalsAgainst: 20,
    goalDifference: 10,
    points,
    form,
  };
}

/** Standings where `order[i]` is the club index sitting at rank i+1 with `points[i]`. */
function makeStandings(order: number[], points: number[], played: number): StandingRow[] {
  return order.map((clubIdx, i) => row(clubIdx, points[i], played));
}

function defaultOrder(userRank: number): number[] {
  const others = Array.from({ length: 19 }, (_, i) => i + 1);
  others.splice(userRank - 1, 0, 0);
  return others;
}

function descendingPoints(top: number): number[] {
  return Array.from({ length: 20 }, (_, i) => Math.max(0, top - i * 2));
}

function makeResult(params: {
  id: string;
  round: number;
  home: string;
  away: string;
  hg: number;
  ag: number;
  competition?: 'league' | 'cup';
  pens?: { home: number; away: number };
  momId?: string;
  momName?: string;
  userStarterIds?: string[];
}): MatchResult {
  const winner = params.pens
    ? params.pens.home > params.pens.away
      ? params.home
      : params.away
    : params.hg >= params.ag
      ? params.home
      : params.away;
  return {
    fixtureId: params.id,
    round: params.round,
    competition: params.competition ?? 'league',
    homeTeamId: params.home,
    awayTeamId: params.away,
    homeGoals: params.hg,
    awayGoals: params.ag,
    homeXg: 1,
    awayXg: 1,
    homePossession: 50,
    homeShots: 10,
    awayShots: 10,
    homeShotsOnTarget: 4,
    awayShotsOnTarget: 4,
    homeTactic: 'possession',
    awayTactic: 'possession',
    homeFormation: '4-3-3',
    awayFormation: '4-3-3',
    homeTacticBonus: 0,
    awayTacticBonus: 0,
    ...(params.pens
      ? {
          extraTime: {
            homeEtGoals: 0,
            awayEtGoals: 0,
            etEvents: [],
            penalties: {
              homePenGoals: params.pens.home,
              awayPenGoals: params.pens.away,
              kicks: [],
              winnerTeamId: winner,
            },
            winnerTeamId: winner,
          },
        }
      : {}),
    events: [],
    playerRatings: (params.userStarterIds ?? []).map((pid) => ({
      playerId: pid,
      playerName: pid === params.momId ? params.momName ?? pid : `선수-${pid}`,
      teamId: USER_CLUB_ID,
      position: 'MF',
      subPosition: 'CM',
      rating: pid === params.momId ? 8.6 : 6.8,
      goals: 0,
      assists: 0,
      xg: 0,
      minutesPlayed: 90,
    })),
    momPlayerId: params.momId ?? '',
    momPlayerName: params.momName ?? '',
    momRating: 8.6,
  };
}

function makeCup(stage: CupStageId, nodes: CupMatchNode[]): DomesticCupState {
  const rounds: DomesticCupState['rounds'] = { r16: [], qf: [], sf: [], final: [] };
  rounds[stage] = nodes;
  return {
    meta: { leagueId: 'epl', id: 'fa-cup', name: 'FA Cup', koreanName: 'FA 컵', accentColor: '#ef4444' },
    triggerRounds: [8, 16, 24, 32],
    participantIds: CLUBS.slice(0, 16).map((c) => c.id),
    currentStage: stage,
    pendingStage: null,
    rounds,
    userEliminatedAt: null,
    championTeamId: null,
    completed: false,
  };
}

const SQUAD: Player[] = Array.from({ length: 14 }, (_, i) =>
  makePlayer({ id: `u${i}`, name: `우리선수${i}`, ovr: 80 + (i % 8) }),
);

function squadStats(starts: number): Record<string, PlayerSeasonStats> {
  const out: Record<string, PlayerSeasonStats> = {};
  SQUAD.forEach((p, i) => {
    out[p.id] = {
      playerId: p.id,
      playerName: p.name,
      teamId: USER_CLUB_ID,
      teamName: USER_NAME,
      isUserTeam: true,
      position: p.position,
      ovr: p.ovr,
      appearances: starts,
      starts: i < 11 ? starts : 1,
      goals: i === 0 ? 9 : 0,
      assists: i === 1 ? 5 : 0,
      cleanSheets: 0,
      avgRating: 7.1,
    } as PlayerSeasonStats;
  });
  return out;
}

function allTexts(items: SeasonNewsItem[], feed?: SeasonNewsFeedState): string[] {
  const out: string[] = [];
  for (const it of items) {
    out.push(it.headline, it.body, it.spoilerTag ?? '', ...(it.comments ?? []).map((c) => c.text));
  }
  for (const p of feed?.communityPosts ?? []) {
    out.push(p.title, p.body, ...p.comments.map((c) => c.text));
  }
  return out;
}

describe('v11.3.0 Domestic Cup & Title Race news', () => {
  it('1) detects a giant killing and reports the user club as the giant-killer', () => {
    // User sits 15th, beats 2nd-placed 리버풀 in the FA Cup round of 16.
    const standings = makeStandings(defaultOrder(15), descendingPoints(40), 8);
    const res = makeResult({
      id: 'fa-cup-r16-0',
      round: 1,
      home: USER_CLUB_ID,
      away: 'c1',
      hg: 2,
      ag: 1,
      competition: 'cup',
      momId: 'u0',
      momName: '우리선수0',
      userStarterIds: SQUAD.slice(0, 11).map((p) => p.id),
    });
    const node: CupMatchNode = {
      id: 'fa-cup-r16-0',
      stage: 'r16',
      matchIndex: 0,
      homeTeamId: USER_CLUB_ID,
      awayTeamId: 'c1',
      played: true,
      result: res,
      winnerId: USER_CLUB_ID,
    };
    const upset = detectCupGiantKilling(node, standings);
    expect(upset).not.toBeNull();
    expect(upset!.winnerRank).toBe(15);
    expect(upset!.loserRank).toBe(1);

    const cup = makeCup('r16', [node]);
    const feed = generateCupStageNewsFeed({
      prevFeed: createInitialNewsFeedState(),
      seasonNumber: 1,
      round: 8,
      totalRounds: 38,
      cup,
      userClubName: USER_NAME,
      clubs: CLUBS,
      aiRosters: { c1: [makePlayer({ id: 'lv9', name: '리버풀에이스', ovr: 90, club: '리버풀' })] },
      standings,
      squad: SQUAD,
      allPlayerStats: squadStats(8),
    });
    const story = feed.items.find((it) => it.templateId?.startsWith('cup-a-gkw'));
    expect(story).toBeDefined();
    expect(story!.headline + story!.body).toContain('리버풀');
    expect(story!.headline + story!.body).toMatch(/FA 컵/);
    expect(story!.comments!.length).toBeGreaterThanOrEqual(4);
    expect(story!.comments!.length).toBeLessThanOrEqual(5);
    expect(feed.communityPosts?.some((p) => p.templateId?.startsWith('cup-p-up'))).toBe(true);
    for (const t of allTexts(feed.items, feed)) expect(t).not.toMatch(META_TERMS);

    // Idempotent: the same resolved stage is never covered twice.
    const again = generateCupStageNewsFeed({
      prevFeed: feed,
      seasonNumber: 1,
      round: 8,
      totalRounds: 38,
      cup,
      userClubName: USER_NAME,
      clubs: CLUBS,
      aiRosters: {},
      standings,
      squad: SQUAD,
      allPlayerStats: squadStats(8),
    });
    expect(again).toBe(feed);
  });

  it('2) builds a six-pointer preview with points gap, rival star and recent form', () => {
    // User 2nd (58 pts), 아스널(c2) 1st (60 pts); next round user hosts 아스널.
    const order = [2, 0, 1, ...Array.from({ length: 17 }, (_, i) => i + 3)];
    const points = [60, 58, ...Array.from({ length: 18 }, (_, i) => 50 - i * 2)];
    const standings = makeStandings(order, points, 25);
    const fixtures: Fixture[] = [
      { id: 'f26-1', round: 26, homeTeamId: USER_CLUB_ID, awayTeamId: 'c2', played: false },
    ];
    const arsenalStar = makePlayer({ id: 'ars9', name: '아스널골잡이', ovr: 88, club: '아스널' });
    const stats = squadStats(25);
    stats[arsenalStar.id] = { playerId: arsenalStar.id, goals: 17, starts: 25, appearances: 25, assists: 2, avgRating: 7.6 } as PlayerSeasonStats;

    const tracker = createUsedTemplateTracker();
    const res = buildTitleRaceStories({
      genKey: 'v3-s1-league-r25',
      round: 25,
      totalRounds: 38,
      userClubName: USER_NAME,
      userClubPrimaryColor: '#10b981',
      clubs: CLUBS,
      aiRosters: { c2: [arsenalStar, makePlayer({ id: 'ars1', name: '아스널수비', ovr: 84 })] },
      standings,
      fixtures,
      lastUserMatch: null,
      allPlayerStats: stats,
      squad: SQUAD,
      existingItems: [],
      tracker,
    });
    const preview = res.items.find((it) => it.templateId?.startsWith('trc-a-prv'));
    expect(preview).toBeDefined();
    const text = `${preview!.headline} ${preview!.body} ${preview!.spoilerTag}`;
    expect(text).toContain('아스널');
    expect(text).toContain('2점');
    expect(text).toContain('아스널골잡이');
    expect(preview!.comments!.length).toBeGreaterThanOrEqual(4);
    for (const t of allTexts(res.items)) expect(t).not.toMatch(META_TERMS);

    // Hooked into the real round feed
    const roundFeed = generateRoundNewsFeed({
      seasonNumber: 1,
      round: 25,
      totalRounds: 38,
      competition: 'league',
      leagueId: 'epl',
      userClubName: USER_NAME,
      formation: '4-3-3',
      activeTactic: 'possession',
      starters: SQUAD.slice(0, 11),
      bench: SQUAD.slice(11),
      clubs: CLUBS,
      aiRosters: { c2: [arsenalStar] },
      standings,
      transferWindows: [8, 19, 30],
      completedWindows: [8, 19],
      lastUserMatch: null,
      allPlayerStats: stats,
      fixtures,
    });
    expect(roundFeed.items.some((it) => it.templateId?.startsWith('trc-a-prv'))).toBe(true);
    expect(roundFeed.usedTemplateIds?.some((id) => id.startsWith('trc-a-prv'))).toBe(true);
  });

  it('3) tells a late-season magic-number story with the real countdown', () => {
    expect(getMagicNumberStartRound(38)).toBe(30);
    expect(getMagicNumberStartRound(34)).toBe(27);
    // Round 32/38: user 80 pts (won this round), 2nd 리버풀 72 pts (drew this round).
    const standings = makeStandings(defaultOrder(1), [80, 72, ...Array.from({ length: 18 }, (_, i) => 60 - i * 2)], 32);
    const fixtures: Fixture[] = [
      {
        id: 'f32-u',
        round: 32,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'c10',
        played: true,
        result: makeResult({ id: 'f32-u', round: 32, home: USER_CLUB_ID, away: 'c10', hg: 2, ag: 0 }),
      },
      {
        id: 'f32-l',
        round: 32,
        homeTeamId: 'c1',
        awayTeamId: 'c11',
        played: true,
        result: makeResult({ id: 'f32-l', round: 32, home: 'c1', away: 'c11', hg: 1, ag: 1 }),
      },
    ];
    const magic = computeTitleMagicNumber({ leaderPoints: 80, secondPoints: 72, secondPlayed: 32, totalRounds: 38 });
    expect(magic).toBe(11);
    const res = buildTitleRaceStories({
      genKey: 'v3-s1-league-r32',
      round: 32,
      totalRounds: 38,
      userClubName: USER_NAME,
      userClubPrimaryColor: '#10b981',
      clubs: CLUBS,
      aiRosters: {},
      standings,
      fixtures,
      lastUserMatch: null,
      allPlayerStats: squadStats(32),
      squad: SQUAD,
      existingItems: [],
      tracker: createUsedTemplateTracker(),
    });
    expect(res.kinds).toContain('magic_number');
    const story = res.items.find((it) => it.templateId?.startsWith('trc-a-mgc'))!;
    expect(`${story.headline} ${story.body} ${story.spoilerTag}`).toContain('매직넘버 11');
    expect(story.body).toContain('리버풀');
  });

  it('4) reports a penalty-shootout cup thriller with the shootout score', () => {
    // Evenly matched (user 5th vs 6th) → not a giant killing, decided on penalties 5-4.
    const standings = makeStandings(defaultOrder(5), descendingPoints(40), 16);
    const res = makeResult({
      id: 'fa-cup-qf-0',
      round: 2,
      home: 'c5',
      away: USER_CLUB_ID,
      hg: 1,
      ag: 1,
      competition: 'cup',
      pens: { home: 4, away: 5 },
      momId: 'u3',
      momName: '우리선수3',
      userStarterIds: SQUAD.slice(0, 11).map((p) => p.id),
    });
    const node: CupMatchNode = {
      id: 'fa-cup-qf-0',
      stage: 'qf',
      matchIndex: 0,
      homeTeamId: 'c5',
      awayTeamId: USER_CLUB_ID,
      played: true,
      result: res,
      winnerId: USER_CLUB_ID,
    };
    const feed = generateCupStageNewsFeed({
      prevFeed: createInitialNewsFeedState(),
      seasonNumber: 2,
      round: 16,
      totalRounds: 38,
      cup: makeCup('qf', [node]),
      userClubName: USER_NAME,
      clubs: CLUBS,
      aiRosters: {},
      standings,
      squad: SQUAD,
      allPlayerStats: squadStats(16),
    });
    const story = feed.items.find((it) => it.templateId?.startsWith('cup-a-pkw'));
    expect(story).toBeDefined();
    const text = `${story!.headline} ${story!.body}`;
    expect(text).toContain('5-4');
    expect(text).toMatch(/승부차기|11m/);
    expect(story!.competition).toBe('cup');
  });

  it('5) never repeats a template id with a shared used-id set until the pool is exhausted', () => {
    const pool = TITLE_ARTICLE_TEMPLATES.six_preview;
    const tracker = createUsedTemplateTracker();
    const picked = Array.from({ length: pool.length }, (_, i) => pickFreshTemplate(pool, tracker, `seed-${i}`).id);
    expect(new Set(picked).size).toBe(pool.length);
    // Exhausted → least-recently-used comes back first
    expect(pickFreshTemplate(pool, tracker, 'seed-x').id).toBe(picked[0]);

    // Full builder: repeated identical situations over many rounds with one dynasty-wide list
    const order = [2, 0, 1, ...Array.from({ length: 17 }, (_, i) => i + 3)];
    const points = [60, 58, ...Array.from({ length: 18 }, (_, i) => 50 - i * 2)];
    const standings = makeStandings(order, points, 20);
    let dynastyUsed: string[] = [];
    const seenArticles: string[] = [];
    const seenComments: string[] = [];
    const reps = Math.min(
      pool.length,
      ...STORY_COMMENT_VOICES.map((v) => TITLE_COMMENT_POOLS.preview[v].length),
    );
    for (let i = 0; i < reps; i += 1) {
      const tr = createUsedTemplateTracker(dynastyUsed);
      const res = buildTitleRaceStories({
        genKey: `v3-s${1 + Math.floor(i / 3)}-league-r${20 + i}`,
        round: 20,
        totalRounds: 38,
        userClubName: USER_NAME,
        userClubPrimaryColor: '#10b981',
        clubs: CLUBS,
        aiRosters: {},
        standings,
        fixtures: [{ id: `nx-${i}`, round: 21, homeTeamId: 'c2', awayTeamId: USER_CLUB_ID, played: false }],
        lastUserMatch: null,
        allPlayerStats: squadStats(20),
        squad: SQUAD,
        existingItems: [],
        tracker: tr,
      });
      const item = res.items.find((it) => it.templateId?.startsWith('trc-a-prv'))!;
      seenArticles.push(item.templateId!);
      seenComments.push(...tr.added.filter((id) => id.startsWith('trc-c-')));
      // Simulate many ordinary community template ids filling the rolling window in between
      const filler = Array.from({ length: 120 }, (_, k) => `bw-${i}-${k}`);
      dynastyUsed = mergeUsedNewsTemplateIds(dynastyUsed, tr.added, filler);
    }
    expect(new Set(seenArticles).size).toBe(seenArticles.length);
    expect(new Set(seenComments).size).toBe(seenComments.length);
    // Long-lived ids survive even though > 90 ordinary ids were added after them
    expect(dynastyUsed.filter((id) => id.startsWith('trc-a-prv')).length).toBe(reps);
  });

  it('6) every situation has ≥4 article variants and roomy comment pools without meta words', () => {
    for (const [kind, pool] of Object.entries(CUP_ARTICLE_TEMPLATES)) {
      expect(pool.length, kind).toBeGreaterThanOrEqual(4);
    }
    for (const [kind, pool] of Object.entries(TITLE_ARTICLE_TEMPLATES)) {
      expect(pool.length, kind).toBeGreaterThanOrEqual(4);
    }
    const allIds = new Set<string>();
    for (const pools of [...Object.values(CUP_COMMENT_POOLS), ...Object.values(TITLE_COMMENT_POOLS)]) {
      for (const voice of STORY_COMMENT_VOICES) {
        expect(pools[voice].length).toBeGreaterThanOrEqual(6);
        for (const t of pools[voice]) {
          expect(allIds.has(t.id)).toBe(false);
          allIds.add(t.id);
        }
      }
    }
    // Render every article / comment with a sample context: no meta words anywhere
    const cupCtx = {
      club: USER_NAME, cup: '코파 델 레이', stage: '4강', nextStep: '결승 진출', opp: '지로나', oppRank: 3,
      userRank: 1, rankGap: 2, score: '1 - 1', pens: '5-4', decider: '', hero: '우리선수0', heroRating: '8.1',
      ourStar: '우리선수0', oppStar: '상대에이스', ambition: '트로피 하나가 시즌의 색깔을 바꿀 수 있는 무대입니다.',
      trophyTag: '시즌 첫 트로피 사냥', rotated: 3, rotatedNames: '우리선수1·우리선수2', winner: '지로나',
      loser: '바르셀로나', winnerRank: 15, loserRank: 1,
    };
    const trCtx = {
      club: USER_NAME, rival: '리버풀', rank: 1, rivalRank: 2, points: 70, rivalPoints: 68, gap: 2, gapTag: '2점 차',
      gapLine: '테스트 FC가 승점 2점 앞서 있습니다.', rivalStar: '상대에이스', rivalStarStat: '리그 15골',
      ourStar: '우리선수0', ourStarStat: '리그 12골', form: '승승무승패', rivalForm: '승무승승승', score: '2 - 1',
      hero: '우리선수0', heroRating: '8.0', round: 31, matchRound: 32, remaining: 7, magic: 9, chaser: '리버풀',
      lead: 2, leadTag: '단 2점 차', prevLeader: '리버풀', clinchTag: '7경기 남기고',
    };
    const rendered: string[] = [];
    for (const pool of Object.values(CUP_ARTICLE_TEMPLATES)) for (const t of pool) rendered.push(t.headline(cupCtx), t.body(cupCtx));
    for (const pool of Object.values(TITLE_ARTICLE_TEMPLATES)) for (const t of pool) rendered.push(t.headline(trCtx), t.body(trCtx));
    for (const pools of Object.values(CUP_COMMENT_POOLS)) for (const v of STORY_COMMENT_VOICES) for (const t of pools[v]) rendered.push(t.text(cupCtx));
    for (const pools of Object.values(TITLE_COMMENT_POOLS)) for (const v of STORY_COMMENT_VOICES) for (const t of pools[v]) rendered.push(t.text(trCtx));
    for (const text of rendered) expect(text).not.toMatch(META_TERMS);
  });
});

describe('v11.3.0 REFRESH_ROUND_NEWS hook (real reducer)', () => {
  it('7) appends cup-stage coverage once and stays idempotent across refreshes', async () => {
    const { createInitialState, gameReducer } = await import('../store/GameContext');
    const activePlayers = (await import('../data/activePlayers.json')).default as Player[];
    const epl = activePlayers.filter((p) => p.leagueId === 'epl');
    const starters = [
      epl.find((p) => p.position === 'GK')!,
      ...epl.filter((p) => p.position === 'DF').slice(0, 4),
      ...epl.filter((p) => p.position === 'MF').slice(0, 3),
      ...epl.filter((p) => p.position === 'FW').slice(0, 3),
    ];
    const used = new Set(starters.map((p) => p.id));
    const bench = epl.filter((p) => !used.has(p.id)).slice(0, 5);
    let state = gameReducer(
      { ...createInitialState(), starters, bench, phase: 'league_select' },
      { type: 'SELECT_LEAGUE', payload: { leagueId: 'laliga' } },
    );
    const season = state.season!;
    expect(season.cup).not.toBeNull();
    const cup = season.cup!;
    const r16 = cup.rounds.r16.map((node) => {
      const involvesUser = node.homeTeamId === USER_CLUB_ID || node.awayTeamId === USER_CLUB_ID;
      const res = makeResult({
        id: node.id,
        round: 1,
        home: node.homeTeamId,
        away: node.awayTeamId,
        hg: 2,
        ag: 1,
        competition: 'cup',
        momId: starters[9].id,
        momName: starters[9].name,
        userStarterIds: involvesUser ? starters.map((p) => p.id) : [],
      });
      return { ...node, played: true, result: res, winnerId: node.homeTeamId };
    });
    const userNode = r16.find((n) => n.homeTeamId === USER_CLUB_ID || n.awayTeamId === USER_CLUB_ID)!;
    state = {
      ...state,
      phase: 'season',
      season: {
        ...season,
        currentRound: 8,
        cup: { ...cup, rounds: { ...cup.rounds, r16 } },
        lastUserMatch: userNode.result!,
      },
    };
    const s1 = gameReducer(state, { type: 'REFRESH_ROUND_NEWS' });
    const feed = s1.season!.newsFeed!;
    const markers = (feed.usedTemplateIds ?? []).filter((id) => id.startsWith(`cov:s1:${cup.meta.id}:res-r16`));
    expect(markers.length).toBe(1);
    expect(feed.items.filter((it) => it.competition === 'cup').length).toBeLessThanOrEqual(2);
    for (const t of allTexts(feed.items, feed)) expect(t).not.toMatch(META_TERMS);
    // The cup match must never be narrated as this league round's match report
    expect(feed.items.some((it) => it.competition === 'league' && it.headline.includes(cup.meta.koreanName) && it.id.includes('our-'))).toBe(false);
    // Idempotent: refreshing again changes nothing (no render loop)
    const s2 = gameReducer(s1, { type: 'REFRESH_ROUND_NEWS' });
    expect(s2).toBe(s1);
  });
});
