import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import { ALL_PLAYERS } from '../engine/dataLoader';
import {
  AWAY_CLASH_KIT_CANDIDATES,
  bakePitchPlayerFrameGrid,
  colorDistanceHex,
  computePixelGridBounds,
  hashPixelGrid,
  isMatchKitClash,
  KIT_CLASH_MIN_PRIMARY_DISTANCE,
  KIT_GUARD_MIN_GRASS_DISTANCE,
  KIT_GUARD_MIN_HOME_DISTANCE,
  PITCH_GRASS_REFERENCE_HEX,
  PITCH_SPRITE_CELL_H,
  PITCH_SPRITE_CELL_W,
  PITCH_SPRITE_FOOT_Y,
  PITCH_SPRITE_FRAME_COUNT,
  PITCH_SPRITE_FRAMES,
  resolveMatchKitColors,
} from '../engine/pitchPixelSprites';
import pitchRestartEngineSrc from '../engine/pitchRestartEngine.ts?raw';
import {
  classifyBallOutOfPlay,
  CORNER_SHOWCASE_COOLDOWN_SEC,
  MAX_RESTART_TOTAL_SEC,
  THROW_IN_ARC_MAX_Z,
  THROW_IN_ARC_MIN_Z,
  THROW_IN_SHOWCASE_COOLDOWN_SEC,
  tryBeginOpenPlayRestart,
} from '../engine/pitchRestartEngine';
import {
  createPitchSimState,
  FIXED_DT,
  getAttackDepth,
  indexMatchEventsWithStableKeys,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import {
  makePlayerAppearance,
  PLAYER_HAIR_STYLE_IDS,
  type PlayerAppearance,
} from '../types/appearance';
import type { MatchEvent } from '../types/league';

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------

/** A player only gains the ball with his body at it (Director / open-play contact radius). */
const BALL_CONTACT_RADIUS = 0.042;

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

const HOME_SQUAD = makeSquad(0);
const AWAY_SQUAD = makeSquad(2);

function makeSim(seed: string, events: MatchEvent[] = []): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: HOME_SQUAD,
      chemistry: calculateChemistry('4-3-3', HOME_SQUAD, 'balanced', null),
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
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: indexMatchEventsWithStableKeys(events).map(({ key, ev }) => ({ key, event: ev })),
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function cueEvent(
  minute: number,
  type: MatchEvent['type'],
  teamId: string,
  pattern: NonNullable<MatchEvent['highlightPattern']>,
  outcome: NonNullable<MatchEvent['highlightOutcome']>,
): MatchEvent {
  return {
    minute,
    half: 1,
    type,
    teamId,
    scorerId: HOME_SQUAD[9].id,
    scorerName: HOME_SQUAD[9].name,
    description: `v1232 ${pattern}`,
    highlightPattern: pattern,
    highlightOutcome: outcome,
  } as MatchEvent;
}

/** Puts a dead ball at (x, y) with the given last touch (as if it had just rolled there). */
function placeDeadBall(sim: PitchSimState, x: number, y: number, lastTouchHome: boolean) {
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
  b.lastTouchTeamIsHome = lastTouchHome;
  b.lastTouchIdx = 4;
}

function warmUp(sim: PitchSimState, ticks = 30) {
  for (let i = 0; i < ticks; i += 1) stepPitchSim(sim, FIXED_DT);
}

/** 8-connected opaque components (pixel art outlines join on diagonals) */
function countOpaqueComponents(grid: PixelGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let components = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (seen[y * grid.w + x] || !grid.get(x, y)) continue;
      components += 1;
      const queue: number[] = [x, y];
      seen[y * grid.w + x] = 1;
      while (queue.length > 0) {
        const cy = queue.pop()!;
        const cx = queue.pop()!;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
            if (seen[ny * grid.w + nx] || !grid.get(nx, ny)) continue;
            seen[ny * grid.w + nx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }
  }
  return components;
}

function countDifferentPixels(a: PixelGrid, b: PixelGrid): number {
  let n = 0;
  for (let y = 0; y < a.h; y += 1) {
    for (let x = 0; x < a.w; x += 1) {
      if ((a.get(x, y) ?? '') !== (b.get(x, y) ?? '')) n += 1;
    }
  }
  return n;
}

function bake(frameIndex: number, appearance: PlayerAppearance): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance,
    kitPrimary: '#1d4ed8',
    kitSecondary: '#f8fafc',
    isGk: false,
  });
}

