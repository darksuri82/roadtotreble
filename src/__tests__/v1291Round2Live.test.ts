/* v12.91 second review: the coach's words against the board, extra-time counts in a friends' match, the shoot-out line. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PenaltyShootoutVisual } from '../components/common/PenaltyShootoutVisual';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import arenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import tickerSrc from '../components/multiplayer/league/MpLiveTicker.tsx?raw';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { livePeriodMetricsOf, readHalftimeHint } from '../engine/liveResolveMerge';
import { extraTimeClosingLine, hideShootoutScore } from '../engine/matchScoreLines';
import {
  extraTimeFirstHalfMpH2H,
  extraTimeSecondHalfMpH2H,
  kickoffMpH2H,
  mpH2HNeedsExtraTime,
  secondHalfMpH2H,
} from '../engine/mpLeagueH2H';
import type { MpH2HSideInput } from '../engine/mpLeagueH2H';
import {
  buildExtraTimeCoachBriefing,
  buildHalftimeCoachRecommendations,
  buildHalftimeTacticalHint,
  readHalftimeFlow,
  TACTIC_LIST,
} from '../engine/tacticEngine';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { Club, LiveHalftimeState, MatchEvent, TacticId } from '../types/league';
import type { MpH2HSpec } from '../types/mpLeague';
import type { Player } from '../types/player';
import { readMatchLine } from '../utils/matchEventTeam';

function rngOf(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Board = { u: number; o: number; ux: number; ox: number; us: number; os: number; p: number };
const TACTICS_ALL: TacticId[] = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'];

function hintOf(b: Board, extra: Partial<Parameters<typeof buildHalftimeTacticalHint>[0]> = {}) {
  return buildHalftimeTacticalHint({
    userTactic: 'possession', oppTactic: 'gegenpressing', userFormation: '4-3-3', oppFormation: '4-4-2',
    userGoals: b.u, oppGoals: b.o, userXg: b.ux, oppXg: b.ox, userShots: b.us, oppShots: b.os, userPossession: b.p,
    ...extra,
  });
}

/** What the sentence says that the board (score, xG, shots, possession) says the opposite of. */
function contradictions(hint: string, b: Board, edge = b.u - b.o, level = b.u === b.o): string[] {
  const bad: string[] = [];
  const xg = Number(b.ux.toFixed(1)) - Number(b.ox.toFixed(1));
  const shots = b.us - b.os;
  const say = (re: RegExp) => re.test(hint);
  if (say(/팽팽/) && (Math.abs(xg) > 0.25 || Math.abs(shots) >= 4)) bad.push('팽팽');
  if (say(/몰아붙였|내용에서도 앞선|기회는 우리가|좋은 기회는 우리가/) && xg < 0.25) bad.push('우리 우세');
  if (say(/상대에게 밀렸|내용은 상대가|기회는 상대가|좋은 기회는 상대가/) && xg > -0.25 && shots > -4) bad.push('상대 우세');
  if (say(/중원 주도권에서 (?:조금 )?밀렸|중원 주도권에서는 조금 밀렸/) && b.p >= 53) bad.push('중원 밀림');
  if (say(/중원 주도권에서 앞서/) && b.p <= 47) bad.push('중원 앞섬');
  if (say(/실점이 없는|골만 없었/) && b.u + b.o > 0) bad.push('무득점');
  if (say(/동점/) && !level) bad.push('동점');
  if (say(/공은 상대가 오래/) && b.p > 47) bad.push('점유(상대)');
  if (say(/공은 우리가 오래/) && b.p < 53) bad.push('점유(우리)');
  if (say(/슈팅은 .* 많았/) && shots <= 0) bad.push('슈팅 많음');
  if (say(/슈팅은 .* 적었/) && shots >= 0) bad.push('슈팅 적음');
  if (edge > 0 && say(/따라가|따라잡|공격 조커|뒤져 있습니다\. 전|아직 뒤져/)) bad.push('앞서는데 추격');
  if (edge < 0 && say(/수비를 두텁게|리드를 잡|앞서 있습니다/)) bad.push('뒤지는데 지키기');
  if (edge === 0 && say(/수비를 두텁게|따라가야/)) bad.push('동점인데 지키기·추격');
  return bad;
}

