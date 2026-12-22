import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { MatchReportPanel } from '../components/league/MatchReportPanel';
import { OpponentPitchView } from '../components/league/OpponentPitchView';
import { formatTieSummary } from '../components/ucl/uclTieVerdict';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import {
  resimulateRemainingSecondHalf,
  simulateExtraTimeAndPenalties,
  simulateFirstHalf,
  simulateMatch,
  simulateSecondHalf,
} from '../engine/matchEngine';
import { readHalftimeHint } from '../engine/liveResolveMerge';
import { swapNamesInLine } from '../engine/matchSubjects';
import { resolveOpponentMatchdayRoster } from '../engine/opponentMatchdayRoster';
import { resolveMatchKitColors } from '../engine/pitchPixelSprites';
import { STAFF_COACHES } from '../engine/staffCoachEngine';
import { coachVariationLine } from '../engine/tacticalAdaptationEngine';
import {
  buildHalftimeCoachRecommendations,
  buildHalftimeTacticalHint,
  isAttackingResource,
  TACTIC_LIST,
} from '../engine/tacticEngine';
import { createInitialState, GameProvider, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Club, Fixture, LiveHalftimeState, LiveSubRecord, MatchEvent, MatchResult, TacticId } from '../types/league';
import type { UclKnockoutTie } from '../types/ucl';
import { displayTeamIdForEvent, readMatchLine } from '../utils/matchEventTeam';
import type { Player } from '../types/player';
import { formatPlayerRecordName } from '../types/player';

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

const byPos = (pos: string) => ACTIVE_PLAYERS.filter((p) => p.position === pos);
const [GK, DF, MF, FW] = ['GK', 'DF', 'MF', 'FW'].map(byPos);
const xiOf = (o: number): Player[] => [GK[o * 2], ...DF.slice(o * 6, o * 6 + 4), ...MF.slice(o * 6, o * 6 + 3), ...FW.slice(o * 6, o * 6 + 3)];
const benchOf = (o: number): Player[] => [GK[o * 2 + 1], DF[o * 6 + 4], DF[o * 6 + 5], MF[o * 6 + 3], MF[o * 6 + 4], FW[o * 6 + 3], FW[o * 6 + 4]];

function sideOf(id: string, o: number, isUser: boolean) {
  const starters = xiOf(o);
  const bench = benchOf(o);
  const chem = calculateChemistry('4-3-3', starters, 'possession', 'halftime_wizard');
  const ratings = calculateTeamRatings('4-3-3', starters, chem.total, 'halftime_wizard', chem.slotSynergies);
  const club: Club = {
    id, name: id, shortName: id.slice(0, 3).toUpperCase(), primaryColor: '#10b981', secondaryColor: '#0f172a',
    formation: '4-3-3', defaultTactic: 'balanced', att: 84, mid: 84, def: 84, topScorers: ['', '', ''], isUser,
  };
  const ctx = {
    userClubId: id, formation: '4-3-3' as const, tactic: 'possession' as const, starters, bench,
    chemistry: chem.total, ratings, slotSynergies: chem.slotSynergies, managerTraitId: 'halftime_wizard' as const,
    halftimeAdjusted: false, halftimeSubsMade: 0, halftimeSubIds: [] as string[], liveSubs: [] as LiveSubRecord[],
    allowAutoSubs: true, opponentRank: 1, competition: 'cup' as const,
  };
  return { club, ctx, all: [...starters, ...bench] };
}

