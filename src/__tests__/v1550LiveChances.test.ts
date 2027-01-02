import { describe, expect, it } from 'vitest';
import { calculateChemistry } from '../engine/chemistryEngine';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  COMBO_MAX_BACK_M,
  COMBO_MIN_ROOM_M,
  COMBO_PASS_MAX_M,
  COMBO_PASS_MIN_M,
  pickComboPass,
  pickComboSupport,
  resolveComboPassCount,
} from '../engine/pitchComboAttack';
import { LONE_MARKER_PULL_MAX, resolveLoneMarkerPull } from '../engine/pitchIndividualLicense';
import { isCombination, MOVE_GAP_SEC, noteMovePass, noteMoveShot, readMove, resolveComboPath, stepMoveLedger } from '../engine/pitchMoveLedger';
import { stepMotionDressV2 } from '../engine/pitchMotionDressV2';
import { beginLiveMoment, noteOneOnOneOpen, ONE_ON_ONE_CLOSED_SEC, stepLiveMoment } from '../engine/pitchLiveResolve';
import {
  isKeeperBeaten,
  ONE_ON_ONE_MAX_GOAL_M,
  readCleanThrough,
  resolveKeeperRoundChance,
  resolveKeeperRoundExit,
  resolveOneOnOneAct,
  resolveOneOnOneFinishWeights,
} from '../engine/pitchOneOnOne';
import { resolveAgentSpriteFrame } from '../engine/pitchPixelSprites';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import { KEEPER_ROUNDED_DOWN_SEC, KEEPER_ROUNDED_GETUP_SEC, setAgentPose, stepRoundedKeeperBody } from '../engine/pitchSkillBallPhysics';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import { OPEN_PLAY_SHOT_CORNER_MAX_Y, OPEN_PLAY_SHOT_CORNER_MIN_Y, pickEmptyNetY } from '../engine/pitchTacticalAiEngine';
import { resolveTacticIdentityProfile } from '../engine/pitchTacticalGrammar';
import type { TacticId } from '../types/league';

const LM = 105;
const WM = 68;

function newSim(seed: string, tactic: TacticId = 'balanced'): PitchSimState {
  const epl = LEAGUES.find((l) => l.id === 'epl')!;
  const home = buildAiClubRoster(epl.clubs[3], 'epl').slice(0, 11);
  const away = buildAiClubRoster(epl.clubs[9], 'epl', new Set(home.map((p) => p.id))).slice(0, 11);
  const side = (starters: typeof home, t: TacticId) => ({
    formation: '4-3-3' as const, tactic: t, starters, chemistry: calculateChemistry('4-3-3', starters, t, null), managerTraitId: null, managerOvr: 84, enteredAtMinute: {},
  });
  return createPitchSimState({
    seed, homeTeamId: 'H', awayTeamId: 'A', home: side(home, tactic), away: side(away, 'balanced'), startMinute: 0, endMinute: 45, half: 1, targetHomePossession: 50,
    homeShotsTarget: 7, awayShotsTarget: 6, homeXgTarget: 0.75, awayXgTarget: 0.65, liveResolve: true, events: [], preHandledKeys: [],
  homeGoalsSoFar: 0, awayGoalsSoFar: 0,
  });
}
const put = (a: PlayerAgentState, depthM: number, yM: number) => {
  a.x = depthM / LM;
  a.y = 0.5 + yM / WM;
  a.vx = 0;
  a.vy = 0;
};
/** Everybody of the defending side well out of the way, the keeper on his line. */
function emptyPitch(s: PitchSimState): void {
  s.awayAgents.forEach((d, i) => put(d, i === 0 ? 103 : 30, i === 0 ? 0 : i * 4 - 24));
  s.homeAgents.forEach((d, i) => put(d, i === 0 ? 3 : 40, i * 5 - 28));
}