describe('2-solo-7 — the half as the board shows it', () => {
  it('a half we ran is not called a level one, and is not torn up', () => {
    const reported: Board = { u: 0, o: 0, ux: 1.0, ox: 0.1, us: 9, os: 1, p: 57 };
    const { hint } = hintOf(reported, { weakestZoneLabel: '중원 주도권' });
    expect(hint).toContain('전반은 우리가 몰아붙였습니다. 골만 없었습니다.');
    expect(hint).toContain('지금 전술로 밀고 가도 됩니다.');
    expect(hint).not.toMatch(/팽팽|밀렸|바꿔 볼 만/);
    expect(hintOf({ u: 0, o: 0, ux: 0.1, ox: 1.0, us: 1, os: 9, p: 43 }).hint).toContain('전반 내용은 상대에게 밀렸습니다. 실점이 없는 게 다행입니다.');
    expect(readHalftimeFlow({ userXg: 0.5, oppXg: 0.4, userShots: 5, oppShots: 4 })).toBe('even');
  });

  it('no sentence argues with the score, the xG, the shots or the possession (every mix of them)', () => {
    let checked = 0;
    const found = new Map<string, string>();
    for (const [u, o] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [0, 3], [3, 0], [2, 1], [1, 2]]) {
      for (const ux of [0.1, 0.4, 0.74, 1.3]) for (const ox of [0.1, 0.4, 0.74, 1.3]) {
        for (const us of [1, 5, 9]) for (const os of [1, 5, 9]) for (const p of [38, 47, 50, 53, 62]) {
          for (const userTactic of TACTICS_ALL) for (const zones of [false, true]) {
            const b = { u, o, ux, ox, us, os, p };
            const { hint } = hintOf(b, { userTactic, ...(zones ? { weakestZoneLabel: '중원 주도권', strongestZoneLabel: '중원 주도권' } : {}) });
            checked += 1;
            for (const bad of contradictions(hint, b)) if (!found.has(bad)) found.set(bad, `${JSON.stringify(b)} ${hint}`);
          }
        }
      }
    }
    expect([...found.entries()]).toEqual([]);
    expect(checked).toBeGreaterThan(50_000);
  });

  it('the pick in the sentence is the pick the tactic buttons mark', () => {
    for (const [u, o] of [[0, 0], [1, 0], [2, 0], [0, 1], [0, 3]]) for (const userTactic of TACTICS_ALL) for (const oppTactic of TACTICS_ALL) {
      const { hint, recommendedTactic } = hintOf({ u, o, ux: 0.6, ox: 0.5, us: 5, os: 5, p: 50 }, { userTactic, oppTactic });
      const named = [...hint.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
      expect(named.length).toBeGreaterThan(0);
      expect(new Set(named)).toEqual(new Set([TACTIC_LIST.find((t) => t.id === recommendedTactic)!.shortName]));
    }
  });
});

const halftimeOf = (over: Partial<LiveHalftimeState>): LiveHalftimeState =>
  ({
    isUserHome: true, homeGoals: 0, awayGoals: 0, homeXg: 0.5, awayXg: 0.5, homeShots: 5, awayShots: 5, homePossession: 50,
    homeTactic: 'possession', awayTactic: 'gegenpressing', homeFormation: '4-3-3', awayFormation: '4-4-2',
    userTacticAtKickoff: 'possession', userFormationAtKickoff: '4-3-3',
    ...over,
  }) as unknown as LiveHalftimeState;

