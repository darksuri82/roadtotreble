import { describe, expect, it } from 'vitest';
import gameContextSrc from '../store/GameContext.tsx?raw';
import uclFastSimSrc from '../components/ucl/UclLeaguePhaseFastSimModal.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import fullTimeCardSrc from '../components/league/FullTimeCard.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import { formatFormationShort } from '../data/formations';
import { leagueShortLabel } from '../data/leagueShortLabels';
import { computeSeasonAwards } from '../engine/awardsEngine';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { filterPoolByForm, renderForm } from '../engine/cupTitleRaceNews';
import { TITLE_ARTICLE_TEMPLATES } from '../data/cupTitleRaceTemplates';
import { ACTIVE_PLAYERS, buildAiClubRoster, getLeagueById } from '../engine/dataLoader';
import { computeInterventionImpacts, INTERVENTION_MERGE_MIN } from '../engine/interventionImpactEngine';
import {
  resimulateRemainingSecondHalf,
  simulateFirstHalf,
  simulateMatch,
  simulateSecondHalf,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import {
  computeTitleOddsSnapshot,
  formatUclDomesticRecordSummary,
  normalizeLegacyDomesticSummary,
} from '../engine/oddsEngine';
import {
  isWideBackOverlapOn,
  OVERLAP_RUN_CUT_INSIDE_MIN_WIDE,
  OVERLAP_RUN_PAST_BALL_MAX,
} from '../engine/pitchTacticalAiEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import { evaluateStoryChecklist, hydrateStoryScenarioBundle } from '../engine/storyModeEngine';
import { loadStoryScenarioBundle } from '../data/story/storyRegistry';
import {
  buildExtraTimeCoachBriefing,
  buildHalftimeTacticalHint,
  getBestCounterFormation,
  getBestCounterTactic,
} from '../engine/tacticEngine';
import { groupScorerEntries } from '../engine/teamStoryEngine';
import type { SeasonState } from '../types/game';
import type { Club, Fixture, MatchEvent, PlayerSeasonStats, StandingRow } from '../types/league';
import type { Player, SubPosition } from '../types/player';
import { splitRecordNameTag } from '../types/player';
import { formatManagerTitle } from '../utils/managerTitle';
import { displayTeamIdForEvent } from '../utils/matchEventTeam';
import { formatPitchPlayerShortName } from '../utils/playerShortName';

function rngOf(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function pickStarters(): Player[] {
  const slots = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'LW', 'ST', 'RW'] as const;
  const used = new Set<string>();
  return slots.map((sub) => {
    const p = ACTIVE_PLAYERS.find((x) => !used.has(x.id) && x.mainPositions.includes(sub));
    if (!p) throw new Error(`no ${sub}`);
    used.add(p.id);
    return p;
  });
}

function row(teamId: string, points: number, played: number): StandingRow {
  const won = Math.floor(points / 3);
  const drawn = points - won * 3;
  return {
    teamId,
    teamName: teamId,
    shortName: teamId.slice(0, 3).toUpperCase(),
    primaryColor: '#111111',
    secondaryColor: '#ffffff',
    isUser: false,
    played,
    won,
    drawn,
    lost: Math.max(0, played - won - drawn),
    goalsFor: 50,
    goalsAgainst: 30,
    goalDifference: 20,
    points,
    form: ['W', 'D', 'W', 'L', 'W'],
  };
}

let seq = 0;
function seasonStats(over: Partial<PlayerSeasonStats>): PlayerSeasonStats {
  seq += 1;
  const appearances = over.appearances ?? 30;
  const avgRating = over.avgRating ?? 6.8;
  return {
    playerId: `bx${seq}`,
    playerName: `선수${seq}`,
    teamId: `t${seq % 4}`,
    teamName: 'T',
    teamShortName: 'T',
    teamPrimaryColor: '#111',
    teamSecondaryColor: '#222',
    isUserTeam: false,
    position: 'MF',
    mainPositions: ['CM'],
    ovr: 80,
    appearances,
    starts: appearances,
    subAppearances: 0,
    minutesPlayed: appearances * 90,
    goals: 0,
    assists: 0,
    xgSum: 0,
    cleanSheets: 0,
    momCount: 0,
    ratingSum: avgRating * appearances,
    avgRating,
    positionCounts: {},
    isLegend: false,
    ...over,
  };
}

function ev(partial: Partial<MatchEvent> & Pick<MatchEvent, 'minute' | 'type' | 'teamId'>): MatchEvent {
  return { half: partial.minute > 45 ? 2 : 1, ...partial } as MatchEvent;
}

function agentOf(over: {
  sub: SubPosition;
  x: number;
  y: number;
  slotIndex: number;
  running?: boolean;
}): PlayerAgentState {
  return {
    isHome: true,
    x: over.x,
    y: over.y,
    vx: 0,
    vy: 0,
    slotIndex: over.slotIndex,
    offBallIntent: over.running ? 'overlap_run' : null,
    profile: { subPosition: over.sub, overlapBias: 0.5 },
  } as unknown as PlayerAgentState;
}

describe('v12.88 the other side is rated as the men who played', () => {
  it('1. opponent ratings are the XI plus the subs who came on (990 minutes), and the skip path rates eleven', () => {
    const epl = getLeagueById('epl');
    const st = pickStarters();
    const chem = calculateChemistry('4-3-3', st, 'possession', 'halftime_wizard');
    const ratings = calculateTeamRatings('4-3-3', st, chem.total, 'halftime_wizard');
    const userClub: Club = {
      id: USER_CLUB_ID,
      name: 'T',
      shortName: 'TST',
      primaryColor: '#10b981',
      secondaryColor: '#0f172a',
      formation: '4-3-3',
      defaultTactic: 'possession',
      att: ratings.att,
      mid: ratings.mid,
      def: ratings.def,
      topScorers: ['', '', ''],
      isUser: true,
    };
    for (let ci = 0; ci < 2; ci += 1) {
      const aiClub = epl.clubs[ci];
      const xi = buildAiClubRoster(aiClub, 'epl');
      const usedIds = new Set([...xi, ...st].map((p) => p.id));
      const bench = ACTIVE_PLAYERS.filter((p) => !usedIds.has(p.id)).slice(ci * 7, ci * 7 + 7);
      const aiRoster = [...xi.slice(0, 11), ...bench];
      for (let seed = 1; seed <= 2; seed += 1) {
        const fixture: Fixture = { id: `v1288-${ci}-${seed}`, round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: aiClub.id, played: false };
        const uc = {
          userClubId: USER_CLUB_ID,
          starters: st,
          formation: '4-3-3' as const,
          tactic: 'possession' as const,
          chemistry: chem.total,
          ratings,
          managerTraitId: 'halftime_wizard' as const,
        };
        const rng = rngOf(seed * 97 + ci);
        const ht = simulateFirstHalf({ fixture, homeClub: userClub, awayClub: aiClub, homeRoster: st, awayRoster: aiRoster, userContext: uc, rng });
        const full = simulateSecondHalf({ halftime: ht, homeClub: userClub, awayClub: aiClub, homeRoster: st, awayRoster: aiRoster, userContext: uc, rng });
        const opp = full.playerRatings.filter((r) => r.teamId === aiClub.id);
        const subs = full.aiHalftimeAdjustment?.subsMade.length ?? 0;
        expect(opp.length).toBe(11 + subs);
        expect(opp.reduce((a, r) => a + r.minutesPlayed, 0)).toBe(990);
        expect(opp.filter((r) => r.isSub).length).toBe(subs);
        const skip = simulateMatch(fixture, userClub, aiClub, st, aiRoster, { ...uc }, rngOf(seed));
        expect(skip.playerRatings.filter((r) => r.teamId === aiClub.id).length).toBe(11);
      }
    }
  });
});

describe('v12.88 season records read as they happened', () => {
  it('2. a scorer’s goals sit together and a cut list says what it left out', () => {
    expect(groupScorerEntries(["고든 50'", "고든 55'", "이삭 70'", "반스 80'", "머피 88'"], 3)).toEqual([
      "고든 50' 55'",
      "이삭 70'",
      "반스 80' 외 1골",
    ]);
    expect(groupScorerEntries(["살라 45+2'", "살라 90'"])).toEqual(["살라 45+2' 90'"]);
    expect(groupScorerEntries(['자책골'])).toEqual(['자책골']);
  });

  it('3. Best XI: a star right-back who also plays left-back lands at right-back, not in the left-back slot', () => {
    const star = seasonStats({ position: 'DF', mainPositions: ['RB', 'LB'], avgRating: 8.2, momCount: 8, assists: 9 });
    const lb = seasonStats({ position: 'DF', mainPositions: ['LB'], avgRating: 6.9 });
    const pool = [
      star,
      lb,
      seasonStats({ position: 'GK', mainPositions: ['GK'] }),
      seasonStats({ position: 'DF', mainPositions: ['CB'] }),
      seasonStats({ position: 'DF', mainPositions: ['CB'] }),
      seasonStats({ position: 'MF', mainPositions: ['CDM'] }),
      seasonStats({ position: 'MF', mainPositions: ['CM'] }),
      seasonStats({ position: 'MF', mainPositions: ['CAM'] }),
      seasonStats({ position: 'FW', mainPositions: ['LW'] }),
      seasonStats({ position: 'FW', mainPositions: ['ST'] }),
      seasonStats({ position: 'FW', mainPositions: ['RW'] }),
    ];
    const map: Record<string, PlayerSeasonStats> = {};
    for (const p of pool) map[`${p.teamId}:${p.playerId}`] = p;
    const standings = [0, 1, 2, 3].map((i) => ({ teamId: `t${i}` })) as unknown as StandingRow[];
    const aw = computeSeasonAwards(map, standings, 38);
    expect(aw.bestXi.find((e) => e.slotIndex === 4)?.stats.playerId).toBe(star.playerId);
    expect(aw.bestXi.find((e) => e.slotIndex === 1)?.stats.playerId).toBe(lb.playerId);
  });

  it('4. title odds: a decided race marks the champion clinched and everyone else out; an open race marks nobody', () => {
    const clubs = getLeagueById('epl').clubs;
    const decided = clubs.map((c, i) => row(c.id, i === 0 ? 90 : 70 - i, 35));
    const snap = computeTitleOddsSnapshot({ round: 35, totalRounds: 38, clubs, standings: decided, userTeamId: clubs[0].id });
    const all = [...snap.entries, ...(snap.trackedEntries ?? [])];
    expect(all.find((e) => e.teamId === clubs[0].id)?.isClinched).toBe(true);
    for (const e of all.filter((x) => x.teamId !== clubs[0].id)) expect(e.isEliminated).toBe(true);
    const open = clubs.map((c, i) => row(c.id, 24 - Math.min(i, 8), 10));
    const snapOpen = computeTitleOddsSnapshot({ round: 10, totalRounds: 38, clubs, standings: open, userTeamId: clubs[0].id });
    expect(snapOpen.entries.some((e) => e.isClinched)).toBe(false);
  });

  it('5. news form is counts (last five), and slump-only lines stay out of a club in form', () => {
    expect(renderForm(['L', 'W', 'W', 'W', 'D', 'D'])).toBe('3승 2무');
    expect(renderForm(['W', 'L', 'D', 'L', 'W'])).toBe('2승 1무 2패');
    expect(renderForm([])).toBe('기록 없음');
    const pool = TITLE_ARTICLE_TEMPLATES.chaser_closing;
    expect(filterPoolByForm(pool, ['D', 'W', 'W', 'W', 'D']).some((t) => t.id === 'trc-a-chs-2')).toBe(false);
    expect(filterPoolByForm(pool, ['L', 'W', 'L', 'W', 'D']).some((t) => t.id === 'trc-a-chs-2')).toBe(true);
  });
});

describe('v12.88 labels a player reads', () => {
  it('6. domestic record on odds cards says 경기당 N점, not PPG', () => {
    const s = formatUclDomesticRecordSummary({
      leagueId: 'epl',
      domesticRank: 1,
      domesticPoints: 91,
      domesticPlayed: 38,
      domesticGoalDiff: 53,
      isDomesticChampion: true,
    });
    expect(s).toBe('EPL 1위 · 경기당 2.39점 · +53');
    expect(s).not.toContain('PPG');
    // a snapshot saved before the change reads in the new form
    expect(normalizeLegacyDomesticSummary('분데스 1위 · PPG 2.65 · +76')).toBe('분데스 1위 · 경기당 2.65점 · 득실\u00A0+76');
    expect(normalizeLegacyDomesticSummary(undefined)).toBeUndefined();
  });

  it('7. record names split into name and era tag; formation ids read as short labels', () => {
    expect(splitRecordNameTag('라울 (00s)')).toEqual({ base: '라울', tag: '00s' });
    expect(splitRecordNameTag('호날두 (CL)')).toEqual({ base: '호날두', tag: 'CL' });
    expect(splitRecordNameTag('케인')).toEqual({ base: '케인', tag: null });
    expect(formatFormationShort('4-4-2-diamond')).toBe('4-4-2◇');
    expect(formatFormationShort('3-5-2-dm')).toBe('3-5-2 DM');
    expect(formatFormationShort('4-3-3')).toBe('4-3-3');
  });

  it('8. manager title never doubles 감독; one league spelling; short names fall back to the family name', () => {
    expect(formatManagerTitle('신임 감독')).toBe('신임 감독');
    expect(formatManagerTitle('홍길동')).toBe('홍길동 감독');
    expect(formatManagerTitle('  ')).toBe('감독');
    expect(leagueShortLabel('seriea')).toBe('세리에 A');
    expect(leagueShortLabel('unknown')).toBe('');
    expect(formatPitchPlayerShortName('트렌트 알렉산더-아널드', 6)).toBe('아널드');
    expect(formatPitchPlayerShortName('손흥민', 6)).toBe('손흥민');
  });

  it('9. a save wears the shooting side’s badge on every timeline', () => {
    expect(displayTeamIdForEvent({ type: 'save', teamId: 'home' }, 'home', 'away')).toBe('away');
    expect(displayTeamIdForEvent({ type: 'save', teamId: 'away' }, 'home', 'away')).toBe('home');
    expect(displayTeamIdForEvent({ type: 'goal', teamId: 'home' }, 'home', 'away')).toBe('home');
  });

  it('10. 0304 Arsenal before a ball is kicked reads 아직 경기 전, not 무패 행진 중', async () => {
    const bundle = await loadStoryScenarioBundle('0304_arsenal');
    const hydrated = hydrateStoryScenarioBundle(bundle);
    const season = {
      currentRound: 0,
      totalRounds: 38,
      standings: [{ ...row(USER_CLUB_ID, 0, 0), isUser: true }, row('rival', 0, 0)],
      allPlayerStats: {},
      cupPlayerStats: {},
      uclPlayerStats: {},
      cup: null,
      ucl: null,
      awakenedPlayers: {},
    } as unknown as SeasonState;
    const res = evaluateStoryChecklist({
      storyMode: hydrated.runtimeState,
      season,
      starters: hydrated.userStarters,
      bench: hydrated.userBench,
    });
    expect(res.items[1].progressText).toBe('아직 경기 전');
  });
});

describe('v12.88 coach advice', () => {
  it('11. half-time hint: when the counter he would be told to play is what he already plays, it says keep', () => {
    const oppTactic = 'possession' as const;
    const oppFormation = '4-3-3' as const;
    const hint = buildHalftimeTacticalHint({
      userTactic: getBestCounterTactic(oppTactic),
      oppTactic,
      userFormation: getBestCounterFormation(oppFormation),
      oppFormation,
      userGoals: 0,
      oppGoals: 1,
      userXg: 0.3,
      oppXg: 1.1,
    }).hint;
    expect(hint).toContain('유지');
    expect(hint).not.toContain('전환');
  });

  it('12. extra-time briefing: one short summary line, and a bench penalty taker is named only when he beats the fifth on the pitch', () => {
    const pk = (p: Player) => p.att * 0.65 + p.ovr * 0.35;
    const outfield = ACTIVE_PLAYERS.filter((p) => p.position !== 'GK').sort((a, b) => pk(b) - pk(a));
    const gk = ACTIVE_PLAYERS.find((p) => p.position === 'GK');
    if (!gk) throw new Error('no GK');
    const brief = (starters: Player[], bench: Player[]) =>
      buildExtraTimeCoachBriefing({
        stage: 'before_et1',
        starters,
        bench,
        formation: '4-3-3',
        oppTactic: 'balanced',
        userAggGoals: 1,
        oppAggGoals: 1,
        staminaByPlayerId: Object.fromEntries([...starters, ...bench].map((p) => [p.id, 90])),
        eventsSoFar: [],
        disabledBenchIds: new Set(),
        subsRemaining: 2,
        managerTraitId: null,
      });
    const strongXi = [gk, ...outfield.slice(0, 10)];
    const weak = brief(strongXi, [outfield[outfield.length - 1]]);
    expect(weak.summaryLine.startsWith('교체 +1장 · 잔여 2장 · 동점 · 승부차기 대비')).toBe(true);
    expect(weak.adviceLines.join(' ')).not.toContain('벤치의');
    const plainXi = [gk, ...outfield.slice(40, 50)];
    const strong = brief(plainXi, [outfield[0]]);
    expect(strong.adviceLines.join(' ')).toContain(`벤치의 ${outfield[0].name}`);
    expect(strong.recommendedPkKickers[0].name).toBe(outfield[0].name);
  });

  it('13. touchline calls under three minutes apart are one moment, and a call before the clock ticks reads 1’', () => {
    expect(INTERVENTION_MERGE_MIN).toBe(3);
    const items = computeInterventionImpacts({
      interventions: [
        { minute: 60, kind: 'tempo', label: '총공세' },
        { minute: 61, kind: 'focus', label: '측면' },
        { minute: 0, kind: 'encourage', label: '격려' },
      ],
      events: [ev({ minute: 70, type: 'goal', teamId: 'me' })],
      myTeamId: 'me',
      endMinute: 90,
    });
    const at60 = items.find((i) => i.minute === 60);
    expect(at60?.labels).toEqual(['총공세', '측면']);
    expect(items.some((i) => i.minute === 61)).toBe(false);
    expect(items.some((i) => i.minute === 0)).toBe(false);
    expect(items.some((i) => i.minute === 1)).toBe(true);
  });
});

describe('v12.88 the overlap carries on', () => {
  const state = { simTime: 10, overlapCall: null } as unknown as Pick<PitchSimState, 'simTime' | 'overlapCall'>;
  const carrierDepth = 0.7;

  it('14. a run under way carries on past the ball; a back who has not set off does not start from in front of it', () => {
    const carrier = agentOf({ sub: 'LW', x: 0.7, y: 0.28, slotIndex: 8 });
    const ahead = 0.7 + OVERLAP_RUN_PAST_BALL_MAX * 0.6;
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: ahead, y: 0.12, slotIndex: 1, running: true }), carrier, carrierDepth, false, 0)).toBe(true);
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: ahead, y: 0.12, slotIndex: 1 }), carrier, carrierDepth, false, 0)).toBe(false);
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: 0.7 + OVERLAP_RUN_PAST_BALL_MAX + 0.03, y: 0.12, slotIndex: 1, running: true }), carrier, carrierDepth, false, 0)).toBe(false);
  });

  it('15. the man on the ball cutting inside keeps a running overlap on, but does not start one', () => {
    const cutIn = agentOf({ sub: 'LW', x: 0.7, y: 0.5 - (OVERLAP_RUN_CUT_INSIDE_MIN_WIDE + 0.02), slotIndex: 8 });
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: 0.65, y: 0.12, slotIndex: 1, running: true }), cutIn, carrierDepth, false, 0)).toBe(true);
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: 0.65, y: 0.12, slotIndex: 1 }), cutIn, carrierDepth, false, 0)).toBe(false);
    const central = agentOf({ sub: 'LW', x: 0.7, y: 0.47, slotIndex: 8 });
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: 0.65, y: 0.12, slotIndex: 1, running: true }), central, carrierDepth, false, 0)).toBe(false);
    expect(isWideBackOverlapOn(state, agentOf({ sub: 'LB', x: 0.65, y: 0.12, slotIndex: 1, running: true }), cutIn, carrierDepth, true, 0)).toBe(false);
  });
});

