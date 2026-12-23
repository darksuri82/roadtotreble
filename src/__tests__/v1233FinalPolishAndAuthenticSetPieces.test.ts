import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  AWAY_CLASH_KIT_CANDIDATES,
  bakePitchPlayerFrameGrid,
  colorDistanceHex,
  computeHexSaturation,
  hashPixelGrid,
  isMatchKitClash,
  KIT_GUARD_MIN_GRASS_DISTANCE,
  KIT_GUARD_MIN_HOME_DISTANCE,
  KIT_GUARD_MONOCHROME_SATURATION,
  PITCH_FX_2X_CRITICAL_KINDS,
  PITCH_GRASS_REFERENCE_HEX,
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  PitchFxPool,
  resolveFootRingStroke,
  resolveMatchKitColors,
  resolveSdFaceShape,
  resolveShotImpactFxBurst,
  resolveUserTeamRingColor,
  USER_TEAM_FOOT_AURA_FILL,
  PITCH_FX_4X_LIGHT_KINDS,
} from '../engine/pitchPixelSprites';
import pitchRestartEngineSrc from '../engine/pitchRestartEngine.ts?raw';
import {
  beginOpenPlayFreeKick,
  FREE_KICK_BOX_DELIVERY_DEPTH,
  FREE_KICK_COOLDOWN_SEC,
  FREE_KICK_WALL_M,
  freeKickWallSpot,
  isInsideOwnPenaltyArea,
  resolveOpenPlayFoulChance,
  resolveThrowInHandHold,
  resolveThrowInLocalFrame,
  THROW_IN_RELEASE_FRAME,
  THROW_IN_SHOWCASE_COOLDOWN_SEC,
  THROW_IN_STRIP_FRAMES,
  tryBeginOpenPlayRestart,
} from '../engine/pitchRestartEngine';
import {
  createPitchSimState,
  EARN_SET_PIECE_ADVANTAGE_SEC,
  EARN_SET_PIECE_MAX_SEC,
  EARN_SET_PIECE_MIN_SEC,
  EARN_SET_PIECE_SLACK_SEC,
  FIXED_DT,
  getAttackDepth,
  isInsidePenaltyBoxForFoul,
  resolveDirectFreeKickSpot,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import {
  CONTESTED_DUEL_MAX_SEC,
  CONTESTED_DUEL_MIN_SEC,
  CONTESTED_DUEL_RADIUS,
  CONTESTED_DUEL_SPARK_SEC,
  FOUL_STYLE_LABELS,
  resolveFatigueLoad,
  resolveFiftyFiftyWinChance,
  resolveFirstTouchKeep,
  resolveGoalKickExecution,
  resolveGroundDuelStrength,
  resolveKeeperCatchChance,
  resolvePassExecutionError,
  resolveShotOnTargetChance,
  SOMBRERO_PEAK_Z,
  WRONG_FOOTED_BRAKE_AT,
  WRONG_FOOTED_TIMER_SEC,
} from '../engine/pitchSkillBallPhysics';
import { buildTeamAgentProfiles } from '../engine/pitchTacticalParams';
import { SD_SPRITE_CELL, SD_SPRITE_CENTER_X, SD_SPRITE_FOOT_Y, SD_SPRITE_OUTLINE } from '../engine/pitchSdSpriteRig';
import { SD_ART_OUTLINE } from '../engine/sdArtDna';
import { makePlayerAppearance } from '../types/appearance';
import type { Player, PlayerAttributes } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_LATEST, RELEASE_RANGE } from './releaseWindow';

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

