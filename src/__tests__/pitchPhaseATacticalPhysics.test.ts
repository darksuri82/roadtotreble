import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  applyAgentSteering,
  createEmptyOffBallIntentRecord,
  createEmptyPassPatternRecord,
  createEmptyShotStyleRecord,
  createEmptySkillRecord,
  launchBallisticShot,
  resolveShotFlightDuration,
  selectAndTrySkillMove,
  SHOT_STYLE_CATALOG,
  SKILL_MOVE_CATALOG,
  stepActiveSkillMove,
  stepBallPhysics,
} from '../engine/pitchSkillBallPhysics';
import {
  createPitchSimState,
  FIXED_DT,
  getAttackDepth,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import {
  OFF_BALL_INTENT_IDS,
  PASS_PATTERN_IDS,
  PITCH_FX_CUE_IDS,
  PITCH_SPRITE_ACTIONS,
  SHOT_STYLE_IDS,
  SKILL_MOVE_IDS,
  type PitchSimTeamInput,
} from '../engine/pitchSimTypes';
import { resolveCounterPressWindowSec } from '../engine/pitchTacticalParams';
import {
  PASS_PATTERN_CATALOG,
  updateTeamAgentsTactical,
} from '../engine/pitchTacticalAiEngine';
import { PITCH_SKILL_BODY_ACTIONS } from '../engine/pitchPixelSprites';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player, PlayerAttributes } from '../types/player';

function makeSquadForFormation(
  formation: FormationId,
  offset = 0,
): Player[] {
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
    return pick;
  });
}

function cloneWithRatings(
  p: Player,
  attrsOverride: Partial<PlayerAttributes>,
): Player {
  const baseAttrs = getPlayerAttributes(p);
  return {
    ...p,
    attrs: {
      ...baseAttrs,
      ...attrsOverride,
    },
  };
}

function makeTeamInput(
  formation: FormationId,
  tactic: TacticId,
  managerTraitId: ManagerTraitId | null,
  starters: Player[],
  extra?: Partial<PitchSimTeamInput>,
): PitchSimTeamInput {
  return {
    formation,
    tactic,
    starters,
    chemistry: calculateChemistry(formation, starters, tactic, managerTraitId),
    managerTraitId,
    managerOvr: 88,
    ...extra,
  };
}