// ----------------------------------------------------------------------------
// 1. Kit clash guard + user-team identification
// ----------------------------------------------------------------------------

describe('v12.32.0 kit clash guard', () => {
  it('1. switches a clashing away kit to a shirt far from the home shirt and the grass, with split shorts', () => {
    const cases: [string, string | undefined, string, string | undefined][] = [
      ['#dc2626', '#ffffff', '#b91c1c', '#f8fafc'], // red vs darker red
      ['#f8fafc', '#0f172a', '#fde68a', undefined], // both bright
      ['#0f172a', '#f8fafc', '#1e1b4b', '#fbbf24'], // both dark
      ['#16a34a', '#ffffff', '#15803d', '#16a34a'], // green vs green (secondary also clashes)
    ];
    for (const [hp, hs, ap, as] of cases) {
      expect(isMatchKitClash(hp, ap), `${hp} vs ${ap}`).toBe(true);
      const kit = resolveMatchKitColors(hp, hs, ap, as);
      expect(kit.awaySwitched).toBe(true);
      expect(kit.home.primary).toBe(hp);
      expect(colorDistanceHex(kit.away.primary, hp)).toBeGreaterThanOrEqual(KIT_GUARD_MIN_HOME_DISTANCE);
      expect(colorDistanceHex(kit.away.primary, PITCH_GRASS_REFERENCE_HEX)).toBeGreaterThanOrEqual(
        KIT_GUARD_MIN_GRASS_DISTANCE,
      );
      expect(isMatchKitClash(hp, kit.away.primary)).toBe(false);
      expect(kit.home.shorts).not.toBe(kit.away.shorts);
      // deterministic
      expect(resolveMatchKitColors(hp, hs, ap, as)).toEqual(kit);
    }
    expect(KIT_CLASH_MIN_PRIMARY_DISTANCE).toBe(125);
    expect(AWAY_CLASH_KIT_CANDIDATES.length).toBeGreaterThanOrEqual(4);
  });

  it('2. keeps both primaries when the kits already read apart', () => {
    const kit = resolveMatchKitColors('#dc2626', '#ffffff', '#1d4ed8', '#f8fafc');
    expect(kit.awaySwitched).toBe(false);
    expect(kit.away.primary).toBe('#1d4ed8');
    expect(kit.home.primary).toBe('#dc2626');
  });

  it('3. the broadcast marks the user side on the pitch and in the HUD (no blur / zoom)', () => {
    expect(pitchMatch2dSrc).toContain('userSide');
    expect(pitchMatch2dSrc).toContain('resolveMatchKitColors');
    expect(liveMatchBroadcastSrc).toContain('userSide={pitchUserSide}');
    // v12.33.0: the HUD names the user's side in Korean ('내 팀') next to a shirt/shorts swatch
    expect(liveMatchBroadcastSrc).toContain('내 팀');
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('zoom:');
    }
  });

  it('3b. v12.32.0 stays in the patch notes; the What\'s New popup has rolled on to its latest 5 updates', () => {
    const note = PATCH_NOTES.find((n) => n.version === 'v12.32.0');
    expect(note).toBeDefined();
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES[0].tag).toBe('LATEST');
    // v12.38.0: the popup keeps v12.34.0 ~ v12.38.0, older updates live on in the full patch notes
    expect(whatsNewSrc).toContain(`version="${CURRENT_APP_VERSION}"`);
    expect(whatsNewSrc).not.toContain('version="v12.32.0"');
    expect(whatsNewSrc).not.toContain('version="v12.28.0"');
    for (const word of ['AI', '봇', '컴퓨터']) {
      expect(note!.summary).not.toContain(word);
      for (const sec of note!.sections) {
        for (const item of sec.items) expect(item).not.toContain(word);
      }
    }
  });
});

// ----------------------------------------------------------------------------
// 2. Hair silhouettes + throw-in strip
// ----------------------------------------------------------------------------

