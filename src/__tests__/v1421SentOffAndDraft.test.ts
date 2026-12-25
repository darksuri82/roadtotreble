import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { countDreamDraftPlayers, parseDreamDraft, serializeDreamDraft } from '../components/dream/dreamDraftSave';
import type { DreamDraftProgress } from '../components/dream/dreamDraftSave';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { LiveQuickPlayerPanel } from '../components/league/LiveStarterStrip';
import pitchSrc from '../components/league/PitchMatch2D.tsx?raw';
import { calculateChemistry } from '../engine/chemistryEngine';
import { buildAiClubRoster, generateClubRotationPlayer, getPlayerById, LEAGUES } from '../engine/dataLoader';
import { createPitchSimState, FIXED_DT, stepPitchSim, syncPitchSimConfig } from '../engine/pitchSimEngine';
import type { MatchEvent } from '../types/league';
import type { Player } from '../types/player';

const { id: LEAGUE, clubs } = LEAGUES[0];
const eleven = (club: number, taken: Player[] = []) =>
  buildAiClubRoster(clubs[club], LEAGUE, new Set(taken.map((p) => p.id))).slice(0, 11);
const HOME = eleven(0);
const AWAY = eleven(3, HOME);

describe('v14.2.1 the drafted Dream Match team', () => {
  const made = generateClubRotationPlayer({ club: clubs[5], leagueId: LEAGUE, subPosition: 'GK', rng: () => 0.42 });
  const other = generateClubRotationPlayer({ club: clubs[6], leagueId: LEAGUE, subPosition: 'GK', rng: () => 0.77 });
  const bench = eleven(7, [...HOME, ...AWAY]).slice(5, 10);
  const team: DreamDraftProgress = {
    opponentId: 'hist-1415-barca',
    clubName: '드림 FC',
    managerTraitId: null,
    formation: '4-3-3',
    tactic: 'balanced',
    leaguePool: [LEAGUE],
    starters: [made, ...HOME.slice(1)],
    bench,
    draft: { currentSlotType: 'bench', currentSlotIndex: 4, hasSpun: false, reels: [], completed: true },
  };
  /** What the versions before this one wrote: ids and nothing else. */
  const asBefore = (progress: DreamDraftProgress) =>
    JSON.stringify(JSON.parse(serializeDreamDraft(progress)), (_, v) => (v?.isGenerated ? v.id : v));

  it('comes back with the keeper the roulette made up, as he was', () => {
    expect(getPlayerById(made.id)).toBeUndefined();
    const back = parseDreamDraft(serializeDreamDraft(team))!;
    expect(back.draft.completed).toBe(true);
    expect(back.starters).toEqual(team.starters);
    expect(back.bench.map((p) => p!.id)).toEqual(bench.map((p) => p.id));
    // the others are still kept by their id alone
    expect(JSON.parse(serializeDreamDraft(team)).starterIds.slice(1)).toEqual(HOME.slice(1).map((p) => p.id));
  });

  it('keeps him on the wheel too', () => {
    const reels = [{ reelIndex: 0, isLegendSlot: false, club: clubs[6], leagueId: LEAGUE, candidates: [HOME[0], other] }];
    const drafting: DreamDraftProgress = {
      ...team,
      starters: [null, ...HOME.slice(1)],
      draft: { currentSlotType: 'starter', currentSlotIndex: 0, hasSpun: true, reels, completed: false },
    };
    const back = parseDreamDraft(serializeDreamDraft(drafting))!;
    expect(back.draft.reels[0].candidates).toEqual([HOME[0], other]);
  });

  it('a team lost before comes back but for him, and his place is drawn again', () => {
    const back = parseDreamDraft(asBefore(team))!;
    expect(back.starters.map((p) => p?.id ?? null)).toEqual([null, ...HOME.slice(1).map((p) => p.id)]);
    expect(countDreamDraftPlayers(back)).toBe(15);
    expect(back.draft).toEqual({ currentSlotType: 'starter', currentSlotIndex: 0, hasSpun: false, reels: [], completed: false });
  });

  it('a wheel spun for a later place is not used for his', () => {
    const reels = [{ reelIndex: 0, isLegendSlot: false, club: clubs[0], leagueId: LEAGUE, candidates: [HOME[9]] }];
    const starters = [made, ...HOME.slice(1, 9), null, null];
    const drafting: DreamDraftProgress = {
      ...team,
      starters,
      bench: Array(5).fill(null),
      draft: { currentSlotType: 'starter', currentSlotIndex: 9, hasSpun: true, reels, completed: false },
    };
    expect(parseDreamDraft(asBefore(drafting))!.draft).toMatchObject({ currentSlotIndex: 0, hasSpun: false, reels: [] });
    expect(parseDreamDraft(serializeDreamDraft(drafting))!.draft).toMatchObject({ currentSlotIndex: 9, hasSpun: true });
  });
});