describe('2-modes-1 — a second leg: tonight and the tie are told apart', () => {
  it('0-1 down tonight, 3-2 up in the tie: the lead is the tie\'s, and it is kept', () => {
    const hint = readHalftimeHint(halftimeOf({ awayGoals: 1, aggHomeBeforeMatch: 3, aggAwayBeforeMatch: 1 }))!.hint;
    expect(hint).toContain('오늘은 0:1로 뒤지지만 합산 3:2로 앞서 있습니다.');
    expect(hint).toContain('수비를 두텁게');
    expect(hint).not.toMatch(/리드를 잡았|따라/);
  });

  it('every pair of legs: the numbers are the board\'s and the advice follows the tie, home or away', () => {
    for (let fu = 0; fu <= 4; fu += 1) for (let fo = 0; fo <= 4; fo += 1) for (let u = 0; u <= 3; u += 1) for (let o = 0; o <= 3; o += 1) {
      for (const isUserHome of [true, false]) for (const awayGoalsRule of [true, false]) {
        const ht = halftimeOf({
          isUserHome, awayGoalsRule,
          homeGoals: isUserHome ? u : o, awayGoals: isUserHome ? o : u,
          aggHomeBeforeMatch: isUserHome ? fu : fo, aggAwayBeforeMatch: isUserHome ? fo : fu,
        });
        const { hint } = readHalftimeHint(ht)!;
        const agg = [fu + u, fo + o];
        expect(hint).toContain(`${u}:${o}`);
        expect(hint).toContain(`합산`);
        expect(hint).toContain(`${agg[0]}:${agg[1]}`);
        const level = agg[0] === agg[1];
        const aheadOnAwayGoals = level && awayGoalsRule ? (isUserHome ? fu - o : u - fo) : 0;
        const edge = level ? Math.sign(aheadOnAwayGoals) : agg[0] - agg[1];
        expect([hint, contradictions(hint, { u, o, ux: 0.5, ox: 0.5, us: 5, os: 5, p: 50 }, edge, level)]).toEqual([hint, []]);
        if (edge > 0) expect(hint).toContain('수비를 두텁게');
        if (edge <= -3) expect(hint).toContain(`${-edge}골을 따라가야 합니다`);
      }
    }
  });

  it('the changes are rated on tonight\'s goals and asked for by the tie', () => {
    const { starters, bench } = squadOf(0);
    const recs = buildHalftimeCoachRecommendations({
      starters, bench, formation: '4-3-3', oppTactic: 'balanced', userGoals: 0, oppGoals: 1, tieEdge: 1,
      staminaByPlayerId: Object.fromEntries(starters.map((p, i) => [p.id, 62 + ((i * 7) % 20)])),
      firstHalfEvents: [], disabledBenchIds: new Set(), managerTraitId: null,
    });
    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) expect(r.badge).not.toBe('추격 카드');
    expect(recs.some((r) => r.reason.includes('합산 리드를 지켜야 합니다.'))).toBe(true);
  });

  it('the away friend reads his own half: the zones turn with the side', () => {
    const base = halftimeOf({ homeXg: 0.9, awayXg: 0.5, tacticalHintContext: { weakestZoneLabel: '측면 공간', strongestZoneLabel: '박스 안', zonesFor: 'home' } });
    const away = readHalftimeHint({ ...base, isUserHome: false, homeGoals: 1, homePossession: 50, userTacticAtKickoff: 'gegenpressing', userFormationAtKickoff: '4-4-2' })!;
    expect(away.hint).toContain('박스 안에서 밀렸습니다.');
    expect(away.hint).not.toContain('측면 공간');
    expect(arenaSrc).toContain('readHalftimeHint({');
  });
});

const SLOTS = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'LW', 'ST', 'RW'];
function squadOf(o: number): { starters: Player[]; bench: Player[] } {
  const used = new Set<string>();
  const take = (sub: string, nth: number): Player => {
    const p = ACTIVE_PLAYERS.filter((x) => !used.has(x.id) && x.mainPositions[0] === sub && x.ovr <= 84)[nth];
    used.add(p.id);
    return p;
  };
  const starters = SLOTS.map((s) => take(s, 3 + o * 5));
  const bench = ['GK', 'CB', 'CM', 'ST', 'LW'].map((s) => take(s, 1 + o * 5));
  return { starters, bench };
}

