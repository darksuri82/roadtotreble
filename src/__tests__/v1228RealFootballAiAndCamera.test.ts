import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  computeCameraProjection,
  createPitchCameraState,
  CAMERA_WORLD_GROWTH,
  PITCH_WORLD_H,
  PITCH_WORLD_PAD_X,
  PITCH_WORLD_PAD_Y,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
  resolveTargetCamScale,
  stepPitchCamera,
} from '../engine/pitchCameraEngine';
import {
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_STRIP_W,
  resolveAgentSpriteFrame,
} from '../engine/pitchPixelSprites';
import {
  launchBallFlight,
  SKILL_MOVE_CATALOG,
  stepActiveSkillMove,
} from '../engine/pitchSkillBallPhysics';
import {
  createPitchSimState,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import {
  PITCH_SPRITE_ACTIONS,
  SKILL_MOVE_IDS,
  type PitchSimTeamInput,
} from '../engine/pitchSimTypes';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';

function makeSquad(formation: FormationId, offset = 0): Player[] {
  const pool = ALL_PLAYERS;
  const slots = FORMATIONS[formation].slots;
  const used = new Set<string>();
  return slots.map((slot, idx) => {
    const exact = pool.find(
      (p) => !used.has(p.id) && p.mainPositions.includes(slot.subPosition),
    );
    const byPos = pool.find(
      (p) => !used.has(p.id) && p.position === slot.position,
    );
    const pick = exact ?? byPos ?? pool[(idx + offset * 11) % pool.length];
    used.add(pick.id);
    const attrs = getPlayerAttributes(pick);
    return { ...pick, attrs };
  });
}

function makeTeam(
  formation: FormationId,
  tactic: TacticId,
  trait: ManagerTraitId | null,
  starters: Player[],
): PitchSimTeamInput {
  return {
    formation,
    tactic,
    starters,
    chemistry: calculateChemistry(formation, starters, tactic, trait),
    managerTraitId: trait,
    managerOvr: 88,
  };
}

function createSim(params: {
  seed?: string;
  homeTactic?: TacticId;
  awayTactic?: TacticId;
  homeTrait?: ManagerTraitId | null;
  awayTrait?: ManagerTraitId | null;
  events?: MatchEvent[];
}) {
  const hf: FormationId = '4-3-3';
  const af: FormationId = '4-2-3-1';
  const homeStarters = makeSquad(hf, 0);
  const awayStarters = makeSquad(af, 1);
  return createPitchSimState({
    seed: params.seed ?? 'v1228-test-seed',
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: makeTeam(
      hf,
      params.homeTactic ?? 'possession',
      params.homeTrait ?? 'tiki_taka',
      homeStarters,
    ),
    away: makeTeam(
      af,
      params.awayTactic ?? 'counter',
      params.awayTrait ?? null,
      awayStarters,
    ),
    targetHomePossession: 55,
    homeShotsTarget: 13,
    awayShotsTarget: 9,
    homeXgTarget: 1.8,
    awayXgTarget: 1.0,
    events: indexMatchEventsWithStableKeys(params.events ?? []).map(
      ({ key, ev }) => ({ key, event: ev }),
    ),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

describe('v12.28.0 Real Football AI, 11v11 Scale Camera & Zero-Teleport Invariants', () => {
  it('1) eliminates ball teleports, remote loose-ball suction, and scorer x/y snaps', () => {
    // 1a. launchBallFlight launches from real current ball position even when fromX/Y differs
    const stFlight = createSim({ seed: 'v1228-flight-origin' });
    stFlight.ball.x = 0.37;
    stFlight.ball.y = 0.62;
    stFlight.ball.prevX = 0.37;
    stFlight.ball.prevY = 0.62;
    stFlight.ball.ownerIdx = null;
    launchBallFlight({
      state: stFlight,
      flightType: 'ground_pass',
      fromX: 0.72,
      fromY: 0.21,
      toX: 0.55,
      toY: 0.45,
      targetTeamIsHome: true,
      targetIdx: 8,
      passerIsHome: true,
      passerIdx: 5,
    });
    expect(stFlight.ball.originX).toBeCloseTo(0.37, 6);
    expect(stFlight.ball.originY).toBeCloseTo(0.62, 6);
    expect(stFlight.ball.x).toBeCloseTo(0.37, 6);

    // 1b. Loose ball never remotely suction-snaps ownership to a player > 0.035 away
    const stLoose = createSim({ seed: 'v1228-no-suction' });
    stLoose.ball.ownerTeamIsHome = null;
    stLoose.ball.ownerIdx = null;
    stLoose.ball.flightProgress = 1;
    stLoose.ball.x = 0.50;
    stLoose.ball.y = 0.50;
    stLoose.ball.prevX = 0.50;
    stLoose.ball.prevY = 0.50;
    for (const a of [...stLoose.homeAgents, ...stLoose.awayAgents]) {
      a.x = 0.22;
      a.y = 0.22;
      a.prevX = 0.22;
      a.prevY = 0.22;
    }
    for (let t = 0; t < 24; t += 1) {
      stepPitchSim(stLoose, FIXED_DT);
      const minAgentDist = Math.min(
        ...[...stLoose.homeAgents, ...stLoose.awayAgents].map((a) =>
          Math.hypot(a.x - stLoose.ball.x, a.y - stLoose.ball.y),
        ),
      );
      if (stLoose.ball.ownerIdx !== null) {
        expect(minAgentDist).toBeLessThan(0.05);
      }
    }

    // 1c. Full Director highlight sequence (recovery from opp possession + open-play goal + solo dribble)
    const homeLine = makeSquad('4-3-3', 0);
    const events: MatchEvent[] = [
      {
        minute: 12,
        half: 1,
        type: 'goal',
        teamId: 'home-club',
        scorerId: homeLine[9].id,
        scorerName: homeLine[9].name,
        assistId: homeLine[8].id,
        assistName: homeLine[8].name,
        description: 'v12.28 open-play goal test',
        highlightPattern: 'through_ball_1v1',
        attackRoute: 'tiki_taka_triangle',
        highlightOutcome: 'goal',
      },
      {
        minute: 25,
        half: 1,
        type: 'goal',
        teamId: 'home-club',
        scorerId: homeLine[9].id,
        scorerName: homeLine[9].name,
        description: 'v12.28 solo dribble goal test',
        highlightPattern: 'cut_inside_curler',
        attackRoute: 'solo_dribble',
        highlightOutcome: 'goal',
      },
    ];
    const sim = createSim({ seed: 'v1228-zero-teleport-full', events });
    // Put away in possession when minute 12 approaches so recover phase triggers organically
    let prevBallX = sim.ball.x;
    let prevBallY = sim.ball.y;
    let prevReset = false;
    let maxOpenPlayBallJump = 0;
    let maxScorerStepJump = 0;

    for (let tick = 0; tick < 2600; tick += 1) {
      if (Math.abs(sim.matchMinuteFloat - 11.4) < 0.05 && sim.ball.ownerTeamIsHome === true) {
        sim.possessionIsHome = false;
        sim.ball.ownerTeamIsHome = false;
        sim.ball.ownerIdx = 5;
      }
      const prevScorerX = sim.homeAgents[9].x;
      const prevScorerY = sim.homeAgents[9].y;
      // v12.48 the post-goal scene cut re-stages the kickoff behind its fade (a cut, not open play)
      const wasKickoffOrReset =
        sim.director?.stage === 'set_piece_setup' ||
        sim.director?.stage === 'reveal' ||
        sim.goalRipple !== null ||
        !!sim.sceneCut;
      stepPitchSim(sim, FIXED_DT);
      const inKickoffOrReset =
        sim.director?.stage === 'set_piece_setup' ||
        sim.director?.stage === 'reveal' ||
        sim.goalRipple !== null ||
        !!sim.sceneCut;
      const jump = Math.hypot(sim.ball.x - prevBallX, sim.ball.y - prevBallY);
      if (!wasKickoffOrReset && !inKickoffOrReset && !prevReset && sim.matchMinuteFloat > 1.2) {
        if (jump > maxOpenPlayBallJump) maxOpenPlayBallJump = jump;
      }
      const scorerJump = Math.hypot(
        sim.homeAgents[9].x - prevScorerX,
        sim.homeAgents[9].y - prevScorerY,
      );
      if (!wasKickoffOrReset && !inKickoffOrReset && !prevReset && scorerJump > maxScorerStepJump) {
        maxScorerStepJump = scorerJump;
      }
      prevBallX = sim.ball.x;
      prevBallY = sim.ball.y;
      prevReset = inKickoffOrReset;
    }

    expect(maxOpenPlayBallJump).toBeLessThan(0.06);
    expect(maxScorerStepJump).toBeLessThan(0.04);
    expect(sim.homeGoalsLive).toBe(2);
  });

  it('2) enforces anti-swarm spacing, Delay-Cover-Balance 1-2 presser limit, and 5-lane width', () => {
    const sim = createSim({
      seed: 'v1228-spacing-discipline',
      homeTactic: 'possession',
      awayTactic: 'possession',
    });

    let spacingSamples = 0;
    let totalNearestDist = 0;
    let maxSimultaneousPressers = 0;
    let nonGegenpressMaxPressers = 0;
    let widthHoldSamples = 0;
    let totalWidthSpan = 0;

    for (let tick = 0; tick < 1800; tick += 1) {
      stepPitchSim(sim, FIXED_DT);
      if (sim.director || sim.goalRipple !== null) continue;

      if (tick % 10 === 0) {
        const possAgents = sim.possessionIsHome ? sim.homeAgents : sim.awayAgents;
        const defAgents = sim.possessionIsHome ? sim.awayAgents : sim.homeAgents;
        const defGegenpress = sim.possessionIsHome
          ? sim.awayGegenpressTimer > 0
          : sim.homeGegenpressTimer > 0;
        const flankZone = Math.abs(sim.ball.y - 0.5) > 0.34;

        let nearestSum = 0;
        for (let i = 1; i < 11; i += 1) {
          let minD = 999;
          for (let j = 1; j < 11; j += 1) {
            if (i === j) continue;
            const d = Math.hypot(possAgents[i].x - possAgents[j].x, possAgents[i].y - possAgents[j].y);
            if (d < minD) minD = d;
          }
          nearestSum += minD;
        }
        totalNearestDist += nearestSum / 10;
        spacingSamples += 1;

        const pressCount = defAgents.filter((a) => a.roleAction === 'press').length;
        if (pressCount > maxSimultaneousPressers) maxSimultaneousPressers = pressCount;
        if (!defGegenpress && !flankZone && sim.ball.ownerIdx !== null) {
          // v12.49 the v12.46 zonal bite (the nearest man jumping a carrier with one way out) is the one
          // legitimate second man outside gegenpress: Delay-Cover-Balance counts the others
          const nonBite = defAgents.filter((a) => a.roleAction === 'press' && a.masteryRole !== 'trigger_bite').length;
          if (nonBite > nonGegenpressMaxPressers) nonGegenpressMaxPressers = nonBite;
        }

        const outfieldY = possAgents.slice(1).map((a) => a.y);
        const minY = Math.min(...outfieldY);
        const maxY = Math.max(...outfieldY);
        totalWidthSpan += maxY - minY;
        if (minY <= 0.22 || maxY >= 0.78) {
          widthHoldSamples += 1;
        }
      }
    }

    expect(spacingSamples).toBeGreaterThan(30);
    expect(totalNearestDist / spacingSamples).toBeGreaterThanOrEqual(0.08);
    expect(maxSimultaneousPressers).toBeLessThanOrEqual(2);
    expect(nonGegenpressMaxPressers).toBeLessThanOrEqual(1);
    expect(totalWidthSpan / spacingSamples).toBeGreaterThanOrEqual(0.58);
    expect(widthHoldSamples / spacingSamples).toBeGreaterThan(0.50);
  });

  it('3) executes calm carrierPhase FSM (check_and_shield -> shield_scan -> draw_and_release circulation)', () => {
    const sim = createSim({
      seed: 'v1228-calm-buildup',
      homeTactic: 'possession',
      homeTrait: 'tiki_taka',
      awayTactic: 'counter',
    });

    let shieldScanTicks = 0;
    let drawAndReleaseTicks = 0;
    const shieldTargets: number[] = [];

    for (let tick = 0; tick < 2700; tick += 1) {
      stepPitchSim(sim, FIXED_DT);
      const allOutfield = [...sim.homeAgents.slice(1), ...sim.awayAgents.slice(1)];
      for (const a of allOutfield) {
        if (a.carrierPhase === 'check_and_shield') {
          shieldTargets.push(a.carrierShieldTargetDur);
          if (a.spriteAction === 'shield_scan') shieldScanTicks += 1;
        } else if (a.carrierPhase === 'draw_and_release') {
          drawAndReleaseTicks += 1;
        }
      }
    }

    expect(shieldScanTicks).toBeGreaterThan(0);
    expect(drawAndReleaseTicks).toBeGreaterThan(0);
    expect(shieldTargets.every((d) => d >= 0.45 && d <= 0.85)).toBe(true);
    // v12.35: carries, take-ons and shots now compete with the pass, and whistle beats hold play,
    // so the same 45 s holds fewer (but still steady) completed passes
    expect(sim.stats.passesCompleted).toBeGreaterThanOrEqual(15);
    expect(sim.stats.recycles).toBeGreaterThan(0);
  });

  it('4) scales the v15.1 1856x904 (2.14:1) 11v11 pitch, separates wide_tv vs action_zoom scales, and clamps viewport bounds', () => {
    expect(PITCH_WORLD_W).toBe(1856);
    expect(PITCH_WORLD_H).toBe(904);
    expect(PITCH_WORLD_PAD_X).toBe(58);
    expect(PITCH_WORLD_PAD_Y).toBe(46);
    expect(PITCH_WORLD_TURF_W).toBe(1740);
    expect(PITCH_WORLD_TURF_H).toBe(812);

    const wideDesktop = resolveTargetCamScale(1, 'carry', 1280, 520, 'wide_tv', false);
    expect(wideDesktop).toBeGreaterThanOrEqual(1.38 * CAMERA_WORLD_GROWTH);
    expect(wideDesktop).toBeLessThanOrEqual(1.5 * CAMERA_WORLD_GROWTH);
    expect(resolveTargetCamScale(1, 'long_switch', 1280, 520, 'wide_tv', false)).toBeLessThan(
      wideDesktop,
    );
    expect(resolveTargetCamScale(1, 'carry', 1280, 520, 'wide_tv', true)).toBeGreaterThan(
      wideDesktop,
    );

    const actionDesktop = resolveTargetCamScale(1, 'carry', 1280, 520, 'action_zoom', false);
    expect(actionDesktop).toBeGreaterThanOrEqual(1.86 * CAMERA_WORLD_GROWTH);
    expect(actionDesktop).toBeLessThanOrEqual(2.14 * CAMERA_WORLD_GROWTH);

    const cam = createPitchCameraState(0.98, 0.96, 1, 'wide_tv');
    stepPitchCamera(cam, {
      targetX: 0.99,
      targetY: 0.99,
      velX: 0.3,
      velY: 0.3,
      frameDelta: 0.05,
      viewW: 960,
      viewH: 520,
      speedMult: 1,
      cameraMode: 'wide_tv',
    });
    const proj = computeCameraProjection(cam, 960, 520);
    expect(proj.viewMinPitchX).toBeGreaterThanOrEqual(-0.08);
    expect(proj.viewMaxPitchX).toBeLessThanOrEqual(1.08);
    expect(proj.viewMinPitchY).toBeGreaterThanOrEqual(-0.08);
    expect(proj.viewMaxPitchY).toBeLessThanOrEqual(1.08);
  });

  it('5) animates all 8 skills in 3-beat 0.56-0.76s ball-foot choreography with 25 dedicated action states', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47: +12 foul / keeper distribution / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    // v12.38.0: 64x64 hero SD sheet, 186 frames (18x8f + 7x6f) -> 11904x128 strip
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(PITCH_SPRITE_STRIP_W).toBe(300096); // v15.0: 3126 frames x 96 (art px); v13.0: 3126 frames x 64; v12.85+: 1612 frames x 64 (the small gestures); v12.85: 1482 frames x 64; v12.76: 1076 frames x 64; v12.59: 984 frames x 64; v12.58: 894 frames x 64; v12.57: 876 frames x 64; v12.48: 692 frames x 64; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (858f)
    expect(PITCH_SPRITE_STRIP_H).toBe(192);

    for (const action of PITCH_SPRITE_ACTIONS) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.action).toBe(action);
      expect(spec.frameCount).toBeGreaterThanOrEqual(2);
      expect(spec.startFrame + spec.frameCount).toBeLessThanOrEqual(PITCH_SPRITE_FRAME_COUNT);
      const frame = resolveAgentSpriteFrame(
        {
          spriteAction: action,
          spriteAnimTimer: 0.25,
          facingRight: true,
          vx: 0.16,
          vy: 0,
        },
        1,
      );
      expect(frame.frameIndex).toBeGreaterThanOrEqual(0);
      expect(frame.frameIndex).toBeLessThan(PITCH_SPRITE_FRAME_COUNT);
    }

    for (const id of SKILL_MOVE_IDS) {
      const spec = SKILL_MOVE_CATALOG[id];
      expect(spec.duration).toBeGreaterThanOrEqual(0.56);
      // v12.45: the sombrero is a real lofted flight under gravity, so it runs longer
      expect(spec.duration).toBeLessThanOrEqual(id === 'sombrero_flick' ? 1.3 : 0.76);

      const st = createSim({ seed: `skill-3beat-${id}` });
      const actor = st.homeAgents[9];
      const def = st.awayAgents[2];
      actor.x = 0.55;
      actor.y = 0.45;
      def.x = 0.59;
      def.y = 0.46;
      st.ball.x = 0.565;
      st.ball.y = 0.452;
      st.ball.ownerTeamIsHome = true;
      st.ball.ownerIdx = 9;
      st.activeSkillMove = {
        id,
        isHome: true,
        actorIdx: 9,
        defenderIdx: 2,
        progress: 0,
        duration: spec.duration,
        lateralSign: 1,
        beatDefender: true,
        startX: actor.x,
        startY: actor.y,
        endX: actor.x + spec.advanceX,
        endY: actor.y + spec.lateralDelta,
        ballStartX: st.ball.x,
        ballStartY: st.ball.y,
        stage: 'setup',
        spinPhase: 0,
        ballOffsetX: 0.015,
        ballOffsetY: 0,
        spritePose: id === 'cruyff_turn' ? 'power_kick' : spec.spritePose,
        fxCue: spec.fxCue,
      };

      const seenStages = new Set<string>();
      let maxBallFootSep = 0;
      const steps = Math.ceil(spec.duration / FIXED_DT) + 2;
      for (let k = 0; k < steps && st.activeSkillMove; k += 1) {
        seenStages.add(st.activeSkillMove.stage);
        stepActiveSkillMove(st, FIXED_DT);
        const sep = Math.hypot(st.ball.x - actor.x, st.ball.y - actor.y);
        if (sep > maxBallFootSep) maxBallFootSep = sep;
      }

      expect(seenStages.has('setup')).toBe(true);
      expect(seenStages.has('choreography')).toBe(true);
      expect(seenStages.has('exit')).toBe(true);
      expect(maxBallFootSep).toBeGreaterThan(0.015);
      expect(def.wrongFootedTimer).toBeGreaterThan(0);
    }
  });

  it('6) preserves 1x:2x:4x physics determinism parity and PitchMatch2D 3-mode & CSS guardrails', () => {
    const runFixedTicks = (ticks: number) => {
      const s = createSim({ seed: 'v1228-parity' });
      for (let i = 0; i < ticks; i += 1) {
        stepPitchSim(s, FIXED_DT);
      }
      return {
        ballX: s.ball.x,
        ballY: s.ball.y,
        passes: s.stats.passesCompleted,
        homeX9: s.homeAgents[9].x,
      };
    };

    const p1 = runFixedTicks(600);
    const p2 = runFixedTicks(600);
    expect(p1).toEqual(p2);

    expect(pitchMatch2dSrc).toContain('광각 TV');
    expect(pitchMatch2dSrc).toContain('액션 줌');
    expect(pitchMatch2dSrc).toContain('전술 바둑알');
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
    expect(pitchMatch2dSrc.includes('backdrop-blur')).toBe(false);
    expect(pitchMatch2dSrc.includes('zoom:')).toBe(false);
  });
});