describe('v12.32.0 sprites: 14 hair silhouettes and the throw-in strip', () => {
  it('4. all 14 hairstyles bake a distinct, connected 64x64 head silhouette', () => {
    expect(PLAYER_HAIR_STYLE_IDS.length).toBe(17); // v12.73 +curly_top, man_bun, headband
    const grids = PLAYER_HAIR_STYLE_IDS.map((style) =>
      bake(0, makePlayerAppearance('M', 3, style, 'dark_brown', 'normal')),
    );
    const hashes = new Set(grids.map((g) => hashPixelGrid(g)));
    expect(hashes.size).toBe(17);
    for (let i = 0; i < grids.length; i += 1) {
      expect(grids[i].w).toBe(PITCH_SPRITE_CELL_W);
      expect(grids[i].h).toBe(PITCH_SPRITE_CELL_H);
      expect(countOpaqueComponents(grids[i]), PLAYER_HAIR_STYLE_IDS[i]).toBe(1);
      for (let j = i + 1; j < grids.length; j += 1) {
        expect(
          countDifferentPixels(grids[i], grids[j]),
          `${PLAYER_HAIR_STYLE_IDS[i]} vs ${PLAYER_HAIR_STYLE_IDS[j]}`,
        ).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('5. hair colour reads against skin and kit (dark hair on dark skin still differs)', () => {
    const dark = bake(0, makePlayerAppearance('M', 6, 'afro', 'black', 'normal'));
    const blonde = bake(0, makePlayerAppearance('M', 6, 'afro', 'blonde', 'normal'));
    expect(countDifferentPixels(dark, blonde)).toBeGreaterThan(20);
  });

  it('6. throw_in is a 6-frame grounded strip and the sheet holds 186 frames', () => {
    // v12.38.0: 146 -> 186 frames (+5 dedicated 8f skill bodies)
    expect(PITCH_SPRITE_FRAME_COUNT).toBe(3126); // v13.0: 16-frame gaits and the new bodies; v12.85 +18 small gestures (130f); v12.85 +52 motion-library bodies (406f); v12.76 +12 duel / escape bodies (92f); v12.59 +12 ball-mastery actions (90f); v12.58 +diving catch (10f) / block lunge (8f); v12.57 +bicycle kick (10f) / knee slide (8f); v12.47: 590 -> 676 (12 foul / keeper distribution / set-piece actions); v12.48: -> 692 (shirt pull / shove); v12.54 +jostle_sprint (8f); v12.54 +6 team-play actions (6f); v12.54 PART 4: +12 keeper actions; v12.56 +5 get-up / agile actions (34f)
    const frames = PITCH_SPRITE_FRAMES.filter((f) => f.action === 'throw_in');
    expect(frames.length).toBe(6);
    const appearance = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');
    const hashes = new Set<number>();
    for (const f of frames) {
      expect(f.airborne).toBeFalsy();
      const grid = bake(f.frameIndex, appearance);
      hashes.add(hashPixelGrid(grid));
      expect(countOpaqueComponents(grid), `throw_in ${f.localFrame}`).toBe(1);
      const b = computePixelGridBounds(grid);
      expect(b.maxY).toBeGreaterThanOrEqual(PITCH_SPRITE_FOOT_Y - 1);
      expect(b.maxY).toBeLessThanOrEqual(PITCH_SPRITE_FOOT_Y + 1);
    }
    expect(hashes.size).toBeGreaterThanOrEqual(4);
  });
});

// ----------------------------------------------------------------------------
// 3-6. Ball contact realism, interception, set pieces, restarts
// ----------------------------------------------------------------------------

describe('v12.32.0 contact realism and restarts', () => {
  it('7. a highlight half: no ghost kicks, contact saves/blocks, earned set pieces and every cue revealed', () => {
    const events = [
      cueEvent(7, 'chance', 'home-club', 'through_ball_1v1', 'blocked'),
      cueEvent(12, 'save', 'away-club', 'cut_inside_curler', 'save'),
      cueEvent(18, 'goal', 'home-club', 'corner_kick', 'goal'),
      cueEvent(26, 'goal', 'home-club', 'penalty_kick', 'goal'),
      cueEvent(34, 'chance', 'away-club', 'direct_free_kick', 'near_miss'),
    ];
    let earnedTotal = 0;
    for (const seed of ['v1232-half-a', 'v1232-half-b', 'v1232-half-c', 'v1232-half-d']) {
      const sim = makeSim(seed, events);
      let ticks = 0;
      let earnBeforeSetup = 0;
      let setupEntries = 0;
      let prevStage: string | null = null;
      let saveCueChecked = false;
      let maxGainGap = 0;
      let prevOwner = `${sim.ball.ownerTeamIsHome}:${sim.ball.ownerIdx}`;
      while (!sim.completed && ticks < 60 * 160) {
        const quiet = !sim.director && !sim.restart && sim.goalRipple === null;
        stepPitchSim(sim, FIXED_DT);
        ticks += 1;
        const stage = sim.director?.stage ?? null;
        if (stage === 'set_piece_setup' && prevStage !== 'set_piece_setup') {
          setupEntries += 1;
          if (prevStage === 'earn_set_piece') earnBeforeSetup += 1;
        }
        prevStage = stage;

        // Save direction: an away keeper's save is a home attack on the away goal (x = 1)
        if (sim.director?.event.type === 'save' && sim.director.shotEnd && !saveCueChecked) {
          saveCueChecked = true;
          expect(sim.director.isHomeAttack).toBe(true);
          expect(sim.director.shotEnd.x).toBeGreaterThan(0.95);
          expect(sim.director.shotEnd.y).toBeGreaterThanOrEqual(0.4);
          expect(sim.director.shotEnd.y).toBeLessThanOrEqual(0.6);
        }

        // Open play: nobody gains the ball without his body at it (no magnet / boomerang)
        const owner = `${sim.ball.ownerTeamIsHome}:${sim.ball.ownerIdx}`;
        if (
          quiet &&
          !sim.director &&
          !sim.restart &&
          sim.goalRipple === null &&
          sim.ball.ownerIdx !== null &&
          owner !== prevOwner
        ) {
          const team = sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents;
          const a = team[sim.ball.ownerIdx];
          maxGainGap = Math.max(maxGainGap, Math.hypot(a.x - sim.ball.x, a.y - sim.ball.y));
        }
        prevOwner = owner;
      }
      expect(sim.completed).toBe(true);
      expect(sim.revealedEventKeys.size).toBe(events.length);
      expect(sim.stats.ghostKicks).toBe(0);
      expect(sim.stats.maxDirectorContactGap).toBeLessThan(0.01);
      expect(sim.stats.gkContactSaves).toBeGreaterThanOrEqual(1);
      expect(sim.stats.shotBlocksOnContact).toBeGreaterThanOrEqual(1);
      expect(saveCueChecked).toBe(true);
      // Every set piece is won on the pitch first (earn_set_piece -> whistle -> staging)
      expect(setupEntries).toBe(3);
      expect(earnBeforeSetup).toBe(3);
      expect(maxGainGap).toBeLessThanOrEqual(BALL_CONTACT_RADIUS);
      earnedTotal += sim.stats.earnedSetPieces;
    }
    // Won with real contact (corner deflected out / foul in the box / foul on the mark); the rest
    // fall back to the referee's whistle + callout before the staging cut
    expect(earnedTotal).toBeGreaterThanOrEqual(3);
  }, 180000);

  it('8. open play: passes are really intercepted on contact, the 6-yard box never stacks up and early possession stays balanced', () => {
    let contact = 0;
    let stepIns = 0;
    for (const seed of ['v1232-open-a', 'v1232-open-b', 'v1232-open-c']) {
      const sim = makeSim(seed);
      let maxSixYard = 0;
      for (let t = 0; t < 60 * 40; t += 1) {
        stepPitchSim(sim, FIXED_DT);
        if (t > 120 && t < 1200) {
          expect(sim.liveMetrics.homePossession).toBeGreaterThanOrEqual(30);
          expect(sim.liveMetrics.homePossession).toBeLessThanOrEqual(70);
        }
        if (sim.director) continue;
        for (const isHome of [true, false]) {
          const team = isHome ? sim.homeAgents : sim.awayAgents;
          let n = 0;
          for (let i = 1; i < team.length; i += 1) {
            const ownDepth = 1 - getAttackDepth(isHome, team[i].x);
            if (ownDepth < 0.085 && Math.abs(team[i].y - 0.5) <= 0.135) n += 1;
          }
          maxSixYard = Math.max(maxSixYard, n);
        }
      }
      expect(maxSixYard).toBeLessThanOrEqual(3);
      expect(sim.stats.ghostKicks).toBe(0);
      contact += sim.stats.contactInterceptions;
      stepIns += sim.stats.passLaneStepIns;
    }
    expect(contact).toBeGreaterThanOrEqual(1);
    expect(stepIns).toBeGreaterThan(0);
  }, 120000);

  it('9. out-of-play zones: side line, end line and the goal mouth are told apart', () => {
    expect(classifyBallOutOfPlay(0.5, 0.5)).toBeNull();
    // v12.52 Law 9: out only once the whole ball is past the line (lines drawn at 0 / 1)
    expect(classifyBallOutOfPlay(0.5, 1.004)).toBe('sideline');
    expect(classifyBallOutOfPlay(0.5, -0.004)).toBe('sideline');
    expect(classifyBallOutOfPlay(1.004, 0.3)).toBe('goal_line');
    expect(classifyBallOutOfPlay(-0.004, 0.75)).toBe('goal_line');
    expect(classifyBallOutOfPlay(1.004, 0.5)).toBe('goal_mouth');
    expect(classifyBallOutOfPlay(0.99, 0.3)).toBeNull();
    expect(classifyBallOutOfPlay(0.5, 0.995)).toBeNull();
    expect(classifyBallOutOfPlay(0.999, 0.3)).toBeNull();
  });

  it('10. throw-in: ribbon + cooldown, the ball is fetched (no teleport), thrown overhead to an offered team-mate', () => {
    const sim = makeSim('v1232-throw-in');
    warmUp(sim);
    placeDeadBall(sim, 0.44, 1.004, true); // v12.52 the whole ball over the line
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
    const r = sim.restart!;
    expect(r.kind).toBe('throw_in');
    expect(r.teamIsHome).toBe(false);
    expect(r.quick).toBe(false);
    // v12.47: three options (down the line, inside, the safe one) each only played into a lane nobody cuts
    expect(r.offerIdxs.length).toBe(3);
    expect(r.walkDuration).toBeGreaterThanOrEqual(0.55);
    expect(r.walkDuration).toBeLessThanOrEqual(0.85);
    expect(sim.stats.throwIns).toBe(1);
    expect(sim.throwInCooldown).toBe(THROW_IN_SHOWCASE_COOLDOWN_SEC);
    // v12.35.0: the floating callout became one broadcast ribbon + a light whistle beat
    expect(sim.activeCallout).toBeNull();
    expect(sim.broadcastBanner?.kind).toBe('throw_in');
    expect(sim.broadcastBanner?.title).toBe('스로인');
    expect(sim.broadcastBanner?.teamIsHome).toBe(false);
    expect(sim.whistlePauseTimer).toBeCloseTo(0.2, 5);

    let px = sim.ball.x;
    let py = sim.ball.y;
    let maxFetchStep = 0;
    let readySeen = false;
    let pickUpTicks = 0;
    let maxPickUpStep = 0;
    let inHands = false;
    let ticks = 0;
    while (sim.restart && ticks < 600) {
      const phase = sim.restart.phase;
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
      if (phase === 'walk' && sim.restart?.phase === 'walk') {
        maxFetchStep = Math.max(maxFetchStep, Math.hypot(sim.ball.x - px, sim.ball.y - py));
      }
      if (phase === 'ready' && sim.restart?.phase === 'ready') {
        readySeen = true;
        // v12.35.0: he first picks the ball up from the line (a few ticks, never a jump) ...
        maxPickUpStep = Math.max(maxPickUpStep, Math.hypot(sim.ball.x - px, sim.ball.y - py));
        if (!inHands && sim.ball.z < 0.14) {
          pickUpTicks += 1;
        } else {
          inHands = true;
          // v12.33.0: ... then the ball follows the hands on the throw_in strip (behind the head -> overhead)
          expect(sim.ball.z).toBeGreaterThanOrEqual(0.14);
        }
        // v13.0: up over his head at arm's length, no longer in front of his face
        expect(sim.ball.z).toBeLessThanOrEqual(0.301);
        expect(sim.awayAgents[sim.restart.takerIdx].spriteAction).toBe('throw_in');
      }
      px = sim.ball.x;
      py = sim.ball.y;
    }
    expect(sim.restart).toBeNull();
    expect(readySeen).toBe(true);
    expect(inHands).toBe(true);
    expect(pickUpTicks).toBeLessThanOrEqual(6);
    expect(maxPickUpStep).toBeLessThanOrEqual(0.025);
    expect(maxFetchStep).toBeLessThan(0.012);
    expect(sim.ball.flightType).toBe('ground_pass');
    expect(sim.ball.passTargetTeamIsHome).toBe(false);
    expect(r.offerIdxs).toContain(sim.ball.passTargetIdx);
    expect(sim.ball.maxArcZ).toBeGreaterThanOrEqual(THROW_IN_ARC_MIN_Z);
    // v13.0: it leaves his hands over his head (0.3), so the top of the arc sits a touch above the band
    expect(sim.ball.maxArcZ).toBeLessThanOrEqual(THROW_IN_ARC_MAX_Z + 0.03);

    // A second throw-in inside the cooldown is taken quickly (no showcase, no callout)
    placeDeadBall(sim, 0.6, -0.004, false);
    sim.activeCallout = null;
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(true);
    expect(sim.restart?.quick).toBe(true);
    expect(sim.restart?.teamIsHome).toBe(true);
    expect(sim.activeCallout).toBeNull();
    expect(sim.broadcastBanner?.kind).toBe('throw_in');
    expect(sim.broadcastBanner?.teamIsHome).toBe(true);
  });

  it('11. end line: attacker last touch -> goal kick by the keeper, defender last touch -> corner', () => {
    const gk = makeSim('v1232-goal-kick');
    warmUp(gk);
    placeDeadBall(gk, 1.004, 0.3, true);
    expect(tryBeginOpenPlayRestart(gk, false)).toBe(true);
    expect(gk.restart?.kind).toBe('goal_kick');
    expect(gk.restart?.teamIsHome).toBe(false);
    expect(gk.restart?.takerIdx).toBe(0);
    // v12.58.0: the ball goes down inside the goal area (5.25m out), on the side of the intended ball
    expect(gk.restart?.spotX).toBeCloseTo(0.95, 5);
    expect(Math.abs((gk.restart?.spotY ?? 0.5) - 0.5)).toBeGreaterThanOrEqual(0.045 - 1e-9);
    let ticks = 0;
    while (gk.restart && ticks < 600) {
      stepPitchSim(gk, FIXED_DT);
      ticks += 1;
    }
    expect(gk.restart).toBeNull();
    // v12.37.0: the keeper waits for his team to set up (walk + ready beat) and picks a short build-up
    // or a long kick, so the restart takes longer than the old 1.5s and may be either delivery
    expect(ticks * FIXED_DT).toBeLessThan(MAX_RESTART_TOTAL_SEC);
    expect(gk.stats.goalKicksShort + gk.stats.goalKicksLong).toBe(1);
    expect(gk.ball.flightType).toBe(gk.stats.goalKicksLong === 1 ? 'long_switch' : 'ground_pass');
    expect(gk.ball.passTargetTeamIsHome).toBe(false);
    expect(gk.stats.goalKicks).toBe(1);

    const ck = makeSim('v1232-corner');
    warmUp(ck);
    placeDeadBall(ck, 1.004, 0.7, false);
    expect(tryBeginOpenPlayRestart(ck, false)).toBe(true);
    expect(ck.restart?.kind).toBe('corner_kick');
    expect(ck.restart?.teamIsHome).toBe(true);
    // v12.38.0: the ball is placed on the corner arc (outside the 0.992 line), not inside the pitch
    expect(ck.restart?.spotX).toBeCloseTo(0.996, 5);
    expect(ck.restart?.spotY).toBeCloseTo(0.992, 5);
    expect(ck.cornerCooldown).toBe(CORNER_SHOWCASE_COOLDOWN_SEC);
    expect(ck.stats.openPlayCorners).toBe(1);
    ticks = 0;
    while (ck.restart && ticks < 600) {
      stepPitchSim(ck, FIXED_DT);
      ticks += 1;
    }
    expect(ck.restart).toBeNull();
    expect(ck.ball.flightType).toBe('cross');
  });

  it('12. restarts stay out of a running highlight and use the seeded RNG only', () => {
    const sim = makeSim('v1232-isolation', [
      cueEvent(2, 'goal', 'home-club', 'cutback_finish', 'goal'),
    ]);
    let ticks = 0;
    while (!sim.director && ticks < 60 * 20) {
      stepPitchSim(sim, FIXED_DT);
      ticks += 1;
    }
    expect(sim.director).not.toBeNull();
    placeDeadBall(sim, 0.5, 1.004, true);
    expect(tryBeginOpenPlayRestart(sim, false)).toBe(false);
    expect(sim.restart).toBeNull();
    expect(pitchRestartEngineSrc).not.toContain('Math.random');
  });
});