describe('2-modes-4 — a friends\' extra time counts on from the board at 90\'', () => {
  it('both halves of extra time carry the counts they kicked off with, and the result is the same roll', () => {
    const side = (i: number): MpH2HSideInput => ({
      human: {
        playerId: `p${i}`, clubId: `mp-human-${i}`, nickname: `감독${i}`, avatar: DEFAULT_MANAGER_AVATAR, managerTraitId: 'big_game_hunter',
        profile: { name: `FC 친구${i}`, shortName: `F${i}`, primaryColor: '#10b981', secondaryColor: '#f8fafc', pattern: 'solid' },
      },
      formation: '4-3-3', tactic: 'balanced', ...squadOf(i), teamMorale: 0,
    });
    const spec: MpH2HSpec = { key: 'live-et', ctx: 'cup' as MpH2HSpec['ctx'], label: 'FA컵 8강', homeClubId: 'mp-human-0', awayClubId: 'mp-human-1', round: 9, knockout: true, speed: 1 };
    let extra = 0;
    for (let seed = 1; seed <= 60 && extra < 3; seed += 1) {
      const base = { spec, home: side(0), away: side(1), conditions: {}, rng: rngOf(seed * 13) };
      const ninety = secondHalfMpH2H({ ...base, match: kickoffMpH2H({ ...base, seasonKey: 's' }) });
      if (!mpH2HNeedsExtraTime(spec, ninety)) continue;
      extra += 1;
      const et1 = extraTimeFirstHalfMpH2H({ ...base, match: ninety });
      expect(et1.liveHalftime.etBaseMetrics?.at90).toEqual(livePeriodMetricsOf(ninety.liveHalftime.fullMatchResult!));
      const et2 = extraTimeSecondHalfMpH2H({ ...base, match: et1 });
      expect(et2.liveHalftime.etBaseMetrics?.at90).toEqual(et1.liveHalftime.etBaseMetrics?.at90);
      expect(et2.liveHalftime.etBaseMetrics?.at105).toEqual(livePeriodMetricsOf(et1.liveHalftime.fullMatchResult!));
      const [a, b, c] = [et1.liveHalftime.etBaseMetrics!.at90!, et2.liveHalftime.etBaseMetrics!.at105!, et2.finalResult!];
      expect(b.homeShots).toBeGreaterThanOrEqual(a.homeShots);
      expect(b.awayXg).toBeGreaterThanOrEqual(a.awayXg);
      expect(c.homeShots).toBeGreaterThanOrEqual(b.homeShots);
    }
    expect(extra).toBe(3);
  }, 60_000);

  it('the 1 v 1 room writes the same base, and the board starts from it even when the pitch does not decide the match', () => {
    expect(arenaSrc).toContain('etBaseMetrics: { at90: livePeriodMetricsOf(matchState.liveHalftime.fullMatchResult) }');
    expect(arenaSrc).toContain('at105: livePeriodMetricsOf(matchState.liveHalftime.fullMatchResult)');
    const at = broadcastSrc.indexOf('const initialMetricsForPhase');
    expect(at).toBeGreaterThan(0);
    const body = broadcastSrc.slice(at, at + 900);
    expect(body).toContain('liveEtBase');
    expect(body).not.toContain('liveResolveActive && liveEtBase');
  });
});

describe('2-modes-5 / 2-modes-14 — the shoot-out says what it is and how it ended', () => {
  it('only a Champions League shoot-out carries the UCL name', () => {
    const m = /title=\{(\/\^\(UCL\|챔피언스\)\/i)\.test\(competitionTitle\) \? 'UCL 승부차기' : '승부차기'\}/.exec(broadcastSrc);
    expect(m).not.toBeNull();
    const named = (t: string) => /^(UCL|챔피언스)/i.test(t);
    for (const t of ['1대1 블라인드 대전 · #1', 'FA컵 4강', 'DFB-포칼 결승', '드림 매치']) expect(named(t)).toBe(false);
    for (const t of ['UCL 4강 2차전', '챔피언스리그 결승']) expect(named(t)).toBe(true);
  });

  const homeClub = { id: 'h', shortName: 'BVB' };
  const awayClub = { id: 'a', shortName: 'FUD' };
  const pens = (h: number, a: number) => ({ homePenGoals: h, awayPenGoals: a, kicks: [] }) as never;

  it('the 120\' line tells the kicks and the winner, winner first', () => {
    const one = { homeClub, awayClub, homeGoals: 1, awayGoals: 1 };
    expect(extraTimeClosingLine({ ...one, winnerTeamId: 'h', penalties: pens(5, 4) })).toBe('연장전 종료 (BVB 1 - 1 FUD). 승부차기 5-4로 BVB 승리');
    expect(extraTimeClosingLine({ ...one, winnerTeamId: 'a', penalties: pens(2, 3) })).toBe('연장전 종료 (BVB 1 - 1 FUD). 승부차기 3-2로 FUD 승리');
    expect(extraTimeClosingLine({ ...one, aggHomeBefore: 2, aggAwayBefore: 2, winnerTeamId: 'a', penalties: pens(2, 3) })).toBe('연장전 종료 (BVB 1 - 1 FUD, 합산 3-3). 승부차기 3-2로 FUD 진출');
  });

  it('nothing of it shows while the kicks are being taken; an old save reads as finished', () => {
    const ev = (description: string): MatchEvent => ({ minute: 120, half: 4, type: 'fulltime', teamId: 'h', description }) as unknown as MatchEvent;
    const [now] = hideShootoutScore([ev('연장전 종료 (BVB 1 - 1 FUD). 승부차기 5-4로 BVB 승리')]);
    expect(now.description).toBe('연장전 종료 (BVB 1 - 1 FUD). 승부차기로 갑니다.');
    const [old] = hideShootoutScore([ev('연장전 종료 (BVB 1 - 1 FUD)! 승부차기(5-4)까지 갑니다!')]);
    expect(old.description).not.toMatch(/5-4/);
    expect(readMatchLine('연장전 종료 (BVB 1 - 1 FUD)! 승부차기(5-4)까지 갑니다!')).toBe('연장전 종료 (BVB 1 - 1 FUD). 승부차기 5-4');
    expect(readMatchLine('연장전 종료 (BVB 1 - 1 FUD)! 운명의 승부차기(5-4)로 돌입합니다!')).toBe('연장전 종료 (BVB 1 - 1 FUD). 승부차기 5-4');
  });

  it('the ribbon names the winner with the winner\'s kicks first', () => {
    const club = (id: string, name: string): Club =>
      ({ id, name, shortName: name, primaryColor: '#10b981', secondaryColor: '#0f172a', formation: '4-3-3', defaultTactic: 'balanced', att: 80, mid: 80, def: 80, topScorers: ['', '', ''] }) as Club;
    for (const variant of ['broadcast', 'compact'] as const) {
      const text = renderToStaticMarkup(
        createElement(PenaltyShootoutVisual, {
          homeClub: club('h', '홈팀'), awayClub: club('a', '원정팀'), homeTeamId: 'h', awayTeamId: 'a',
          homeScore: 5, awayScore: 6, kicks: [], revealedCount: 0, winnerId: 'a', inProgress: false, variant,
        }),
      ).replace(/<[^>]+>/g, '');
      expect(text).toMatch(/원정팀 승부차기 승리 \(6 : 5\)/);
      expect(text).not.toContain('5 : 6)');
    }
    expect(tickerSrc).toContain('Math.min(match.penalties.home, match.penalties.away)');
  });
});

