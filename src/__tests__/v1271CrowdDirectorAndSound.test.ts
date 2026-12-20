import { describe, expect, it } from 'vitest';
import awakeningSrc from '../components/common/AwakeningCelebrationModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import {
  PITCH_DERBY_PAIRS,
  createCrowdDirector,
  isPitchDerby,
  resolveCrowdBedLevel,
  stepCrowdDirector,
} from '../engine/pitchCrowdDirector';
import type { CrowdFrameInput, CrowdMatchContext, CrowdReaction } from '../engine/pitchCrowdDirector';
import crowdDirectorSrc from '../engine/pitchCrowdDirector.ts?raw';
import {
  createPitchMatchEventFeed,
  isPitchHeaderShot,
  pollPitchMatchEventFeed,
  resolvePitchWhistleCall,
} from '../engine/pitchMatchEventFeed';
import type { PitchFeedEvent } from '../engine/pitchMatchEventFeed';
import feedSrc from '../engine/pitchMatchEventFeed.ts?raw';
import { mapPitchFeedEventToSfx, PitchMatchSfxPlayer } from '../engine/pitchMatchSfx';
import sfxSrc from '../engine/pitchMatchSfx.ts?raw';
import { CROWD_BED_B_SECONDS, CROWD_BED_RATE, PITCH_SFX_RECIPES, renderCrowdBed, renderSfxTake } from '../engine/pitchMatchSfxSynth';
import { createPitchSimState, FIXED_DT, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import type { Club, Fixture, TacticId } from '../types/league';
import type { Player } from '../types/player';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function squadFor(minOvr: number, offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= minOvr && p.ovr < minOvr + 14).slice(offset * 13);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

/** A real half of a real fixture, played live (the single-player broadcast). */
function makeHalf(m: number, tactic: TacticId, strong: boolean): PitchSimState {
  const league = LEAGUES[m % 5];
  const squad = squadFor(strong ? 84 : 66, m % 3);
  const opp = league.clubs[(m * 5 + 2) % league.clubs.length];
  const oppRoster = buildAiClubRoster(opp, league.id);
  const oppStarters = oppRoster.slice(0, 11);
  const userClub: Club = {
    ...league.clubs[league.clubs.length - 1],
    id: USER_CLUB_ID,
    isUser: true,
    formation: '4-3-3',
    defaultTactic: tactic,
  };
  const chem = calculateChemistry('4-3-3', squad, tactic, null);
  const ratings = calculateTeamRatings('4-3-3', squad, chem.total ?? 60, null);
  const fixture = { id: `v1271-${m}`, round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: opp.id, played: false } as Fixture;
  const res = simulateMatch(
    fixture,
    userClub,
    opp,
    squad,
    oppRoster,
    {
      userClubId: USER_CLUB_ID,
      starters: squad,
      formation: '4-3-3',
      tactic,
      chemistry: chem.total ?? 60,
      ratings,
      managerTraitId: null,
    } as unknown as UserMatchContext,
    seeded(7100 + m * 577),
  );
  const indexed = indexMatchEventsWithStableKeys(res.events);
  const recorded = indexed.filter(({ ev }) => ev.half === 1).map(({ ev, key }) => ({ key, event: ev }));
  const oppTactic = opp.defaultTactic ?? 'balanced';
  return createPitchSimState({
    seed: `${fixture.id}-live`,
    homeTeamId: USER_CLUB_ID,
    awayTeamId: opp.id,
    home: { formation: '4-3-3', tactic, starters: squad, chemistry: chem, managerTraitId: null, managerOvr: 85 },
    away: {
      formation: '4-3-3',
      tactic: oppTactic,
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, oppTactic, null),
      managerTraitId: null,
      managerOvr: 83,
    },
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: res.homePossession,
    homeShotsTarget: Math.round(res.homeShots / 2),
    awayShotsTarget: Math.round(res.awayShots / 2),
    homeShotsOnTargetTarget: Math.round(res.homeShotsOnTarget / 2),
    awayShotsOnTargetTarget: Math.round(res.awayShotsOnTarget / 2),
    homeXgTarget: res.homeXg / 2,
    awayXgTarget: res.awayXg / 2,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: recorded,
    preHandledKeys: [],
  } as never);
}