describe('v15.5 one on one: only when he really is through', () => {
  it('a defender between him and the goal, or one on his shoulder, and it is no one-on-one', () => {
    const s = newSim('v1550-clean');
    emptyPitch(s);
    const man = s.homeAgents[9];
    put(man, 86, 2);
    s.ball.x = man.x;
    s.ball.y = man.y;
    expect(readCleanThrough(s, true, man).clean).toBe(true);
    put(s.awayAgents[3], 93, 1); // in the way
    expect(readCleanThrough(s, true, man).clean).toBe(false);
    put(s.awayAgents[3], 85, 3); // level with him, a metre off
    expect(readCleanThrough(s, true, man).clean).toBe(false);
    put(s.awayAgents[3], 80, 8); // chasing from behind
    expect(readCleanThrough(s, true, man).clean).toBe(true);
    put(man, 105 - ONE_ON_ONE_MAX_GOAL_M - 3, 0);
    expect(readCleanThrough(s, true, man).clean).toBe(false); // still too far out
    put(man, 95, 28);
    expect(readCleanThrough(s, true, man).clean).toBe(false); // by the corner flag
  });

  it('he runs on first and strikes near the goal, not from the edge of the box', () => {
    const s = newSim('v1550-run');
    emptyPitch(s);
    const man = s.homeAgents[9];
    const act = (fromGoalM: number) => {
      put(man, 105 - fromGoalM, 0);
      s.ball.x = man.x;
      s.ball.y = man.y;
      s.oneOnOne = { isHome: true, actorIdx: 9, startedAt: s.simTime, plan: 'place', placeAtM: 11 };
      return resolveOneOnOneAct(s, true, man);
    };
    expect([act(22), act(16), act(10.5)]).toEqual(['run', 'run', 'place']);
    // hurried by a chaser in range: now or never
    put(s.awayAgents[4], 92 - 1.4, 0);
    expect(act(13)).toBe('place');
  });

  it('the chip needs the keeper off his line, and the finish is his own game', () => {
    const s = newSim('v1550-chip');
    emptyPitch(s);
    const man = s.homeAgents[9];
    const chip = (keeperOutM: number) => {
      put(man, 105 - 14, 0);
      put(s.awayAgents[0], 105 - keeperOutM, 0);
      s.ball.x = man.x;
      s.ball.y = man.y;
      s.oneOnOne = { isHome: true, actorIdx: 9, startedAt: s.simTime, plan: 'chip', placeAtM: 10 };
      return resolveOneOnOneAct(s, true, man);
    };
    expect(chip(1.5)).toBe('run');
    expect(chip(6)).toBe('chip');
    const artist = resolveOneOnOneFinishWeights({ sho: 90, dri: 92 });
    const stopper = resolveOneOnOneFinishWeights({ sho: 60, dri: 62 });
    expect(artist.chip).toBeGreaterThan(stopper.chip * 3);
    expect(artist.round).toBeGreaterThan(stopper.round * 3);
    expect(artist.place).toBe(stopper.place);
    expect(resolveKeeperRoundChance({ dri: 92 }, { div: 75, ref: 75 })).toBeGreaterThan(resolveKeeperRoundChance({ dri: 74 }, { div: 88, ref: 88 }) + 0.15);
  });

  it('round the keeper: out past him with the goal still in front, and the keeper is down for a moment', () => {
    const exit = resolveKeeperRoundExit(true, { x: 90 / LM, y: 0.5 + 1 / WM }, { x: 94 / LM, y: 0.5 });
    expect(exit.x * LM).toBeGreaterThan(94);
    expect(exit.x * LM).toBeLessThanOrEqual(102.1);
    expect(Math.abs(exit.y - 0.5) * WM).toBeLessThan(6);
    expect(isKeeperBeaten({ simTime: 10 }, { gkBeatenUntil: 10.8 })).toBe(true);
    expect(isKeeperBeaten({ simTime: 11 }, { gkBeatenUntil: 10.8 })).toBe(false);
  });
});

describe('v15.5 a keeper who has been taken round', () => {
  it('goes down, lies there and gets up at the end: never frozen on his feet', () => {
    const s = newSim('v1550-down');
    const gk = s.awayAgents[0];
    s.simTime = 20;
    gk.gkBeatenUntil = 20 + KEEPER_ROUNDED_DOWN_SEC;
    setAgentPose(gk, 'gk_dive', KEEPER_ROUNDED_DOWN_SEC, 'none');
    gk.spriteAnimTimer = 0;
    const poses: [number, string, number][] = [];
    while (s.simTime < gk.gkBeatenUntil) {
      stepRoundedKeeperBody(s, gk, FIXED_DT);
      poses.push([s.simTime - 20, gk.spriteAction, resolveAgentSpriteFrame(gk).localFrame]);
      s.simTime += FIXED_DT;
    }
    const flat = poses.filter(([t]) => t > 0.5 && t < KEEPER_ROUNDED_DOWN_SEC - KEEPER_ROUNDED_GETUP_SEC - 0.05);
    expect(flat.length).toBeGreaterThan(30);
    expect(flat.every(([, pose, frame]) => pose === 'gk_dive' && frame >= 4)).toBe(true);
    expect(poses[poses.length - 1][1]).toBe('gk_low_collapse_save');
  });

  it('is drawn in his own fall: never in the body of a save, which ends up in the air', () => {
    const dressed = (beaten: boolean) => {
      let n = 0;
      for (let i = 0; i < 40; i += 1) {
        const s = newSim('v1560-fall');
        const gk = s.awayAgents[0];
        s.simTime = 20 + i;
        put(gk, 98, 0);
        s.ball.x = 96 / LM;
        s.ball.y = 0.5;
        stepMotionDressV2(s);
        if (beaten) gk.gkBeatenUntil = s.simTime + KEEPER_ROUNDED_DOWN_SEC;
        setAgentPose(gk, 'gk_dive', KEEPER_ROUNDED_DOWN_SEC, 'none');
        stepMotionDressV2(s);
        if (gk.motionVariant) n += 1;
      }
      return n;
    };
    expect(dressed(false)).toBeGreaterThan(5);
    expect(dressed(true)).toBe(0);
  });
});