/** Every named man of a line against the subs written in the same record. */
function strangers(result: MatchResult, sides: { teamId: string; xi: Player[]; all: Player[] }[]): string[] {
  const out: string[] = [];
  const events = [...result.events].sort((a, b) => a.minute - b.minute);
  const label = (p: Player) => formatPlayerRecordName(p);
  for (const side of sides) {
    const on = new Map(side.xi.map((p) => [label(p), 0]));
    const off = new Map<string, number>();
    for (const ev of events) {
      if (ev.type !== 'sub' || ev.teamId !== side.teamId || !ev.subInName || !ev.subOutName) continue;
      const inP = side.all.find((p) => p.name === ev.subInName);
      const outP = side.all.find((p) => p.name === ev.subOutName);
      if (inP) on.set(label(inP), ev.minute);
      if (outP) off.set(label(outP), ev.minute);
    }
    const names = side.all.map(label);
    const check = (name: string, ev: MatchEvent) => {
      const from = on.get(name);
      const to = off.get(name) ?? Infinity;
      if (from === undefined || from > ev.minute || to < ev.minute) out.push(`${ev.minute}' ${ev.type} ${name} (${from}~${to}) ${ev.description}`);
      const red = events.find((e) => e.type === 'red' && e.scorerId && e.scorerName === name);
      if (red && red.minute < ev.minute) out.push(`${ev.minute}' ${name} after his red at ${red.minute}'`);
    };
    for (const ev of events) {
      if (ev.type === 'sub') continue;
      for (const n of names) if (ev.description.includes(n)) check(n, ev);
    }
    // one booking, then a second one that is written as a red
    const seen = new Set<string>();
    for (const ev of events) {
      if (ev.teamId !== side.teamId || !ev.scorerId) continue;
      if (ev.type === 'yellow') {
        if (seen.has(ev.scorerId)) out.push(`${ev.minute}' ${ev.scorerName} booked twice`);
        seen.add(ev.scorerId);
      }
      if (ev.type === 'red' && ev.isSecondYellow && !seen.has(ev.scorerId)) out.push(`${ev.minute}' ${ev.scorerName} second yellow without a first`);
    }
    for (const k of result.extraTime?.penalties?.kicks ?? []) {
      if (k.teamId !== side.teamId) continue;
      const p = side.all.find((x) => x.name === k.kickerName);
      if (!p) continue;
      if (!on.has(label(p)) || off.has(label(p))) out.push(`kick ${k.kickerName}`);
    }
  }
  return out;
}