describe('v12.88 screens', () => {
  it('16. the UCL league-phase fast sim holds manager events to the last round; the full skip asks twice', () => {
    expect(gameContextSrc).toContain('deferManagerEvents');
    expect(uclFastSimSrc).toContain('simulateSingleMatchInstant({ deferManagerEvents: true })');
    expect(uclDashboardSrc).toContain('TwoTapConfirmButton');
    expect(uclDashboardSrc).toContain('대회 끝까지 스킵');
    expect(uclDashboardSrc).toContain('내 경기 포함 자동 진행');
  });

  it('17. the broadcast holds the half-time / full-time line until the whistle, and the MOM line carries the era tag', () => {
    expect(liveBroadcastSrc).toContain('if (ev.minute < minute) return true;');
    expect(fullTimeCardSrc).toContain('MomNameRating'); // v15.6 the final whistle has a card of its own
    expect(seasonDashboardSrc).toContain('MomNameRating');
    expect(uclDashboardSrc).toContain('MomNameRating');
    for (const chip of ['하프타임', '연장 준비', '연장 하프타임', '승부차기']) expect(liveBroadcastSrc).toContain(chip);
  });
});

describe('v12.88 1v1 resim rates the other manager from his real sub minutes', () => {
  it('opponent auto-subs already played keep their minutes after a live change (990 total)', () => {
    const pool = ACTIVE_PLAYERS;
    const byPos = (pos: string) => pool.filter((p) => p.position === pos);
    const gks = byPos('GK');
    const dfs = byPos('DF');
    const mfs = byPos('MF');
    const fws = byPos('FW');
    const xiOf = (o: number): Player[] => [gks[o * 2], ...dfs.slice(o * 6, o * 6 + 4), ...mfs.slice(o * 6, o * 6 + 3), ...fws.slice(o * 6, o * 6 + 3)];
    const benchOf = (o: number): Player[] => [gks[o * 2 + 1], dfs[o * 6 + 4], dfs[o * 6 + 5], mfs[o * 6 + 3], mfs[o * 6 + 4], fws[o * 6 + 3], fws[o * 6 + 4]];
    const mk = (id: string, starters: Player[], bench: Player[], allowAutoSubs: boolean) => {
      const chem = calculateChemistry('4-3-3', starters, 'possession', 'halftime_wizard');
      const ratings = calculateTeamRatings('4-3-3', starters, chem.total, 'halftime_wizard', chem.slotSynergies);
      const club: Club = {
        id, name: id, shortName: id.slice(0, 3).toUpperCase(), primaryColor: '#10b981', secondaryColor: '#0f172a',
        formation: '4-3-3', defaultTactic: 'possession', att: 84, mid: 84, def: 84, topScorers: ['', '', ''], isUser: true,
      };
      const ctx = {
        userClubId: id, formation: '4-3-3' as const, tactic: 'possession' as const, starters, bench,
        chemistry: chem.total, ratings, slotSynergies: chem.slotSynergies, managerTraitId: 'halftime_wizard' as const,
        halftimeAdjusted: false, halftimeSubsMade: 0, halftimeSubIds: [], liveSubs: [], allowAutoSubs, opponentRank: 1,
        competition: 'ucl' as const,
      };
      return { club, ctx };
    };
    let checked = 0;
    for (let seed = 1; seed <= 12 && checked < 2; seed += 1) {
      const host = mk('mp-host', xiOf(0), benchOf(0), false);
      const guest = mk('mp-guest', xiOf(1), benchOf(1), true);
      const fixture: Fixture = { id: `v1288-pvp-${seed}`, round: 1, homeTeamId: host.club.id, awayTeamId: guest.club.id, played: false };
      const rng = rngOf(seed * 31);
      const ht = simulateFirstHalf({ fixture, homeClub: host.club, awayClub: guest.club, homeRoster: host.ctx.starters, awayRoster: guest.ctx.starters, userContext: host.ctx, opponentUserContext: guest.ctx, rng });
      const full = simulateSecondHalf({ halftime: ht, homeClub: host.club, awayClub: guest.club, homeRoster: host.ctx.starters, awayRoster: guest.ctx.starters, userContext: host.ctx, opponentUserContext: guest.ctx, rng });
      const guestSubs = full.events.filter((e) => e.type === 'sub' && Boolean(e.subInName) && e.teamId === guest.club.id && e.minute > 45 && e.minute < 88);
      if (guestSubs.length === 0) continue;
      const resim = resimulateRemainingSecondHalf({
        halftime: { ...ht, isUserHome: true }, currentResult: full, fromMinute: 88, newSubs: [], allSubsSoFar: [],
        homeClub: host.club, awayClub: guest.club, homeRoster: host.ctx.starters, awayRoster: guest.ctx.starters,
        userContext: host.ctx, opponentUserContext: guest.ctx, rng,
      });
      const opp = resim.playerRatings.filter((r) => r.teamId === guest.club.id);
      expect(opp.reduce((a, r) => a + r.minutesPlayed, 0)).toBe(990);
      for (const s of guestSubs) {
        const inRow = opp.find((r) => r.playerName === s.subInName);
        expect(inRow?.isSub).toBe(true);
        expect(inRow?.minutesPlayed).toBe(90 - s.minute);
      }
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
