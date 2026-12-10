import { describe, expect, it } from 'vitest';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import whatsNewModalSrc from '../components/common/WhatsNewModal.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  computeCameraProjection,
  createPitchCameraState,
  PITCH_WORLD_H,
  PITCH_WORLD_TURF_H,
  PITCH_WORLD_TURF_W,
  PITCH_WORLD_W,
  resolveTargetCamScale,
  stepPitchCamera,
} from '../engine/pitchCameraEngine';
import {
  applyAgentSteering,
  placeAgentForSetPiece,
  resetBallToSpot,
} from '../engine/pitchSkillBallPhysics';
import {
  createPitchSimState,
  FIXED_DT,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimTeamInput } from '../engine/pitchSimTypes';
import { updateTeamAgentsTactical } from '../engine/pitchTacticalAiEngine';
import {
  buildBaseFormationCoords,
  computeDynamicFormationTarget,
} from '../engine/pitchTacticalParams';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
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
    return { ...pick, attrs: getPlayerAttributes(pick) };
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

function createHotfixSim(params?: {
  seed?: string;
  homeFormation?: FormationId;
  awayFormation?: FormationId;
  homeTactic?: TacticId;
  awayTactic?: TacticId;
  half?: 1 | 2;
  startMinute?: number;
  endMinute?: number;
  initialHomePoss?: number;
}) {
  const hf = params?.homeFormation ?? '4-3-3';
  const af = params?.awayFormation ?? '4-4-2';
  const homeStarters = makeSquad(hf, 0);
  const awayStarters = makeSquad(af, 2);
  return createPitchSimState({
    seed: params?.seed ?? 'v12281-hotfix-seed',
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: makeTeam(hf, params?.homeTactic ?? 'possession', 'tiki_taka', homeStarters),
    away: makeTeam(af, params?.awayTactic ?? 'counter', null, awayStarters),
    targetHomePossession: params?.initialHomePoss ?? 56,
    homeShotsTarget: 12,
    awayShotsTarget: 10,
    homeXgTarget: 1.6,
    awayXgTarget: 1.1,
    events: [],
    half: params?.half ?? 1,
    startMinute: params?.startMinute ?? 1,
    endMinute: params?.endMinute ?? 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    initialLiveMetrics:
      params?.initialHomePoss !== undefined
        ? {
            homePossession: params.initialHomePoss,
            homeShots: 6,
            awayShots: 4,
            homeShotsOnTarget: 3,
            awayShotsOnTarget: 2,
            homeSaves: 2,
            awaySaves: 2,
            homeXg: 0.9,
            awayXg: 0.5,
          }
        : undefined,
  });
}