describe('modes-5: the record names only men on the pitch at that minute', () => {
  const user = sideOf('mine', 0, true);
  const opp = sideOf('them', 1, false);
  const sides = [
    { teamId: 'mine', xi: user.ctx.starters, all: user.all },
    { teamId: 'them', xi: opp.ctx.starters, all: opp.all },
  ];

  it('quick matches with automatic subs, extra time and the shoot-out', () => {
    let subs = 0;
    let extra = 0;
    let cards = 0;
    let offInTime = 0;
    for (let seed = 1; seed <= 260; seed += 1) {
      const fixture: Fixture = { id: `v1291-q-${seed}`, round: 1, homeTeamId: 'mine', awayTeamId: 'them', played: false };
      const rng = rngOf(seed * 97);
      const base = simulateMatch(fixture, user.club, opp.club, user.ctx.starters, opp.ctx.starters, user.ctx, rng);
      const full = simulateExtraTimeAndPenalties({ baseResult: base, homeClub: user.club, awayClub: opp.club, homeRoster: user.ctx.starters, awayRoster: opp.ctx.starters, userContext: user.ctx, rng });
      subs += full.events.filter((e) => e.type === 'sub' && e.subInName).length;
      cards += full.events.filter((e) => e.type === 'yellow' || e.type === 'red').length;
      if (full.extraTime) extra += 1;
      expect(strangers(full, sides), `seed ${seed}`).toEqual([]);
      const goals = (id: string) => full.events.filter((e) => e.type === 'goal' && e.teamId === id).length;
      expect([goals('mine'), goals('them')]).toEqual([full.homeGoals, full.awayGoals]);
      if (full.extraTime) {
        // a man taken off inside 90 minutes gets no extra time added to his clock
        for (const ev of base.events.filter((e) => e.type === 'sub' && e.subOutName)) {
          const of = (r: MatchResult) => r.playerRatings.find((p) => p.teamId === ev.teamId && p.playerName === ev.subOutName);
          if (!of(base)) continue;
          expect(of(full)?.minutesPlayed, `seed ${seed} ${ev.subOutName}`).toBe(of(base)?.minutesPlayed);
          offInTime += 1;
        }
      }
    }
    expect(offInTime).toBeGreaterThan(20);
    expect(subs).toBeGreaterThan(400);
    expect(cards).toBeGreaterThan(400);
    expect(extra).toBeGreaterThan(20);
  });

  it('live matches: a bench man of the club never scores without coming on, a live sub is respected', () => {
    let htSubs = 0;
    for (let seed = 1; seed <= 160; seed += 1) {
      const fixture: Fixture = { id: `v1291-l-${seed}`, round: 1, homeTeamId: 'them', awayTeamId: 'mine', played: false };
      const rng = rngOf(seed * 131);
      const ctx = { ...user.ctx, allowAutoSubs: false };
      const ht = simulateFirstHalf({ fixture, homeClub: opp.club, awayClub: user.club, homeRoster: opp.ctx.starters, awayRoster: ctx.starters, userContext: ctx, rng });
      const full = simulateSecondHalf({ halftime: ht, homeClub: opp.club, awayClub: user.club, homeRoster: opp.all, awayRoster: ctx.starters, userContext: ctx, rng });
      expect(strangers(full, sides), `seed ${seed} full`).toEqual([]);
      htSubs += full.aiHalftimeAdjustment?.subsMade.length ?? 0;
      const out = ctx.starters[8];
      const inn = ctx.bench[5];
      const rec: LiveSubRecord = { minute: 62, outPlayerId: out.id, outPlayerName: out.name, inPlayerId: inn.id, inPlayerName: inn.name, slotIndex: 8 };
      const lineup = ctx.starters.map((p, i) => (i === 8 ? inn : p));
      const resim = resimulateRemainingSecondHalf({
        halftime: ht, currentResult: full, fromMinute: 62, newSubs: [rec], allSubsSoFar: [rec],
        homeClub: opp.club, awayClub: user.club, homeRoster: opp.ctx.starters, awayRoster: lineup,
        userContext: { ...ctx, starters: lineup, bench: [...ctx.bench.filter((p) => p.id !== inn.id), out], firstHalfStarters: ctx.starters, liveSubs: [rec], halftimeSubsMade: 1 }, rng,
      });
      expect(strangers(resim, sides), `seed ${seed} resim`).toEqual([]);
      const minutes = resim.events.map((e) => e.minute);
      expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    }
    expect(htSubs).toBeGreaterThan(20);
  });

  it('a swapped name takes the right particle', () => {
    expect(swapNamesInLine('골! 루이스가 엔드라인까지 파고들어 내준 컷백, 메시가 밀어 넣습니다!', [['루이스', '마르틴'], ['메시', '루이스']])).toBe(
      '골! 마르틴이 엔드라인까지 파고들어 내준 컷백, 루이스가 밀어 넣습니다!',
    );
    expect(swapNamesInLine('측면 크로스, 로드리고가 로드리를 이겨내고', [['로드리고', '로드리고'], ['로드리', '킴']])).toBe('측면 크로스, 로드리고가 킴을 이겨내고');
  });
});