describe('2-modes-18 — who takes the kicks', () => {
  const { starters, bench: rawBench } = squadOf(0);
  const striker = ACTIVE_PLAYERS.filter((p) => p.mainPositions[0] === 'ST' && p.ovr >= 88 && !starters.includes(p))[0];
  const bench = [...rawBench.slice(0, 4), striker];
  const brief = (over: Partial<Parameters<typeof buildExtraTimeCoachBriefing>[0]> = {}) =>
    buildExtraTimeCoachBriefing({
      stage: 'before_et1', starters, bench, formation: '4-3-3', oppTactic: 'balanced', userAggGoals: 1, oppAggGoals: 1,
      staminaByPlayerId: Object.fromEntries(starters.map((p) => [p.id, 58])), eventsSoFar: [], disabledBenchIds: new Set(),
      subsRemaining: 3, managerTraitId: null, ...over,
    });

  it('a man on the bench is marked, and is not named once the changes are used up', () => {
    const kickers = brief().recommendedPkKickers;
    expect(kickers).toHaveLength(5);
    const benchNames = new Set(bench.map((p) => p.name));
    for (const k of kickers) expect(Boolean(k.onBench)).toBe(benchNames.has(k.name));
    expect(kickers.find((k) => k.name === striker.name)?.onBench).toBe(true);
    expect(brief({ subsRemaining: 0 }).recommendedPkKickers.some((k) => k.onBench)).toBe(false);
    expect(broadcastSrc).toContain('{k.onBench && (');
  });

  it('a man sent off neither kicks nor is changed', () => {
    const top = brief({ subsRemaining: 0 }).recommendedPkKickers[0];
    const id = starters.find((p) => p.name === top.name)!.id;
    const tired = Object.fromEntries(starters.map((p) => [p.id, p.id === id ? 20 : 58]));
    const after = brief({ sentOffIds: new Set([id]), staminaByPlayerId: tired });
    expect(after.recommendedPkKickers.map((k) => k.name)).not.toContain(top.name);
    expect(after.exhaustedPlayers.map((p) => p.name)).not.toContain(top.name);
    expect(after.recommendations.map((r) => r.outPlayer.id)).not.toContain(id);
  });
});

describe('2-critic-14 — the header keeps no empty line on a phone', () => {
  it('the chance chip has its place in the header on a wide screen only, and only while the ball is live', () => {
    const chips = [...broadcastSrc.matchAll(/결정적 찬스\n/g)].map((m) => broadcastSrc.slice(m.index - 700, m.index));
    expect(chips).toHaveLength(2);
    expect(chips[0]).toContain('{isLivePlayPhase && !isSecondHalfDone && (');
    expect(chips[0]).toContain('max-sm:hidden');
    // on a phone it is laid over the scoreboard's edge, so nothing under it moves
    expect(chips[1]).toContain('highlightActive && (');
    expect(chips[1]).toContain('pointer-events-none absolute');
    expect(chips[1]).toContain('sm:hidden');
  });
});
