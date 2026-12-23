import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  CUP_ARTICLE_TEMPLATES,
  CUP_COMMENT_POOLS,
  CUP_POST_TEMPLATES,
  STORY_COMMENT_VOICES,
  TITLE_ARTICLE_TEMPLATES,
  TITLE_COMMENT_POOLS,
  TITLE_POST_TEMPLATES,
} from '../data/cupTitleRaceTemplates';
import type { CupStoryContext, CupStoryKind, TitleRaceContext } from '../data/cupTitleRaceTemplates';
import { rollRealisticHijackBid } from '../engine/cashTransferEngine';
import { buildTitleRaceStories, computeCupAmbition, createUsedTemplateTracker, generateCupStageNewsFeed } from '../engine/cupTitleRaceNews';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { addCupRelationStory, createInitialNewsFeedState } from '../engine/newsEngine';
import { buildRoundFillerStories, buildUclFillerStories } from '../engine/newsRoundFillers';
import type { RoundFillerInput } from '../engine/newsRoundFillers';
import { StoryDesk } from '../engine/storyDeskEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { CupMatchNode, CupStageId, DomesticCupState } from '../types/cup';
import type { SeasonNewsFeedState, SeasonNewsItem } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { Club, Fixture, MatchEvent, MatchResult, StandingRow } from '../types/league';
import type { UclTournamentState } from '../types/ucl';
import { josa } from '../utils/josa';
import { CLICHE, wrongParticle } from './newsBankLint';
import { fuzzMatch } from './storyFuzz';