describe('newbie-13: a half-time change is one the manager made at half time', () => {
  const user = sideOf('mine', 0, true);
  const opp = sideOf('them', 1, false);
  const fixture: Fixture = { id: 'v1291-ht', round: 1, homeTeamId: 'mine', awayTeamId: 'them', played: false };

  it('automatic second-half subs do not count, a new tactic does', () => {
    let autoSubbed = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const rng = rngOf(seed * 7);
      const ht = simulateFirstHalf({ fixture, homeClub: user.club, awayClub: opp.club, homeRoster: user.ctx.starters, awayRoster: opp.ctx.starters, userContext: user.ctx, rng });
      const same = simulateSecondHalf({ halftime: ht, homeClub: user.club, awayClub: opp.club, homeRoster: user.ctx.starters, awayRoster: opp.ctx.starters, userContext: user.ctx, rng: rngOf(seed) });
      autoSubbed += same.events.filter((e) => e.type === 'sub' && e.teamId === 'mine' && e.subInName).length;
      expect(same.halftimeAdjusted).toBe(false);
      expect(same.events.some((e) => e.isUserTeam && e.description.startsWith('하프타임 전술 지시'))).toBe(false);
      const changed = simulateSecondHalf({ halftime: ht, homeClub: user.club, awayClub: opp.club, homeRoster: user.ctx.starters, awayRoster: opp.ctx.starters, userContext: { ...user.ctx, tactic: 'gegenpressing' }, rng: rngOf(seed) });
      expect(changed.halftimeAdjusted).toBe(true);
      expect(changed.events.find((e) => e.description.startsWith('하프타임 전술 지시'))?.description).toContain('압박');
    }
    expect(autoSubbed).toBeGreaterThan(0);
  });
});

describe('solo-18 / modes-14 / critic-11: the half-time coach fits the score, the opponent and the man coming on', () => {
  const xi = (() => {
    const slots = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'ST', 'RW'];
    const used = new Set<string>();
    return slots.map((sub) => {
      const p = ACTIVE_PLAYERS.filter((x) => !used.has(x.id) && x.mainPositions[0] === sub && x.ovr <= 82)[4];
      used.add(p.id);
      return p;
    });
  })();
  const pickBench = (seed: number): Player[] => {
    const rng = rngOf(seed);
    const ids = new Set(xi.map((p) => p.id));
    const out: Player[] = [];
    while (out.length < 5) {
      const p = ACTIVE_PLAYERS[Math.floor(rng() * ACTIVE_PLAYERS.length)];
      if (p.position === 'GK' || ids.has(p.id) || p.ovr < 76 || p.ovr > 86) continue;
      ids.add(p.id);
      out.push(p);
    }
    return out;
  };
  const tactics = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'] as const;
  const recsFor = (bench: Player[], oppTactic: (typeof tactics)[number], userGoals: number, oppGoals: number) =>
    buildHalftimeCoachRecommendations({
      starters: xi, bench, formation: '4-2-3-1', oppTactic, userGoals, oppGoals,
      staminaByPlayerId: Object.fromEntries(xi.map((p, i) => [p.id, 62 + ((i * 7) % 24)])),
      firstHalfEvents: [], disabledBenchIds: new Set(), managerTraitId: null,
    });

  it('behind: no attacker makes way for a holder, a chase card is an attacker, one card attacks when the bench can', () => {
    let chased = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const bench = pickBench(seed);
      for (const oppTactic of tactics) {
        const recs = recsFor(bench, oppTactic, 0, 1);
        for (const r of recs) {
          expect(isAttackingResource(r.outPlayer) && !isAttackingResource(r.inPlayer)).toBe(false);
          if (r.badge === '추격 카드') {
            chased += 1;
            expect(isAttackingResource(r.inPlayer)).toBe(true);
            expect(r.inPlayer.att).toBeGreaterThan(r.outPlayer.att);
          }
          expect(r.badge).not.toBe('리드 지키기');
        }
        expect(new Set(recs.map((r) => r.inPlayer.id)).size).toBe(recs.length);
        expect(new Set(recs.map((r) => r.outPlayer.id)).size).toBe(recs.length);
      }
    }
    expect(chased).toBeGreaterThan(20);
    const striker = ACTIVE_PLAYERS.find((p) => p.mainPositions[0] === 'ST' && p.ovr === 86 && !xi.includes(p));
    const holders = ACTIVE_PLAYERS.filter((p) => p.mainPositions[0] === 'CB' && p.ovr >= 87 && !xi.includes(p)).slice(0, 4);
    if (!striker) throw new Error('no striker');
    for (const oppTactic of tactics) {
      expect(recsFor([...holders, striker], oppTactic, 0, 1).some((r) => r.inPlayer.id === striker.id)).toBe(true);
    }
  });

  it('ahead: the opponent comes out, so no card says it sits deep and no card opens the back', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      for (const oppTactic of tactics) {
        for (const r of recsFor(pickBench(seed), oppTactic, 1, 0)) {
          expect(r.reason).not.toContain('내려앉');
          expect(r.badge).not.toBe('밀집 수비 뚫기');
          if (r.outPlayer.position === 'DF') expect(r.inPlayer.position === 'DF' || r.inPlayer.mainPositions[0] === 'CDM').toBe(true);
          if (r.reason.includes('뒤를 단단히')) expect(isAttackingResource(r.inPlayer)).toBe(false);
        }
      }
    }
  });

  it('the coach calls a tactic by the name on its button', () => {
    for (const oppTactic of tactics) {
      for (const [mine, theirs] of [[0, 1], [1, 0], [0, 0]]) {
        const { hint } = buildHalftimeTacticalHint({
          userTactic: 'balanced', oppTactic, userFormation: '4-3-3', oppFormation: '4-2-3-1',
          userGoals: mine, oppGoals: theirs, userXg: 0.6, oppXg: 1.4,
        });
        for (const long of ['게겐프레싱', '선수비 후역습', '측면 공략']) expect(hint).not.toContain(long);
        for (const m of hint.matchAll(/\[([^\]]+)\]/g)) expect(TACTIC_LIST.map((t) => t.shortName)).toContain(m[1]);
      }
    }
  });
});