describe('v15.6 the empty net', () => {
  const at = (x: number, y: number, sentOff = false) => ({ x, y, sentOff }) as unknown as PlayerAgentState;

  it('he rolls it past whoever is running back, not into him', () => {
    const keeper = at(0.9, 0.5);
    const low = pickEmptyNetY(0.93, 0.55, 0.995, [keeper, at(0.97, 0.57)]);
    const high = pickEmptyNetY(0.93, 0.45, 0.995, [keeper, at(0.97, 0.43)]);
    expect(low).toBeLessThan(0.5);
    expect(high).toBeGreaterThan(0.5);
    for (const y of [low, high]) {
      expect(y).toBeGreaterThanOrEqual(OPEN_PLAY_SHOT_CORNER_MIN_Y);
      expect(y).toBeLessThanOrEqual(OPEN_PLAY_SHOT_CORNER_MAX_Y);
    }
    // a man sent off or behind the ball is nobody's business
    expect(pickEmptyNetY(0.93, 0.55, 0.995, [keeper, at(0.97, 0.57, true), at(0.8, 0.55)])).toBe(pickEmptyNetY(0.93, 0.55, 0.995, [keeper]));
  });
});

describe('v15.5 the one-on-one label follows the picture', () => {
  it('a defender back in front for a moment and it is a big chance, not a one-on-one', () => {
    const s = newSim('v1550-label');
    s.simTime = 50;
    expect(beginLiveMoment(s, 'one_v_one', true, 9, 0.3)).toBe(true);
    noteOneOnOneOpen(s, true, 9, false);
    s.simTime += ONE_ON_ONE_CLOSED_SEC / 2;
    noteOneOnOneOpen(s, true, 9, true); // he is clear of him again
    s.simTime += ONE_ON_ONE_CLOSED_SEC;
    noteOneOnOneOpen(s, true, 9, false);
    expect(s.liveMoment?.kind).toBe('one_v_one');
    s.simTime += ONE_ON_ONE_CLOSED_SEC + 0.01;
    noteOneOnOneOpen(s, true, 9, false);
    expect(s.liveMoment?.kind).toBe('shot');
    expect(s.liveMoment?.outcome).toBeNull();
  });

  it('the keeper takes it off him: a line in the record, and no save or shot is counted', () => {
    const s = newSim('v1550-claim');
    s.simTime = 50;
    beginLiveMoment(s, 'one_v_one', true, 9, 0.3);
    const shots = s.liveMetrics.homeShots;
    const saves = s.liveMetrics.awaySaves;
    s.ball.ownerTeamIsHome = false;
    s.ball.ownerIdx = 0;
    stepLiveMoment(s);
    expect(s.liveMoment?.outcome).toBe('claimed');
    const line = s.liveEvents[s.liveEvents.length - 1].event;
    expect(line.type).toBe('chance');
    expect(line.teamId).toBe('H');
    expect(line.description).toContain(s.awayAgents[0].profile.name);
    expect(line.description).toContain(s.homeAgents[9].profile.name);
    expect([s.liveMetrics.homeShots, s.liveMetrics.awaySaves]).toEqual([shots, saves]);
    const lines = s.liveEvents.length;
    stepLiveMoment(s);
    expect(s.liveEvents).toHaveLength(lines);
  });
});