describe('v14.2.1 a man sent off', () => {
  const side = (starters: Player[]) => ({
    formation: '4-3-3' as const,
    tactic: 'balanced' as const,
    starters,
    chemistry: calculateChemistry('4-3-3', starters, 'balanced', null),
    managerTraitId: null,
    managerOvr: 84,
    enteredAtMinute: {},
  });
  const red = (teamId: string, p: Player, minute = 70) => ({
    key: `red-${p.id}`,
    event: { minute, half: 2, type: 'red', teamId, scorerId: p.id, scorerName: p.name, description: '퇴장' } as MatchEvent,
  });
  const targets = { targetHomePossession: 50, homeShotsTarget: 15, awayShotsTarget: 13, homeXgTarget: 1.5, awayXgTarget: 1.3 };
  const period = (seed: string, startMinute: number, endMinute: number, events: ReturnType<typeof red>[]) =>
    createPitchSimState({
      seed,
      homeTeamId: 'H',
      awayTeamId: 'A',
      home: side(HOME),
      away: side(AWAY),
      startMinute,
      endMinute,
      half: 2,
      ...targets,
      initialLiveMetrics: { homePossession: 50, homeShots: 12, awayShots: 10, homeShotsOnTarget: 4, awayShotsOnTarget: 4, homeSaves: 3, awaySaves: 3, homeXg: 1.2, awayXg: 1.1 },
      homeGoalsSoFar: 1,
      awayGoalsSoFar: 1,
      liveResolve: true,
      events,
      preHandledKeys: events.map((e) => e.key),
    });

  it.each([
    ['extra time', 91, 105],
    ['its second half', 106, 120],
    ['a second half joined midway', 75, 90],
  ])('is not there in %s', (name, start, end) => {
    // (the holder of the ball at the start of a session is the man in place 6)
    const sim = period(name, start, end, [red('H', HOME[6]), red('A', AWAY[9])]);
    const gone = [sim.homeAgents[6], sim.awayAgents[9]];
    expect(gone.every((a) => a.absent && a.sentOff)).toBe(true);
    expect([...sim.homeAgents, ...sim.awayAgents].filter((a) => !a.absent)).toHaveLength(20);
    for (let k = 0; k < 60 * 240 && !sim.completed; k += 1) {
      stepPitchSim(sim, FIXED_DT);
      const owner = sim.ball.ownerIdx === null ? null : (sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[sim.ball.ownerIdx];
      if (owner && gone.includes(owner)) throw new Error(`he has the ball at ${sim.matchMinuteFloat}`);
      if (gone.some((a) => a.y > -0.02)) throw new Error('he is on the pitch');
    }
    expect(sim.completed).toBe(true);
    expect(sim.liveEvents.some(({ event }) => [HOME[6].id, AWAY[9].id].includes(event.scorerId ?? ''))).toBe(false);
  }, 60_000);

  it('a keeper keeps his goal: nobody is sent for him', () => {
    const sim = period('keeper', 91, 105, [red('H', HOME[0])]);
    expect(sim.homeAgents.some((a) => a.absent || a.sentOff)).toBe(false);
  });

  it('nobody else is touched, and a match without a red has all 22', () => {
    const sim = period('none', 91, 105, []);
    expect([...sim.homeAgents, ...sim.awayAgents].some((a) => a.absent || a.sentOff)).toBe(false);
  });

  it('stays off when he is moved in the line-up, and the other plays on from where he stands', () => {
    const sim = period('moved', 46, 90, []);
    const sync = (starters: Player[]) => syncPitchSimConfig(sim, { home: side(starters), away: side(AWAY), ...targets, events: [] });
    const run = (ticks: number) => { for (let k = 0; k < ticks; k += 1) stepPitchSim(sim, FIXED_DT); };
    const offMen = () => sim.homeAgents.filter((a) => a.sentOff).map((a) => a.profile.playerId);
    run(1200);
    // booked on the pitch, as a live red is
    sim.pendingBookings = [{ isHome: true, idx: 3, playerId: HOME[3].id, playerName: HOME[3].name, color: 'red', reason: 'record', key: 'x', minute: 60, live: true, waited: 0 }];
    for (let k = 0; k < 60 * 60 && offMen().length === 0; k += 1) stepPitchSim(sim, FIXED_DT);
    expect(offMen()).toEqual([HOME[3].id]);
    run(900);

    const moved = [...HOME];
    [moved[3], moved[10]] = [HOME[10], HOME[3]];
    const spot = { x: sim.homeAgents[10].x, y: sim.homeAgents[10].y };
    sync(moved);
    expect(offMen()).toEqual([HOME[3].id]);
    expect(sim.homeAgents[3].profile.playerId).toBe(HOME[10].id);
    expect({ x: sim.homeAgents[3].x, y: sim.homeAgents[3].y }).toEqual(spot);
    run(600);
    expect(sim.homeAgents[3].y).toBeGreaterThan(0);
    expect(sim.homeAgents[10].y < 0 || sim.homeAgents[10].y > 1).toBe(true);

    // a new tactic alone moves nobody, and he can be put back
    sync(moved);
    expect(offMen()).toEqual([HOME[3].id]);
    sync(HOME);
    expect(offMen()).toEqual([HOME[3].id]);
    expect(sim.homeAgents[10].sentOff).toBe(false);
  }, 60_000);

  it('the pitch does not draw a man who is not there', () => {
    // the map, the body with his name, the board view; his shadow and the marking line
    expect(pitchSrc.match(/if \((?:a|agent)\.absent\) (?:continue|return);/g)).toHaveLength(3);
    expect(pitchSrc.match(/\.absent \? ABSENT_SHADOW_X/g)).toHaveLength(2);
    expect(pitchSrc.match(/mAgent\.absent \|\| tAgent\.absent/g)).toHaveLength(2);
  });

  it('nobody comes on for him', () => {
    // the break, the coach's advice, the pause and the quick change each look before they swap
    expect(broadcastSrc.match(/mySentOffIds\.has\((?:outPlayer|outP)\.id\)/g)).toHaveLength(4);
    // (in goal he would count as the keeper, who is left on: the side would be eleven again)
    expect(broadcastSrc.match(/\|\| putsSentOffManInGoal\(/g)).toHaveLength(2);
    // the assistant leaves him out
    expect(broadcastSrc).toMatch(/r\.player && !mySentOffIds\.has\(r\.player\.id\)/);
    const panel = (sentOff: boolean) =>
      renderToStaticMarkup(
        createElement(LiveQuickPlayerPanel, {
          row: { index: 3, slotLabel: 'CB', subPosition: 'CB', player: HOME[3], staminaPct: 60, isFreshSub: false },
          rating: 6.1,
          moraleValue: 0,
          benchOptions: [{ player: AWAY[3], staminaPct: 100 }],
          sentOff,
          canSub: true,
          subsLeft: 3,
          encourage: { ready: true, left: 3, cooldown: 0, title: '' },
          onEncourage: () => undefined,
          onSub: () => undefined,
          onClose: () => undefined,
        }),
      );
    expect(panel(false)).toContain(AWAY[3].name);
    expect(panel(true)).toContain('퇴장 · 교체 불가');
    expect(panel(true)).not.toContain(AWAY[3].name);
    expect(panel(true)).not.toContain('live-quick-encourage-btn');
  });
});