/* ---------- v12.91 the season flow ---------- */

function newSeason(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  return gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
}

/** Clears every window a skipped round can leave open, so the next round can be played. */
function clearWindows(st: GameState): GameState {
  if (!st.season) return st;
  const { managerEvents } = st.season;
  return {
    ...st,
    season: {
      ...st.season,
      pendingKickoffBriefing: false,
      pendingInjuryAlerts: [],
      pendingAwakeningAlerts: [],
      pendingPremonitionAlerts: [],
      transferMarket: { ...st.season.transferMarket, isOpen: false },
      managerEvents: managerEvents ? { ...managerEvents, activeEvent: null, lastResolution: null } : managerEvents,
    },
  };
}

const USER = 'user_club';

describe('solo-20 · modes-10 — one picker names the opponent eleven', () => {
  let state: GameState;
  beforeAll(() => {
    state = clearWindows(newSeason());
  });

  it('the eleven shown before the match are the eleven the match was played with', () => {
    let checked = 0;
    let st = state;
    for (let round = 0; round < 12; round += 1) {
      const season = st.season;
      if (!season) throw new Error('no season');
      const userId = season.clubs.find((c) => c.isUser)?.id ?? USER;
      const fixture = season.fixtures.find((f) => f.round === season.currentRound + 1 && [f.homeTeamId, f.awayTeamId].includes(userId));
      const cupPending = Boolean(season.cup?.pendingStage);
      const oppId = fixture?.homeTeamId === userId ? fixture.awayTeamId : fixture?.homeTeamId;
      const club = season.clubs.find((c) => c.id === oppId);
      const shown = resolveOpponentMatchdayRoster({ season, competition: 'league', club, userStarters: st.starters, userBench: st.bench });
      const next = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
      const result = next.season?.lastUserMatch;
      if (!cupPending && result && club && result.fixtureId === fixture?.id) {
        const cameOn = new Set(result.events.filter((e) => e.type === 'sub').map((e) => e.subInName));
        const started = result.playerRatings.filter((r) => r.teamId === club.id && !cameOn.has(r.playerName)).map((r) => r.playerId);
        expect(new Set(shown.slice(0, 11).map((p) => p.id))).toEqual(new Set(started.slice(0, 11)));
        checked += 1;
      }
      st = clearWindows(next);
    }
    expect(checked).toBeGreaterThan(6);
  });

  it('no screen picks its own opponent eleven any more', () => {
    const src = import.meta.glob('../components/{league,ucl}/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const users = Object.entries(src).filter(([, code]) => code.includes('resolveOpponentMatchdayRoster(')).map(([path]) => path.split('/').pop());
    expect(users.sort()).toEqual(['LiveMatchBroadcast.tsx', 'SeasonDashboard.tsx', 'UclDashboard.tsx']);
    for (const [path, code] of Object.entries(src)) expect(code, path).not.toContain('prepareAiClubLineupForMatch(');
  });
});

describe('modes-12 — the blind room never names the opponent tactic', () => {
  it('shows 전술 비공개 until it is open', () => {
    const { club, all } = sideOf('opp', 1, false);
    const draw = (tacticHidden: boolean) =>
      renderToStaticMarkup(
        createElement(GameProvider, null, createElement(OpponentPitchView, { opponent: { ...club, defaultTactic: 'gegenpressing' }, roster: all, tacticHidden, isolateFromGameContext: true })),
      );
    expect(draw(true)).toContain('전술 비공개');
    expect(draw(true)).not.toContain('· 압박');
    expect(draw(false)).toContain('· 압박');
  });

  it('the match room hides it at every place it draws the opponent pitch', async () => {
    const code = (await import('../components/league/MatchDayTacticsRoom.tsx?raw')).default as string;
    const drawn = code.match(/<OpponentPitchView\b/g) ?? [];
    expect(drawn.length).toBeGreaterThan(0);
    expect(code.match(/tacticHidden=\{Boolean\(blindOpponentStatus\)\}/g)).toHaveLength(drawn.length);
  });
});

describe('solo-10 — a skipped match says when the assistant changed the tactic', () => {
  it('names the change on the result, and not on the player\'s own pick or with the switch off', () => {
    const play = (from: GameState, tweak: (s: NonNullable<GameState['season']>) => NonNullable<GameState['season']>) => {
      let st = from;
      const seen: { round: number; from?: TacticId; played: TacticId }[] = [];
      for (let i = 0; i < 12; i += 1) {
        if (!st.season) break;
        st = gameReducer({ ...st, season: tweak(st.season) }, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
        const m = st.season?.lastUserMatch;
        const userId = st.season?.clubs.find((c) => c.isUser)?.id;
        if (m) seen.push({ round: m.round, from: m.coachVariedFrom, played: m.homeTeamId === userId ? m.homeTactic : m.awayTactic });
        st = clearWindows(st);
      }
      return seen;
    };
    const base = clearWindows(newSeason());
    const auto = play(base, (s) => ({ ...s, defaultTactic: 'possession' }));
    const varied = auto.filter((m) => m.played !== 'possession');
    expect(varied.length).toBeGreaterThan(0);
    for (const m of auto) expect(m.from).toBe(m.played === 'possession' ? undefined : 'possession');
    const off = play(base, (s) => ({ ...s, defaultTactic: 'possession', skipAutoVariation: false }));
    expect(off.every((m) => m.from === undefined && m.played === 'possession')).toBe(true);
    const own = play(base, (s) => ({ ...s, defaultTactic: 'possession', nextMatchTactic: 'counter' }));
    expect(own.every((m) => m.from === undefined && m.played === 'counter')).toBe(true);
    expect(coachVariationLine('possession', 'balanced')).toBe('기본 전술 점유율이 읽혀 코치가 전술을 밸런스로 바꿨습니다.');
  });
});

describe('textB-3 — an awakened man has no premonition window left', () => {
  it('the reducer drops his alert in the same match, like multiplayer', async () => {
    const [single, multi] = await Promise.all([
      import('../store/GameContext.tsx?raw').then((m) => m.default),
      import('../engine/mpLeagueEngine.ts?raw').then((m) => m.default),
    ]);
    const block = single.slice(single.indexOf('const awakenedId = awakeningResult.awakenedPlayer.id;')).slice(0, 1400);
    expect(block).toMatch(/nextPendingPremonitionAlerts = nextPendingPremonitionAlerts\.filter\(\(a\) => a\.playerId !== awakenedId\)/);
    expect(multi).toMatch(/nextPendingPremonitionAlerts\.filter\(\s*\(a\) => a\.playerId !== pid/);
  });

  it('over a skipped season no man awakened keeps a sign saying how to awaken', () => {
    let st = clearWindows(newSeason());
    for (let i = 0; i < 36 && st.season && st.season.currentRound < st.season.totalRounds; i += 1) {
      st = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
      const awake = new Set((st.season?.pendingAwakeningAlerts ?? []).map((a) => a.playerId));
      for (const a of st.season?.pendingPremonitionAlerts ?? []) expect(awake.has(a.playerId)).toBe(false);
      st = clearWindows(st);
    }
  });
});

describe('textB-1 — no hook runs after an early return', () => {
  it('the rules-of-hooks lint is clean over the whole source', async () => {
    const processModule = 'node:child_process';
    const { execFileSync } = (await import(/* @vite-ignore */ processModule)) as {
      execFileSync: (file: string, args: string[], options: { encoding: 'utf8' }) => string;
    };
    const run = () => execFileSync('node_modules/.bin/oxlint', ['--react-plugin', '-A', 'all', '-D', 'react/rules-of-hooks', 'src'], { encoding: 'utf8' });
    expect(run).not.toThrow();
  });
});

describe('solo-8 · modes-6 · textB-8 — the match record lines', () => {
  it('a save line about the keeper wears the keeper\'s badge, a stopped chance the shooter\'s', () => {
    expect(displayTeamIdForEvent({ type: 'save', teamId: 'h', scorerName: '손흥민', description: '손흥민의 슛, 골키퍼 선방' }, 'h', 'a')).toBe('a');
    expect(displayTeamIdForEvent({ type: 'save', teamId: 'h', description: '조던 픽포드, 결정적인 선방!' }, 'h', 'a')).toBe('h');
  });
  it('the live feed tags the tactic line 전술, not 찬스', async () => {
    const board = (await import('../components/common/SoloLiveScoreboard.tsx?raw')).default as string;
    const ticker = (await import('../components/multiplayer/league/MpLiveTicker.tsx?raw')).default as string;
    expect(board).toMatch(/kind: 'tactic' as const,\s*text: readMatchLine\(result\.aiPreMatchCounter\.headline\)/);
    expect(ticker).toContain("tactic: '전술'");
  });

  it('an old save reads the old head in plain words', () => {
    expect(readMatchLine('[전술 파훼 발동] 역습으로 맞섭니다')).toBe('상대가 전술을 읽었습니다 · 역습으로 맞섭니다');
    expect(readMatchLine('골! 손흥민')).toBe('골! 손흥민');
  });
});

describe('newbie-5 · critic-3 — short numbers in narrow cells', () => {
  it('possession has no percent sign and xG one decimal', () => {
    const h = sideOf('home', 0, true);
    const a = sideOf('away', 1, false);
    const fixture: Fixture = { id: 'f', round: 14, homeTeamId: 'home', awayTeamId: 'away', played: false } as Fixture;
    const match = { ...simulateMatch(fixture, h.club, a.club, xiOf(0), xiOf(1), h.ctx, rngOf(3)), homePossession: 59, homeXg: 1.904, awayXg: 0.85, coachVariedFrom: 'counter' as const };
    const html = renderToStaticMarkup(createElement(MatchReportPanel, { match, clubsById: { home: h.club, away: a.club }, myTeamId: 'home' }));
    expect(html).toContain('59:41');
    expect(html).toMatch(/1\.9:0\.[89]/);
    expect(html).not.toContain('59%');
    expect(html).toContain('기본 전술 역습이 읽혀 코치가 전술을 점유율로 바꿨습니다.');
    expect(html).toContain('직전 경기 · 14라운드');
  });
});

describe('critic-11 — one name per tactic', () => {
  it('coach cards and matchup words use the button names', () => {
    const names = TACTIC_LIST.map((t) => t.shortName);
    for (const coach of Object.values(STAFF_COACHES)) {
      if (!coach.tacticId) continue;
      expect(coach.effectSummary.startsWith(`${TACTIC_LIST.find((t) => t.id === coach.tacticId)?.shortName} 전술`)).toBe(true);
    }
    for (const t of TACTIC_LIST) {
      if (t.id === 'balanced') continue;
      expect(names).toContain(t.strongAgainst);
      expect(names).toContain(t.weakAgainst);
    }
  });
});

describe('critic-20 — the scoreboard shirt is the shirt on the pitch', () => {
  it('a clash switches the away shirt and the board reads the same colours', async () => {
    const kits = resolveMatchKitColors('#034694', '#ffffff', '#0a4aa0', '#dc2626');
    expect(kits.awaySwitched).toBe(true);
    const code = (await import('../components/league/LiveMatchBroadcast.tsx?raw')).default as string;
    expect(code).toContain('primaryColor={pitchKits.home.primary}');
    expect(code).toContain('primaryColor={pitchKits.away.primary}');
  });
});

describe('story-13 — how the tie was settled', () => {
  const leg = (extra?: Partial<MatchResult['extraTime']>) => ({ homeTeamId: 'user', awayTeamId: 'mil', ...(extra ? { extraTime: extra } : {}) }) as unknown as MatchResult;
  it('names away goals and extra time, and stays silent on a plain win', async () => {
    const { USER_CLUB_ID } = await import('../engine/matchEngine');
    const tie = (a: number, b: number, extra?: Partial<MatchResult['extraTime']>) =>
      ({ stage: 'r16', teamAId: USER_CLUB_ID, teamBId: 'mil', aggTeamA: a, aggTeamB: b, leg1: leg(), leg2: { ...leg(extra), homeTeamId: USER_CLUB_ID } }) as unknown as UclKnockoutTie;
    // the score and how it was settled are two lines of the window, so a shoot-out score is never split
    const read = (t: UclKnockoutTie) => {
      const { scoreText, decidedText } = formatTieSummary(t, {}, '내팀');
      return [scoreText, decidedText];
    };
    expect(read(tie(5, 5))).toEqual(['합산 5 : 5', '원정 다득점']);
    expect(read(tie(4, 3, { homeEtGoals: 1 } as never))).toEqual(['합산 4 : 3', '연장 승']);
    expect(read(tie(4, 3))).toEqual(['합산 4 : 3', null]);
    expect(read(tie(4, 4, { penalties: { homePenGoals: 4, awayPenGoals: 2 } } as never))).toEqual(['합산 4 : 4', '승부차기 4-2']);
  });
});

describe('solo-18 — a second leg is read on aggregate', () => {
  it('1-0 up on the night after a 0-3 first leg still asks for goals', () => {
    const ht = {
      isUserHome: true, homeGoals: 1, awayGoals: 0, homeXg: 0.7, awayXg: 0.4,
      homeTactic: 'balanced', awayTactic: 'counter', homeFormation: '4-3-3', awayFormation: '4-3-3',
      userTacticAtKickoff: 'balanced', userFormationAtKickoff: '4-3-3',
    } as unknown as LiveHalftimeState;
    const night = readHalftimeHint(ht);
    const tie = readHalftimeHint({ ...ht, aggHomeBeforeMatch: 0, aggAwayBeforeMatch: 3 });
    const behind = readHalftimeHint({ ...ht, homeGoals: 1, awayGoals: 3 });
    expect(night?.hint).not.toBe(tie?.hint);
    // tonight's score and the tie's are told apart; what he asks for follows the tie
    expect(tie?.hint).toContain('오늘은 1:0으로 앞서지만 합산 1:3으로 아직 뒤져 있습니다.');
    expect(tie?.hint).toContain('공격 조커를 넣');
    expect(behind?.hint).toContain('공격 조커를 넣');
    expect(tie?.recommendedTactic).toBe(behind?.recommendedTactic);
    expect(tie?.hint).not.toContain('수비를 두텁게');
  });
});