describe('v15.5 the one-touch combination', () => {
  it('a possession side strings balls together, a counter side goes straight', () => {
    const avg = (t: TacticId, route: Parameters<typeof resolveComboPassCount>[0]) => {
      const q = resolveTacticIdentityProfile({ tactic: t } as Parameters<typeof resolveTacticIdentityProfile>[0]).firstTime;
      let sum = 0;
      for (let i = 0; i < 20; i += 1) sum += resolveComboPassCount(route, q.oneTouch, q.chainMax, (i + 0.5) / 20);
      return sum / 20;
    };
    expect(avg('possession', 'tiki_taka_triangle')).toBeGreaterThanOrEqual(3);
    expect(avg('possession', 'through_ball')).toBeGreaterThan(avg('counter', 'through_ball') + 1);
    expect(avg('counter', 'through_ball')).toBeLessThan(0.5);
    expect(avg('wingplay', 'early_cross')).toBe(0);
  });

  it('the next ball goes to an onside man close by with room, never far back', () => {
    const s = newSim('v1550-pick');
    emptyPitch(s);
    const passer = s.homeAgents[6];
    put(passer, 70, 0);
    put(s.homeAgents[7], 75, 8); // on
    put(s.homeAgents[8], 58, 2); // a long way back
    put(s.homeAgents[10], 79, -6); // closer to goal but marked
    put(s.awayAgents[5], 79.5, -6.5);
    const base = {
      passer, from: { x: passer.x, y: passer.y }, attackers: s.homeAgents, defenders: s.awayAgents, attackIsHome: true, cameFrom: -1, returnsLeft: true, runnerIdx: 9,
      isOnside: () => true, laneSafety: () => 0.9,
    };
    const pick = pickComboPass(base)!;
    expect(pick.idx).toBe(7);
    const d = Math.hypot((pick.to.x - passer.x) * LM, (pick.to.y - passer.y) * WM);
    expect(d).toBeGreaterThanOrEqual(COMBO_PASS_MIN_M);
    expect(d).toBeLessThanOrEqual(COMBO_PASS_MAX_M);
    expect((pick.to.x - passer.x) * LM).toBeGreaterThanOrEqual(-COMBO_MAX_BACK_M);
    expect(pickComboPass({ ...base, isOnside: () => false })).toBeNull();
    expect(pickComboPass({ ...base, laneSafety: () => 0.1 })).toBeNull();
    expect(pickComboPass({ ...base, cameFrom: 7, returnsLeft: false })?.idx).not.toBe(7);
    expect(COMBO_MIN_ROOM_M).toBeGreaterThan(1);
  });

  it('two men come to offer, one either side of the ball', () => {
    const s = newSim('v1550-support');
    emptyPitch(s);
    const holder = s.homeAgents[6];
    put(holder, 66, 0);
    put(s.homeAgents[7], 60, 15);
    put(s.homeAgents[8], 62, -14);
    const offers = pickComboSupport({
      around: { x: holder.x, y: holder.y }, holderIdx: 6, runnerIdx: 9, attackers: s.homeAgents, defenders: s.awayAgents, attackIsHome: true, maxDepthX: 0.9, laneSafety: () => 1,
    });
    expect(offers).toHaveLength(2);
    expect(new Set(offers.map((o) => o.idx)).size).toBe(2);
    expect(offers.some((o) => o.to.y > holder.y) && offers.some((o) => o.to.y < holder.y)).toBe(true);
    expect(offers.every((o) => o.idx !== 6 && o.idx !== 9 && o.to.x <= 0.9)).toBe(true);
  });

  it('the move is counted from the passes really played, and a goal from it keeps its line', () => {
    const s = newSim('v1550-move');
    s.liveTouches = [];
    const pass = (t: number, firstTime: boolean) => noteMovePass(s, true, { t, idx: 6, x: 0.6 + t / 100, y: 0.5, firstTime });
    pass(1, false);
    pass(2, true);
    expect(isCombination(readMove({ ...s, simTime: 2.2 }, true))).toBe(false);
    pass(3, true);
    s.simTime = 3.2;
    expect(readMove(s, true)).toMatchObject({ passes: 3, firstTime: 2 });
    expect(isCombination(readMove(s, true))).toBe(true);
    expect(resolveComboPath(s)?.legs).toHaveLength(3);
    expect(readMove(s, false).passes).toBe(0);
    s.simTime = 3 + MOVE_GAP_SEC + 0.1;
    expect(readMove(s, true).passes).toBe(0);
    expect(resolveComboPath(s)).toBeNull();
    pass(20, true); // a new move after the gap
    s.simTime = 20;
    expect(readMove(s, true).passes).toBe(1);
  });

  it('writes every pass down once, and a cross or a switch is no part of a short combination', () => {
    const s = newSim('v1550-live', 'possession');
    let move = s.move;
    let seen = 0;
    let noted = 0;
    let twice = 0;
    for (let k = 0; k < 60 * 75 && !s.completed; k += 1) {
      stepPitchSim(s, FIXED_DT);
      if (s.move !== move) {
        move = s.move;
        seen = 0;
      }
      const passes = s.move?.passes ?? [];
      const fresh = passes.slice(seen);
      noted += fresh.length;
      if (new Set(fresh.map((p) => `${p.t}:${p.idx}`)).size < fresh.length) twice += 1;
      seen = passes.length;
    }
    expect(noted).toBeGreaterThan(15);
    expect(twice).toBe(0);

    s.liveTouches = [];
    s.move = null;
    const pass = (t: number, long?: boolean) => noteMovePass(s, true, { t, idx: 6, x: 0.6, y: 0.5, firstTime: true, ...(long ? { long } : {}) });
    pass(1);
    pass(2, true);
    pass(3);
    pass(4);
    s.simTime = 4.1;
    expect(readMove(s, true)).toMatchObject({ passes: 4, firstTime: 2 });
    pass(5, true);
    s.simTime = 5.1;
    expect(isCombination(readMove(s, true))).toBe(false);
  });

  it('the line goes pass by pass to the man who took it, and the shot starts at the boot that struck it', () => {
    const s = newSim('v1550-line');
    s.liveTouches = [];
    const pass = (t: number, idx: number, x: number, y: number) => noteMovePass(s, true, { t, idx, x, y, firstTime: true });
    pass(1, 6, 0.6, 0.4);
    pass(2, 7, 0.66, 0.5);
    pass(3, 8, 0.72, 0.42);
    const at = (simTime: number, x: number, y: number, ownerIdx: number | null) => {
      s.simTime = simTime;
      Object.assign(s.ball, { x, y, ownerIdx, ownerTeamIsHome: ownerIdx === null ? null : true });
      stepMoveLedger(s);
      return resolveComboPath(s)!.legs;
    };
    // on its way: the last leg ends at the ball
    expect(at(3.2, 0.76, 0.45, null).map((l) => l.to.x)).toEqual([0.66, 0.72, 0.76]);
    // taken, then carried on: the leg stays where he took it
    at(3.4, 0.8, 0.5, 9);
    expect(at(3.9, 0.86, 0.48, 9).map((l) => l.to.x)).toEqual([0.66, 0.72, 0.8]);
    noteMoveShot(s, true, 0.87, 0.48);
    const legs = at(4, 0.95, 0.5, null);
    expect(legs).toHaveLength(4);
    expect(legs[3]).toEqual({ from: { x: 0.87, y: 0.48 }, to: { x: 0.95, y: 0.5 } });
  });

  it('a possession side really plays them, more than a counter side', () => {
    const SEEDS = ['v1550-live', 'v1550-live-b', 'v1550-live-c'];
    const played = (tactic: TacticId) =>
      SEEDS.reduce((sum, seed) => {
        const s = newSim(seed, tactic);
        let home = 0;
        let before = 0;
        for (let k = 0; k < 60 * 75 && !s.completed; k += 1) {
          stepPitchSim(s, FIXED_DT);
          const n = s.stats.liveComboPasses ?? 0;
          if (n > before && s.director?.isHomeAttack) home += n - before;
          before = n;
        }
        return sum + home;
      }, 0);
    const possession = played('possession');
    const counter = played('counter');
    expect(possession).toBeGreaterThanOrEqual(6);
    expect(possession).toBeGreaterThan(counter * 1.5);
  }, 120_000);
});

describe('v15.5 a dribbler goes at the last man', () => {
  it('only with nobody covering, up the pitch, and only a real dribbler', () => {
    const top = { dri: 90, license: 1, depth: 0.75, cover: false };
    expect(resolveLoneMarkerPull(top)).toBeCloseTo(LONE_MARKER_PULL_MAX);
    expect(resolveLoneMarkerPull({ ...top, cover: true })).toBe(0);
    expect(resolveLoneMarkerPull({ ...top, depth: 0.45 })).toBe(0);
    expect(resolveLoneMarkerPull({ ...top, dri: 75 })).toBe(0);
    expect(resolveLoneMarkerPull({ ...top, license: 0.3 })).toBeLessThan(0.4);
  });
});