function playHalf(sim: PitchSimState, onStep?: (sim: PitchSimState) => void): void {
  for (let i = 0; i < 60 * 300 && !sim.completed; i += 1) {
    stepPitchSim(sim, FIXED_DT);
    onStep?.(sim);
  }
}


const HOME_CTX: CrowdMatchContext = { userSide: 'home', bigMatch: false, derby: false, neutral: false, knockoutDecider: false };

function frame(over: Partial<CrowdFrameInput> = {}): CrowdFrameInput {
  return { dt: 0.5, minute: 30, homeGoals: 0, awayGoals: 0, ballX: 0.5, homeInPossession: null, speed: 1, ...over };
}

/** Feeds one event, then lets `seconds` of match time pass; returns every reaction heard with its time. */
function hear(
  ctx: CrowdMatchContext,
  e: PitchFeedEvent,
  over: Partial<CrowdFrameInput> = {},
  seconds = 8,
): { at: number; r: CrowdReaction }[] {
  const s = createCrowdDirector(ctx);
  const out: { at: number; r: CrowdReaction }[] = [];
  const first = stepCrowdDirector(s, frame(over), [e]);
  for (const r of first.reactions) out.push({ at: s.time, r });
  while (s.time < seconds) {
    const step = stepCrowdDirector(s, frame(over), []);
    for (const r of step.reactions) out.push({ at: s.time, r });
  }
  return out;
}

const ids = (list: { r: CrowdReaction }[]) => list.map((x) => x.r.id);

// ============================================================================
// The referee: a restart is not whistled; a foul, an offside, a penalty each have their own blast
// ============================================================================

describe('v12.71.0 the referee and the pitch sounds', () => {
  it('1. a goal kick / a throw-in / a corner is silent; foul and offside a sharp blast; a penalty and the half a long one', () => {
    const sfx = (e: PitchFeedEvent) => mapPitchFeedEventToSfx(e).map((s) => s.id);
    expect(resolvePitchWhistleCall('goal_kick')).toBe('restart');
    expect(resolvePitchWhistleCall('throw_in')).toBe('restart');
    expect(resolvePitchWhistleCall('corner_kick')).toBe('restart');
    expect(resolvePitchWhistleCall('offside')).toBe('offside');
    expect(resolvePitchWhistleCall('var_offside')).toBe('offside');
    expect(resolvePitchWhistleCall('penalty_kick')).toBe('penalty');
    expect(resolvePitchWhistleCall('foul')).toBe('foul');
    expect(resolvePitchWhistleCall(null)).toBe('foul');
    expect(sfx({ kind: 'whistle', call: 'restart' })).toEqual([]);
    expect(sfx({ kind: 'whistle', call: 'foul' })).toEqual(['whistle_foul']);
    expect(sfx({ kind: 'whistle', call: 'offside' })).toEqual(['whistle_foul']);
    expect(sfx({ kind: 'whistle', call: 'penalty' })).toEqual(['whistle_long']);
    expect(sfx({ kind: 'whistle', call: 'half' })).toEqual(['whistle_long']);
    expect(sfx({ kind: 'whistle', call: 'final' })).toEqual(['whistle_final']);
    expect(sfx({ kind: 'whistle', call: 'kickoff' })).toEqual(['whistle_short']);
    // the crowd's part is the crowd director's: the pitch map stays quiet on it
    expect(sfx({ kind: 'card', red: true, isHome: true })).toEqual([]);
    expect(sfx({ kind: 'big_chance', x: 0.8, y: 0.5, isHome: true })).toEqual([]);
    expect(sfx({ kind: 'corner', isHome: true })).toEqual([]);
    expect(sfx({ kind: 'chance_end', isHome: true, xg: 0.3, outcome: 'wide' })).toEqual([]);
    expect(sfx({ kind: 'goal', x: 1, y: 0.5, isHome: true })).toEqual(['net']);
  });

  it('2. a header is a header: never the power strike sound, whatever its style', () => {
    expect(isPitchHeaderShot('power_header', 0)).toBe(true);
    expect(isPitchHeaderShot('diving_header', 0.1)).toBe(true);
    expect(isPitchHeaderShot(null, 0.5)).toBe(true);
    expect(isPitchHeaderShot('power_drive', 0.05)).toBe(false);
    expect(isPitchHeaderShot(null, 0.1)).toBe(false);
    // the power set holds struck shots only
    expect(feedSrc).toMatch(/POWER_SHOT_STYLES = new Set\(\['power_drive', 'knuckleball', 'first_time_volley'\]\)/);
    expect(feedSrc).toContain('power: !header &&');
  });
});