const US = '테스트 FC';
const NAMES = [
  US, '리버풀', '아스널', '맨체스터 시티', '첼시', '토트넘', '뉴캐슬', '애스턴 빌라', '브라이턴', '웨스트햄',
  '풀럼', '브렌트퍼드', '크리스털 팰리스', '에버턴', '본머스', '울버햄튼', '노팅엄', '번리', '리즈', '선덜랜드',
];
const idOf = (i: number) => (i === 0 ? USER_CLUB_ID : `c${i}`);
const roll = (from: number) => () => {
  from = (from + 0x6d2b79f5) | 0;
  let t = Math.imul(from ^ (from >>> 15), 1 | from);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** `rich`: clubs with a squad of the very best */
const clubsWith = (rich: readonly number[] = []): Club[] =>
  NAMES.map((name, i) => {
    const level = rich.includes(i) ? 86 : 78;
    return {
      id: idOf(i), name, shortName: name.slice(0, 3), primaryColor: '#334455', secondaryColor: '#ffffff', formation: '4-3-3',
      defaultTactic: 'possession', att: level, mid: level, def: level, topScorers: ['a', 'b', 'c'],
    } as Club;
  });

/** We stand at `rank`; the others follow in the order of NAMES, two points apart */
function tableAt(rank: number, played = 8, points = (place: number) => 60 - place * 2): StandingRow[] {
  const order = NAMES.map((_, i) => i).slice(1);
  order.splice(rank - 1, 0, 0);
  return order.map((i, at) => ({
    teamId: idOf(i), teamName: NAMES[i], shortName: NAMES[i], primaryColor: '#334455', secondaryColor: '#ffffff', isUser: i === 0,
    played, won: 0, drawn: 0, lost: 0, goalsFor: 30, goalsAgainst: 20, goalDifference: 20 - at, points: points(at + 1), form: ['W', 'D', 'W', 'L', 'W'],
  }));
}

const goal = (minute: number, club: number, scorerName: string, over: Partial<MatchEvent> = {}): MatchEvent =>
  ({ minute, half: minute > 45 ? 2 : 1, type: 'goal', teamId: idOf(club), scorerName, ...over }) as MatchEvent;

function resultOf(id: string, home: number, away: number, hg: number, ag: number, events: MatchEvent[] = [], competition: 'cup' | 'league' = 'cup', round = 1): MatchResult {
  const ours = home === 0 || away === 0;
  return {
    fixtureId: id, round, competition, homeTeamId: idOf(home), awayTeamId: idOf(away), homeGoals: hg, awayGoals: ag, homePossession: 50,
    homeShots: 10, awayShots: 10, homeShotsOnTarget: 4, awayShotsOnTarget: 4, homeTactic: 'balanced', awayTactic: 'balanced', homeFormation: '4-3-3', awayFormation: '4-3-3',
    events, momPlayerId: 'p1', momPlayerName: '김민재',
    playerRatings: ours ? [{ playerId: 'p1', playerName: '김민재', teamId: USER_CLUB_ID, position: 'DF', rating: 8.1, goals: 0, assists: 0, minutesPlayed: 90 }] : [],
  } as unknown as MatchResult;
}

type Tie = readonly [home: number, away: number, hg: number, ag: number, events?: MatchEvent[]];
const nodeOf = (stage: CupStageId, i: number, home: number, away: number, played?: Tie): CupMatchNode => {
  const id = `fa-cup-${stage}-${i}`;
  return {
    id, stage, matchIndex: i, homeTeamId: idOf(home), awayTeamId: idOf(away), played: Boolean(played),
    ...(played ? { result: resultOf(id, home, away, played[2], played[3], played[4]), winnerId: idOf(played[2] > played[3] ? home : away) } : {}),
  };
};
const played = (stage: CupStageId, ties: readonly Tie[]) => ties.map((t, i) => nodeOf(stage, i, t[0], t[1], t));
const drawn = (stage: CupStageId, ties: ReadonlyArray<readonly [number, number]>) => ties.map(([h, a], i) => nodeOf(stage, i, h, a));
const cupOf = (rounds: Partial<DomesticCupState['rounds']>): DomesticCupState =>
  ({
    meta: { id: 'fa-cup', koreanName: 'FA 컵' }, triggerRounds: [8, 16, 24, 32], participantIds: [], currentStage: 'r16', pendingStage: null,
    rounds: { r16: [], qf: [], sf: [], final: [], ...rounds }, userEliminatedAt: null, championTeamId: null, completed: false,
  }) as unknown as DomesticCupState;

/** Seven ties without a surprise next to ours */
const R16_ELSEWHERE: readonly Tie[] = [[1, 14, 2, 1], [2, 15, 1, 0], [3, 13, 2, 0], [4, 12, 1, 0], [5, 11, 3, 1], [6, 10, 1, 0], [7, 9, 2, 0]];
const OUR_GOALS = [goal(12, 0, '김철수'), goal(30, 8, '상대 선수'), goal(58, 0, '이영희')];
/** Our tie of the last sixteen against 브라이턴, and the bracket it leads to: 리버풀 away */
const r16Cup = (ours: Tie = [0, 8, 2, 1, OUR_GOALS], next: readonly [number, number] = [1, 0]) =>
  cupOf({ r16: played('r16', [ours, ...R16_ELSEWHERE]), qf: drawn('qf', [next, [2, 3], [4, 5], [6, 7]]) });

function cupNight(over: { cup: DomesticCupState; round?: number; rank?: number; clubs?: Club[]; prevFeed?: SeasonNewsFeedState; season?: number; used?: string[] }): SeasonNewsFeedState {
  return generateCupStageNewsFeed({
    prevFeed: over.prevFeed ?? createInitialNewsFeedState(), seasonNumber: over.season ?? 1, round: over.round ?? 8, totalRounds: 38, cup: over.cup,
    userClubName: US, clubs: over.clubs ?? clubsWith(), aiRosters: {}, standings: tableAt(over.rank ?? 9, over.round ?? 8), squad: [], allPlayerStats: {},
    dynastyUsedTemplateIds: over.used,
  });
}
const reportOf = (feed: SeasonNewsFeedState): SeasonNewsItem => feed.items.find((it) => it.id.endsWith('-plain_win'))!;
const PLAIN = CUP_ARTICLE_TEMPLATES.plain_win;
/** The same night told by each of the articles in turn */
const allTold = (over: Parameters<typeof cupNight>[0]) =>
  PLAIN.map((t) => reportOf(cupNight({ ...over, used: PLAIN.filter((x) => x !== t).map((x) => x.id) })));
const lastSentence = (body: string) => body.split(/(?<=\.) /).at(-1)!;
const BROKEN = /undefined|NaN|null|\[object| {2}|\(\)|^ | $|은\(는\)|이\(가\)/;

describe('v13.1.0 평범한 컵 승리', () => {
  it('16강과 8강에서 이긴 경기는 모두 기사로 남는다', () => {
    const feed = cupNight({ cup: r16Cup() });
    const item = reportOf(feed);
    expect(item).toMatchObject({ id: 'cup-s1-fa-cup-r16-plain_win', round: 8, competition: 'cup', priority: 80, sourceLabel: 'FA 컵 16강 · 매치 리포트', spoilerTag: 'FA 컵 8강 진출 · 2 - 1' });
    expect(item.visualMeta).toMatchObject({ leftLabel: US, rightLabel: '브라이턴', scoreText: '2 - 1', venue: 'home', badgeText: '8강 진출', isWin: true });
    expect(item.comments!.length).toBeGreaterThanOrEqual(4);
    // an ordinary win gets no shouting on the board
    expect(feed.communityPosts ?? []).toEqual([]);

    const qf = cupOf({
      r16: played('r16', [[0, 8, 2, 1], ...R16_ELSEWHERE]),
      qf: played('qf', [[9, 0, 0, 1, [goal(71, 0, '박지성')]], [2, 3, 1, 0], [4, 5, 2, 1], [6, 7, 3, 2]]),
      sf: drawn('sf', [[0, 2], [4, 6]]),
    });
    // the last sixteen was told eight rounds ago
    const later = cupNight({ cup: qf, round: 16, prevFeed: feed });
    expect(reportOf(later)).toMatchObject({ id: 'cup-s1-fa-cup-qf-plain_win', spoilerTag: 'FA 컵 4강 진출 · 1 - 0' });
  });

  it('여섯 기사 모두 경기 기록과 대진표에 있는 것만 말하고, 서로 다른 말로 끝난다', () => {
    const all = allTold({ cup: r16Cup() });
    expect(new Set(all.map((it) => it.templateId)).size).toBe(6);
    const bodyOf = (id: string) => all.find((it) => it.templateId === id)!;
    expect(bodyOf('cup-a-pln-1').body).toBe('FA 컵 16강에서 할 일을 했습니다. 골은 김철수(12분), 이영희(58분)가 넣었습니다. 8강 상대는 리버풀입니다.');
    expect(bodyOf('cup-a-pln-2').headline).toBe('58분 이영희의 골로 갈렸다, 테스트 FC FA 컵 8강 진출');
    expect(bodyOf('cup-a-pln-2').body).toBe('1-1 동점에서 이영희가 골을 넣었고, 그 뒤로는 동점이 없었습니다. 브라이턴과 만난 경기는 2 - 1로 끝났습니다. 8강은 리그 16라운드를 마친 뒤에 열립니다.');
    expect(bodyOf('cup-a-pln-3').headline).toContain('안방에서 브라이턴');
    expect(bodyOf('cup-a-pln-3').body).toMatch(/8강에서는 리버풀 원정을 떠납니다\.$/);
    expect(bodyOf('cup-a-pln-4').body).toMatch(/득점자 칸에는 김철수\(12분\), 이영희\(58분\)가 적혔습니다\. 8강에서 만날 리버풀의 리그 순위는 1위입니다\.$/);
    expect(bodyOf('cup-a-pln-5').headline).toBe('FA 컵에 남은 여덟 팀, 테스트 FC도 있다');
    expect(bodyOf('cup-a-pln-5').body).toMatch(/남은 팀 가운데 리그 순위가 가장 높은 팀은 1위 리버풀입니다\.$/);
    expect(bodyOf('cup-a-pln-6').body).toMatch(/8강 상대 리버풀은 본머스를 2 - 1로 이기고 올라왔습니다\.$/);
    expect(new Set(all.map((it) => lastSentence(it.body))).size).toBe(6);

    for (const it of all) for (const text of [it.headline, it.body, ...it.comments!.map((c) => c.text)]) {
      expect(text).not.toMatch(BROKEN);
      expect(text).not.toMatch(CLICHE);
      expect(wrongParticle(text)).toBeUndefined();
    }
  });

  it('마지막 문장은 다른 컵 기사가 하는 말과 겹치지 않는다', () => {
    const closings = allTold({ cup: r16Cup() }).map((it) => lastSentence(it.body));
    const ambition = [1, 2, 4, 9, 15].flatMap((rank) => computeCupAmbition({ table: tableAt(rank, 20), totalRounds: 38 }).steps);
    const ctx = { ...baseCtx, ambition: '앞날 문장입니다.' };
    const others = (Object.keys(CUP_ARTICLE_TEMPLATES) as CupStoryKind[])
      .filter((kind) => kind !== 'plain_win')
      .flatMap((kind) => CUP_ARTICLE_TEMPLATES[kind].map((t) => t.body(ctx)));
    for (const line of closings) {
      expect([...ambition, ...others].some((text) => text.includes(line))).toBe(false);
      expect(line).not.toMatch(/트로피|우승|더블|한 경기/);
    }
  });

  it('자책골과 먼저 넣고 지킨 골, 원정과 안방, 우리보다 낮은 팀만 남은 대진을 맞게 쓴다', () => {
    const away = allTold({
      cup: r16Cup([8, 0, 0, 2, [goal(20, 0, '손흥민'), goal(70, 0, '브라이턴 수비수 (자책골)', { isOwnGoal: true })]], [0, 1]), rank: 1,
    });
    const text = (n: number) => `${away[n - 1].headline} / ${away[n - 1].body}`;
    expect(text(1)).toContain('골은 손흥민(20분)이 넣었습니다. 70분에는 상대 자책골도 나왔습니다.');
    expect(text(2)).toContain('20분 손흥민 선제골, 테스트 FC FA 컵 8강 진출');
    expect(text(2)).toContain('손흥민이 골문을 연 뒤로 테스트 FC는 동점을 한 번도 내주지 않았습니다.');
    expect(text(3)).toContain('원정에서 브라이턴 돌려세운');
    expect(text(3)).toMatch(/8강에서는 리버풀을 안방으로 불러들입니다\.$/);
    expect(text(4)).toContain('실점 없이 8강 진출');
    expect(text(5)).toMatch(/리그 순위는 1위 테스트 FC가 가장 높습니다\.$/);

    // two goals of one man, and a name that ends with its own bracket
    const legend = allTold({ cup: r16Cup([0, 8, 3, 0, [goal(9, 0, '지쿠 (80s)'), goal(40, 0, '이영희'), goal(77, 0, '지쿠 (80s)')]]) });
    expect(legend[0].body).toContain('골은 지쿠(9·77분), 이영희(40분)가 넣었습니다.');

    // nobody of ours scored: no scorer is named, and nobody broke the level score
    const onlyOwn = allTold({ cup: r16Cup([0, 8, 1, 0, [goal(34, 0, '브라이턴 수비수', { isOwnGoal: true })]]) });
    expect(onlyOwn[0].body).toContain('테스트 FC의 골은 34분에 나온 상대 자책골입니다.');
    for (const it of onlyOwn) expect(`${it.headline} ${it.body}`).not.toMatch(/브라이턴 수비수|선제골|골로 갈렸다/);
  });

  it('그 시즌 첫 컵 경기와 두 번째 경기를 구별해 쓴다', () => {
    const first = allTold({ cup: r16Cup() })[5];
    expect(first.headline).toBe('올 시즌 FA 컵 첫 경기, 테스트 FC가 브라이턴을 넘었다');
    expect(first.body).toBe('16강부터 시작한 테스트 FC의 첫 경기는 2 - 1 승리로 끝났습니다. 8강 상대 리버풀은 본머스를 2 - 1로 이기고 올라왔습니다.');
    const pens = nodeOf('qf', 1, 2, 3, [2, 3, 1, 1]);
    pens.winnerId = idOf(2);
    pens.result!.extraTime = { penalties: { homePenGoals: 4, awayPenGoals: 3 } } as MatchResult['extraTime'];
    const cup = cupOf({
      r16: played('r16', [[0, 8, 2, 1], ...R16_ELSEWHERE]),
      qf: [nodeOf('qf', 0, 9, 0, [9, 0, 0, 2]), pens, nodeOf('qf', 2, 4, 5, [4, 5, 2, 1]), nodeOf('qf', 3, 6, 7, [6, 7, 3, 2])],
      sf: drawn('sf', [[0, 2], [4, 6]]),
    });
    const second = allTold({ cup, round: 16 })[5];
    expect(second.headline).toBe('브라이턴 다음은 웨스트햄, 테스트 FC FA 컵 4강 진출');
    expect(second.body).toMatch(/^브라이턴을 떨어뜨리고 올라온 테스트 FC, 이번에는 웨스트햄을 2 - 0으로 이겼습니다\. /);
    expect(second.body).toMatch(/4강 상대 아스널은 맨체스터 시티와 승부차기까지 가서 올라왔습니다\.$/);
  });

  it('경기 기록이나 다음 대진이 없으면 그 문장만 빠진다', () => {
    // three goals on the sheet, one of them in the events
    const bare = cupOf({ r16: played('r16', [[0, 8, 2, 1, [goal(12, 0, '김철수')]], ...R16_ELSEWHERE]) });
    for (const it of allTold({ cup: bare })) {
      expect(it.body).toMatch(/\.$/);
      expect(`${it.headline} ${it.body}`).not.toMatch(BROKEN);
      expect(it.body).not.toMatch(/김철수|상대는|8강에서/);
      for (const c of it.comments!) expect(c.text).not.toMatch(BROKEN);
    }
  });

  it('세 시즌 동안 여섯 번 이겨도 기사와 댓글이 되풀이되지 않는다', () => {
    for (let career = 0; career < 12; career += 1) {
      const used: string[] = [];
      const seen: SeasonNewsItem[] = [];
      for (let season = 1; season <= 3; season += 1) {
        const foe = 8 + ((career + season) % 3);
        const first = cupNight({ season, used, cup: r16Cup([0, foe, 2, career % 2, season % 2 ? [goal(12, 0, '김철수'), goal(58, 0, '이영희')] : undefined]) });
        const qf = cupOf({
          r16: played('r16', [[0, foe, 2, 1], ...R16_ELSEWHERE]),
          qf: played('qf', [[12, 0, 1, 3], [2, 3, 1, 0], [4, 5, 2, 1], [6, 7, 3, 2]]),
          sf: drawn('sf', [[0, 2], [4, 6]]),
        });
        const second = cupNight({ season, used, round: 16, prevFeed: first, cup: qf });
        seen.push(reportOf(first), reportOf(second));
        used.push(...(second.usedTemplateIds ?? []));
      }
      expect(new Set(seen.map((it) => it.templateId)).size).toBe(6);
      expect(new Set(seen.map((it) => it.headline)).size).toBe(6);
      const lines = seen.flatMap((it) => it.comments!.map((c) => c.text));
      expect(new Set(lines).size).toBe(lines.length);
    }
  });

  it('더 큰 소식을 밀어내지 않고, 남의 이변보다는 앞에 선다', () => {
    const upsets = r16Cup();
    // 선덜랜드(20위) put 첼시(4위) out in the same round
    upsets.rounds.r16[4] = nodeOf('r16', 4, 4, 19, [4, 19, 0, 1]);
    const kinds = (feed: SeasonNewsFeedState) => [...feed.items].sort((a, b) => b.priority! - a.priority!).map((it) => it.id.split('-').at(-1));
    expect(kinds(cupNight({ cup: upsets }))).toEqual(['plain_win', 'other_upset']);
    const strong = cupNight({ cup: r16Cup([0, 1, 1, 0]), rank: 3 });
    expect(strong.items[0].id).toContain('strong_win');
    expect(strong.items[0].priority!).toBeGreaterThan(80);
  });

  it('핸드폰에서 큰소리친 경기를 이기면 그 맞대결 이야기가 바로 옆에 실린다', () => {
    const c = Array.from({ length: 6000 }, (_, i) => fuzzMatch(i + 1)).find(
      (x) => x.comp === 'cup' && x.result === 'W' && x.pledge === 'bold' && x.rivalry?.manager,
    )!;
    expect(c).toBeDefined();
    const params = { desk: new StoryDesk(), story: { ...c, club: US, opp: '브라이턴', round: 8 }, round: 8, leagueId: 'epl' as const, fixtureId: 's1-fa-cup-r16-0', userClubColor: '#123456', squad: [] };
    const night = cupNight({ cup: r16Cup() });
    const feed = addCupRelationStory(night, params);
    const at = feed.items.findIndex((it) => it.id.endsWith('-plain_win'));
    expect(feed.items[at + 1].id).toBe('relation-cup-s1-fa-cup-r16-0');
  });

  it('경기 전에 핸드폰으로 한 말은 경기 기사가 나오면 맨 앞자리를 내준다', () => {
    const said = { ...reportOf(cupNight({ cup: r16Cup() })), id: 'said', category: 'media' as const, topicKey: 'phone-quote-x', priority: 120 };
    const before: SeasonNewsFeedState = { ...createInitialNewsFeedState(), items: [{ ...said, round: 8 }, { ...said, id: 'older', round: 3 }] };
    const feed = cupNight({ cup: r16Cup(), round: 8, prevFeed: before });
    const priority = (id: string) => feed.items.find((it) => it.id === id)!.priority!;
    expect(priority('said')).toBeLessThan(reportOf(feed).priority!);
    expect(priority('older')).toBe(120);
  });
});

const baseCtx: CupStoryContext = {
  club: US, cup: 'FA 컵', stage: '16강', nextStep: '8강 진출', opp: '브라이턴', oppRank: 13, userRank: 5, rankGap: 8, score: '2 - 1', pens: '', decider: '',
  hero: '김민재', heroRating: '8.1', heroIsMom: true, ourStar: '김민재', oppStar: '브라이턴 공격수', ambition: '', trophyTag: '트로피', rotated: 3, rotatedNames: '김민재·이영희',
  winner: '번리', loser: '리즈', winnerRank: 17, loserRank: 9,
};

describe('v13.1.0 강호라는 말', () => {
  const badgeAt = (foe: number, rank: number, rich: readonly number[]) =>
    cupNight({ cup: r16Cup([0, foe, 1, 0]), rank, clubs: clubsWith(rich) }).items.find((it) => it.id.includes('-r16-') && !it.id.includes('other'))!;

  it('이름값이 높아도 순위표 아래쪽에 있으면 강호가 아니다', () => {
    // 에버턴 has the squad of a giant and stands 14th
    const low = badgeAt(13, 9, [13]);
    expect(low.id).toContain('plain_win');
    expect(`${low.spoilerTag} ${low.visualMeta!.badgeText}`).not.toContain('강호');
    // eighth with the same squad, and fourth with any squad
    for (const it of [badgeAt(8, 9, [8]), badgeAt(4, 9, [])]) {
      expect(it.id).toContain('strong_win');
      expect(it.spoilerTag).toContain('강호 격파');
    }
    expect(badgeAt(8, 9, []).id).toContain('plain_win');
    expect(badgeAt(9, 9, [9]).id).toContain('plain_win');
  });

  it('4강 프리뷰도 같은 잣대를 쓴다', () => {
    const preview = (foe: number, rich: readonly number[]) =>
      cupNight({ cup: cupOf({ sf: drawn('sf', [[0, foe], [2, 3]]) }), round: 23, clubs: clubsWith(rich) }).items.find((it) => it.id.endsWith('-sf_preview'))!;
    expect(preview(13, [13])).toMatchObject({ priority: 91, visualMeta: { badgeText: 'FA 컵 4강' } });
    expect(preview(7, [7])).toMatchObject({ priority: 96, visualMeta: { badgeText: 'FA 컵 4강 · 강호와 만남' } });
  });

  it('순위가 처지는 팀에 지면 약체라고 부르지 않고 순위를 적는다', () => {
    const lost = cupNight({ cup: r16Cup([0, 8, 0, 1]), rank: 2 }).items.find((it) => it.id.endsWith('giant_kill_victim'))!;
    expect(lost.visualMeta!.badgeText).toBe('리그 9위에 덜미 · 탈락');
  });
});

describe('v13.1.0 누구와의 차이인지', () => {
  const titleCtx: TitleRaceContext = {
    club: US, rival: '리버풀', rank: 2, rivalRank: 1, points: 50, rivalPoints: 57, gap: 7, gapTag: '7점 차', gapLine: '', rivalStar: '살라', rivalStarStat: '리그 12골',
    ourStar: '김민재', ourStarStat: '리그 9골', form: '3승 1무 1패', rivalForm: '4승 1패', score: '1 - 0', hero: '김민재', heroRating: '8.1', round: 24, matchRound: 25, remaining: 14,
    magic: 9, chaser: '아스널', lead: 8, leadTag: '8점 차', prevLeader: '리버풀', clinchTag: '4경기 남기고', topGap: 7, rivalTopGap: 0,
  };

  it('승점 차를 말하는 문장에는 상대 이름이 있다', () => {
    const race = (rank: number, foe: number, us: number, them: number, seed: number) => {
      const standings = tableAt(rank, 24, (place) => 60 - place * 3);
      const result = resultOf('l', 0, foe, us, them, [], 'league', 24);
      const fixtures = [{ id: 'l', round: 24, homeTeamId: USER_CLUB_ID, awayTeamId: idOf(foe), played: true, result }] as unknown as Fixture[];
      return buildTitleRaceStories({
        genKey: `s1-league-r24-${seed}`, round: 24, totalRounds: 38, userClubName: US, userClubPrimaryColor: '#111111', clubs: clubsWith(), aiRosters: {}, standings, fixtures,
        lastUserMatch: result, allPlayerStats: {}, squad: [], existingItems: [], tracker: createUsedTemplateTracker(),
      });
    };
    const gaps: string[] = [];
    for (let seed = 0; seed < 12; seed += 1) {
      for (const [rank, foe, us, them] of [[1, 1, 2, 0], [2, 1, 0, 1], [3, 2, 1, 1]] as const) {
        const { items } = race(rank, foe, us, them, seed);
        gaps.push(...items.flatMap((it) => it.body.split(/(?<=\.) /)).filter((s) => /승점 \d+점 (앞서|뒤져) 있습니다/.test(s)));
      }
    }
    expect(gaps).toContain('테스트 FC가 리버풀보다 승점 3점 앞서 있습니다.');
    expect(gaps).toContain('테스트 FC가 리버풀에 승점 3점 뒤져 있습니다.');
    for (const s of gaps) expect(s).toMatch(/리버풀|아스널/);
  });

  it('기사와 댓글과 글 어디에도 임자 없는 승점 차가 없다', () => {
    const texts = [
      ...Object.values(TITLE_ARTICLE_TEMPLATES).flat().map((t) => `${t.headline(titleCtx)} / ${t.body(titleCtx)}`),
      ...Object.values(TITLE_COMMENT_POOLS).flatMap((pool) => STORY_COMMENT_VOICES.flatMap((v) => pool[v].map((t) => t.text(titleCtx)))),
      ...Object.values(TITLE_POST_TEMPLATES).flat().map((t) => `${t.title(titleCtx)} / ${t.body(titleCtx)}`),
    ];
    const told = texts.filter((t) => /[78]점 차|격차/.test(t));
    expect(told.length).toBeGreaterThan(15);
    for (const text of told) expect(text).toMatch(/리버풀|아스널|2위/);
  });

  it('컵 기사에 나오는 상대 순위에는 팀 이름이 붙어 있다', () => {
    const texts = [
      ...(Object.keys(CUP_ARTICLE_TEMPLATES) as CupStoryKind[]).flatMap((kind) => CUP_ARTICLE_TEMPLATES[kind].map((t) => `${t.headline(baseCtx)} / ${t.body(baseCtx)}`)),
      ...Object.values(CUP_COMMENT_POOLS).flatMap((pool) => STORY_COMMENT_VOICES.flatMap((v) => pool[v].map((t) => t.text(baseCtx)))),
      ...Object.values(CUP_POST_TEMPLATES).flat().map((t) => `${t.title(baseCtx)} / ${t.body(baseCtx)}`),
    ];
    for (const text of texts) {
      if (/(^|\D)13위/.test(text)) expect(text).toContain('브라이턴');
      if (/(^|\D)17위/.test(text)) expect(text).toContain('번리');
      if (/(^|\D)9위/.test(text)) expect(text).toContain('리즈');
    }
    const upset = r16Cup();
    upset.rounds.r16[4] = nodeOf('r16', 4, 4, 19, [4, 19, 0, 1]);
    expect(cupNight({ cup: upset }).items.find((it) => it.id.endsWith('other_upset'))!.spoilerTag).toBe('FA 컵 16강 이변 · 20위 선덜랜드가 4위 첼시 격파');
  });
});

describe('v13.1.0 짧은 소식은 옆 기사가 한 말을 되풀이하지 않는다', () => {
  const standings = tableAt(7, 12);
  const points = standings[6].points;
  const fixtures = [{ id: 'n', round: 13, homeTeamId: idOf(8), awayTeamId: USER_CLUB_ID, played: false }] as unknown as Fixture[];
  const input: RoundFillerInput = { round: 12, totalRounds: 38, standings, userClubId: USER_CLUB_ID, userClubName: US, allPlayerStats: {}, fixtures, prevUserRank: 9 };
  const bodies = (reportText?: string) => buildRoundFillerStories('table', { ...input, reportText }).map((s) => s?.body);
  const ourLine = `${josa(US, '은/는')} 승점 ${points}점으로 7위입니다.`;

  it('경기 기사에 우리 승점이나 순위가 있으면 순위표 소식에서 뺀다', () => {
    const plain = bodies();
    expect(plain.filter((b) => b?.includes(ourLine)).length).toBeGreaterThan(3);
    for (const report of [`승점은 ${points}점까지 늘었습니다.`, '순위는 지난 라운드와 같은 7위입니다.']) {
      const told = bodies(report);
      expect(told.some((b) => b?.includes(ourLine))).toBe(false);
      // the rest of each story stays, in the same places of the list
      expect(told).toHaveLength(plain.length);
      plain.forEach((b, i) => { if (told[i] !== undefined) expect(told[i]).toBe(b!.replace(` ${ourLine}`, '')); });
    }
    // another number that only ends the same way
    expect(bodies(`17위 팀을 이겼습니다. 관중은 1${points}점을 줬습니다.`)).toEqual(plain);
    const ids = (reportText?: string) => buildRoundFillerStories('table', { ...input, reportText }).flatMap((s) => (s ? [s.id] : []));
    expect(ids()).toContain('our-move');
    expect(ids('두 계단 올라 7위가 됐습니다.')).not.toContain('our-move');
  });

  it('경기 기사가 다음 상대를 불렀으면 다음 경기 소식은 차례를 넘긴다', () => {
    const next = (reportText?: string) => buildRoundFillerStories('next', { ...input, reportText }).filter(Boolean);
    expect(next().length).toBeGreaterThan(0);
    expect(next('토트넘전 승리로 웃었습니다.').length).toBe(next().length);
    expect(next('이제 브라이턴 원정을 준비할 차례입니다.')).toEqual([]);
  });

  it('챔피언스리그 순위표 소식도 같다', () => {
    const row = (teamId: string, teamName: string, pts: number) => ({ teamId, teamName, played: 4, won: 2, drawn: 1, lost: 1, goalsFor: 6, goalsAgainst: 4, goalDifference: 2, points: pts, primaryColor: '#111111' });
    const ucl = {
      stage: 'league_phase', leaguePhaseRound: 4, completed: false, userParticipated: true, clubs: [], teams: [], leaguePhaseFixtures: [], ties: { playoff: [], r16: [], qf: [], sf: [], final: [] },
      standings: Array.from({ length: 36 }, (_, i) => (i === 11 ? row(USER_CLUB_ID, US, 7) : row(`eu-${i}`, `유럽 ${i}`, i < 11 ? 9 : 5))),
    } as unknown as UclTournamentState;
    const said = (reportText?: string) =>
      buildUclFillerStories('ucl-table', { step: 4, ucl, userClubId: USER_CLUB_ID, userClubName: US, uclPlayerStats: {}, reportText }).some((s) => s?.body.includes('7점으로 12위입니다'));
    expect(said()).toBe(true);
    expect(said('리그 페이즈 순위는 12위입니다.')).toBe(false);
  });
});

describe('v13.1.0 게임 안에서', () => {
  let state: GameState;
  beforeAll(() => {
    vi.spyOn(Math, 'random').mockImplementation(roll(1310));
    state = [{ type: 'START_DRAFT' }, { type: 'AUTO_COMPLETE_DRAFT' }, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } }].reduce(
      (s, a) => gameReducer(s, a as Parameters<typeof gameReducer>[1]),
      createInitialState(),
    );
  });
  afterAll(() => vi.restoreAllMocks());

  it('스토리 모드에는 컵 승리 기사도 없다', () => {
    const story = { ...state, storyMode: {} } as unknown as GameState;
    expect(gameReducer(story, { type: 'REFRESH_ROUND_NEWS' })).toBe(story);
  });

  it('하이재킹 사유는 구단 이름을 먼저 쓰고 숫자를 잇대지 않는다', () => {
    const season = state.season!;
    const seller = season.clubs.find((c) => c.id !== USER_CLUB_ID)!;
    const target = [...season.aiRosters[seller.id]].sort((a, b) => b.ovr - a.ovr)[0];
    const reasons = Array.from({ length: 40 }, (_, i) => {
      const next = roll(i + 1);
      let first = true;
      // the first number decides whether anybody comes at all
      const rng = () => (first ? ((first = false), 0) : next());
      return rollRealisticHijackBid({ targetPlayer: target, sellingClub: seller, sellingLeagueId: season.leagueId, askingPriceM: 60, season, isWinter: true, isBargainDeal: true, rng });
    }).filter((h) => h !== null);
    expect(new Set(reasons.map((h) => h.hijackingClub.id)).size).toBeGreaterThan(3);
    for (const h of reasons) {
      const name = h.hijackingClub.name;
      expect(h.hijackReason).toMatch(/^(\S+ 보강을 노리는|선수층을 늘리려는) .+\([^()]+, \d+위\)[이가] \d+% 높은 금액을 부르며 끼어들었습니다\.$/);
      expect(h.hijackReason).toContain(` ${name}(`);
      expect(h.hijackReason).toContain(`위)${josa(name, '이/가').slice(name.length)} `);
      expect(h.hijackReason).not.toMatch(/\d \d+위/);
    }
  });
});