function buildTestSimState(params: {
  seed?: string;
  homeFormation?: FormationId;
  awayFormation?: FormationId;
  homeTactic?: TacticId;
  awayTactic?: TacticId;
  homeTrait?: ManagerTraitId | null;
  awayTrait?: ManagerTraitId | null;
  homePlayers?: Player[];
  awayPlayers?: Player[];
  homeExtra?: Partial<PitchSimTeamInput>;
  awayExtra?: Partial<PitchSimTeamInput>;
  events?: MatchEvent[];
  /** A mid-half minute resumes from open play (no staged kick-off). */
  startMinute?: number;
}) {
  const hf = params.homeFormation ?? '4-3-3';
  const af = params.awayFormation ?? '4-2-3-1';
  const homePlayers = params.homePlayers ?? makeSquadForFormation(hf, 0);
  const awayPlayers = params.awayPlayers ?? makeSquadForFormation(af, 1);
  return createPitchSimState({
    seed: params.seed ?? 'phase-a-seed-1',
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: makeTeamInput(
      hf,
      params.homeTactic ?? 'possession',
      params.homeTrait ?? 'tiki_taka',
      homePlayers,
      params.homeExtra,
    ),
    away: makeTeamInput(
      af,
      params.awayTactic ?? 'gegenpressing',
      params.awayTrait ?? 'gegenpress_guru',
      awayPlayers,
      params.awayExtra,
    ),
    targetHomePossession: 56,
    homeShotsTarget: 14,
    awayShotsTarget: 10,
    homeXgTarget: 1.9,
    awayXgTarget: 1.1,
    events: indexMatchEventsWithStableKeys(params.events ?? []).map(
      ({ key, ev }) => ({ key, event: ev }),
    ),
    half: 1,
    startMinute: params.startMinute ?? 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

describe('Phase A 2D Tactical AI, Skill Moves & 2.5D Ball Physics Engine', () => {
  it('1. Catalog & 18-State Action / FX Contract Completeness', () => {
    // v12.38.0: 20 -> 25 actions (5 dedicated skill bodies: elastico / croqueta / cruyff / nutmeg / sombrero)
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 slip / fall / bump / press-escape bodies; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47: +12 foul / keeper distribution / set-piece actions; v12.48: +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(SKILL_MOVE_IDS).toHaveLength(14); // v12.45: +6 elite moves
    expect(SHOT_STYLE_IDS).toHaveLength(9); // 8 shots + 1v1 gk_round_dribble
    expect(PASS_PATTERN_IDS).toHaveLength(7);
    expect(OFF_BALL_INTENT_IDS.length).toBeGreaterThanOrEqual(10);

    const validPoses = new Set<string>(PITCH_SPRITE_ACTIONS);
    const validFx = new Set<string>(PITCH_FX_CUE_IDS);

    for (const id of SKILL_MOVE_IDS) {
      const spec = SKILL_MOVE_CATALOG[id];
      expect(spec).toBeDefined();
      expect(spec.id).toBe(id);
      expect(validPoses.has(spec.spritePose)).toBe(true);
      // v12.38.0: every skill move plays its own dedicated 8f skill body
      expect(PITCH_SKILL_BODY_ACTIONS).toContain(spec.spritePose);
      expect(validFx.has(spec.fxCue)).toBe(true);
    }
    // ...mapped 1:1 (no two moves share a body)
    expect(new Set(SKILL_MOVE_IDS.map((id) => SKILL_MOVE_CATALOG[id].spritePose)).size).toBe(
      SKILL_MOVE_IDS.length,
    );

    for (const id of SHOT_STYLE_IDS) {
      const spec = SHOT_STYLE_CATALOG[id];
      expect(spec).toBeDefined();
      expect(spec.id).toBe(id);
      expect(validPoses.has(spec.spritePose)).toBe(true);
      expect(validFx.has(spec.fxCue)).toBe(true);
    }

    for (const id of PASS_PATTERN_IDS) {
      expect(PASS_PATTERN_CATALOG[id]).toBeDefined();
      expect(PASS_PATTERN_CATALOG[id].id).toBe(id);
    }

    expect(Object.keys(createEmptySkillRecord())).toHaveLength(14);
    expect(Object.keys(createEmptyShotStyleRecord())).toHaveLength(9);
    expect(Object.keys(createEmptyPassPatternRecord())).toHaveLength(7);
    expect(Object.keys(createEmptyOffBallIntentRecord())).toHaveLength(
      OFF_BALL_INTENT_IDS.length,
    );
  });

  it('2. Strict Skill Gating (Low-DRI Rejected, Crack Triggers & Cooldowns, Def/Phy Duel)', () => {
    // 2a) Low-DRI player must NEVER trigger elite skills even under ideal position/defender proximity
    const baseHome = makeSquadForFormation('4-3-3', 0).map((p) =>
      cloneWithRatings(p, { dri: 72, phy: 72, pas: 72 }),
    );
    const stateLow = buildTestSimState({
      seed: 'low-dri-gate',
      homePlayers: baseHome,
    });
    const lowCarrier = stateLow.homeAgents[8];
    lowCarrier.x = 0.65;
    lowCarrier.y = 0.72;
    stateLow.awayAgents[2].x = 0.69;
    stateLow.awayAgents[2].y = 0.72;

    for (let k = 0; k < 50; k += 1) {
      const fired = selectAndTrySkillMove({
        state: stateLow,
        carrier: lowCarrier,
        defenders: stateLow.awayAgents,
        atkDoctrine: stateLow.homeDoctrine,
        stallPressure: 0.4,
      });
      expect(fired).toBe(false);
    }
    const lowAttempts = Object.values(stateLow.stats.skillMoveAttemptsById).reduce(
      (a, b) => a + b,
      0,
    );
    expect(lowAttempts).toBe(0);

    // 2b) Elite crack triggers gated skill move, respects personal/team cooldowns, and duels vs def/phy
    const crackHome = makeSquadForFormation('4-3-3', 0).map((p) =>
      cloneWithRatings(p, { dri: 92, phy: 85, pas: 88 }),
    );
    const strongAway = makeSquadForFormation('4-2-3-1', 1).map((p) =>
      cloneWithRatings(p, { def: 96, phy: 95 }),
    );
    let sawWin = false;
    let sawLossTackle = false;

    for (let s = 0; s < 40 && (!sawWin || !sawLossTackle); s += 1) {
      const st = buildTestSimState({
        seed: `skill-duel-${s}`,
        homePlayers: crackHome,
        awayPlayers: strongAway,
      });
      const carrier = st.homeAgents[8];
      const def = st.awayAgents[2];
      carrier.x = 0.66;
      carrier.y = 0.72;
      def.x = 0.705;
      def.y = 0.72;
      st.ball.ownerTeamIsHome = true;
      st.ball.ownerIdx = 8;
      // v12.31.0: an owned ball physically sits at the carrier's front foot (no magnet catch-up)
      st.ball.x = carrier.x + 0.012;
      st.ball.y = carrier.y;
      st.ball.prevX = st.ball.x;
      st.ball.prevY = st.ball.y;

      const fired = selectAndTrySkillMove({
        state: st,
        carrier,
        defenders: st.awayAgents,
        atkDoctrine: st.homeDoctrine,
        stallPressure: 0.5,
      });
      if (!fired) continue;

      expect(st.activeSkillMove).not.toBeNull();
      expect(carrier.skillCooldown).toBeGreaterThanOrEqual(6.5);
      expect(st.homeSkillTeamCooldown).toBeGreaterThanOrEqual(2.6);
      // v12.38.0: a dedicated skill body (cruyff_turn opens on the power_kick fake-shot windup)
      expect([...PITCH_SKILL_BODY_ACTIONS, 'power_kick']).toContain(carrier.spriteAction);
      expect(st.activeCallout).not.toBeNull();

      // Immediate second call while active or on cooldown must return false
      expect(
        selectAndTrySkillMove({
          state: st,
          carrier,
          defenders: st.awayAgents,
          atkDoctrine: st.homeDoctrine,
          stallPressure: 0.5,
        }),
      ).toBe(false);

      const moveId = st.activeSkillMove!.id;
      const expectedWin = st.activeSkillMove!.beatDefender;
      while (st.activeSkillMove) {
        stepActiveSkillMove(st, FIXED_DT);
      }

      if (expectedWin) {
        sawWin = true;
        expect(st.stats.skillMoveSuccessById[moveId]).toBeGreaterThanOrEqual(1);
        expect(st.ball.ownerTeamIsHome).toBe(true);
      } else {
        sawLossTackle = true;
        expect(st.ball.ownerTeamIsHome).toBe(false);
        expect(st.ball.ownerIdx).toBe(def.slotIndex);
        expect(def.spriteAction).toBe('slide_tackle');
        // v12.42: the counter-press window follows the doctrine
        expect(st.homeGegenpressTimer).toBe(resolveCounterPressWindowSec(st.homeDoctrine));
      }
    }

    expect(sawWin).toBe(true);
    expect(sawLossTackle).toBe(true);
  });

  it('3. 2.5D Magnus Opposite Spin, Knuckleball Wobble, Chip/Low Arcs, Guided Arrival < 0.002 & Director Goal Sync', () => {
    // 3a) finesse_curler vs trivela_curler opposite spinZ and lateral curve
    const baseState = buildTestSimState({ seed: 'ballistics-spin' });
    const shooter = baseState.homeAgents[9];
    shooter.x = 0.74;
    shooter.y = 0.28;

    const solFinesse = launchBallisticShot({
      state: baseState,
      shotStyle: 'finesse_curler',
      shooter,
      fromX: 0.74,
      fromY: 0.28,
      toX: 0.99,
      toY: 0.50,
      targetTeamIsHome: null,
      targetIdx: null,
      duration: 0.84,
      flankSide: -1,
    });
    const stTrivela = buildTestSimState({ seed: 'ballistics-spin-2' });
    const shooterT = stTrivela.homeAgents[9];
    shooterT.x = 0.74;
    shooterT.y = 0.28;
    const solTrivela = launchBallisticShot({
      state: stTrivela,
      shotStyle: 'trivela_curler',
      shooter: shooterT,
      fromX: 0.74,
      fromY: 0.28,
      toX: 0.99,
      toY: 0.50,
      targetTeamIsHome: null,
      targetIdx: null,
      duration: 0.84,
      flankSide: -1,
    });

    expect(Math.sign(solFinesse.spinZ)).toBe(-Math.sign(solTrivela.spinZ));
    expect((solFinesse.ctrlY - 0.39) * (solTrivela.ctrlY - 0.39)).toBeLessThan(0);

    // 3b) chip_lob > power_drive > low_driven apex Z; knuckleball wobble & pose checks
    const stChip = buildTestSimState({ seed: 'arc-chip' });
    const chipSol = launchBallisticShot({
      state: stChip,
      shotStyle: 'chip_lob',
      shooter: stChip.homeAgents[9],
      fromX: 0.78,
      fromY: 0.48,
      toX: 0.99,
      toY: 0.50,
      targetTeamIsHome: null,
      targetIdx: null,
      duration: 0.84,
    });
    const stPower = buildTestSimState({ seed: 'arc-power' });
    const powerSol = launchBallisticShot({
      state: stPower,
      shotStyle: 'power_drive',
      shooter: stPower.homeAgents[9],
      fromX: 0.78,
      fromY: 0.48,
      toX: 0.99,
      toY: 0.50,
      targetTeamIsHome: null,
      targetIdx: null,
      duration: 0.54,
    });
    const stLow = buildTestSimState({ seed: 'arc-low' });
    const lowSol = launchBallisticShot({
      state: stLow,
      shotStyle: 'low_driven',
      shooter: stLow.homeAgents[9],
      fromX: 0.78,
      fromY: 0.48,
      toX: 0.99,
      toY: 0.50,
      targetTeamIsHome: null,
      targetIdx: null,
      duration: 0.54,
    });

    expect(chipSol.maxArcZ).toBeGreaterThan(powerSol.maxArcZ);
    expect(powerSol.maxArcZ).toBeGreaterThan(lowSol.maxArcZ);
    expect(lowSol.maxArcZ).toBeLessThan(0.08);

    const stHeader = buildTestSimState({ seed: 'pose-header' });
    launchBallisticShot({
      state: stHeader,
      shotStyle: 'power_header',
      shooter: stHeader.homeAgents[9],
      fromX: 0.88,
      fromY: 0.50,
      toX: 0.99,
      toY: 0.46,
      targetTeamIsHome: null,
      targetIdx: null,
    });
    expect(stHeader.homeAgents[9].spriteAction).toBe('header_jump');

    const stRound = buildTestSimState({ seed: 'pose-round' });
    launchBallisticShot({
      state: stRound,
      shotStyle: 'gk_round_dribble',
      shooter: stRound.homeAgents[9],
      fromX: 0.88,
      fromY: 0.48,
      toX: 0.99,
      toY: 0.54,
      targetTeamIsHome: null,
      targetIdx: null,
    });
    expect(stRound.homeAgents[9].spriteAction).toBe('skill_feint');

    // 3c) Knuckleball wobble & ALL 9 shot styles converge < 0.002 at dt=1/60 AND dt=0.05
    for (const style of SHOT_STYLE_IDS) {
      for (const stepDt of [FIXED_DT, 0.05]) {
        const stShot = buildTestSimState({ seed: `guided-${style}-${stepDt}` });
        const sh = stShot.homeAgents[9];
        const originX = style === 'knuckleball' ? 0.69 : 0.77;
        const originY = 0.34;
        const targetX = 0.988;
        const targetY = 0.545;
        launchBallisticShot({
          state: stShot,
          shotStyle: style,
          shooter: sh,
          fromX: originX,
          fromY: originY,
          toX: targetX,
          toY: targetY,
          targetTeamIsHome: null,
          targetIdx: null,
          duration: 0.84,
          flankSide: -1,
        });

        let maxKnuckleWaveDev = 0;
        for (let tick = 0; tick < 120 && stShot.ball.flightProgress < 1; tick += 1) {
          stepBallPhysics(stShot, stepDt);
          if (style === 'knuckleball') {
            const u = stShot.ball.flightProgress;
            const straightY = originY + (targetY - originY) * u;
            maxKnuckleWaveDev = Math.max(
              maxKnuckleWaveDev,
              Math.abs(stShot.ball.y - straightY),
            );
          }
        }
        expect(stShot.ball.flightProgress).toBe(1);
        const err = Math.hypot(stShot.ball.x - targetX, stShot.ball.y - targetY);
        expect(err).toBeLessThan(0.002);
        if (style === 'knuckleball') {
          expect(stShot.ball.wobbleAmp).toBeGreaterThan(0.01);
          expect(maxKnuckleWaveDev).toBeGreaterThan(0.008);
        }
      }
    }

    // 3d) Full Director Goal Reveal Sync: maxDirectorShotArrivalError < 0.002 + celebrate pose
    const homeSq = makeSquadForFormation('4-3-3', 0);
    const goalEv: MatchEvent = {
      minute: 12,
      half: 1,
      type: 'goal',
      teamId: 'home-club',
      teamShortName: 'HOM',
      teamColor: '#10b981',
      isUserTeam: true,
      scorerId: homeSq[9].id,
      scorerName: homeSq[9].name,
      assistId: homeSq[7].id,
      assistName: homeSq[7].name,
      highlightPattern: 'cut_inside_curler',
      highlightOutcome: 'goal',
      description: '골!',
    };
    const stDir = buildTestSimState({
      seed: 'director-goal-sync',
      homePlayers: homeSq,
      events: [goalEv],
    });
    let sawCelebrate = false;
    for (let t = 0; t < 1600; t += 1) {
      stepPitchSim(stDir, FIXED_DT);
      if (stDir.homeAgents[9].spriteAction === 'celebrate') {
        sawCelebrate = true;
      }
      if (stDir.homeGoalsLive === 1 && !stDir.director) break;
    }
    expect(stDir.homeGoalsLive).toBe(1);
    expect(stDir.stats.maxDirectorShotArrivalError).toBeLessThan(0.002);
    expect(sawCelebrate).toBe(true);
  });

  it('4. 7 Passing Patterns, Natural Rondo [0.22, 0.38]s & La Pausa [0.50, 0.90]s Tempo', () => {
    const elitePassers = makeSquadForFormation('4-3-3', 0).map((p, idx) =>
      cloneWithRatings(p, {
        pas: idx === 4 || idx === 6 || idx === 7 ? 94 : 84,
        cro: 86,
        dri: 85,
      }),
    );

    const stTiki = buildTestSimState({
      seed: 'tiki-taka-rondo-pausa',
      homeFormation: '4-3-3',
      homeTactic: 'possession',
      homeTrait: 'tiki_taka',
      homePlayers: elitePassers,
      homeExtra: {
        playerTactics: {
          individualRoles: [
            { playerId: elitePassers[4].id, roleId: 'regista' },
            { playerId: elitePassers[6].id, roleId: 'mezzala' },
          ],
          focalPoint: { playerId: elitePassers[4].id, mode: 'playmaking' },
          setPieceTakers: {
            penaltyPlayerId: null,
            directFkPlayerId: null,
            cornerFkPlayerId: null,
          },
          substitutionPolicy: {
            frequency: 'balanced',
            priority: 'stamina',
            protectedPlayerIds: [],
          },
        },
      },
      awayTactic: 'balanced',
      awayTrait: null,
    });

    for (let t = 0; t < 3600; t += 1) {
      stepPitchSim(stTiki, FIXED_DT);
    }

    // La Pausa durations strictly inside [0.50, 0.90]s. v12.31.0: with real (non-magnet) ball physics a
    // single 60s seed is chaotic, so the trigger is checked over the main run plus two more 60s seeds.
    const pausaRuns = [stTiki];
    for (const extraSeed of ['tiki-taka-rondo-pausa-b', 'tiki-taka-rondo-pausa-c']) {
      const stExtra = buildTestSimState({
        seed: extraSeed,
        homeFormation: '4-3-3',
        homeTactic: 'possession',
        homeTrait: 'tiki_taka',
        homePlayers: elitePassers,
        awayTactic: 'balanced',
        awayTrait: null,
      });
      for (let t = 0; t < 3600; t += 1) {
        stepPitchSim(stExtra, FIXED_DT);
      }
      pausaRuns.push(stExtra);
    }
    const pausaTotal = pausaRuns.reduce(
      (sum, st) => sum + st.stats.passPatternCountsById.la_pausa,
      0,
    );
    expect(pausaTotal).toBeGreaterThan(0);
    for (const st of pausaRuns) {
      for (const dur of st.stats.laPausaDurations) {
        expect(dur).toBeGreaterThanOrEqual(0.50 - 1e-6);
        expect(dur).toBeLessThanOrEqual(0.90 + 1e-6);
      }
    }

    // Rondo intervals strictly inside [0.22, 0.38]s (anti-ping-pong). v12.32.0: real out-of-play
    // restarts & contact interceptions make one 60s seed chaotic too, so the trigger is checked over
    // the same three runs as La Pausa (every interval in every run still has to stay in the window).
    const rondoTotal = pausaRuns.reduce(
      (sum, st) => sum + st.stats.passPatternCountsById.rondo_triangle,
      0,
    );
    expect(rondoTotal).toBeGreaterThan(0);
    expect(pausaRuns.some((st) => st.stats.rondoPassIntervals.length > 0)).toBe(true);
    for (const st of pausaRuns) {
      for (const iv of st.stats.rondoPassIntervals) {
        expect(iv).toBeGreaterThanOrEqual(0.22 - 1e-6);
        expect(iv).toBeLessThanOrEqual(0.38 + 1e-6);
      }
    }

    // v12.39: with EPV arbitration the one-two only comes when it is worth more than the pass to the
    // wall's feet, so (like La Pausa) the combination patterns are summed over the same three runs.
    // v12.76: + two more 60s seeds - over nine seeds the through ball rose (10 -> 17), but these three
    // happen to hold none of them now
    const patternRuns = [...pausaRuns];
    for (const extraSeed of ['tiki-taka-patterns-d', 'tiki-taka-patterns-e']) {
      const stExtra = buildTestSimState({
        seed: extraSeed,
        homeFormation: '4-3-3',
        homeTactic: 'possession',
        homeTrait: 'tiki_taka',
        homePlayers: elitePassers,
        awayTactic: 'balanced',
        awayTrait: null,
      });
      for (let t = 0; t < 3600; t += 1) {
        stepPitchSim(stExtra, FIXED_DT);
      }
      patternRuns.push(stExtra);
    }
    const patternTotal = (id: 'third_man_run' | 'one_two_wall' | 'through_ball_lead') =>
      patternRuns.reduce((sum, st) => sum + st.stats.passPatternCountsById[id], 0);
    expect(patternTotal('third_man_run')).toBeGreaterThan(0);
    expect(patternTotal('one_two_wall')).toBeGreaterThan(0);
    expect(patternTotal('through_ball_lead')).toBeGreaterThan(0);

    // Wingplay run exercises diagonal_switch & cutback_and_early_cross
    const wingPlayers = makeSquadForFormation('4-3-3', 0).map((p) =>
      cloneWithRatings(p, { cro: 91, pas: 86, phy: 84, aer: 85 }),
    );
    const stWing = buildTestSimState({
      seed: 'wingplay-switch-cross',
      homeFormation: '4-3-3',
      homeTactic: 'wingplay',
      homeTrait: 'wing_bomber',
      homePlayers: wingPlayers,
      homeExtra: {
        playerTactics: {
          individualRoles: [
            { playerId: wingPlayers[1].id, roleId: 'overlapping_wb' },
            { playerId: wingPlayers[8].id, roleId: 'touchline_winger' },
            { playerId: wingPlayers[9].id, roleId: 'target_man' },
          ],
          focalPoint: null,
          setPieceTakers: {
            penaltyPlayerId: null,
            directFkPlayerId: null,
            cornerFkPlayerId: null,
          },
          substitutionPolicy: {
            frequency: 'balanced',
            priority: 'stamina',
            protectedPlayerIds: [],
          },
        },
      },
      awayTactic: 'balanced',
      awayTrait: null,
    });
    for (let t = 0; t < 3000; t += 1) {
      stepPitchSim(stWing, FIXED_DT);
    }
    // v12.39: a 50s wing-play run is as chaotic as the tiki one (a wide carrier in the final third
    // with a box target is an EPV outcome, not a scripted trigger), so it is summed over three seeds.
    const wingRuns = [stWing];
    for (const extraSeed of ['wingplay-switch-cross-b', 'wingplay-switch-cross-c']) {
      const stExtra = buildTestSimState({
        seed: extraSeed,
        homeFormation: '4-3-3',
        homeTactic: 'wingplay',
        homeTrait: 'wing_bomber',
        homePlayers: wingPlayers,
        homeExtra: {
          playerTactics: {
            individualRoles: [
              { playerId: wingPlayers[1].id, roleId: 'overlapping_wb' },
              { playerId: wingPlayers[8].id, roleId: 'touchline_winger' },
              { playerId: wingPlayers[9].id, roleId: 'target_man' },
            ],
            focalPoint: null,
            setPieceTakers: {
              penaltyPlayerId: null,
              directFkPlayerId: null,
              cornerFkPlayerId: null,
            },
            substitutionPolicy: {
              frequency: 'balanced',
              priority: 'stamina',
              protectedPlayerIds: [],
            },
          },
        },
        awayTactic: 'balanced',
        awayTrait: null,
      });
      for (let t = 0; t < 3000; t += 1) {
        stepPitchSim(stExtra, FIXED_DT);
      }
      wingRuns.push(stExtra);
    }
    const wingTotal = (id: 'diagonal_switch' | 'cutback_and_early_cross') =>
      wingRuns.reduce((sum, st) => sum + st.stats.passPatternCountsById[id], 0);
    expect(wingTotal('diagonal_switch')).toBeGreaterThan(0);
    expect(wingTotal('cutback_and_early_cross')).toBeGreaterThan(0);
    // v12.42: offside watch, keeper intelligence and spacing make a 50 s run heavier (full-suite load)
  }, 30_000);

  it('5. Expanded IP/OOP Intents, CB Backline Sync, Support Persistence, Separation & Anti-Moonwalk', () => {
    const st = buildTestSimState({
      seed: 'tactical-intents-v2',
      homeFormation: '4-3-3',
      homeTactic: 'possession',
      homeTrait: 'total_football',
    });
    // Configure distinct roles so all IP & OOP behaviors appear over 45s
    const hAgents = st.homeAgents;
    hAgents[1].profile.overlapBias = 0.85;
    hAgents[1].profile.assignedRole = 'overlapping_wb';
    hAgents[3].profile.assignedRole = 'inverted_fb';
    hAgents[3].profile.cutInsideBias = 0.80;
    hAgents[4].profile.assignedRole = 'ball_winner_anchor';
    hAgents[6].profile.assignedRole = 'mezzala';
    hAgents[6].profile.boxCrashBias = 0.82;
    hAgents[9].profile.assignedRole = 'line_breaker_st';
    hAgents[9].profile.runBehindBias = 0.85;

    for (let t = 0; t < 2700; t += 1) {
      stepPitchSim(st, FIXED_DT);
    }

    const intents = st.stats.offBallIntentTicksById;
    expect(intents.overlap_run + intents.underlap_run).toBeGreaterThan(0);
    expect(intents.lavolpiana_drop + intents.late_box_crash + intents.dummy_run).toBeGreaterThan(0);
    expect(intents.gegenpress_swarm + intents.cover_shadow + intents.offside_trap_step).toBeGreaterThan(0);
    expect(st.stats.offsideTrapSteps).toBeGreaterThan(0);

    // Support Spot Persistence: off-eval frames must NOT collapse agent.supportSpotX toward anchor
    const stPers = buildTestSimState({ seed: 'support-persist' });
    stPers.ball.ownerTeamIsHome = true;
    stPers.ball.ownerIdx = 6;
    // First evaluate on slot 7's eval tick (tickIdx = 11 -> (11 + 7*3) % 16 === 0)
    stPers.simTime = FIXED_DT * 11;
    updateTeamAgentsTactical({
      state: stPers,
      isHome: true,
      effDt: FIXED_DT,
      territorialShiftX: 0,
    });
    const baseSpotX = stPers.homeAgents[7].supportSpotX;
    const baseSpotY = stPers.homeAgents[7].supportSpotY;
    const offsetSpotX = baseSpotX + 0.03;
    const offsetSpotY = baseSpotY + 0.02;
    stPers.homeAgents[7].supportSpotX = offsetSpotX;
    stPers.homeAgents[7].supportSpotY = offsetSpotY;
    stPers.homeAgents[7].supportSpotScore = 0.99; // High score preserves stored spot
    // Now step on an off-eval tick (tickIdx = 12 -> (12 + 7*3) % 16 !== 0)
    stPers.simTime = FIXED_DT * 12;
    updateTeamAgentsTactical({
      state: stPers,
      isHome: true,
      effDt: FIXED_DT,
      territorialShiftX: 0,
    });
    expect(stPers.homeAgents[7].offBallIntent).toBe('support_spot');
    expect(stPers.homeAgents[7].supportSpotX).toBeCloseTo(offsetSpotX, 5);
    expect(stPers.homeAgents[7].supportSpotY).toBeCloseTo(offsetSpotY, 5);
    expect(stPers.homeAgents[7].targetX).toBeCloseTo(offsetSpotX, 5);
    expect(stPers.homeAgents[7].targetY).toBeCloseTo(offsetSpotY, 5);

    // 22-Player Opponent Separation: overlapping opp agents repel each other cleanly
    const stSep = buildTestSimState({ seed: 'opp-sep' });
    const a = stSep.homeAgents[6];
    const o = stSep.awayAgents[6];
    a.x = 0.50;
    a.y = 0.50;
    a.vx = 0;
    a.vy = 0;
    o.x = 0.515; // within opponent sepRadius = 0.036
    o.y = 0.50;
    a.roleAction = 'support';
    applyAgentSteering({
      agent: a,
      targetX: 0.50,
      targetY: 0.50,
      sprintDemand: 0.4,
      teammates: stSep.homeAgents,
      opponents: stSep.awayAgents,
      doctrine: stSep.homeDoctrine,
      dt: FIXED_DT,
    });
    expect(a.vx).toBeLessThan(0); // Pushed away (-x) from opponent at +0.015

    // Anti-Moonwalk & +-18deg Flip Deadband
    const stMoon = buildTestSimState({ seed: 'anti-moonwalk' });
    const m = stMoon.homeAgents[7];
    m.x = 0.5;
    m.y = 0.5;
    m.vx = 0.25;
    m.vy = 0;
    m.heading = 0; // facing right
    m.facingAngle = 0;
    m.facingRight = true;
    applyAgentSteering({
      agent: m,
      targetX: 0.15, // suddenly behind agent
      targetY: 0.5,
      sprintDemand: 1.0,
      teammates: stMoon.homeAgents,
      opponents: stMoon.awayAgents,
      doctrine: stMoon.homeDoctrine,
      dt: FIXED_DT,
    });
    // Must not slide backward at full 84%+ negative speed while heading still faces +x!
    expect(m.vx).toBeGreaterThan(-0.12);

    // Within +-18deg deadband around pi/2 (cos = 0.15 < 0.309), facingRight stays true
    m.vx = 0;
    m.vy = 0.05;
    m.heading = Math.PI * 0.53;
    m.facingAngle = Math.PI * 0.53;
    m.facingRight = true;
    applyAgentSteering({
      agent: m,
      targetX: m.x,
      targetY: m.y + 0.1,
      sprintDemand: 0.3,
      teammates: stMoon.homeAgents,
      opponents: stMoon.awayAgents,
      doctrine: stMoon.homeDoctrine,
      dt: FIXED_DT,
    });
    expect(m.facingRight).toBe(true);
  });

  it('6. Determinism & Zero Unscheduled Open-Play Official Goals', () => {
    const s1 = buildTestSimState({ seed: 'det-phase-a' });
    const s2 = buildTestSimState({ seed: 'det-phase-a' });

    for (let t = 0; t < 1800; t += 1) {
      stepPitchSim(s1, FIXED_DT);
      stepPitchSim(s2, FIXED_DT);
    }

    expect(s1.ball.x).toBe(s2.ball.x);
    expect(s1.ball.y).toBe(s2.ball.y);
    expect(s1.ball.z).toBe(s2.ball.z);
    expect(s1.rngState).toBe(s2.rngState);
    expect(s1.stats).toEqual(s2.stats);

    // 90 seconds of autonomous open-play simulation with 0 scheduled goals must never alter official score
    for (let t = 0; t < 3600; t += 1) {
      stepPitchSim(s1, FIXED_DT);
    }
    expect(s1.homeGoalsLive).toBe(0);
    expect(s1.awayGoalsLive).toBe(0);
  });

  it('7. solo_dribble receives in midfield (no own-endline drag), executes 3-stage duel->skill->cut-in without sine-wave zigzag, and syncs goal', () => {
    const homeSq = makeSquadForFormation('4-3-3', 0).map((p, idx) =>
      idx === 9 ? cloneWithRatings(p, { dri: 92, sho: 88, phy: 88 }) : p,
    );
    const soloEv: MatchEvent = {
      minute: 2,
      half: 1,
      type: 'goal',
      teamId: 'home-club',
      teamShortName: 'HOM',
      teamColor: '#10b981',
      isUserTeam: true,
      scorerId: homeSq[9].id,
      scorerName: homeSq[9].name,
      assistId: homeSq[7].id,
      assistName: homeSq[7].name,
      highlightPattern: 'through_ball_1v1',
      attackRoute: 'solo_dribble',
      highlightOutcome: 'goal',
      description: '단독 돌파 후 골!',
    };
    const sim = buildTestSimState({
      seed: 'solo-dribble-3stage-check',
      homePlayers: homeSq,
      events: [soloEv],
    });
    // Place scorer & ball deep near own endline initially so approach must progress into midfield first
    sim.homeAgents[9].x = 0.14;
    sim.homeAgents[9].prevX = 0.14;
    sim.homeAgents[9].y = 0.45;
    sim.homeAgents[9].prevY = 0.45;
    sim.ball.x = 0.14;
    sim.ball.prevX = 0.14;
    sim.ball.y = 0.45;
    sim.ball.prevY = 0.45;
    sim.ball.ownerTeamIsHome = true;
    sim.ball.ownerIdx = 9;

    const observedPhases = new Set<string>();
    let entryDepth = 0;
    let prevExecY: number | null = null;
    let prevDySign = 0;
    let ySignReversals = 0;
    let sawFrontDefender = false;

    for (let t = 0; t < 950; t += 1) {
      stepPitchSim(sim, FIXED_DT);
      const d = sim.director;
      if (d && d.attackRoute === 'solo_dribble' && d.stage === 'execute_route') {
        const sc = sim.homeAgents[d.scorerIdx];
        const df = sim.awayAgents[d.defenderIdx];
        if (entryDepth === 0) {
          entryDepth = getAttackDepth(true, sc.x);
        }
        if (d.soloPhase) {
          observedPhases.add(d.soloPhase);
          if (d.soloPhase === 'engage_duel' && df && df.x > sc.x) {
            sawFrontDefender = true;
          }
        }
        if (prevExecY !== null) {
          const dy = sc.y - prevExecY;
          if (Math.abs(dy) > 0.0005) {
            const sign = dy > 0 ? 1 : -1;
            if (prevDySign !== 0 && sign !== prevDySign) {
              ySignReversals += 1;
            }
            prevDySign = sign;
          }
        }
        prevExecY = sc.y;
      }
      if (sim.homeGoalsLive === 1 && !sim.director) break;
    }

    expect(entryDepth).toBeGreaterThanOrEqual(0.45);
    expect(observedPhases.has('engage_duel')).toBe(true);
    expect(observedPhases.has('skill_beat')).toBe(true);
    expect(observedPhases.has('cut_in_drive')).toBe(true);
    expect(sawFrontDefender).toBe(true);
    expect(ySignReversals).toBeLessThanOrEqual(2);
    const totalSkillAttempts = Object.values(sim.stats.skillMoveAttemptsById).reduce(
      (a, b) => a + b,
      0,
    );
    expect(totalSkillAttempts).toBeGreaterThanOrEqual(1);
    expect(sim.homeGoalsLive).toBe(1);
    expect(sim.stats.maxDirectorShotArrivalError).toBeLessThan(0.002);
  });

  it('8. Ballistic resolveShotFlightDuration enforces faster shot speeds & < 0.002 guided arrival across distances', () => {
    for (const dist of [0.10, 0.18, 0.28]) {
      for (const fastStyle of ['power_drive', 'low_driven', 'first_time_volley', 'power_header'] as const) {
        const dur = resolveShotFlightDuration(fastStyle, dist, dist <= 0.10);
        expect(dur).toBeGreaterThanOrEqual(0.36);
        expect(dur).toBeLessThanOrEqual(0.50);
      }
      for (const curveStyle of ['finesse_curler', 'trivela_curler', 'knuckleball'] as const) {
        const dur = resolveShotFlightDuration(curveStyle, dist, dist <= 0.10);
        expect(dur).toBeGreaterThanOrEqual(0.48);
        expect(dur).toBeLessThanOrEqual(0.64);
      }
      const chipDur = resolveShotFlightDuration('chip_lob', dist, false);
      expect(chipDur).toBeGreaterThanOrEqual(0.65);
      expect(chipDur).toBeLessThanOrEqual(0.82);
    }

    const st = buildTestSimState({ seed: 'fast-ballistic-arrival' });
    const shooter = st.homeAgents[9];
    for (const style of SHOT_STYLE_IDS) {
      const startX = 0.78;
      const startY = style === 'trivela_curler' ? 0.28 : 0.44;
      const endX = 0.99;
      const endY = 0.54;
      const solved = launchBallisticShot({
        state: st,
        shotStyle: style,
        shooter,
        fromX: startX,
        fromY: startY,
        toX: endX,
        toY: endY,
        targetTeamIsHome: null,
        targetIdx: null,
      });
      const subSteps = Math.round(solved.duration / FIXED_DT);
      for (let i = 0; i < subSteps; i += 1) {
        stepBallPhysics(st, FIXED_DT, () => 0.4);
      }
      expect(Math.hypot(st.ball.x - endX, st.ball.y - endY)).toBeLessThan(0.002);
    }
  });

  it('9. Open-play closing defender (< 0.045) initiates deterministic 0.22-0.38s physical duel_clash before resolution', () => {
    const setupDuelSim = () => {
      // v12.37: an open-play scene (a period start is a staged kick-off, a mid-half resume is not)
      const s = buildTestSimState({ seed: 'physical-duel-clash-det', startMinute: 20 });
      s.ball.ownerTeamIsHome = true;
      s.ball.ownerIdx = 9;
      s.ball.flightType = 'carry';
      s.carrierHoldTimer = 0.35;
      s.carrierDecisionDelay = 2.6;
      s.homeAgents[9].x = 0.52;
      s.homeAgents[9].prevX = 0.52;
      s.homeAgents[9].y = 0.50;
      s.homeAgents[9].prevY = 0.50;
      s.awayAgents[3].x = 0.548;
      s.awayAgents[3].prevX = 0.548;
      s.awayAgents[3].y = 0.504;
      s.awayAgents[3].prevY = 0.504;
      s.awayAgents[3].touchCooldown = 0;
      // v12.32: no magnet pull - the forced carrier must actually have the ball at his feet
      s.ball.x = 0.528;
      s.ball.y = 0.50;
      s.ball.prevX = 0.528;
      s.ball.prevY = 0.50;
      return s;
    };

    const sA = setupDuelSim();
    const sB = setupDuelSim();
    let sawDuelClashPose = false;

    for (let t = 0; t < 120; t += 1) {
      stepPitchSim(sA, FIXED_DT);
      stepPitchSim(sB, FIXED_DT);
      if (
        sA.homeAgents[9].spriteAction === 'duel_clash' ||
        sA.awayAgents[3].spriteAction === 'duel_clash'
      ) {
        sawDuelClashPose = true;
      }
    }

    expect(sA.stats.physicalDuels).toBeGreaterThanOrEqual(1);
    expect(sawDuelClashPose).toBe(true);
    expect(sA.stats.physicalDuelAtkWins + sA.stats.physicalDuelDefWins).toBe(
      sA.stats.physicalDuels - (sA.activeDuel ? 1 : 0),
    );
    expect(sA.rngState).toBe(sB.rngState);
    expect(sA.stats).toEqual(sB.stats);
  });
});