// ============================================================================
// The crowd director: it knows its side, the score, the clock and the occasion
// ============================================================================

describe('v12.71.0 the crowd knows which side it is on', () => {
  it('3. a home goal: the roar, the applause after it, then a cheer - and the bed lifts', () => {
    const heard = hear(HOME_CTX, { kind: 'goal', x: 1, y: 0.5, isHome: true }, { homeGoals: 1 });
    expect(ids(heard)).toEqual(['goal_roar', 'applause', 'cheer_small']);
    expect(heard[1].at).toBeGreaterThanOrEqual(3.4);
    expect(heard[2].at).toBeGreaterThanOrEqual(6.2);
    const s = createCrowdDirector(HOME_CTX);
    const calm = stepCrowdDirector(s, frame(), []).bed;
    const after = stepCrowdDirector(s, frame({ homeGoals: 1 }), [{ kind: 'goal', x: 1, y: 0.5, isHome: true }]).bed;
    expect(after).toBeGreaterThan(calm + 0.3);
  });

  it('4. an away goal: no home roar - the away end in its corner, the home stands fall silent (louder when the user is the visitor)', () => {
    const goal: PitchFeedEvent = { kind: 'goal', x: 0, y: 0.5, isHome: false };
    const heard = hear(HOME_CTX, goal, { awayGoals: 1 });
    expect(ids(heard)).toEqual(['away_roar']);
    expect(heard[0].r.pan).toBeGreaterThan(0.5);
    const asVisitor = hear({ ...HOME_CTX, userSide: 'away' }, goal, { awayGoals: 1 });
    expect(asVisitor[0].r.gain).toBeGreaterThan(heard[0].r.gain);
    // the silence: the bed falls under the calm level and comes back over ~12 s
    const s = createCrowdDirector(HOME_CTX);
    const calm = stepCrowdDirector(s, frame(), []).bed;
    const stunned = stepCrowdDirector(s, frame({ awayGoals: 1 }), [goal]).bed;
    expect(stunned).toBeLessThan(calm - 0.2);
    let later = stunned;
    for (let t = 0; t < 14; t += 0.5) later = stepCrowdDirector(s, frame({ awayGoals: 1 }), []).bed;
    expect(later).toBeGreaterThan(stunned + 0.2);
    // in a derby (or a big match) the home stands boo a moment later
    const derby = hear({ ...HOME_CTX, derby: true }, goal, { awayGoals: 1 });
    expect(ids(derby)).toEqual(['away_roar', 'boo']);
    expect(derby[1].at).toBeGreaterThanOrEqual(3);
  });

  it('5. a final on neutral ground: both ends roar for their own goal', () => {
    const neutral = { ...HOME_CTX, neutral: true };
    const home = hear(neutral, { kind: 'goal', x: 1, y: 0.5, isHome: true }, { homeGoals: 1 });
    const away = hear(neutral, { kind: 'goal', x: 0, y: 0.5, isHome: false }, { awayGoals: 1 });
    expect(ids(home)[0]).toBe('goal_roar');
    expect(ids(away)[0]).toBe('goal_roar');
    expect(Math.sign(home[0].r.pan)).toBe(-1);
    expect(Math.sign(away[0].r.pan)).toBe(1);
    expect(ids(away)).not.toContain('away_roar');
  });

  it('6. a chance that came to nothing: an "oh!" as big as the chance for the home side, relief when the visitors miss', () => {
    const oh = (xg: number) => hear(HOME_CTX, { kind: 'chance_end', isHome: true, xg, outcome: 'wide' }, {}, 1)[0].r;
    expect(oh(0.04).id).toBe('crowd_oh');
    expect(oh(0.4).gain).toBeGreaterThan(oh(0.04).gain + 0.3);
    expect(oh(0.4).semitones).toBe(1);
    const relief = hear(HOME_CTX, { kind: 'chance_end', isHome: false, xg: 0.35, outcome: 'cleared' }, {}, 1);
    expect(ids(relief)).toEqual(['relief']);
    // saves and the woodwork, from either end
    expect(ids(hear(HOME_CTX, { kind: 'save', x: 1, y: 0.5, caught: false, shooterIsHome: true }, {}, 1))).toEqual(['crowd_oh']);
    expect(ids(hear(HOME_CTX, { kind: 'save', x: 0, y: 0.5, caught: true, shooterIsHome: false }, {}, 1))).toEqual(['applause', 'cheer_small']);
    expect(ids(hear(HOME_CTX, { kind: 'woodwork', x: 1, y: 0.46, shooterIsHome: true }, {}, 1))).toEqual(['crowd_oh']);
    expect(ids(hear(HOME_CTX, { kind: 'woodwork', x: 0, y: 0.46, shooterIsHome: false }, {}, 1))).toEqual(['relief']);
  });

  it('7. cards, corners and the flag: boos against the home side, a cheer when the visitors are caught', () => {
    const one = (e: PitchFeedEvent) => ids(hear(HOME_CTX, e, {}, 1));
    expect(one({ kind: 'card', red: false, isHome: true })).toEqual(['boo']);
    expect(one({ kind: 'card', red: false, isHome: false })).toEqual(['cheer_small']);
    const redBoo = hear(HOME_CTX, { kind: 'card', red: true, isHome: true }, {}, 1)[0].r.gain;
    const yellowBoo = hear(HOME_CTX, { kind: 'card', red: false, isHome: true }, {}, 1)[0].r.gain;
    expect(redBoo).toBeGreaterThan(yellowBoo);
    expect(one({ kind: 'corner', isHome: true })).toEqual(['applause']);
    expect(one({ kind: 'corner', isHome: false })).toEqual([]);
    expect(one({ kind: 'offside', isHome: true })).toEqual(['boo']);
    expect(one({ kind: 'offside', isHome: false })).toEqual(['cheer_small']);
    expect(one({ kind: 'big_chance', x: 0.85, y: 0.5, isHome: true })).toEqual(['crowd_rise']);
    // the half and the end: applause when level or ahead, boos and the away end when behind
    expect(ids(hear(HOME_CTX, { kind: 'whistle', call: 'half' }, { minute: 45, awayGoals: 1 }, 1))).toEqual(['boo']);
    expect(ids(hear(HOME_CTX, { kind: 'whistle', call: 'final' }, { minute: 90, homeGoals: 2 }, 1))).toEqual(['goal_roar', 'applause']);
    expect(ids(hear(HOME_CTX, { kind: 'whistle', call: 'final' }, { minute: 90, awayGoals: 1 }, 1))).toEqual(['boo', 'away_roar']);
    // a restart is not cheered
    expect(one({ kind: 'whistle', call: 'restart' })).toEqual([]);
    // after the final whistle the late chants stop (no whistles for the end once it is over)
    const over = createCrowdDirector(HOME_CTX);
    stepCrowdDirector(over, frame({ minute: 90, homeGoals: 1 }), [{ kind: 'whistle', call: 'final' }]);
    expect(over.ended).toBe(true);
    for (let t = 0; t < 40; t += 0.5) expect(stepCrowdDirector(over, frame({ minute: 90, homeGoals: 1 }), []).reactions).toEqual([]);
  });

  it('8. the murmur follows the occasion, the danger, the clock and the score', () => {
    const bed = (ctx: CrowdMatchContext, over: Partial<CrowdFrameInput> = {}) => resolveCrowdBedLevel(createCrowdDirector(ctx), frame(over));
    const plain = bed(HOME_CTX);
    expect(bed({ ...HOME_CTX, derby: true })).toBeGreaterThan(plain);
    expect(bed({ ...HOME_CTX, bigMatch: true })).toBeGreaterThan(plain);
    expect(bed({ ...HOME_CTX, neutral: true, derby: true, bigMatch: true, knockoutDecider: true })).toBeLessThanOrEqual(plain + 0.22 + 1e-9);
    expect(bed(HOME_CTX, { ballX: 0.9, homeInPossession: true })).toBeGreaterThan(plain);
    expect(bed(HOME_CTX, { ballX: 0.1, homeInPossession: false })).toBeGreaterThan(plain);
    expect(bed(HOME_CTX, { minute: 88, homeGoals: 1, awayGoals: 1 })).toBeGreaterThan(bed(HOME_CTX, { minute: 30, homeGoals: 1, awayGoals: 1 }));
    expect(bed(HOME_CTX, { homeGoals: 2 })).toBeGreaterThan(bed(HOME_CTX, { awayGoals: 2 }));
    for (const v of [plain, bed(HOME_CTX, { homeGoals: 9 }), bed(HOME_CTX, { awayGoals: 9 })]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('9. late drama at 1x: whistles for the end when holding a lead, a push when level or a goal down - not at 2x', () => {
    const late = (over: Partial<CrowdFrameInput>) => {
      const s = createCrowdDirector(HOME_CTX);
      const heard: string[] = [];
      for (let t = 0; t < 60; t += 0.5) for (const r of stepCrowdDirector(s, frame({ minute: 84, ...over }), []).reactions) heard.push(r.id);
      return heard;
    };
    const holding = late({ homeGoals: 1 });
    expect(holding).toContain('derision');
    expect(holding.length).toBeGreaterThanOrEqual(2);
    expect(holding.length).toBeLessThanOrEqual(3); // ~every 22 s, never a wall of noise
    expect(late({ homeGoals: 1, awayGoals: 1 })).toContain('applause');
    expect(late({ awayGoals: 1 })).toContain('applause');
    expect(late({ homeGoals: 4 })).toEqual([]);
    expect(late({ homeGoals: 1, speed: 2 })).toEqual([]);
    // and never before the 80th minute
    expect(late({ homeGoals: 1, minute: 70 })).toEqual([]);
  });

  it('10. at 4x only the big moments are heard, short, with no follow-ups; at 2x the tails are trimmed', () => {
    const fast = hear(HOME_CTX, { kind: 'goal', x: 1, y: 0.5, isHome: true }, { homeGoals: 1, speed: 4 });
    expect(ids(fast)).toEqual(['goal_roar']);
    expect(fast[0].r.maxDur).toBeLessThanOrEqual(2.2);
    expect(ids(hear(HOME_CTX, { kind: 'card', red: false, isHome: false }, { speed: 4 }, 1))).toEqual([]);
    expect(ids(hear(HOME_CTX, { kind: 'chance_end', isHome: true, xg: 0.02, outcome: 'wide' }, { speed: 4 }, 1))).toEqual([]);
    expect(ids(hear(HOME_CTX, { kind: 'chance_end', isHome: true, xg: 0.4, outcome: 'wide' }, { speed: 4 }, 1))).toEqual(['crowd_oh']);
    const s = createCrowdDirector({ ...HOME_CTX, derby: true });
    stepCrowdDirector(s, frame({ awayGoals: 1, speed: 4 }), [{ kind: 'goal', x: 0, y: 0.5, isHome: false }]);
    expect(s.pending).toEqual([]);
    const two = hear(HOME_CTX, { kind: 'goal', x: 1, y: 0.5, isHome: true }, { homeGoals: 1, speed: 2 });
    expect(ids(two)).toEqual(['goal_roar', 'applause', 'cheer_small']);
    for (const x of two) expect(x.r.maxDur).toBeLessThanOrEqual(4);
  });

  it('11. no RNG: the same match is the same crowd, and a coarser step hears the same reactions in the same order', () => {
    const script: { at: number; e: PitchFeedEvent }[] = [
      { at: 2, e: { kind: 'big_chance', x: 0.85, y: 0.5, isHome: true } },
      { at: 3, e: { kind: 'chance_end', isHome: true, xg: 0.31, outcome: 'wide' } },
      { at: 9, e: { kind: 'goal', x: 1, y: 0.5, isHome: true } },
      { at: 20, e: { kind: 'card', red: false, isHome: false } },
      { at: 26, e: { kind: 'goal', x: 0, y: 0.5, isHome: false } },
    ];
    const run = (dt: number) => {
      const s = createCrowdDirector({ ...HOME_CTX, bigMatch: true });
      const heard: string[] = [];
      const beds: number[] = [];
      let next = 0;
      for (let t = 0; t < 40; t += dt) {
        const events: PitchFeedEvent[] = [];
        while (next < script.length && script[next].at <= t + dt / 2) events.push(script[next++].e);
        const step = stepCrowdDirector(s, frame({ dt, minute: 30 + t / 60, homeGoals: t >= 9 ? 1 : 0, awayGoals: t >= 26 ? 1 : 0 }), events);
        heard.push(...step.reactions.map((r) => r.id));
        beds.push(step.bed);
      }
      return { heard, beds };
    };
    const a = run(FIXED_DT);
    expect(run(FIXED_DT)).toEqual(a);
    expect(run(FIXED_DT * 4).heard).toEqual(a.heard);
    expect(a.heard.slice(0, 4)).toEqual(['crowd_rise', 'crowd_oh', 'goal_roar', 'applause']);
    expect(crowdDirectorSrc).not.toMatch(/Math\.random|Date\.now|performance\.now/);
  });

  it('12. the derbies are real club pairs of the game', () => {
    const ids = new Set(LEAGUES.flatMap((l) => l.clubs.map((c) => c.id)));
    expect(PITCH_DERBY_PAIRS.length).toBeGreaterThanOrEqual(12);
    for (const [a, b] of PITCH_DERBY_PAIRS) {
      expect(ids.has(a)).toBe(true);
      expect(ids.has(b)).toBe(true);
      expect(a).not.toBe(b);
    }
    expect(isPitchDerby('lal-bar', 'lal-rma')).toBe(true);
    expect(isPitchDerby('epl-mun', 'epl-mci')).toBe(true);
    expect(isPitchDerby('epl-mci', 'epl-liv')).toBe(false);
  });
});

// ============================================================================
// A real half: the feed hears the new moments, the crowd answers, and the match is untouched
// ============================================================================

describe('v12.71.0 the crowd over a real half', () => {
  it('13. restarts go unwhistled, misses / corners reach the crowd, and the match is the same to the last bit', () => {
    const count: Record<string, number> = {};
    const reactions: Record<string, number> = {};
    let foulOnRestart = 0;
    // v12.84 three halves: the restart count of two is one sample (25 vs 27 over twelve halves before and
    // after this release, while these two alone read 3 and 1)
    const halfIds = [2, 4, 5];
    for (const m of halfIds) {
      const watched = makeHalf(m, 'balanced', m === 2);
      const plain = makeHalf(m, 'balanced', m === 2);
      const feed = createPitchMatchEventFeed();
      const crowd = createCrowdDirector(HOME_CTX);
      const out: PitchFeedEvent[] = [];
      playHalf(watched, (s) => {
        pollPitchMatchEventFeed(feed, s, out);
        for (const e of out) {
          const key = e.kind === 'whistle' ? `whistle:${e.call}` : e.kind;
          count[key] = (count[key] ?? 0) + 1;
          const bk = s.broadcastBanner?.kind;
          if (e.kind === 'whistle' && e.call === 'foul' && (bk === 'goal_kick' || bk === 'throw_in' || bk === 'corner_kick')) foulOnRestart += 1;
        }
        const step = stepCrowdDirector(
          crowd,
          {
            dt: FIXED_DT,
            minute: s.matchMinuteFloat,
            homeGoals: s.homeGoalsLive,
            awayGoals: s.awayGoalsLive,
            ballX: s.ball.x,
            homeInPossession: s.ball.ownerIdx !== null ? s.ball.ownerTeamIsHome : null,
            speed: 1,
          },
          out,
        );
        for (const r of step.reactions) reactions[r.id] = (reactions[r.id] ?? 0) + 1;
        expect(step.bed).toBeGreaterThanOrEqual(0);
        expect(step.bed).toBeLessThanOrEqual(1);
      });
      playHalf(plain);
      expect(watched.rngState).toBe(plain.rngState);
      expect(watched.simTime).toBe(plain.simTime);
      expect(watched.homeGoalsLive).toBe(plain.homeGoalsLive);
      expect(watched.awayGoalsLive).toBe(plain.awayGoalsLive);
      expect(watched.ball.x).toBe(plain.ball.x);
    }
    expect(count['whistle:restart'] ?? 0).toBeGreaterThanOrEqual(2);
    expect(foulOnRestart).toBe(0);
    expect(count.chance_end ?? 0).toBeGreaterThanOrEqual(1);
    expect(reactions.crowd_oh ?? 0).toBeGreaterThanOrEqual(2);
    // a broadcast half is not a wall of noise: a handful of crowd reactions a minute at most
    const total = Object.values(reactions).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThan(30 * halfIds.length);
  }, 240_000);
});

// ============================================================================
// The player: the crowd plays, 4x is light, a hidden tab sleeps, the awakening stinger
// ============================================================================

describe('v12.71.0 the sound player', () => {
  it('14. plays the crowd, cuts the 4x tails short, drops the long balls / foul whistle at 4x, sleeps when hidden; the stinger', () => {
    let clock = 0;
    const started: { id: number; duration: number }[] = [];
    const stops: number[] = [];
    let suspends = 0;
    let resumes = 0;
    let bufferSeq = 0;
    const param = () => ({ value: 1, setTargetAtTime() {}, cancelScheduledValues() {} });
    const node = () => ({
      connect() {},
      disconnect() {},
      gain: param(),
      pan: { value: 0 },
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
    });
    class FakeCtx {
      state: 'running' | 'suspended' = 'running';
      sampleRate = 48000;
      destination = node();
      get currentTime() {
        return clock;
      }
      createGain() {
        return node();
      }
      createDynamicsCompressor() {
        return node();
      }
      createStereoPanner() {
        return node();
      }
      createBuffer(_c: number, length: number, rate: number) {
        const data = new Float32Array(length);
        return { id: (bufferSeq += 1), duration: length / rate, getChannelData: () => data };
      }
      createBufferSource() {
        const src = {
          buffer: null as null | { id: number; duration: number },
          loop: false,
          playbackRate: { value: 1 },
          onended: null as null | (() => void),
          connect() {},
          disconnect() {},
          start() {
            if (!src.loop && src.buffer && src.buffer.duration > 0.01) started.push(src.buffer);
          },
          stop(at?: number) {
            stops.push(at ?? 0);
          },
        };
        return src;
      }
      resume() {
        resumes += 1;
        this.state = 'running';
        return Promise.resolve();
      }
      suspend() {
        suspends += 1;
        this.state = 'suspended';
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    const listeners: string[] = [];
    const g = globalThis as unknown as { window?: unknown };
    const hadWindow = 'window' in g;
    const prevWindow = g.window;
    g.window = {
      AudioContext: FakeCtx,
      addEventListener(type: string) {
        listeners.push(type);
      },
      removeEventListener() {},
    };
    try {
      const p = new PitchMatchSfxPlayer();
      p.setMuted(false);
      // a stinger before any audio was started is a no-op (it never starts the audio on its own)
      p.playStinger('awakening');
      expect(started.length).toBe(0);
      p.prepare();
      // the first tap / click / key unlocks the audio (iOS needs touchend / click, not pointerdown)
      for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) expect(listeners).toContain(ev);
      expect(listeners).not.toContain('pointerdown');
      p.setActive(true);
      p.playCrowd([{ id: 'applause', gain: 0.6, pan: 0 }]);
      expect(started.length).toBe(1);
      // 4x: the long ball and the foul whistle are gone, the goal roar is cut short
      clock += 5;
      p.setSpeed(4);
      const before = started.length;
      p.play('pass_long');
      p.play('whistle_foul');
      p.play('block');
      expect(started.length).toBe(before);
      const stopsBefore = stops.length;
      p.playCrowd([{ id: 'goal_roar', gain: 1, pan: 0, maxDur: 2.2 }]);
      expect(started.length).toBe(before + 1);
      expect(stops.length).toBe(stopsBefore + 1);
      expect(stops[stops.length - 1]).toBeLessThanOrEqual(clock + 2.4);
      p.play('whistle_final');
      expect(started.length).toBe(before + 2);
      // a hidden tab sleeps the audio and plays nothing; it wakes for a match that is still on
      p.setHidden(true);
      expect(suspends).toBeGreaterThanOrEqual(1);
      clock += 5;
      p.playStinger('awakening');
      expect(started.length).toBe(before + 2);
      p.setHidden(false);
      expect(resumes).toBeGreaterThanOrEqual(1);
      // the stinger off the pitch: plays once the audio runs, not when muted
      p.setActive(false);
      p.setSpeed(1);
      clock += 5;
      p.playStinger('awakening');
      expect(started.length).toBe(before + 3);
      p.setMuted(true);
      clock += 5;
      p.playStinger('awakening');
      expect(started.length).toBe(before + 3);
      p.dispose();
    } finally {
      if (hadWindow) g.window = prevWindow;
      else delete g.window;
    }
  });

  it('15. the new crowd sounds and the awakening render clean; the second murmur loops without a seam', () => {
    for (const id of ['away_roar', 'relief', 'boo', 'cheer_small', 'applause', 'derision', 'awakening'] as const) {
      const recipe = PITCH_SFX_RECIPES[id];
      const sr = recipe.rate ?? 32000;
      const a = renderSfxTake(recipe, id, 0, sr);
      let peak = 0;
      for (const v of a) peak = Math.max(peak, Math.abs(v));
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThanOrEqual(0.95);
      expect(a.length / sr).toBeLessThan(3.5);
    }
    // the crowd's reactions are rendered at a low rate (cheap); the awakening chord keeps its shimmer
    expect(PITCH_SFX_RECIPES.boo.rate).toBe(16000);
    expect(PITCH_SFX_RECIPES.awakening.rate ?? 32000).toBeGreaterThanOrEqual(32000);
    const b = renderCrowdBed(CROWD_BED_RATE, CROWD_BED_B_SECONDS, 'b');
    expect(b.length).toBe(Math.round(CROWD_BED_RATE * CROWD_BED_B_SECONDS));
    expect(Math.abs(b[0] - b[b.length - 1])).toBeLessThan(0.08);
    const a = renderCrowdBed(CROWD_BED_RATE);
    // two loops of different lengths never line up (no audible 4-second cycle)
    expect(b.length).not.toBe(a.length);
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff += Math.abs(a[i] - b[i]);
    expect(diff / a.length).toBeGreaterThan(0.002);
  });

  it('16. the match screen and the awakening are wired; no blur, zoom or audio library', () => {
    expect(pitchMatch2dSrc).toContain('stepCrowdDirector(');
    expect(pitchMatch2dSrc).toContain('pitchMatchSfx.playCrowd(crowd.reactions)');
    expect(pitchMatch2dSrc).toContain('pitchMatchSfx.setCrowdBed(');
    expect(pitchMatch2dSrc).toContain('crowdDirector.stun > 0.3');
    expect(pitchMatch2dSrc).toContain('pitchMatchSfx.prepare()');
    expect(pitchMatch2dSrc).toContain('isPitchDerby(s.homeTeamId, s.awayTeamId)');
    expect(awakeningSrc).toContain("pitchMatchSfx.playStinger('awakening'");
    expect(awakeningSrc).toContain('window.clearTimeout(id)');
    expect(sfxSrc).toContain("['pointerup', 'touchend', 'click', 'keydown']");
    expect(sfxSrc).toContain("'visibilitychange'");
    for (const src of [crowdDirectorSrc, feedSrc, sfxSrc, awakeningSrc]) {
      expect(src).not.toMatch(/backdrop-blur|\bzoom:/);
      expect(src).not.toMatch(/from 'howler'|from 'tone'/);
    }
    expect(feedSrc).not.toMatch(/Math\.random/);
  });
});

describe('v12.71.0 the tutorial on a wide screen', () => {
  it('17. every card of step 5 spans its grid columns (no card squeezed into one twelfth at tablet / desktop widths)', () => {
    const step5 = tutorialSrc.slice(tutorialSrc.indexOf('function Step5Visual'), tutorialSrc.indexOf('function Step6Visual'));
    expect(step5).toContain('sm:grid-cols-12');
    const cards = [...step5.matchAll(/^ {8}<div className="([^"]*)"/gm)].map((m) => m[1]);
    expect(cards.length).toBeGreaterThanOrEqual(10);
    for (const cls of cards) expect(cls).toMatch(/\bsm:col-span-(6|12)\b/);
  });
});

describe('v12.71.0 release', () => {
  it('18. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.71.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.70.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.71.0"')).toBe(isInReleaseWindow('v12.71.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.66.0"'); // rolled off with v12.71.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['관중', '휘슬', '더비', '각성']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('편을 아는 관중 · 휘슬 없는 골킥 (v12.71)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.71.0: 편을 아는 관중'),
      tutorialSrc.indexOf('v12.70.0: 잘리지 않는 머리카락'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