describe('v12.28.1 Pitch & Engine Hotfix Verification', () => {
  it('1) prevents GK from facing own net and enforces unlimited-distance OOP & stationary ball-facing', () => {
    const st = createHotfixSim({ seed: 'v12281-facing' });
    const homeGk = st.homeAgents[0];
    const awayGk = st.awayAgents[0];

    // Even if forced backward heading in set piece, GK locks toward opponent goal
    placeAgentForSetPiece(homeGk, 0.06, 0.50, Math.PI);
    expect(homeGk.facingRight).toBe(true);
    expect(Math.cos(homeGk.facingAngle)).toBeGreaterThan(0.5);

    placeAgentForSetPiece(awayGk, 0.94, 0.50, 0);
    expect(awayGk.facingRight).toBe(false);
    expect(Math.cos(awayGk.facingAngle)).toBeLessThan(-0.5);

    // GK backpedaling with ball behind goal line or high wing still faces pitch/ball
    for (let f = 0; f < 12; f += 1) {
      applyAgentSteering({
        agent: homeGk,
        targetX: 0.035,
        targetY: 0.52,
        sprintDemand: 0.5,
        teammates: st.homeAgents,
        jockeyBallPos: { x: 0.02, y: 0.85 },
        doctrine: st.homeDoctrine,
        dt: 1 / 60,
        isDefendingTeam: true,
      });
      applyAgentSteering({
        agent: awayGk,
        targetX: 0.965,
        targetY: 0.48,
        sprintDemand: 0.5,
        teammates: st.awayAgents,
        jockeyBallPos: { x: 0.98, y: 0.15 },
        doctrine: st.awayDoctrine,
        dt: 1 / 60,
        isDefendingTeam: true,
      });
    }
    expect(homeGk.facingRight).toBe(true);
    expect(Math.cos(homeGk.facingAngle)).toBeGreaterThan(0.1);
    expect(awayGk.facingRight).toBe(false);
    expect(Math.cos(awayGk.facingAngle)).toBeLessThan(-0.1);

    // OOP defender far from ball (dist > 0.55 >> old 0.14 cap) with postSpeed < 0.145 faces ball
    const farDef = st.homeAgents[2];
    farDef.x = 0.25;
    farDef.y = 0.25;
    farDef.vx = -0.04;
    farDef.vy = 0;
    farDef.facingAngle = Math.PI;
    farDef.facingRight = false;
    farDef.roleAction = 'cover';
    const ballPos = { x: 0.78, y: 0.62 };
    for (let f = 0; f < 30; f += 1) {
      applyAgentSteering({
        agent: farDef,
        targetX: 0.23,
        targetY: 0.25,
        sprintDemand: 0.25,
        teammates: st.homeAgents,
        jockeyBallPos: ballPos,
        doctrine: st.homeDoctrine,
        dt: 1 / 60,
        isDefendingTeam: true,
      });
    }
    const targetAng = Math.atan2(ballPos.y - farDef.y, ballPos.x - farDef.x);
    expect(Math.cos(farDef.facingAngle - targetAng)).toBeGreaterThan(0.9);
    expect(farDef.facingRight).toBe(true);

    // Stationary off-ball attacker (postSpeed <= 0.025) turns toward ball rather than frozen last heading
    const idleAtk = st.homeAgents[9];
    idleAtk.x = 0.45;
    idleAtk.y = 0.50;
    idleAtk.vx = 0;
    idleAtk.vy = 0;
    idleAtk.facingAngle = Math.PI;
    idleAtk.facingRight = false;
    idleAtk.roleAction = 'support';
    for (let f = 0; f < 30; f += 1) {
      applyAgentSteering({
        agent: idleAtk,
        targetX: idleAtk.x,
        targetY: idleAtk.y,
        sprintDemand: 0,
        teammates: st.homeAgents,
        jockeyBallPos: { x: 0.85, y: 0.50 },
        doctrine: st.homeDoctrine,
        dt: 1 / 60,
        isDefendingTeam: false,
      });
    }
    expect(idleAtk.facingRight).toBe(true);
    expect(Math.cos(idleAtk.facingAngle)).toBeGreaterThan(0.9);
  });

  it('2) differentiates IP (0.086) vs OOP (0.056) separation and synchronizes OOP Back-4 line with ball-side shuttle', () => {
    const stSep = createHotfixSim({ seed: 'v12281-sep-pair', homeFormation: '4-4-2', awayFormation: '4-3-3' });

    // Separation radius check at dist = 0.068 (between OOP 0.056 and IP 0.086)
    for (let k = 1; k < stSep.homeAgents.length; k += 1) {
      stSep.homeAgents[k].x = 0.90;
      stSep.homeAgents[k].y = 0.90;
    }
    const defA = stSep.homeAgents[2];
    const defB = stSep.homeAgents[3];
    defA.x = 0.30;
    defA.y = 0.466;
    defB.x = 0.30;
    defB.y = 0.534; // 0.068 separation
    defA.vx = 0;
    defA.vy = 0;
    defA.heading = -Math.PI / 2;
    defA.roleAction = 'mark';
    for (let f = 0; f < 10; f += 1) {
      applyAgentSteering({
        agent: defA,
        targetX: 0.30,
        targetY: 0.466,
        sprintDemand: 0,
        teammates: stSep.homeAgents,
        jockeyBallPos: { x: 0.6, y: 0.5 },
        doctrine: stSep.homeDoctrine,
        dt: 1 / 30,
        isDefendingTeam: true,
      });
    }
    const oopMovedY = Math.abs(defA.y - 0.466);
    // Outside 0.056 OOP radius -> zero push apart
    expect(oopMovedY).toBeLessThan(0.001);

    defA.x = 0.30;
    defA.y = 0.466;
    defA.vx = 0;
    defA.vy = 0;
    defA.heading = -Math.PI / 2;
    defA.roleAction = 'support';
    for (let f = 0; f < 10; f += 1) {
      applyAgentSteering({
        agent: defA,
        targetX: 0.30,
        targetY: 0.466,
        sprintDemand: 0,
        teammates: stSep.homeAgents,
        jockeyBallPos: { x: 0.6, y: 0.5 },
        doctrine: stSep.homeDoctrine,
        dt: 1 / 30,
        isDefendingTeam: false,
      });
    }
    // Inside 0.086 IP radius -> pushes away upward cleanly
    expect(defA.y).toBeLessThan(0.463);

    // OOP Back-4 line sync + ball-side shuttle
    const st = createHotfixSim({ seed: 'v12281-compact', homeFormation: '4-4-2', awayFormation: '4-3-3' });
    st.possessionIsHome = false;
    st.ball.ownerTeamIsHome = false;
    st.ball.ownerIdx = 8;
    st.ball.x = 0.42;
    st.ball.y = 0.16;
    st.awayAgents[8].x = 0.42;
    st.awayAgents[8].y = 0.16;
    for (let tick = 0; tick < 90; tick += 1) {
      updateTeamAgentsTactical({
        state: st,
        isHome: true,
        effDt: 1 / 30,
        territorialShiftX: 0,
      });
    }
    const homeBackFour = st.homeAgents
      .slice(1)
      .filter((a) => ['LB', 'CB', 'RB'].includes(a.profile.subPosition));
    expect(homeBackFour.length).toBeGreaterThanOrEqual(4);
    const minBackX = Math.min(...homeBackFour.map((a) => a.x));
    const maxBackX = Math.max(...homeBackFour.map((a) => a.x));
    expect(maxBackX - minBackX).toBeLessThan(0.11);
    const avgBackY = homeBackFour.reduce((s, a) => s + a.y, 0) / homeBackFour.length;
    expect(avgBackY).toBeLessThan(0.49);
  });

  it('3) expands pitch world (v12.42: 1600x780, 1500x700 turf, 2.14:1) with cover-fit TV scaling and clamped bounds', () => {
    expect(PITCH_WORLD_W).toBe(1600);
    expect(PITCH_WORLD_H).toBe(780);
    expect(PITCH_WORLD_TURF_W).toBe(1500);
    expect(PITCH_WORLD_TURF_H).toBe(700);
    expect(PITCH_WORLD_TURF_W / PITCH_WORLD_TURF_H).toBeCloseTo(1200 / 560, 4);

    for (const vp of [
      { w: 360, h: 210 },
      { w: 910, h: 520 },
      { w: 1280, h: 520 },
    ]) {
      const wideCam = createPitchCameraState(0.5, 0.5, 1, 'wide_tv');
      stepPitchCamera(wideCam, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 0,
        velY: 0,
        frameDelta: 1 / 60,
        viewW: vp.w,
        viewH: vp.h,
        speedMult: 1,
        cameraMode: 'wide_tv',
      });
      const wideProj = computeCameraProjection(wideCam, vp.w, vp.h);

      const actionCam = createPitchCameraState(0.5, 0.5, 1, 'action_zoom');
      stepPitchCamera(actionCam, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 0,
        velY: 0,
        frameDelta: 1 / 60,
        viewW: vp.w,
        viewH: vp.h,
        speedMult: 1,
        cameraMode: 'action_zoom',
      });
      const actionProj = computeCameraProjection(actionCam, vp.w, vp.h);

      expect(wideProj.scaleX).toBe(wideProj.scaleY);
      expect(actionProj.scaleX).toBe(actionProj.scaleY);
      expect(wideProj.viewMaxPitchX - wideProj.viewMinPitchX).toBeGreaterThan(
        actionProj.viewMaxPitchX - actionProj.viewMinPitchX,
      );
      expect(wideProj.viewMinPitchX).toBeGreaterThanOrEqual(0);
      expect(wideProj.viewMaxPitchX).toBeLessThanOrEqual(1);
    }

    expect(resolveTargetCamScale(1, 'carry', 1280, 520, 'wide_tv')).toBeLessThan(
      resolveTargetCamScale(1, 'carry', 1280, 520, 'action_zoom'),
    );
  });

  it('4) recovers stationary loose balls via dual-team sprint without ghost magnet ball launch', () => {
    const st = createHotfixSim({ seed: 'v12281-loose-chase' });
    // Clear active possession cleanly and place stationary ball in central midfield
    resetBallToSpot(st, 0.50, 0.50, null, null);
    st.homeAgents[6].x = 0.36;
    st.homeAgents[6].y = 0.50;
    st.awayAgents[6].x = 0.66;
    st.awayAgents[6].y = 0.50;

    let sawGhostGroundPassFromDeadBall = false;
    let recoveredTick = -1;

    for (let tick = 0; tick < 180; tick += 1) {
      const prevOwner = st.ball.ownerIdx;
      const prevProg = st.ball.flightProgress;
      stepPitchSim(st, FIXED_DT);
      if (
        prevOwner === null &&
        prevProg >= 1 &&
        st.ball.ownerIdx === null &&
        st.ball.flightType === 'ground_pass' &&
        st.ball.flightProgress < 1
      ) {
        sawGhostGroundPassFromDeadBall = true;
      }
      if (st.ball.ownerIdx !== null && recoveredTick < 0) {
        recoveredTick = tick;
        break;
      }
    }

    expect(sawGhostGroundPassFromDeadBall).toBe(false);
    expect(recoveredTick).toBeGreaterThanOrEqual(0);
    expect(recoveredTick).toBeLessThan(150);
  });

  it('5) keeps Regista ahead of CB line in progression and preserves 2nd-half possession continuity', () => {
    // Part A: Regista progression X ahead of CB line (no own-box trap)
    const stReg = createHotfixSim({
      seed: 'v12281-regista-prog',
      homeFormation: '4-3-3',
      homeTactic: 'possession',
    });
    const cdmIdx = stReg.homeAgents.findIndex(
      (a) =>
        a.profile.assignedRole === 'regista' ||
        a.profile.assignedRole === 'ball_winner_anchor' ||
        a.profile.subPosition === 'CDM',
    );
    expect(cdmIdx).toBeGreaterThan(0);

    const regAgent = stReg.homeAgents[cdmIdx];
    const baseCoords = buildBaseFormationCoords('4-3-3', true);
    const dynTarget = computeDynamicFormationTarget({
      slotIndex: cdmIdx,
      base: baseCoords[cdmIdx],
      isHome: true,
      mode: 'progression',
      ball: { x: 0.48, y: 0.5 },
      doctrine: stReg.homeDoctrine,
      profile: regAgent.profile,
      territorialShiftX: 0.06,
      simTime: 10,
    });
    expect(dynTarget.x).toBeGreaterThan(0.28);

    stReg.possessionIsHome = true;
    stReg.ball.ownerTeamIsHome = true;
    stReg.ball.ownerIdx = 2; // CB has the ball in progression
    stReg.homeAgents[2].x = 0.34;
    stReg.homeAgents[3].x = 0.34;
    stReg.ball.x = 0.45;
    for (let t = 0; t < 40; t += 1) {
      updateTeamAgentsTactical({
        state: stReg,
        isHome: true,
        effDt: 1 / 30,
        territorialShiftX: 0.06,
      });
    }
    const cbAvgX = (stReg.homeAgents[2].x + stReg.homeAgents[3].x) * 0.5;
    expect(regAgent.targetX).toBeGreaterThan(cbAvgX + 0.04);

    // Part B: 2nd-half possession continuity
    const h2 = createHotfixSim({
      seed: 'v12281-half2-poss',
      half: 2,
      startMinute: 45,
      endMinute: 90,
      initialHomePoss: 64,
    });
    expect(h2.homePossTicks).toBeGreaterThan(30);
    // Simulate first 3 seconds with Away holding the ball after kickoff
    h2.possessionIsHome = false;
    h2.ball.ownerTeamIsHome = false;
    h2.ball.ownerIdx = 8;
    for (let s = 0; s < 45; s += 1) {
      h2.possessionIsHome = false;
      stepPitchSim(h2, FIXED_DT);
    }
    expect(h2.liveMetrics.homePossession).toBeGreaterThanOrEqual(58);
    expect(h2.liveMetrics.homePossession).toBeLessThanOrEqual(68);
  });

  it('6) enforces UI guardrails, zero meta words, and synchronized v12.28.1 release notes', () => {
    for (const [name, src] of [
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ] as const) {
      expect(src.includes('backdrop-blur'), `${name} must not use backdrop-blur`).toBe(false);
      expect(src.includes('zoom:'), `${name} must not use zoom:`).toBe(false);
    }
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');

    expect(PATCH_NOTES.some((e) => e.version === 'v12.28.1')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);

    const latestNoteText = JSON.stringify(PATCH_NOTES[0]);
    expect(/\bAI\b|봇|컴퓨터/.test(latestNoteText)).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(whatsNewModalSrc)).toBe(false);
  });
});