function makeSquad(offset: number): Player[] {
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

const HOME_SQUAD = makeSquad(0);
const AWAY_SQUAD = makeSquad(2);

function withFlatAttrs(squad: Player[], level: number): Player[] {
  return squad.map((p, idx) =>
    idx === 0
      ? p
      : {
          ...p,
          attrs: { sho: level, pas: level, cro: level, dri: level, aer: level, def: level, phy: level },
        },
  );
}

function makeSim(seed: string, homeSquad: Player[] = HOME_SQUAD): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: homeSquad,
      chemistry: calculateChemistry('4-3-3', homeSquad, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: AWAY_SQUAD,
      chemistry: calculateChemistry('4-3-3', AWAY_SQUAD, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 50,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.4,
    awayXgTarget: 1.2,
    events: [],
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function warmUp(sim: PitchSimState, ticks = 30) {
  for (let i = 0; i < ticks; i += 1) stepPitchSim(sim, FIXED_DT);
}

function freezeBallAt(sim: PitchSimState, x: number, y: number) {
  const b = sim.ball;
  b.ownerTeamIsHome = null;
  b.ownerIdx = null;
  b.flightType = 'loose';
  b.flightProgress = 1;
  b.passTargetTeamIsHome = null;
  b.passTargetIdx = null;
  b.x = x;
  b.y = y;
  b.prevX = x;
  b.prevY = y;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
}

function execAgent(level: number, staminaPct = 100) {
  const attrs: PlayerAttributes = {
    sho: level,
    pas: level,
    cro: level,
    dri: level,
    aer: level,
    def: level,
    phy: level,
    gk: { div: level, han: level, ref: level, kic: level, pos: level },
  };
  return { staminaPct, profile: { attrs } };
}

function duelAgent(level: number, staminaPct = 100): PlayerAgentState {
  return { staminaPct, profile: { attrs: execAgent(level).profile.attrs, heightTier: 'M' } } as unknown as PlayerAgentState;
}

// ----------------------------------------------------------------------------
// tests
// ----------------------------------------------------------------------------

describe('v12.33.0 finale polish: kit/user marking, SD faces, skills, 50:50, impact FX, authentic set pieces, stat-driven execution', () => {
  it('1. release: v12.33.0 stays in the notes (v12.57.0 is current), What\'s New keeps the latest 5 updates (v12.53.0 ~ v12.57.0) without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].version).toBe('v12.51.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 9].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].version).toBe('v12.50.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 10].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].version).toBe('v12.49.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 11].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 12].version).toBe('v12.48.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 12].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 13].version).toBe('v12.47.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 13].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 14].version).toBe('v12.46.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 14].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 15].version).toBe('v12.45.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 15].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 16].version).toBe('v12.44.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 16].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 17].version).toBe('v12.43.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 17].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 18].version).toBe('v12.42.1');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 18].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 19].version).toBe('v12.42.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 19].tag).toBe('MAJOR');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 20].version).toBe('v12.41.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 20].tag).toBe('MAJOR');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 21].version).toBe('v12.40.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 21].tag).toBe('MAJOR');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.33.0')).toBe(true);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.55.0: the v12.50.0 tab rolled off the popup (it lives on in the full patch notes)
    // v12.56.0: the v12.51.0 tab rolled off the popup (it lives on in the full patch notes)
    // v12.57.0: the v12.52.0 tab rolled off the popup (it lives on in the full patch notes)
    // v12.58.0: the v12.53.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.53.0"');
    expect(whatsNewSrc).not.toContain('version="v12.52.0"');
    expect(whatsNewSrc).not.toContain('v12520');
    expect(whatsNewSrc).not.toContain('version="v12.51.0"');
    expect(whatsNewSrc).not.toContain('v12510');
    expect(whatsNewSrc).not.toContain('version="v12.50.0"');
    expect(whatsNewSrc).not.toContain('v12500');
    // v12.54.0: the v12.49.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.49.0"');
    expect(whatsNewSrc).not.toContain('v12490');
    // v12.53.0: the v12.48.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.48.0"');
    expect(whatsNewSrc).not.toContain('v12480');
    // v12.52.0: the v12.47.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.47.0"');
    expect(whatsNewSrc).not.toContain('v12470');
    // v12.51.0: the v12.46.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.46.0"');
    expect(whatsNewSrc).not.toContain('v12460');
    // v12.50.0: the v12.45.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.45.0"');
    expect(whatsNewSrc).not.toContain('v12450');
    // v12.49.0: the v12.44.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.44.0"');
    expect(whatsNewSrc).not.toContain('v12440');
    // v12.48.0: the v12.43.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.43.0"');
    expect(whatsNewSrc).not.toContain('v12430');
    // v12.47.0: the v12.42.1 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.42.1"');
    expect(whatsNewSrc).not.toContain('v12421');
    // v12.46.0: the v12.42.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.42.0"');
    expect(whatsNewSrc).not.toContain('v12420');
    // v12.45.0: the v12.41.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.41.0"');
    expect(whatsNewSrc).not.toContain('v12410');
    // v12.44.0: the v12.40.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.40.0"');
    expect(whatsNewSrc).not.toContain('v12400');
    // v12.43.0: the v12.39.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.39.0"');
    expect(whatsNewSrc).not.toContain('v12390');
    // v12.42.1: the v12.38.1 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.38.1"');
    expect(whatsNewSrc).not.toContain('v12381');
    expect(whatsNewSrc).not.toContain('version="v12.38.0"');
    expect(whatsNewSrc).not.toContain('v12380');
    expect(whatsNewSrc).not.toContain('version="v12.37.0"');
    expect(whatsNewSrc).not.toContain('v12370');
    expect(whatsNewSrc).not.toContain('version="v12.36.0"');
    expect(whatsNewSrc).not.toContain('v12360');
    expect(whatsNewSrc).not.toContain('version="v12.35.0"');
    expect(whatsNewSrc).not.toContain('v12350');
    expect(whatsNewSrc).not.toContain('version="v12.34.0"');
    expect(whatsNewSrc).not.toContain('v12340');
    expect(whatsNewSrc).not.toContain('version="v12.33.0"');
    expect(whatsNewSrc).not.toContain('v12330');
    expect(whatsNewSrc).not.toContain('v12281');
    const latest = JSON.stringify(PATCH_NOTES[NOTES_SINCE_V1260 + 11]);
    expect(/\bAI\b|봇|컴퓨터/.test(latest)).toBe(false);
    expect(/\bAI\b|봇|컴퓨터/.test(whatsNewSrc)).toBe(false);
  });

  it('2. two low-saturation shirts clash and the away side takes a vivid kit far from the home shirt and the grass', () => {
    expect(computeHexSaturation('#f5f5f5')).toBeLessThan(KIT_GUARD_MONOCHROME_SATURATION);
    expect(computeHexSaturation('#6b7280')).toBeLessThan(KIT_GUARD_MONOCHROME_SATURATION);
    expect(computeHexSaturation('#dc2626')).toBeGreaterThanOrEqual(KIT_GUARD_MONOCHROME_SATURATION);
    // White vs mid grey are far apart by RGB distance, yet both are colourless on the pitch
    expect(colorDistanceHex('#f5f5f5', '#6b7280')).toBeGreaterThan(125);
    expect(isMatchKitClash('#f5f5f5', '#6b7280')).toBe(true);
    expect(isMatchKitClash('#f5f5f5', '#111111')).toBe(true);
    expect(isMatchKitClash('#f5f5f5', '#dc2626')).toBe(false);

    const kits = resolveMatchKitColors('#f5f5f5', '#111827', '#6b7280', '#9ca3af');
    expect(kits.awaySwitched).toBe(true);
    expect(AWAY_CLASH_KIT_CANDIDATES).toContain(kits.away.primary);
    expect(computeHexSaturation(kits.away.primary)).toBeGreaterThanOrEqual(KIT_GUARD_MONOCHROME_SATURATION);
    expect(colorDistanceHex(kits.away.primary, '#f5f5f5')).toBeGreaterThanOrEqual(KIT_GUARD_MIN_HOME_DISTANCE);
    expect(colorDistanceHex(kits.away.primary, PITCH_GRASS_REFERENCE_HEX)).toBeGreaterThanOrEqual(
      KIT_GUARD_MIN_GRASS_DISTANCE,
    );
  });

  it('3. the user side is marked four ways (aura, pointer, pill, HUD 내 팀 badge with a dual swatch) without blur / zoom', () => {
    // v12.35.0: the aura moved from emerald (lost on the turf) to the sky-cyan family
    expect(USER_TEAM_FOOT_AURA_FILL).toMatch(/^rgba\(56, 189, 248/);
    const mine = resolveFootRingStroke(true, false);
    const theirs = resolveFootRingStroke(false, false);
    expect(mine.fill).toBe(USER_TEAM_FOOT_AURA_FILL);
    expect(theirs.fill).toBeNull();
    expect(mine.lineWidth).toBeGreaterThan(theirs.lineWidth);
    expect(mine.alpha).toBeGreaterThan(theirs.alpha);
    // v12.35.0: every kit gets the sky ring (never the kit colour, never a green tone);
    // only a sky / cyan shirt falls back to gold
    expect(resolveUserTeamRingColor('#f8fafc')).toBe('#38bdf8');
    expect(resolveUserTeamRingColor('#1d4ed8')).toBe('#38bdf8');
    expect(resolveUserTeamRingColor('#38bdf8')).toBe('#fde047');
    expect(pitchMatch2dSrc).toContain('isUserTeam');
    expect(pitchMatch2dSrc).toContain('drawUserCarrierPointer');
    expect(liveMatchBroadcastSrc).toContain('PitchKitDualSwatch');
    expect(liveMatchBroadcastSrc).toContain('내 팀');
    for (const [name, src] of [
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ] as const) {
      expect(src.includes('backdrop-blur'), `${name} must not use backdrop-blur`).toBe(false);
      expect(src.includes('zoom:'), `${name} must not use zoom:`).toBe(false);
    }
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
  });

  it('4. faces are deterministic per player, beards follow the appearance, and both change the baked head', () => {
    // v12.38.0: 64px cell (52 -> 64, centre 26 -> 32, foot line 47 -> 58), shared SD art DNA outline
    expect(SD_SPRITE_CELL).toBe(64);
    expect(SD_SPRITE_CENTER_X).toBe(32);
    expect(SD_SPRITE_FOOT_Y).toBe(62); // v12.73: 58 -> 62 (longer legs)
    expect(SD_SPRITE_OUTLINE).toBe(SD_ART_OUTLINE);
    expect(SD_SPRITE_OUTLINE).toBe('#141016');

    const shapes = new Set<string>();
    for (let i = 0; i < 160; i += 1) {
      const id = `player-${i}`;
      expect(resolveSdFaceShape('M', id)).toBe(resolveSdFaceShape('M', id));
      shapes.add(resolveSdFaceShape(i % 3 === 0 ? 'S' : i % 3 === 1 ? 'M' : 'L', id));
    }
    expect(shapes.size).toBe(3);
    // v12.34: facial hair is no longer a sprite hash - it is read from the appearance
    const fromAppearance = (beard?: 'none' | 'stubble' | 'goatee' | 'full_beard') =>
      hashPixelGrid(
        bakePitchPlayerFrameGrid({
          frameIndex: 0,
          appearance: makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal', beard),
          kitPrimary: '#1d4ed8',
          kitSecondary: '#f8fafc',
          isGk: false,
          playerId: 'beard-check',
        }),
      );
    expect(fromAppearance()).toBe(fromAppearance('none'));
    expect(new Set([fromAppearance('none'), fromAppearance('stubble'), fromAppearance('goatee'), fromAppearance('full_beard')]).size).toBe(4);

    const appearance = makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal');
    const base = { frameIndex: 0, appearance, kitPrimary: '#1d4ed8', kitSecondary: '#f8fafc', isGk: false };
    const clean = hashPixelGrid(bakePitchPlayerFrameGrid({ ...base, faceShape: 'athletic', beardStyle: 'none' }));
    const bearded = hashPixelGrid(bakePitchPlayerFrameGrid({ ...base, faceShape: 'athletic', beardStyle: 'full_beard' }));
    const jaw = hashPixelGrid(bakePitchPlayerFrameGrid({ ...base, faceShape: 'strong_jaw', beardStyle: 'none' }));
    expect(bearded).not.toBe(clean);
    expect(jaw).not.toBe(clean);
  });

  it('5. 25 actions / 186 frames: volley_kick is an 8-frame airborne strike and bobbing run frames stay grounded', () => {
    expect(PITCH_SPRITE_ACTIONS).toHaveLength(337); // v13.0 +115 motions, +12 gaits; v12.85 +18 small gestures; v12.85 +52 motion-library bodies; v12.76 +12 duel / escape actions; v12.59 +12 ball-mastery actions; v12.58 +diving catch, block lunge; v12.57 +bicycle kick, knee slide; v12.47: +12 foul / keeper distribution / set-piece actions, v12.48 +2 foul kinds; v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    expect(PITCH_SPRITE_FRAMES).toHaveLength(PITCH_SPRITE_FRAME_COUNT);
    const volley = PITCH_SPRITE_ACTION_SPECS.volley_kick;
    // v12.38.0: volley_kick (frames 138-145) is followed by the 5 new dedicated skill bodies;
    // v12.39.0: the 6f receive_trap follows skill_sombrero and closes the sheet
    // v12.45: + 8 key in-between frames before the volley (idle, shield_scan, gk_ready, gk_dive) -> 154
    expect(volley.startFrame + volley.frameCount).toBe(186); // v13.0: four 16-frame gaits before it
    expect(PITCH_SPRITE_ACTION_SPECS.skill_elastico.startFrame).toBe(volley.startFrame + volley.frameCount);
    const sombrero = PITCH_SPRITE_ACTION_SPECS.skill_sombrero;
    const trap = PITCH_SPRITE_ACTION_SPECS.receive_trap;
    expect(trap.startFrame).toBe(sombrero.startFrame + sombrero.frameCount);
    // v12.42.0: the four 6f ball-handling bodies follow receive_trap and now close the sheet
    expect(PITCH_SPRITE_ACTION_SPECS.dribble_cut.startFrame).toBe(trap.startFrame + trap.frameCount);
    const sweep = PITCH_SPRITE_ACTION_SPECS.gk_sweep_clear;
    // v12.45: + 18 key in-between frames up to the keeper sweep (216 -> 234)
    expect(sweep.startFrame + sweep.frameCount).toBe(266); // v13.0
    // v12.44.0: the 6 team-play one-shots + 3 sprint variants follow it
    expect(PITCH_SPRITE_ACTION_SPECS.backheel_pass.startFrame).toBe(266);
    const chase = PITCH_SPRITE_ACTION_SPECS.chase_sprint;
    // v12.45: the 35-action motion library follows the sprint variants and closes the sheet
    expect(PITCH_SPRITE_ACTION_SPECS.gk_sidestep_shuffle.startFrame).toBe(chase.startFrame + chase.frameCount);
    // v12.47: the 12 foul / keeper-distribution / set-piece actions follow the diving header
    const diving = PITCH_SPRITE_ACTION_SPECS.shot_diving_header;
    expect(PITCH_SPRITE_ACTION_SPECS.foul_trip_fall.startFrame).toBe(diving.startFrame + diving.frameCount);
    // v12.56: the inside-foot side trap is now the last baked action (after the keeper's hold-and-jog scan)
    expect(PITCH_SPRITE_ACTION_SPECS.foul_get_up.startFrame).toBe(
      PITCH_SPRITE_ACTION_SPECS.gk_hold_jog_scan.startFrame + PITCH_SPRITE_ACTION_SPECS.gk_hold_jog_scan.frameCount,
    );
    // v12.58: the diving catch follows the knee slide, then the block lunge
    const kneeSlide = PITCH_SPRITE_ACTION_SPECS.celebrate_knee_slide;
    expect(PITCH_SPRITE_ACTION_SPECS.gk_dive_catch.startFrame).toBe(kneeSlide.startFrame + kneeSlide.frameCount);
    // v12.59: the 12 ball-mastery actions follow the block lunge and the spin turn is now the last baked action
    const lunge = PITCH_SPRITE_ACTION_SPECS.block_lunge;
    expect(PITCH_SPRITE_ACTION_SPECS.mastery_magnet_touch.startFrame).toBe(lunge.startFrame + lunge.frameCount);
    // v12.76: the 12 duel / escape bodies follow the spin turn and the burst is now the last baked action
    const spin = PITCH_SPRITE_ACTION_SPECS.escape_spin_turn;
    expect(PITCH_SPRITE_ACTION_SPECS.stumble_skid.startFrame).toBe(spin.startFrame + spin.frameCount);
    // v12.85 the motion library follows the burst, then the small gestures close the sheet
    const burst = PITCH_SPRITE_ACTION_SPECS.escape_burst_accel;
    expect(PITCH_SPRITE_ACTION_SPECS.trap_back_to_goal_hold.startFrame).toBe(burst.startFrame + burst.frameCount);
    const lastMotion = PITCH_SPRITE_ACTION_SPECS.gk_double_punch;
    expect(PITCH_SPRITE_ACTION_SPECS.react_fist_clench.startFrame).toBe(lastMotion.startFrame + lastMotion.frameCount);
    const lastAction = PITCH_SPRITE_ACTION_SPECS.mate_hand_raise_sorry;
    // v13.0 the twelve gaits follow the gestures, then the second library closes the sheet
    expect(PITCH_SPRITE_ACTION_SPECS.gait_accel_drive.startFrame).toBe(lastAction.startFrame + lastAction.frameCount);
    const lastGait = PITCH_SPRITE_ACTION_SPECS.gait_shield_run;
    expect(PITCH_SPRITE_ACTION_SPECS.trap_turn_press_roll.startFrame).toBe(lastGait.startFrame + lastGait.frameCount);
    const closing = PITCH_SPRITE_ACTION_SPECS[PITCH_SPRITE_ACTIONS[PITCH_SPRITE_ACTIONS.length - 1]];
    expect(closing.startFrame + closing.frameCount).toBe(PITCH_SPRITE_FRAME_COUNT);
    expect(volley.frameCount).toBe(8);
    expect(volley.loop).toBe(false);
    // v12.38.0: the volley spring is a bob lift (up to +6px) instead of an airborne-flagged air lift
    expect(volley.frames.some((f) => f.airborne || f.bobLift >= 4)).toBe(true);
    for (const action of ['slide_tackle', 'header_jump', 'power_kick', 'gk_dive'] as const) {
      // v12.45: the dive gained 2 key in-betweens (8 -> 10)
      expect(PITCH_SPRITE_ACTION_SPECS[action].frameCount).toBe(action === 'gk_dive' ? 10 : 8);
    }
    let bobbing = 0;
    for (const action of ['jog', 'sprint', 'dribble_run'] as const) {
      for (const f of PITCH_SPRITE_ACTION_SPECS[action].frames) {
        expect(f.airborne).toBe(false);
        expect(f.bobLift).toBeGreaterThanOrEqual(0);
        // v12.38.0 bolder flight split on the 64px rig (jog +3 / sprint +4 / dribble +2, was <= 2):
        // still a run bob, below the 5-6px celebrate / volley hops
        expect(f.bobLift).toBeLessThanOrEqual(4);
        if (f.bobLift > 0) bobbing += 1;
      }
    }
    expect(bobbing).toBeGreaterThan(0);
    expect(PITCH_SPRITE_FOOT_Y).toBe(62);
  });

  it('6. skills: wrong-footed defenders bite for 0.78s, the sombrero lifts to its physical apex and the 50:50 window is 0.36-0.50s', () => {
    expect(WRONG_FOOTED_TIMER_SEC).toBeCloseTo(0.78, 5);
    expect(WRONG_FOOTED_BRAKE_AT).toBeLessThan(WRONG_FOOTED_TIMER_SEC);
    expect(SOMBRERO_PEAK_Z).toBeCloseTo(0.3, 5);
    expect(CONTESTED_DUEL_RADIUS).toBeCloseTo(0.048, 5);
    expect(CONTESTED_DUEL_MIN_SEC).toBeCloseTo(0.36, 5);
    expect(CONTESTED_DUEL_MAX_SEC).toBeCloseTo(0.5, 5);
    expect(CONTESTED_DUEL_SPARK_SEC).toBeCloseTo(0.1, 5);

    // 50:50: stronger, closer and fresher wins more; a tall aerial body wins more headers
    const even = resolveFiftyFiftyWinChance(duelAgent(75), duelAgent(75), false, 0.03, 0.03);
    const strong = resolveFiftyFiftyWinChance(duelAgent(92), duelAgent(60), false, 0.03, 0.03);
    const weak = resolveFiftyFiftyWinChance(duelAgent(60), duelAgent(92), false, 0.03, 0.03);
    const closer = resolveFiftyFiftyWinChance(duelAgent(75), duelAgent(75), false, 0.02, 0.04);
    const tired = resolveFiftyFiftyWinChance(duelAgent(75, 40), duelAgent(75, 100), false, 0.03, 0.03);
    expect(strong).toBeGreaterThan(even);
    expect(weak).toBeLessThan(even);
    expect(closer).toBeGreaterThan(even);
    expect(tired).toBeLessThan(even);
    const tall = { ...duelAgent(75), profile: { ...duelAgent(75).profile, heightTier: 'L' } } as unknown as PlayerAgentState;
    expect(resolveFiftyFiftyWinChance(tall, duelAgent(75), true, 0.03, 0.03)).toBeGreaterThan(
      resolveFiftyFiftyWinChance(duelAgent(75), duelAgent(75), true, 0.03, 0.03),
    );
  });

  it('7. every shot strike has an impact burst, and critical FX are not thinned at 2x', () => {
    const plain = resolveShotImpactFxBurst('power_drive', false).map((s) => s.kind);
    expect(plain).toContain('kick_arc');
    expect(plain).toContain('power_streak');
    expect(plain).toContain('comet_tail');
    const header = resolveShotImpactFxBurst('power_header', true).map((s) => s.kind);
    expect(header).toContain('header_shock');
    expect(header).toContain('duel_spark');
    expect(header).not.toContain('kick_arc');
    const volley = resolveShotImpactFxBurst('first_time_volley', true);
    expect(volley.map((s) => s.kind)).toContain('volley_spark');
    expect(volley.find((s) => s.kind === 'kick_arc')?.sizeMult ?? 1).toBeGreaterThan(1);

    for (const kind of ['kick_arc', 'header_shock', 'volley_spark', 'duel_spark'] as const) {
      expect(PITCH_FX_2X_CRITICAL_KINDS.has(kind)).toBe(true);
      const pool = new PitchFxPool(48);
      let spawned = 0;
      for (let i = 0; i < 6; i += 1) spawned += pool.spawn({ kind, x: 0.5, y: 0.5, count: 1, speedMult: 2 });
      expect(spawned).toBe(6);
      // v12.58: 4x stays light - the strike arc / header shock keep one particle, the sparks none
      expect(new PitchFxPool(48).spawn({ kind, x: 0.5, y: 0.5, count: 1, speedMult: 4 })).toBe(PITCH_FX_4X_LIGHT_KINDS.has(kind) ? 1 : 0);
    }
    // A non-critical particle still runs on the 2x half-rate gate
    const pool = new PitchFxPool(48);
    let dust = 0;
    for (let i = 0; i < 6; i += 1) dust += pool.spawn({ kind: 'dust_burst', x: 0.5, y: 0.5, count: 1, speedMult: 2 });
    expect(dust).toBe(3);
  });

  it('8. open-play free kick in the attacking third: exact spot, wall of 3 at 9.15m, box delivery, cooldown and no penalties', () => {
    const sim = makeSim('v1233-fk-box');
    warmUp(sim);
    const fouledIdx = 9;
    const fouled = sim.homeAgents[fouledIdx];
    fouled.x = 0.74;
    fouled.y = 0.38;
    freezeBallAt(sim, 0.745, 0.38);
    const foulerIdx = 4;
    sim.awayAgents[foulerIdx].x = 0.75;
    sim.awayAgents[foulerIdx].y = 0.39;
    expect(beginOpenPlayFreeKick(sim, true, fouledIdx, foulerIdx)).toBe(true);
    const r = sim.restart!;
    expect(r.kind).toBe('free_kick');
    expect(r.teamIsHome).toBe(true);
    expect(r.spotX).toBeCloseTo(0.74, 5);
    expect(r.spotY).toBeCloseTo(0.38, 5);
    expect(getAttackDepth(true, r.spotX)).toBeGreaterThanOrEqual(FREE_KICK_BOX_DELIVERY_DEPTH);
    expect(r.fkDelivery).toBe('box');
    expect(r.wallIdxs).toHaveLength(3);
    expect(r.takerIdx).not.toBe(fouledIdx);
    expect(r.takerIdx).not.toBe(0);
    expect(sim.freeKickCooldown).toBe(FREE_KICK_COOLDOWN_SEC);
    // v12.35.0: one broadcast ribbon for the fouled side instead of a floating callout
    expect(sim.activeCallout).toBeNull();
    // v12.47: the ribbon names the foul and the fouled player ("파울 · 이름")
    // v12.48: ... and the kind of foul ("이름 · 늦은 태클")
    expect(sim.broadcastBanner?.kind).toBe('foul');
    expect(sim.broadcastBanner?.subtitle).toBe(`${fouled.profile.name} · ${FOUL_STYLE_LABELS[sim.foulSpotHighlight?.style ?? 'tackle']}`);
    expect(sim.broadcastBanner?.teamIsHome).toBe(true);
    expect(sim.stats.openPlayFreeKicks).toBe(1);
    // The wall stands 0.09 toward the defended goal
    const w = freeKickWallSpot(r.spotX, r.spotY, true, 0, 1);
    expect(Math.hypot((w.x - r.spotX) * 105, (w.y - r.spotY) * 68)).toBeCloseTo(FREE_KICK_WALL_M, 3);
    expect(FREE_KICK_WALL_M).toBeGreaterThanOrEqual(9.15);
    expect(w.x).toBeGreaterThan(r.spotX);

    // A second foul inside the cooldown is played on
    expect(beginOpenPlayFreeKick(sim, true, 10, 3)).toBe(false);

    let ticks = 0;
    let wallChecked = false;
    while (sim.restart && ticks < 900) {
      const rr = sim.restart;
      if (rr.phase === 'ready' && !wallChecked) {
        wallChecked = true;
        for (const idx of rr.wallIdxs ?? []) {
          const a = sim.awayAgents[idx];
          const d = Math.hypot(a.x - rr.spotX, a.y - rr.spotY);
          expect(d).toBeGreaterThan(0.06);
          expect(d).toBeLessThan(0.12);
        }
      }
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
    }
    expect(wallChecked).toBe(true);
    expect(sim.restart).toBeNull();
    expect(sim.ball.flightType).toBe('cross');
    expect(sim.ball.passTargetTeamIsHome).toBe(true);
    expect(sim.stats.ghostKicks).toBe(0);

    // No open-play penalty: a foul inside the defenders' box is not given here
    const box = makeSim('v1233-fk-in-box');
    warmUp(box);
    box.homeAgents[9].x = 0.92;
    box.homeAgents[9].y = 0.5;
    expect(isInsideOwnPenaltyArea(false, 0.92, 0.5)).toBe(true);
    expect(beginOpenPlayFreeKick(box, true, 9, 4)).toBe(false);
    expect(box.restart).toBeNull();
    expect(pitchRestartEngineSrc).not.toContain('Math.random');
  });

  it('9. a free kick in midfield is a quick build-up pass with a wall of 2', () => {
    const sim = makeSim('v1233-fk-buildup');
    warmUp(sim);
    sim.homeAgents[6].x = 0.5;
    sim.homeAgents[6].y = 0.62;
    freezeBallAt(sim, 0.505, 0.62);
    expect(beginOpenPlayFreeKick(sim, true, 6, 7)).toBe(true);
    expect(sim.restart?.fkDelivery).toBe('buildup');
    expect(sim.restart?.wallIdxs).toHaveLength(2);
    let ticks = 0;
    while (sim.restart && ticks < 900) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
    }
    expect(sim.restart).toBeNull();
    expect(sim.ball.flightType).toBe('ground_pass');
    expect(sim.ball.passTargetTeamIsHome).toBe(true);
  });

  it('10. foul chance: ~16% for an average fresh defender, more for clumsy or tired ones, capped', () => {
    const avg = resolveOpenPlayFoulChance(execAgent(70, 100));
    expect(avg).toBeGreaterThanOrEqual(0.14);
    expect(avg).toBeLessThanOrEqual(0.18);
    expect(resolveOpenPlayFoulChance(execAgent(55, 100))).toBeGreaterThan(avg);
    expect(resolveOpenPlayFoulChance(execAgent(70, 30))).toBeGreaterThan(avg);
    expect(resolveOpenPlayFoulChance(execAgent(40, 15))).toBeLessThanOrEqual(0.26);
    expect(resolveOpenPlayFoulChance(execAgent(99, 100))).toBeGreaterThanOrEqual(0.1);
  });

  it('11. end line: a deflected cross is dead mid-flight and gives a corner on the side it crossed; a pass that crosses a touch line mid-flight is a throw-in', () => {
    const sim = makeSim('v1233-inflight-corner');
    warmUp(sim);
    freezeBallAt(sim, 1.004, 0.28); // v12.52 the whole ball over the line
    sim.ball.flightType = 'cross';
    sim.ball.flightProgress = 0.6;
    sim.ball.lastTouchTeamIsHome = false; // away defends x = 1 -> defender's touch
    sim.ball.lastTouchIdx = 3;
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
    expect(sim.restart?.kind).toBe('corner_kick');
    expect(sim.restart?.teamIsHome).toBe(true);
    // v12.38.0: corner ball on the arc (y 0.008 / 0.992)
    expect(sim.restart?.spotY).toBeCloseTo(0.008, 5);
    expect(sim.stats.inFlightLineExits).toBe(1);

    const side = makeSim('v1233-inflight-side');
    warmUp(side);
    freezeBallAt(side, 0.5, 1.004);
    side.ball.flightType = 'ground_pass';
    side.ball.flightProgress = 0.5;
    side.ball.lastTouchTeamIsHome = true;
    // v12.35.0: out is out, mid-flight too -> throw-in for the side that did NOT touch it last
    expect(tryBeginOpenPlayRestart(side, false)).toBe(true);
    expect(side.restart?.kind).toBe('throw_in');
    expect(side.restart?.teamIsHome).toBe(false);
    // ...unless the ball is on its way back IN (a throw-in released from behind the line)
    const back = makeSim('v1233-inflight-reentry');
    warmUp(back);
    freezeBallAt(back, 0.5, 1.004);
    back.ball.flightType = 'ground_pass';
    back.ball.flightProgress = 0.2;
    back.ball.vy = -0.3;
    // v12.52 only a ball struck from out there (a throw-in) is on its way in; a ball that went out
    // and curls back is out (Law 9)
    back.ball.originX = 0.5;
    back.ball.originY = 1.01;
    back.ball.destX = 0.5;
    back.ball.destY = 0.85;
    back.ball.lastTouchTeamIsHome = true;
    expect(tryBeginOpenPlayRestart(back, false)).toBe(false);
    expect(back.restart).toBeNull();
  });

  it('12. throw-in: taken at the exact exit X, the ball follows the hands and leaves on the release frame', () => {
    expect(THROW_IN_SHOWCASE_COOLDOWN_SEC).toBe(18);
    expect(resolveThrowInLocalFrame(0)).toBe(0);
    expect(resolveThrowInLocalFrame(99)).toBe(THROW_IN_STRIP_FRAMES - 1);
    let prev = -1;
    for (let t = 0; t <= 1.2; t += 0.02) {
      const f = resolveThrowInLocalFrame(t);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
    const zs = [0, 1, 2, 3, 4].map((f) => resolveThrowInHandHold(f).z);
    for (let i = 1; i < zs.length; i += 1) expect(zs[i]).toBeGreaterThanOrEqual(zs[i - 1]);
    expect(resolveThrowInHandHold(1).behind).toBeGreaterThan(resolveThrowInHandHold(0).behind);
    expect(THROW_IN_RELEASE_FRAME).toBe(3);

    const sim = makeSim('v1233-throw-x');
    warmUp(sim);
    freezeBallAt(sim, 0.37, 1.004);
    sim.ball.lastTouchTeamIsHome = true;
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
    expect(sim.restart?.kind).toBe('throw_in');
    expect(sim.restart?.spotX).toBeCloseTo(0.37, 5);
    expect(sim.throwInCooldown).toBe(THROW_IN_SHOWCASE_COOLDOWN_SEC);
  });

  it('13. Director set pieces: penalties only for fouls inside the box, the direct FK spot is the real foul spot, earn window 1.2-2.1s', () => {
    expect(isInsidePenaltyBoxForFoul(0.86, 0.5)).toBe(true);
    expect(isInsidePenaltyBoxForFoul(0.86, 0.24)).toBe(true);
    expect(isInsidePenaltyBoxForFoul(0.84, 0.5)).toBe(false);
    expect(isInsidePenaltyBoxForFoul(0.9, 0.2)).toBe(false);

    expect(resolveDirectFreeKickSpot(true, 0.5, 0.5)).toBeNull();
    expect(resolveDirectFreeKickSpot(true, 0.86, 0.5)).toBeNull();
    const fk = resolveDirectFreeKickSpot(true, 0.73, 0.31)!;
    expect(fk.x).toBeCloseTo(0.73, 5);
    expect(fk.y).toBeCloseTo(0.31, 5);
    const clamped = resolveDirectFreeKickSpot(true, 0.805, 0.1)!;
    expect(clamped.x).toBeCloseTo(0.8, 5);
    expect(clamped.y).toBeCloseTo(0.2, 5);
    const away = resolveDirectFreeKickSpot(false, 0.27, 0.7)!;
    expect(getAttackDepth(false, away.x)).toBeCloseTo(0.73, 5);

    expect(EARN_SET_PIECE_MIN_SEC).toBeCloseTo(1.2, 5);
    expect(EARN_SET_PIECE_MAX_SEC).toBeCloseTo(2.1, 5);
    expect(EARN_SET_PIECE_SLACK_SEC).toBeGreaterThan(0);
    expect(EARN_SET_PIECE_ADVANTAGE_SEC).toBeGreaterThanOrEqual(1.4);
  });

  it('14. attributes and stamina decide execution: 92 beats 60 on every resolver, tired legs cost', () => {
    const hi = execAgent(92);
    const lo = execAgent(60);
    expect(resolveFatigueLoad(100)).toBe(0);
    expect(resolveFatigueLoad(30)).toBeGreaterThan(0.1);
    expect(resolvePassExecutionError(hi, 'ground_pass', 0.5)).toBeLessThan(resolvePassExecutionError(lo, 'ground_pass', 0.5));
    expect(resolvePassExecutionError(hi, 'cross', 0)).toBeLessThan(resolvePassExecutionError(lo, 'cross', 0));
    expect(resolvePassExecutionError(hi, 'ground_pass', 1)).toBeGreaterThan(resolvePassExecutionError(hi, 'ground_pass', 0));
    expect(resolvePassExecutionError(execAgent(92, 25), 'ground_pass', 0)).toBeGreaterThan(
      resolvePassExecutionError(hi, 'ground_pass', 0),
    );
    expect(resolveFirstTouchKeep(hi)).toBeLessThan(resolveFirstTouchKeep(lo));
    expect(resolveGroundDuelStrength(hi, 'carrier', 0)).toBeGreaterThan(resolveGroundDuelStrength(lo, 'tackler', 0));
    expect(resolveGroundDuelStrength(lo, 'tackler', 0.2)).toBeGreaterThan(resolveGroundDuelStrength(lo, 'tackler', 0));
    expect(resolveGroundDuelStrength(execAgent(92, 20), 'carrier', 0)).toBeLessThan(
      resolveGroundDuelStrength(hi, 'carrier', 0),
    );
    expect(resolveKeeperCatchChance(hi, 0.5)).toBeGreaterThan(resolveKeeperCatchChance(lo, 0.5));
    expect(resolveKeeperCatchChance(hi, 0.9)).toBeLessThan(resolveKeeperCatchChance(hi, 0.4));
    expect(resolveShotOnTargetChance(hi, false)).toBeGreaterThan(resolveShotOnTargetChance(lo, false));
    expect(resolveShotOnTargetChance(hi, true)).toBeLessThan(resolveShotOnTargetChance(hi, false));
    const gkHi = resolveGoalKickExecution(hi);
    const gkLo = resolveGoalKickExecution(lo);
    expect(gkHi.speed).toBeGreaterThan(gkLo.speed);
    expect(gkHi.error).toBeLessThan(gkLo.error);
  });

  it('15. tendency decides the attempt, attributes decide the success (same attrs, different playstyle)', () => {
    const slots = FORMATIONS['4-3-3'].slots;
    const wingIdx = slots.findIndex((s) => s.subPosition === 'RW' || s.subPosition === 'LW');
    expect(wingIdx).toBeGreaterThan(0);
    const team = (styles: Player['playstyles']) => {
      const starters = HOME_SQUAD.map((p, idx) =>
        idx === wingIdx
          ? // v12.53: a full sheet carries PAC; a sheet without it is split by profile (playstyle included)
            { ...p, playstyles: styles, attrs: { sho: 80, pas: 80, cro: 80, dri: 86, aer: 70, def: 50, pac: 84, phy: 74 } }
          : p,
      );
      return buildTeamAgentProfiles(
        {
          formation: '4-3-3',
          tactic: 'balanced',
          starters,
          chemistry: calculateChemistry('4-3-3', starters, 'balanced', null),
          managerTraitId: null,
          managerOvr: 84,
        },
        1,
      )[wingIdx];
    };
    const inverted = team(['inverted_winger']);
    const classic = team(['classic_winger']);
    // Attempts differ
    expect(inverted.cutInsideBias).toBeGreaterThan(classic.cutInsideBias);
    expect(classic.hugTouchlineBias).toBeGreaterThan(inverted.hugTouchlineBias);
    // Success is the same for the same attributes and legs
    const a = { staminaPct: 100, profile: inverted };
    const b = { staminaPct: 100, profile: classic };
    expect(resolveShotOnTargetChance(a, false)).toBe(resolveShotOnTargetChance(b, false));
    expect(resolveFirstTouchKeep(a)).toBe(resolveFirstTouchKeep(b));
    expect(resolveGroundDuelStrength(a, 'carrier', 0)).toBe(resolveGroundDuelStrength(b, 'carrier', 0));
  });

  it('16. control sims: a 92-rated side wins clearly more physical duels than a 60-rated side against the same opponent', () => {
    const share = (level: number) => {
      let won = 0;
      let lost = 0;
      // v12.39: ~6 physical duels a half, so the sample doubles (assertions unchanged)
      // v12.44: still ~6 duels a half, and the 92-vs-60 gap over the first 8 halves moves 0.13~0.22
      // with the random stream alone (32 halves: 0.28 on v12.43 and v12.44 alike), so it doubles again
      for (const seed of [
        'v1233-ctl-a', 'v1233-ctl-b', 'v1233-ctl-c', 'v1233-ctl-d',
        'v1233-ctl-e', 'v1233-ctl-f', 'v1233-ctl-g', 'v1233-ctl-h',
        'v1233-ctl-x8', 'v1233-ctl-x9', 'v1233-ctl-x10', 'v1233-ctl-x11',
        'v1233-ctl-x12', 'v1233-ctl-x13', 'v1233-ctl-x14', 'v1233-ctl-x15',
      ]) {
        const sim = makeSim(seed, withFlatAttrs(HOME_SQUAD, level));
        let ticks = 0;
        while (sim.matchMinuteFloat < sim.endMinute && ticks < 60 * 600) {
          stepPitchSim(sim, FIXED_DT);
          ticks += 1;
        }
        expect(sim.stats.ghostKicks).toBe(0);
        won += sim.stats.duelWinsHome;
        lost += sim.stats.duelWinsAway;
      }
      return { share: won / Math.max(1, won + lost), total: won + lost };
    };
    const high = share(92);
    const low = share(60);
    expect(high.total).toBeGreaterThanOrEqual(8);
    expect(low.total).toBeGreaterThanOrEqual(8);
    expect(high.share).toBeGreaterThan(low.share + 0.15);
    expect(high.share).toBeGreaterThan(0.5);
  }, 420000);
});
