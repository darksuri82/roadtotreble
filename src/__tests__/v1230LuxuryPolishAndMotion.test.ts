import { describe, expect, it } from 'vitest';
import whatsNewModalSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideModalSrc from '../components/guide/SystemGuideModal.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { computeCameraProjection, createPitchCameraState } from '../engine/pitchCameraEngine';
import {
  bakePitchPlayerFrameGrid,
  computeHexLuminance,
  formatPitchPlayerShortName,
  hashPixelGrid,
  PITCH_ROLE_FX_KINDS,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_CENTER_X,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_MAX_HZ_2X,
  PITCH_SPRITE_STRIP_H,
  PITCH_SPRITE_STRIP_W,
  PitchFxPool,
  resolveAgentSpriteFrame,
  resolvePitchKitPalette,
  resolvePitchRoleBadgeStyle,
} from '../engine/pitchPixelSprites';
import {
  createPitchSimState,
  DIRECTOR_LEAD_MINUTES,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import {
  ACTION_HOLD_HYSTERESIS_SEC,
  applyAgentSteering,
  DEFENDER_FACING_DEADBAND_COS,
  FACING_FLIP_COOLDOWN_SEC,
  launchBallFlight,
  launchBallisticShot,
  MAX_AGENT_SPEED_BOOST,
  MAX_PASS_SPEED_OVERRIDE,
  PASS_RECEPTION_RADIUS,
  setAgentPose,
  stepActiveSkillMove,
  stepBallPhysics,
} from '../engine/pitchSkillBallPhysics';
import {
  computeAgentAnimTimerRate,
  type PitchSimState,
} from '../engine/pitchSimTypes';
import { drawStadiumLiveDetails } from '../engine/pitchStadiumRenderer';
import { updateTeamAgentsTactical } from '../engine/pitchTacticalAiEngine';
import { makePlayerAppearance } from '../types/appearance';
import { PLAYER_ROLE_IDS } from '../types/tactics';

function makeSquad(offset: number) {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find(
        (p) => !used.has(p.id) && p.position === slot.position,
      ) ?? ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

function makeTestSim(seed = 'v1230-test-sim'): PitchSimState {
  const homePlayers = makeSquad(0);
  const awayPlayers = makeSquad(2);
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: homePlayers,
      chemistry: calculateChemistry('4-3-3', homePlayers, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: awayPlayers,
      chemistry: calculateChemistry('4-3-3', awayPlayers, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys([]).map(({ key, ev }) => ({
      key,
      event: ev,
    })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

describe('v12.30.0 Anti-Surge, Smooth Motion, Hero Athletic 48x56 & Real-Name Roles', () => {
  it('1. enforces anti-surge caps (speedBoost <= 1.32), earlier Director lead time, tight foot reception radius (v12.31.0: 0.026), aerial continuity, and box cap <= 4', () => {
    expect(MAX_AGENT_SPEED_BOOST).toBe(1.32);
    // v12.31.0 real ball physics: the receiver has to actually meet the ball (0.052 -> 0.026)
    expect(PASS_RECEPTION_RADIUS).toBe(0.026);
    expect(MAX_PASS_SPEED_OVERRIDE).toBe(0.56);
    expect(DIRECTOR_LEAD_MINUTES).toBe(1.75);

    // Ensure no literal speedBoost > 1.32 remains inside pitchSimEngine.ts
    const speedBoostMatches = pitchSimEngineSrc.matchAll(
      /speedBoost\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/g,
    );
    for (const match of speedBoostMatches) {
      expect(Number(match[1])).toBeLessThanOrEqual(MAX_AGENT_SPEED_BOOST);
    }

    const sim = makeTestSim('v1230-ball-continuity');

    // 1) Aerial continuity: elevated ball launched on new pass/shot retains current z rather than dropping to 0
    sim.ball.ownerTeamIsHome = null;
    sim.ball.ownerIdx = null;
    sim.ball.x = 0.55;
    sim.ball.y = 0.50;
    sim.ball.z = 0.095;
    launchBallFlight({
      state: sim,
      flightType: 'long_switch',
      fromX: 0.55,
      fromY: 0.50,
      toX: 0.72,
      toY: 0.44,
      passerIsHome: true,
      passerIdx: 8,
      targetTeamIsHome: true,
      targetIdx: 9,
      maxArcZ: 0.14,
      speedOverride: 0.88, // Capped cleanly at MAX_PASS_SPEED_OVERRIDE
    });
    expect(sim.ball.originZ).toBeCloseTo(0.095, 4);
    stepBallPhysics(sim, 1 / 60);
    expect(sim.ball.z).toBeGreaterThanOrEqual(0.08);
    expect(Math.hypot(sim.ball.vx, sim.ball.vy)).toBeLessThanOrEqual(
      MAX_PASS_SPEED_OVERRIDE + 0.05,
    );

    const preShotZ = sim.ball.z;
    expect(preShotZ).toBeGreaterThanOrEqual(0.085);
    launchBallisticShot({
      state: sim,
      shotStyle: 'first_time_volley',
      shooter: sim.homeAgents[9],
      fromX: 0.80,
      fromY: 0.46,
      toX: 0.99,
      toY: 0.50,
      targetTeamIsHome: false,
      targetIdx: 0,
    });
    expect(sim.ball.z).toBeCloseTo(preShotZ, 3);
    stepBallPhysics(sim, 1 / 60);
    expect(sim.ball.z).toBeGreaterThan(0.07);

    // 2) Skill beat turnover without a 1-frame ball teleport.
    //    v12.31.0: the old midpoint jump + 0.12s pickup-roll suction is gone; the defender's foot blocks the ball
    //    where it is and the cushion touch hands over possession (no pickupRoll magnet).
    sim.ball.ownerTeamIsHome = true;
    sim.ball.ownerIdx = 9;
    sim.ball.x = 0.58;
    sim.ball.y = 0.48;
    const carrier = sim.homeAgents[9];
    carrier.x = 0.58;
    carrier.y = 0.48;
    const tackler = sim.awayAgents[4];
    tackler.x = 0.595;
    tackler.y = 0.48;
    sim.activeSkillMove = {
      id: 'body_feint_drop',
      isHome: true,
      actorIdx: 9,
      defenderIdx: 4,
      stage: 'exit',
      progress: 0.80,
      duration: 0.56,
      startX: 0.56,
      startY: 0.48,
      endX: 0.62,
      endY: 0.48,
      ballStartX: 0.58,
      ballStartY: 0.48,
      lateralSign: 1,
      beatDefender: false,
      spinPhase: 0,
      ballOffsetX: 0,
      ballOffsetY: 0,
      spritePose: 'skill_feint',
      fxCue: 'feint_ghost',
    };
    const ballXBeforeTurnover = sim.ball.x;
    const ballYBeforeTurnover = sim.ball.y;
    stepActiveSkillMove(sim, 0.25);
    expect(sim.ball.pickupRollTimer).toBe(0);
    expect(
      Math.hypot(sim.ball.x - ballXBeforeTurnover, sim.ball.y - ballYBeforeTurnover),
    ).toBeLessThanOrEqual(0.03);
    const ballXAfterTurnover = sim.ball.x;
    stepBallPhysics(sim, 1 / 60);
    expect(sim.ball.pickupRollTimer).toBe(0);
    expect(Math.abs(sim.ball.x - ballXAfterTurnover)).toBeLessThanOrEqual(0.03);

    // 3) Penalty box overcrowding cap (open play: max 4 attackers steered into opponent box)
    const boxSim = makeTestSim('v1230-box-cap');
    boxSim.possessionIsHome = true;
    boxSim.ball.ownerTeamIsHome = true;
    boxSim.ball.ownerIdx = 9;
    boxSim.ball.x = 0.80;
    boxSim.ball.y = 0.50;
    for (let i = 4; i <= 10; i += 1) {
      boxSim.homeAgents[i].x = 0.87 + i * 0.005;
      boxSim.homeAgents[i].y = 0.38 + (i % 4) * 0.06;
    }
    updateTeamAgentsTactical({
      state: boxSim,
      isHome: true,
      effDt: 1 / 60,
      territorialShiftX: 0.12,
    });
    let insideBoxTargets = 0;
    for (let i = 1; i <= 10; i += 1) {
      if (i === 9) continue;
      const ag = boxSim.homeAgents[i];
      if (ag.targetX > 0.84 && ag.targetY > 0.24 && ag.targetY < 0.76) {
        insideBoxTargets += 1;
      }
    }
    expect(insideBoxTargets).toBeLessThanOrEqual(4);
  });

  it('2. eliminates shield_scan head-snap (6f single stable view), enforces locomotion hysteresis, widened facing deadband, and unified timer rate', () => {
    // v12.36.0 frame budget (146f): 13x8f + 7x6f
    expect(PITCH_SPRITE_ACTION_SPECS.jog.frameCount).toBe(16); // v13.0: gaits 8 -> 16
    expect(PITCH_SPRITE_ACTION_SPECS.sprint.frameCount).toBe(16);
    expect(PITCH_SPRITE_ACTION_SPECS.dribble_run.frameCount).toBe(16);
    expect(PITCH_SPRITE_ACTION_SPECS.shield_scan.frameCount).toBe(8); // v12.45: +2 key in-betweens, still one stable view
    expect(PITCH_SPRITE_ACTION_SPECS.jockey_defend.frameCount).toBe(16);
    expect(PITCH_SPRITE_ACTION_SPECS.skill_stepover.frameCount).toBe(8);
    expect(PITCH_SPRITE_ACTION_SPECS.skill_feint.frameCount).toBe(8);
    expect(PITCH_SPRITE_ACTION_SPECS.duel_clash.frameCount).toBe(6);

    // No head-snap: every shield_scan frame keeps one stable head view
    const shieldViews = new Set(PITCH_SPRITE_ACTION_SPECS.shield_scan.frames.map((f) => f.headView));
    expect(shieldViews.size).toBe(1);

    expect(ACTION_HOLD_HYSTERESIS_SEC).toBe(0.16);
    expect(DEFENDER_FACING_DEADBAND_COS).toBe(0.27);
    expect(FACING_FLIP_COOLDOWN_SEC).toBe(0.22);
    expect(computeAgentAnimTimerRate('sprint', 0.2)).toBeCloseTo(2.8 + 0.2 * 18, 4);

    // Hysteresis holds normal locomotion for ACTION_HOLD_HYSTERESIS_SEC, while urgent setAgentPose actions interrupt immediately
    const sim = makeTestSim('v1230-hysteresis');
    const agent = sim.homeAgents[6];
    agent.spriteAction = 'jog';
    agent.actionHoldTimer = 0.12;
    agent.spriteActionLockTimer = 0;
    agent.vx = 0.22;
    agent.vy = 0;
    applyAgentSteering({
      agent,
      targetX: agent.x + 0.20,
      targetY: agent.y,
      sprintDemand: 1.0,
      teammates: sim.homeAgents,
      opponents: sim.awayAgents,
      doctrine: sim.homeDoctrine,
      dt: 1 / 60,
    });
    expect(agent.spriteAction).toBe('jog');

    setAgentPose(agent, 'pass_kick', 0.24);
    expect(agent.spriteAction).toBe('pass_kick');

    // Facing flip cooldown blocks rapid oscillation within DEFENDER_FACING_DEADBAND_COS
    agent.facingRight = true;
    agent.facingFlipCooldown = 0.15;
    agent.x = 0.80;
    agent.y = 0.50;
    applyAgentSteering({
      agent,
      targetX: 0.70,
      targetY: 0.50,
      sprintDemand: 0.2,
      teammates: sim.homeAgents,
      opponents: sim.awayAgents,
      jockeyBallPos: { x: 0.72, y: 0.50 },
      doctrine: sim.homeDoctrine,
      dt: 1 / 60,
      isDefendingTeam: true,
    });
    expect(agent.facingRight).toBe(true);
  });

  it('3. sprite sheet geometry (v12.38.0: 64x64 hero SD, 186f) keeps cool slate-blue 4-tone shadows on bright/white kits', () => {
    expect(PITCH_SPRITE_CELL_W).toBe(64);
    expect(PITCH_SPRITE_CELL_H).toBe(64);
    expect(PITCH_SPRITE_CENTER_X).toBe(32);
    expect(PITCH_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62 (longer legs)
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(PITCH_SPRITE_STRIP_W).toBe(300096); // v15.0: 3126 frames x 96 (art px); v13.0: 3126 frames x 64; v12.85+: 1612 frames x 64 (the small gestures); v12.85: 1482 frames x 64; v12.76: 1076 frames x 64; v12.59: 984 frames x 64; v12.58: 894 frames x 64; v12.57: 876 frames x 64; v12.48: 692 frames x 64; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (858f)
    expect(PITCH_SPRITE_STRIP_H).toBe(192);

    expect(computeHexLuminance('#ffffff')).toBeGreaterThan(0.8);
    expect(computeHexLuminance('#0f172a')).toBeLessThan(0.2);

    const app = makePlayerAppearance('M', 2, 'two_block', 'black', 'normal');
    const whiteGrid = bakePitchPlayerFrameGrid({
      frameIndex: 0,
      appearance: app,
      kitPrimary: '#f8fafc',
      kitSecondary: '#1d4ed8',
      isGk: false,
    });
    const redGrid = bakePitchPlayerFrameGrid({
      frameIndex: 0,
      appearance: app,
      kitPrimary: '#ef4444',
      kitSecondary: '#ffffff',
      isGk: false,
    });
    expect(hashPixelGrid(whiteGrid)).not.toBe(hashPixelGrid(redGrid));

    // White kit must render cool slate-blue shadow tones rather than washing out
    // (the SD sheet, 64x64 since v12.38.0, has no back number, so the shirt shade/deep ramp carries the contrast)
    const whiteKit = resolvePitchKitPalette('#f8fafc', '#1d4ed8', false, `${app.height}:${app.hairStyle}`);
    const usedPalette = new Set<string>();
    for (let y = 0; y < PITCH_SPRITE_CELL_H; y += 1) {
      for (let x = 0; x < PITCH_SPRITE_CELL_W; x += 1) {
        const c = whiteGrid.get(x, y);
        if (c) usedPalette.add(c.toLowerCase());
      }
    }
    expect(computeHexLuminance(whiteKit.topShade)).toBeLessThan(0.8);
    expect(
      usedPalette.has(whiteKit.topShade.toLowerCase()) || usedPalette.has(whiteKit.topDeep.toLowerCase()),
    ).toBe(true);
  });

  it('4. renders real-name role pill styles for all 12 roles, eliminates PITCH_ROLE_MICRO_LABELS, and fires role micro-FX at 1x/2x (skip 4x)', () => {
    expect(pitchMatch2dSrc).not.toContain('PITCH_ROLE_MICRO_LABELS');
    expect(pitchMatch2dSrc).toContain('formatPitchPlayerShortName');
    expect(pitchMatch2dSrc).toContain('resolvePitchRoleBadgeStyle');

    expect(formatPitchPlayerShortName('손흥민', 8)).toBe('손흥민');
    expect(formatPitchPlayerShortName('Kylian Mbappé', 8)).toBe('Mbappé');
    expect(formatPitchPlayerShortName('Trent Alexander-Arnold', 8)).toBe('Arnold');
    expect(formatPitchPlayerShortName('VerylongSingleSurname', 8).length).toBeLessThanOrEqual(8);

    const focalStyle = resolvePitchRoleBadgeStyle('regista', true);
    expect(focalStyle.category).toBe('focal');
    expect(focalStyle.fxKind).toBe('role_star_flare');

    for (const roleId of PLAYER_ROLE_IDS) {
      const style = resolvePitchRoleBadgeStyle(roleId, false);
      expect(style.category).not.toBe('default');
      expect(PITCH_ROLE_FX_KINDS).toContain(style.fxKind);
    }

    const pool2x = new PitchFxPool();
    for (const kind of PITCH_ROLE_FX_KINDS) {
      // At 2x, role_ micro-FX bypass halfRateGate and fire reliably on first pulse
      expect(pool2x.spawn({ kind, x: 0.5, y: 0.5, speedMult: 2 })).toBeGreaterThanOrEqual(1);
    }
    const pool4x = new PitchFxPool();
    for (const kind of PITCH_ROLE_FX_KINDS) {
      expect(pool4x.spawn({ kind, x: 0.5, y: 0.5, speedMult: 4 })).toBe(0);
    }
  });

  it('5. enhances 2x viewing polish (v12.38.0: 32Hz cap, skill guide, live stadium details) and preserves 1x:2x:4x determinism', () => {
    const run2x = resolveAgentSpriteFrame(
      { spriteAction: 'sprint', spriteAnimTimer: 0.4, facingRight: true, vx: 0.35, vy: 0 },
      2,
    );
    expect(run2x.effectiveHz).toBeGreaterThan(12);
    // v12.38.0: 2x cap 28 -> 32Hz
    expect(run2x.effectiveHz).toBeLessThanOrEqual(PITCH_SPRITE_MAX_HZ_2X);

    const cam = createPitchCameraState(0.5, 0.5, 1, 'wide_tv');
    const proj = computeCameraProjection(cam, 960, 520);
    let drawCalls2x = 0;
    const mockCtx2x = {
      save() {},
      restore() {},
      fillRect() {
        drawCalls2x += 1;
      },
      fillStyle: '#ffffff',
      imageSmoothingEnabled: true,
    } as unknown as CanvasRenderingContext2D;
    drawStadiumLiveDetails(mockCtx2x, proj, { simTime: 0.1, theme: 'ucl_final', speedMult: 2 });
    expect(drawCalls2x).toBeGreaterThanOrEqual(16);

    // 1x:2x:4x simulation determinism on identical seed
    const sim1 = makeTestSim('v1230-determinism');
    const sim2 = makeTestSim('v1230-determinism');
    for (let i = 0; i < 180; i += 1) {
      stepPitchSim(sim1, 1 / 60);
      stepPitchSim(sim2, 1 / 60);
    }
    expect(sim1.ball.x).toBe(sim2.ball.x);
    expect(sim1.ball.y).toBe(sim2.ball.y);
    expect(sim1.homeAgents[9].x).toBe(sim2.homeAgents[9].x);
    expect(sim1.awayAgents[4].y).toBe(sim2.awayAgents[4].y);
  });

  it('6. enforces CSS guardrails (zero backdrop-blur/zoom:) and clean user-facing v12.30.0 docs without forbidden terms', () => {
    for (const [name, src] of [
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ] as const) {
      expect(src.includes('backdrop-blur'), `${name} must not contain backdrop-blur`).toBe(false);
      expect(src.includes('zoom:'), `${name} must not contain zoom:`).toBe(false);
    }

    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');

    expect(PATCH_NOTES.some((e) => e.version === 'v12.30.0')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    const latestJson = JSON.stringify(PATCH_NOTES[0]);
    expect(/\bAI\b|봇|컴퓨터/.test(latestJson)).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(whatsNewModalSrc)).toBe(false);
    const visibleGuideText = systemGuideModalSrc.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    expect(/\bAI\b|봇|컴퓨터/.test(visibleGuideText)).toBe(false);
  });
});
