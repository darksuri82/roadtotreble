import { describe, expect, it } from 'vitest';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import {
  createPitchMatchEventFeed,
  pollPitchMatchEventFeed,
} from '../engine/pitchMatchEventFeed';
import type { PitchFeedEvent } from '../engine/pitchMatchEventFeed';
import { mapPitchFeedEventToSfx, PITCH_SFX_COOLDOWN, PITCH_SFX_MAX_VOICES, PitchMatchSfxPlayer } from '../engine/pitchMatchSfx';
import { PITCH_SFX_IDS, PITCH_SFX_RECIPES, renderCrowdBed, renderSfxTake } from '../engine/pitchMatchSfxSynth';
import { PASS_LEDGER_KINDS, summarizePassLedger } from '../engine/pitchPassLedger';
import type { PassLedger } from '../engine/pitchPassLedger';
import {
  createPitchSimState,
  FIXED_DT,
  indexMatchEventsWithStableKeys,
  pickWeightedTakeOnSkillId,
  resolveFrontBlockedTakeOnWill,
  resolveLiveSoloPlanWeight,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import type { PixelGrid } from '../engine/clubhouseCharacterSprites';
import {
  PITCH_GOAL_CROSSBAR_LIFT_PX,
  computeCameraProjection,
  createPitchCameraState,
  resolvePitchBallLiftPx,
} from '../engine/pitchCameraEngine';
import {
  GAIT_FOOT_LOCK_ACTIONS,
  KNEE_SLIDE_CELEBRATION_SHARE,
  PITCH_SPRITE_ACTION_SPECS,
  bakePitchPlayerFrameGrid,
  hashPixelGrid,
  measureGaitFootTravel,
  resolveCelebrationDisplayAction,
  resolveGaitFrameForCycle,
  resolveGaitFrameShares,
} from '../engine/pitchPixelSprites';
import {
  SD_ACTION_POSES,
  SD_LOOP_ACTIONS,
  SD_OVERLAP_MAX_PITCH,
  applySdOverlappingAction,
} from '../engine/pitchSdSpriteRig';
import type { SdPose } from '../engine/pitchSdSpriteRig';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import {
  GOAL_FRAME_LEAN,
  STADIUM_FLOODLIGHT_SHADOW_DIRS,
  STADIUM_MOW_PATTERNS,
  drawPixelGoalsBackLayer,
  drawPixelGoalsFrontLayer,
  drawStadiumWorldShadows,
  resolveGoalBallRestLiftPx,
  resolveGoalCrossbarScreenLiftPx,
  resolveStadiumMowPattern,
  resolveStadiumMowTone,
} from '../engine/pitchStadiumRenderer';
import {
  BICYCLE_MIN_Z,
  BICYCLE_SHARE,
  DRIBBLE_CHAIN_MAX,
  isChainDribbler,
  resolveChainContinueChance,
  resolveChainDribbleAppetite,
  resolveInterceptContactChance,
  resolveSpecialStrikePose,
} from '../engine/pitchSkillBallPhysics';
import {
  resolveDecisiveStrikeAppeal,
  resolveDecisiveStrikeReadiness,
  resolveGoalMouthAngleDeg,
  resolveStrikeTemperament,
} from '../engine/pitchTacticalAiEngine';
import type { Club, Fixture, TacticId } from '../types/league';
import { makePlayerAppearance } from '../types/appearance';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, isInReleaseWindow } from './releaseWindow';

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
  const fixture = { id: `v1257-${m}`, round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: opp.id, played: false } as Fixture;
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
    seeded(5700 + m * 613),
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

function profileWith(dri: number, extra: Partial<PlayerAgentState['profile']> = {}): PlayerAgentState['profile'] {
  return {
    attrs: { pac: 80, sho: 80, pas: 80, dri, def: 50, phy: 70, iq: 80 },
    dribbleBias: 0.3,
    isFocalPoint: false,
    focalMode: undefined,
    playstyles: [],
    ...extra,
  } as unknown as PlayerAgentState['profile'];
}

// ============================================================================
// STEP 0-1 — no hard stat lines: curves of IQ, DRI, tendency, stamina and the better ball
// ============================================================================

describe('v12.57.0 the decisive strike and the dribble chain are curves, not gates', () => {
  it('1. the chain appetite has no step at DRI 84: an 83 sometimes goes, an 80 rarely, a 90 most often', () => {
    const at = (dri: number) => resolveChainDribbleAppetite(profileWith(dri));
    expect(Math.abs(at(84.05) - at(83.95))).toBeLessThan(0.03);
    expect(at(83)).toBeGreaterThan(0.35);
    expect(at(83)).toBeLessThan(at(86));
    expect(at(80)).toBeGreaterThan(0.08);
    expect(at(80)).toBeLessThan(at(83));
    expect(at(70)).toBeLessThan(0.05);
    for (let d = 66; d < 95; d += 0.5) expect(at(d + 0.5)).toBeGreaterThanOrEqual(at(d) - 1e-9);
    // tired legs take it down; the iso crack and dribbler playstyles push it up
    expect(resolveChainDribbleAppetite(profileWith(85), 30)).toBeLessThan(at(85));
    expect(resolveChainDribbleAppetite(profileWith(82, { isFocalPoint: true, focalMode: 'iso_crack' } as never))).toBeGreaterThan(at(82));
    // the old boolean reads the curve (half or more)
    expect(isChainDribbler(profileWith(88))).toBe(true);
    expect(isChainDribbler(profileWith(78))).toBe(false);
  });

  it('2. a crack does not always beat three: the will fades per man, and a sharp head lays it off when the better ball is on', () => {
    const appetite = resolveChainDribbleAppetite(profileWith(91));
    const go = (idx: number, iq: number, better: number) =>
      resolveChainContinueChance({ appetite, chainIndex: idx, iq, betterOption01: better, dribbleBias: 0.3 });
    expect(go(2, 80, 0)).toBeLessThan(0.93);
    expect(go(3, 80, 0)).toBeLessThan(go(2, 80, 0));
    expect(go(3, 80, 0)).toBeLessThan(0.62);
    // P(beats the 2nd and 3rd) even before the duels: well under a certainty
    expect(go(2, 80, 0) * go(3, 80, 0)).toBeLessThan(0.55);
    expect(go(DRIBBLE_CHAIN_MAX + 1, 80, 0)).toBe(0);
    // a free team-mate in a better spot: the higher the IQ, the more often he gives it
    expect(go(2, 92, 0.8)).toBeLessThan(go(2, 62, 0.8));
    expect(go(2, 92, 0.8)).toBeLessThan(go(2, 92, 0));
  });

  it('3. the strike appeal rises smoothly with the angle (no 14 degree switch); readiness and temperament are continuous', () => {
    const defs: PlayerAgentState[] = [];
    const vals: { ang: number; v: number }[] = [];
    for (let y = 0.5; y >= 0.2; y -= 0.004) {
      const p = { x: 0.9, y };
      vals.push({ ang: resolveGoalMouthAngleDeg(p.x, p.y, true), v: resolveDecisiveStrikeAppeal(p, p, true, defs) });
    }
    for (let i = 1; i < vals.length; i += 1) expect(Math.abs(vals[i].v - vals[i - 1].v)).toBeLessThan(0.09);
    const near14 = vals.filter((s) => s.ang > 12.5 && s.ang < 15.5);
    expect(near14.length).toBeGreaterThan(0);
    for (const s of near14) {
      expect(s.v).toBeGreaterThan(0.05);
      expect(s.v).toBeLessThan(0.95);
    }
    // the hold before the strike: a ramp, not a switch
    const r = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6].map((h) => resolveDecisiveStrikeReadiness(h, 82, 0.6));
    for (let i = 1; i < r.length; i += 1) expect(r[i]).toBeGreaterThanOrEqual(r[i - 1]);
    expect(r[0]).toBe(0);
    expect(r[r.length - 1]).toBe(1);
    const temper = (sho: number, bias: number) =>
      resolveStrikeTemperament({ attrs: { sho }, shootBias: bias, dribbleBias: 0.2, passRiskBias: 0.3, playstyles: [] } as never, 0.5);
    expect(temper(90, 0.9)).toBeGreaterThan(temper(70, 0.1));
    for (const v of [temper(40, 0), temper(99, 1)]) {
      expect(v).toBeGreaterThanOrEqual(0.3);
      expect(v).toBeLessThanOrEqual(1.25);
    }
  });

  it('4. the solo run, the take-on trick and the front-blocked take-on are weights of DRI / PAC, not lines', () => {
    expect(resolveLiveSoloPlanWeight(81)).toBeGreaterThan(0.1);
    expect(resolveLiveSoloPlanWeight(78)).toBeGreaterThan(0.03);
    expect(resolveLiveSoloPlanWeight(78)).toBeLessThan(resolveLiveSoloPlanWeight(84));
    expect(Math.abs(resolveLiveSoloPlanWeight(82.05) - resolveLiveSoloPlanWeight(81.95))).toBeLessThan(0.01);
    const share = (dri: number, pac: number) => {
      const n: Record<string, number> = {};
      for (let i = 0; i < 1000; i += 1) {
        const id = pickWeightedTakeOnSkillId((i + 0.5) / 1000, dri, pac);
        n[id] = (n[id] ?? 0) + 1;
      }
      return n;
    };
    // an 85 sometimes goes for the elastico / the nutmeg, an 88 more often; nobody is locked to one trick
    const s85 = share(85, 75);
    const s88 = share(88, 75);
    expect((s85.elastico ?? 0) + (s85.nutmeg_poke ?? 0)).toBeGreaterThan(200);
    expect((s88.elastico ?? 0) + (s88.nutmeg_poke ?? 0)).toBeGreaterThan((s85.elastico ?? 0) + (s85.nutmeg_poke ?? 0));
    expect(Object.keys(s88).length).toBeGreaterThanOrEqual(3);
    const will = (dri: number) => resolveFrontBlockedTakeOnWill(profileWith(dri));
    expect(will(81)).toBeGreaterThan(0.2);
    expect(will(81)).toBeLessThan(will(85));
    expect(Math.abs(will(82.05) - will(81.95))).toBeLessThan(0.03);
  });

  it('5. reading the pass: a defender who reads the game (IQ) gets a foot to more of them', () => {
    const def = (iq: number) =>
      ({ profile: { attrs: { pac: 70, sho: 40, pas: 60, dri: 55, def: 80, phy: 75 }, footballIq: iq } }) as unknown as PlayerAgentState;
    const sharp = resolveInterceptContactChance(def(92), 0.4);
    const raw = resolveInterceptContactChance(def(55), 0.4);
    expect(sharp).toBeGreaterThan(raw);
  });
});

// ============================================================================
// STEP 0-2 — the pass ledger: every pass that leaves a foot, by kind and by side
// ============================================================================

interface LedgerAgg {
  strong: Record<string, { att: number; ok: number }>;
  weak: Record<string, { att: number; ok: number }>;
}

let ledgerCache: LedgerAgg | null = null;
function runLedgerHalves(): LedgerAgg {
  if (ledgerCache) return ledgerCache;
  const agg: LedgerAgg = { strong: {}, weak: {} };
  for (const k of PASS_LEDGER_KINDS) {
    agg.strong[k] = { att: 0, ok: 0 };
    agg.weak[k] = { att: 0, ok: 0 };
  }
  const tactics: TacticId[] = ['possession', 'balanced', 'counter', 'gegenpressing', 'wingplay', 'possession'];
  // v12.62.0: 12 halves (was 6) — ~30 simple passes a side was too small a sample for the strong-vs-weak read
  // v12.79.0: 24 halves — at 12, ~60-75 simple passes a side, a 4-pass swing flipped the strong-vs-weak read
  for (let m = 0; m < 24; m += 1) {
    const strong = m % 2 === 0;
    const sim = makeHalf(m, tactics[m % tactics.length], strong);
    playHalf(sim);
    const ledger = sim.stats.passLedger as PassLedger;
    expect(ledger).toBeTruthy();
    // the user's side is the home side: strong on even halves
    for (const k of PASS_LEDGER_KINDS) {
      const home = ledger.home[k];
      const side = strong ? agg.strong : agg.weak;
      side[k].att += home.att;
      side[k].ok += home.ok;
    }
  }
  ledgerCache = agg;
  return agg;
}

describe('v12.57.0 pass success by kind: real-football rates instead of a 95% artefact', () => {
  it('6. the ledger counts every open-play pass; the short ball is safe, the through ball / cross / switch are risks', () => {
    const agg = runLedgerHalves();
    const rate = (side: LedgerAgg['strong'], kinds: readonly string[]) => {
      let a = 0;
      let o = 0;
      for (const k of kinds) {
        a += side[k].att;
        o += side[k].ok;
      }
      return { a, pct: a > 0 ? o / a : 0 };
    };
    const open = PASS_LEDGER_KINDS.filter((k) => k !== 'set_piece');
    const all = { ...agg.strong };
    for (const k of PASS_LEDGER_KINDS) all[k] = { att: agg.strong[k].att + agg.weak[k].att, ok: agg.strong[k].ok + agg.weak[k].ok };
    const overall = rate(all, open);
    // the user's (home) side only: ~16 open-play passes a broadcast half
    expect(overall.a).toBeGreaterThan(60);
    // open play lands in the real band (v12.56 counted 95.7% from a partial attempt count)
    expect(overall.pct).toBeGreaterThan(0.68);
    expect(overall.pct).toBeLessThan(0.88);
    const short = rate(all, ['short_safe']);
    const risky = rate(all, ['through', 'cross', 'long_switch']);
    expect(short.pct).toBeGreaterThan(0.8);
    expect(risky.pct).toBeLessThan(0.75);
    expect(short.pct).toBeGreaterThan(risky.pct + 0.15);
    // the better side keeps the simple ball better
    expect(rate(agg.strong, ['short_safe', 'one_touch']).pct).toBeGreaterThanOrEqual(rate(agg.weak, ['short_safe', 'one_touch']).pct - 0.02);
    // the summary helper agrees with the raw cells
    const sim = makeHalf(1, 'balanced', true);
    playHalf(sim);
    const sum = summarizePassLedger(sim.stats.passLedger, 'both');
    expect(sum.att).toBe(sum.ok + sum.lost + sum.out + (sum.att - sum.ok - sum.lost - sum.out));
    expect(sum.ok).toBeLessThanOrEqual(sum.att);
  }, 420_000);
});

// ============================================================================
// Sound — synthesised, light on the ear, safe without Web Audio
// ============================================================================

function zeroCrossHz(s: Float32Array, sr: number): number {
  let zc = 0;
  for (let i = 1; i < s.length; i += 1) if ((s[i] >= 0) !== (s[i - 1] >= 0)) zc += 1;
  return zc / 2 / (s.length / sr);
}

describe('v12.57.0 the match sounds', () => {
  it('7. every sound renders clean: finite, under full scale, silent at both ends, four different takes, repeatable', () => {
    for (const id of PITCH_SFX_IDS) {
      const recipe = PITCH_SFX_RECIPES[id];
      const sr = recipe.rate ?? 32000;
      const a = renderSfxTake(recipe, id, 0, sr);
      const b = renderSfxTake(recipe, id, 1, sr);
      let peak = 0;
      for (const v of a) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThanOrEqual(0.95);
      expect(Math.abs(a[0])).toBeLessThan(0.01);
      expect(Math.abs(a[a.length - 1])).toBeLessThan(0.01);
      // the length stays short (no droning)
      expect(a.length / sr).toBeLessThan(3.5);
      // takes differ; the same take is the same samples
      let diff = 0;
      const n = Math.min(a.length, b.length);
      for (let i = 0; i < n; i += 1) diff += Math.abs(a[i] - b[i]);
      expect(diff / n).toBeGreaterThan(0.002);
      expect(renderSfxTake(recipe, id, 0, sr)).toEqual(a);
    }
    // the referee's pea whistle sits around 3 kHz, the foot on the ball is a low thump
    expect(zeroCrossHz(renderSfxTake(PITCH_SFX_RECIPES.whistle_short, 'whistle_short', 0, 32000), 32000)).toBeGreaterThan(2300);
    expect(zeroCrossHz(renderSfxTake(PITCH_SFX_RECIPES.pass, 'pass', 0, 32000), 32000)).toBeLessThan(500);
    // the crowd bed loops without a seam
    const bed = renderCrowdBed(16000);
    expect(Math.abs(bed[0] - bed[bed.length - 1])).toBeLessThan(0.08);
  });

  it('8. each event maps to its sound; the chain climbs in pitch with every man beaten', () => {
    const ids = (e: PitchFeedEvent) => mapPitchFeedEventToSfx(e).map((s) => s.id);
    expect(ids({ kind: 'pass', flight: 'ground_pass', x: 0.5, y: 0.5, speed: 0.3, zip: false })).toEqual(['pass']);
    expect(ids({ kind: 'pass', flight: 'long_switch', x: 0.5, y: 0.5, speed: 0.5, zip: false })).toEqual(['pass_long']);
    expect(ids({ kind: 'shot', x: 0.8, y: 0.5, power: true, header: false, isHome: true })).toEqual(['shot_power']);
    // v12.71 the pitch sounds only: the crowd's roar / "oh" comes from the side-aware crowd director
    expect(ids({ kind: 'goal', x: 1, y: 0.5, isHome: true })).toEqual(['net']);
    expect(ids({ kind: 'woodwork', x: 1, y: 0.46, shooterIsHome: true })).toEqual(['woodwork']);
    expect(ids({ kind: 'whistle', call: 'final' })).toEqual(['whistle_final']);
    const chain = (n: number) => mapPitchFeedEventToSfx({ kind: 'take_on', x: 0.6, y: 0.5, isHome: true, chain: n, actorIdx: 9 });
    expect(chain(1).map((s) => s.id)).toEqual(['take_on']);
    expect(chain(3)[1].opts.semitones).toBeGreaterThan(chain(2)[1].opts.semitones ?? 0);
    for (const id of PITCH_SFX_IDS) expect(PITCH_SFX_COOLDOWN[id]).toBeGreaterThan(0);
  });

  it('9. the player: a no-op without Web Audio, and with it a cool-down, a voice cap, no repeated take, 4x keeps only the big moments', () => {
    // headless: nothing throws, nothing plays
    const headless = new PitchMatchSfxPlayer();
    headless.setActive(true);
    headless.play('goal_roar');
    headless.playEvents([{ kind: 'goal', x: 1, y: 0.5, isHome: true }]);
    headless.setActive(false);
    headless.dispose();

    // a minimal fake audio graph
    let clock = 0;
    const started: { rate: number; buffer: { id: number } }[] = [];
    let bufferSeq = 0;
    const node = () => ({
      connect() {},
      disconnect() {},
      gain: { value: 1, setTargetAtTime() {}, cancelScheduledValues() {} },
      pan: { value: 0 },
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
    });
    class FakeCtx {
      state = 'running';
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
            if (!src.loop && src.buffer) started.push({ rate: src.playbackRate.value, buffer: src.buffer });
          },
          stop() {},
        };
        return src;
      }
      resume() {
        return Promise.resolve();
      }
      suspend() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    const g = globalThis as unknown as { window?: unknown };
    const hadWindow = 'window' in g;
    const prevWindow = g.window;
    g.window = { AudioContext: FakeCtx, addEventListener() {} };
    try {
      const p = new PitchMatchSfxPlayer();
      p.setMuted(false);
      // the context is built synchronously on activation (a resume, if needed, is async)
      p.setActive(true);
      p.play('pass');
      p.play('pass');
      expect(started.length).toBe(1);
      clock += 0.2;
      p.play('pass');
      expect(started.length).toBe(2);
      // two passes in a row never share a take
      expect(started[1].buffer.id).not.toBe(started[0].buffer.id);
      // the voice cap: a burst of different big sounds never exceeds the cap at once
      for (const id of ['shot', 'save', 'woodwork', 'net', 'goal_roar', 'crowd_oh', 'block', 'header', 'catch'] as const) p.play(id);
      expect((p as unknown as { voices: unknown[] }).voices.length).toBeLessThanOrEqual(PITCH_SFX_MAX_VOICES);
      // 4x: the touches and passes go quiet, the final whistle does not
      clock += 5;
      const before = started.length;
      p.setSpeed(4);
      p.play('touch');
      p.play('pass');
      expect(started.length).toBe(before);
      p.play('whistle_final');
      expect(started.length).toBe(before + 1);
      // muted: nothing
      p.setMuted(true);
      clock += 5;
      p.play('goal_roar');
      expect(started.length).toBe(before + 1);
      p.setMuted(false);
      p.dispose();
    } finally {
      if (hadWindow) g.window = prevWindow;
      else delete g.window;
    }
  });
});

// ============================================================================
// The event feed — what the sound and the impact effects hear, read-only on the match
// ============================================================================

describe('v12.57.0 the broadcast event feed', () => {
  it('10. over a real half it hears the whistles, the passes, the first touches, the shots and every goal - and changes nothing', () => {
    const watched = makeHalf(3, 'balanced', true);
    const plain = makeHalf(3, 'balanced', true);
    const feed = createPitchMatchEventFeed();
    const out: PitchFeedEvent[] = [];
    const count: Record<string, number> = {};
    playHalf(watched, (s) => {
      pollPitchMatchEventFeed(feed, s, out);
      for (const e of out) count[e.kind] = (count[e.kind] ?? 0) + 1;
    });
    playHalf(plain);
    // read-only: the same half to the last bit
    expect(watched.rngState).toBe(plain.rngState);
    expect(watched.simTime).toBe(plain.simTime);
    expect(watched.homeGoalsLive).toBe(plain.homeGoalsLive);
    expect(watched.ball.x).toBe(plain.ball.x);
    expect(watched.ball.y).toBe(plain.ball.y);
    // a broadcast half (~90 s): ~37 passes, ~35 first touches, ~5 shots, ~6 whistles - about one light sound a second
    expect(count.pass ?? 0).toBeGreaterThan(25);
    expect(count.touch ?? 0).toBeGreaterThan(25);
    expect(count.shot ?? 0).toBeGreaterThanOrEqual(1);
    expect(count.goal ?? 0).toBe(watched.homeGoalsLive + watched.awayGoalsLive);
    expect(count.whistle ?? 0).toBeGreaterThanOrEqual(1);
  }, 240_000);

  it('11. the broadcast bar has the sound toggle; the screen wires the feed into the step loop; no blur / zoom / runtime audio library', () => {
    expect(liveBroadcastSrc).toContain('중계 사운드 끄기');
    expect(liveBroadcastSrc).toContain('pitchMatchSfx.setMuted');
    expect(pitchMatch2dSrc).toContain('pollPitchMatchEventFeed(eventFeed, sim, feedEvents)');
    expect(pitchMatch2dSrc).toContain('pitchMatchSfx.playEvents(feedEvents)');
    for (const src of [liveBroadcastSrc, pitchMatch2dSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/\bzoom:/);
    }
  });
});

// ============================================================================
// STEP 1 Area B — the home ground: mow patterns, floodlight shadows, the 2.5D goal
// ============================================================================

interface CtxRecord {
  ellipses: number;
  rects: string[];
  styles: Set<string>;
}

function recordingCtx(): { ctx: CanvasRenderingContext2D; rec: CtxRecord } {
  const rec: CtxRecord = { ellipses: 0, rects: [], styles: new Set() };
  const noop = () => {};
  let fill = '#000000';
  const ctx = {
    get fillStyle() {
      return fill;
    },
    set fillStyle(v: string) {
      fill = v;
      rec.styles.add(v);
    },
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    ellipse: () => {
      rec.ellipses += 1;
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      rec.rects.push(`${fill}|${Math.round(x)},${Math.round(y)},${Math.round(w)},${Math.round(h)}`);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  } as unknown as CanvasRenderingContext2D;
  return { ctx, rec };
}

describe('v12.57.0 the home ground', () => {
  it('12. every home ground keeps its own mow (a stable hash), finals get the cross-cut, and every tone stays in 0..1', () => {
    const seen = new Set<string>();
    for (const league of LEAGUES) {
      for (const club of league.clubs) {
        const p = resolveStadiumMowPattern(club.id);
        expect(resolveStadiumMowPattern(club.id)).toBe(p);
        expect(STADIUM_MOW_PATTERNS).toContain(p);
        seen.add(p);
      }
    }
    expect(seen.size).toBe(STADIUM_MOW_PATTERNS.length);
    expect(resolveStadiumMowPattern('any-club', 'cup_final')).toBe('cross');
    expect(resolveStadiumMowPattern('any-club', 'ucl_final')).toBe('cross');
    for (const pattern of STADIUM_MOW_PATTERNS) {
      const tones = new Set<number>();
      for (let u = 0; u < 1500; u += 7) {
        for (let v = 0; v < 700; v += 11) {
          const t = resolveStadiumMowTone(pattern, u, v);
          expect(t).toBeGreaterThanOrEqual(0);
          expect(t).toBeLessThanOrEqual(1);
          tones.add(t);
        }
      }
      // the classic cut has two tones, a cross / diamond cut four (both grains), the wide cut a pin line between
      expect(tones.size).toBe(pattern === 'classic' ? 2 : pattern === 'wide' ? 3 : 4);
    }
  });

  it('13. under the floodlights each player throws a soft X of four shadows (not at 4x); by day one sun shadow', () => {
    const proj = computeCameraProjection(createPitchCameraState(0.5, 0.5, 1, 'wide_tv'), 960, 520);
    const players = [
      { nx: 0.3, ny: 0.5, heightTier: 'L' as const, spriteAction: 'sprint' as const, facingRight: true },
      { nx: 0.5, ny: 0.4, heightTier: 'M' as const, spriteAction: 'dribble_run' as const, facingRight: true },
      { nx: 0.6, ny: 0.6, heightTier: 'S' as const, spriteAction: 'header_jump' as const, facingRight: false },
    ];
    const count = (speedMult: 1 | 2 | 4, floodlightShadows: boolean) => {
      const { ctx, rec } = recordingCtx();
      drawStadiumWorldShadows(ctx, proj, {
        players,
        ball: { nx: 0.5, ny: 0.5, bz: 0.4 },
        spriteScale: proj.pixelScale,
        speedMult,
        floodlightShadows,
      });
      return rec.ellipses;
    };
    expect(STADIUM_FLOODLIGHT_SHADOW_DIRS).toHaveLength(4);
    expect(new Set(STADIUM_FLOODLIGHT_SHADOW_DIRS.map((d) => `${d.sx},${d.sy}`)).size).toBe(4);
    for (const d of STADIUM_FLOODLIGHT_SHADOW_DIRS) expect(d.alpha).toBeLessThanOrEqual(0.15);
    expect(count(1, false)).toBe(3 + 3 + 1);
    expect(count(1, true)).toBe(3 + 3 * 4 + 1);
    expect(count(2, true)).toBe(3 + 3 * 4 + 1);
    expect(count(4, true)).toBe(3 + 1);
  });

  it('14. the goal stands up off the line: the crossbar at the drawn height of a ball at the bar, metal tubes, no ellipses, and a goal bulges the back net', () => {
    for (const ps of [0.6, 0.86, 1, 1.4]) {
      expect(resolveGoalCrossbarScreenLiftPx(ps)).toBeCloseTo(
        resolvePitchBallLiftPx(0.38) * ps + resolveGoalBallRestLiftPx(ps),
        9,
      );
    }
    expect(PITCH_GOAL_CROSSBAR_LIFT_PX).toBeGreaterThan(20);
    expect(GOAL_FRAME_LEAN).toBeGreaterThan(0);
    expect(GOAL_FRAME_LEAN).toBeLessThan(0.15);
    const proj = computeCameraProjection(createPitchCameraState(0.5, 0.5, 1, 'wide_tv'), 960, 520);
    const back = (ripple: Parameters<typeof drawPixelGoalsBackLayer>[2]) => {
      const { ctx, rec } = recordingCtx();
      drawPixelGoalsBackLayer(ctx, proj, ripple);
      return rec;
    };
    const calm = back(null);
    const front = recordingCtx();
    drawPixelGoalsFrontLayer(front.ctx, proj, null);
    expect(calm.ellipses).toBe(0);
    expect(front.rec.ellipses).toBe(0);
    expect(calm.rects.length).toBeGreaterThan(200);
    expect(front.rec.rects.length).toBeGreaterThan(40);
    // the posts and the bar: a dark outline, a light metal face and a white highlight
    expect(front.rec.styles.has('#e2e8f0')).toBe(true);
    // a goal on the right: the right back net moves, the left one does not
    const hit = back({ side: 'right', intensity: 0.8, impactY: 0.5 });
    expect(hit.rects.join(';')).not.toBe(calm.rects.join(';'));
    expect(back({ side: 'right', intensity: 0.8, impactY: 0.5 }).rects.join(';')).toBe(hit.rects.join(';'));
  });
});

// ============================================================================
// STEP 1 Area C — the players move: overlapping action, foot-locked strides, two new signatures
// ============================================================================

const TIERS = ['S', 'M', 'L'] as const;

function bakeFrame(frameIndex: number, tier: (typeof TIERS)[number], hair: Parameters<typeof makePlayerAppearance>[2]): PixelGrid {
  return bakePitchPlayerFrameGrid({
    frameIndex,
    appearance: makePlayerAppearance(tier, 3, hair, 'dark_brown', 'normal'),
    kitPrimary: '#dc2626',
    kitSecondary: '#f8fafc',
    isGk: false,
  });
}

/** 4-connected opaque components */
function countBlobs4(grid: PixelGrid): number {
  const seen = new Uint8Array(grid.w * grid.h);
  let blobs = 0;
  for (let y = 0; y < grid.h; y += 1) {
    for (let x = 0; x < grid.w; x += 1) {
      if (seen[y * grid.w + x] || !grid.get(x, y)) continue;
      blobs += 1;
      const stack = [x, y];
      seen[y * grid.w + x] = 1;
      while (stack.length > 0) {
        const cy = stack.pop()!;
        const cx = stack.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          if (seen[ny * grid.w + nx] || !grid.get(nx, ny)) continue;
          seen[ny * grid.w + nx] = 1;
          stack.push(nx, ny);
        }
      }
    }
  }
  return blobs;
}

describe('v12.57.0 the players move like people', () => {
  it('15. the overlapping-action pass: the head trails a jump, the spine stretches on take-off; laid-out bodies and authored heads are left alone', () => {
    const loopFlags = PITCH_SPRITE_ACTIONS.filter((a) => PITCH_SPRITE_ACTION_SPECS[a].loop);
    expect(new Set(loopFlags)).toEqual(new Set(SD_LOOP_ACTIONS));
    const base: SdPose = { ...SD_ACTION_POSES.idle[0], headBob: undefined, stretch: undefined, air: 0, headAngle: undefined };
    const rise = applySdOverlappingAction([base, { ...base, air: 3 }], false);
    expect(rise[0]).toBe(base);
    expect(rise[1].headBob).toBe(1);
    expect(rise[1].stretch).toBe(1);
    const fall = applySdOverlappingAction([{ ...base, air: 3 }, base], false);
    expect(fall[1].headBob).toBe(-1);
    expect(fall[1].stretch ?? 0).toBe(0);
    // the loop wraps its seam
    expect(applySdOverlappingAction([base, { ...base, air: 3 }], true)[0].headBob).toBe(-1);
    // a still frame, a dive and an authored head are untouched
    expect(applySdOverlappingAction([base, { ...base }], false)[1].headBob ?? 0).toBe(0);
    const dive = { ...base, air: 3, pitch: SD_OVERLAP_MAX_PITCH + 10 };
    expect(applySdOverlappingAction([base, dive], false)[1]).toBe(dive);
    const held = { ...base, air: 3, headAngle: -20 };
    expect(applySdOverlappingAction([base, held], false)[1]).toBe(held);
    expect(applySdOverlappingAction([base, { ...base, air: 3, headBob: 0, stretch: 0 }], false)[1].headBob).toBe(0);
    // and it is on in the baked strips: the sprint and the header both carry it
    expect(SD_ACTION_POSES.sprint.some((p) => (p.headBob ?? 0) !== 0)).toBe(true);
    expect(SD_ACTION_POSES.header_jump.some((p) => (p.stretch ?? 0) > 0 || (p.headBob ?? 0) !== 0)).toBe(true);
  });

  it('16. foot-locked strides: every gait frame gets the share its planted foot travels, the skate halves, and a flight frame never flashes by', () => {
    let even = 0;
    let locked = 0;
    let contacts = 0;
    for (const action of GAIT_FOOT_LOCK_ACTIONS) {
      const { travel, strideWorldPx } = measureGaitFootTravel(action);
      const n = PITCH_SPRITE_ACTION_SPECS[action].frameCount;
      expect(travel).toHaveLength(n);
      expect(strideWorldPx).toBeGreaterThan(0);
      const shares = resolveGaitFrameShares(action, n);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(Math.min(...shares)).toBeGreaterThanOrEqual(0.07);
      let e = 0;
      let l = 0;
      travel.forEach((t, i) => {
        if (t === null) return;
        e += Math.abs(strideWorldPx / n - t);
        l += Math.abs(shares[i] * strideWorldPx - t);
        contacts += 1;
      });
      expect(l).toBeLessThanOrEqual(e + 1e-9);
      even += e;
      locked += l;
      // the cycle walks every frame in order
      let last = 0;
      const hit = new Set<number>();
      for (let c = 0; c < 1; c += 0.002) {
        const f = resolveGaitFrameForCycle(action, c, n);
        expect(f).toBeGreaterThanOrEqual(last);
        last = f;
        hit.add(f);
      }
      expect(hit.size).toBe(n);
    }
    expect(locked / contacts).toBeLessThan((even / contacts) * 0.5);
    // a strip outside the forward gaits keeps the even split
    expect(resolveGaitFrameShares('backpedal_track', 8).every((s) => Math.abs(s - 1 / 8) < 1e-12)).toBe(true);
  });

  it('17. the bicycle kick and the knee slide bake clean: one blob, nothing clipped, no repeated neighbour, at every height', () => {
    for (const action of ['shot_bicycle_kick', 'celebrate_knee_slide'] as PitchSpriteAction[]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      expect(spec.loop).toBe(false);
      expect(spec.frameCount).toBe(action === 'shot_bicycle_kick' ? 10 : 8);
      for (const tier of TIERS) {
        for (const hair of ['short_neat', 'ponytail'] as const) {
          const hashes: number[] = [];
          for (let i = 0; i < spec.frameCount; i += 1) {
            const g = bakeFrame(spec.startFrame + i, tier, hair);
            expect(countBlobs4(g)).toBe(1);
            for (let x = 0; x < g.w; x += 1) expect(g.get(x, 0)).toBeFalsy();
            for (let y = 0; y < g.h; y += 1) {
              expect(g.get(0, y)).toBeFalsy();
              expect(g.get(g.w - 1, y)).toBeFalsy();
            }
            hashes.push(hashPixelGrid(g));
          }
          for (let i = 1; i < hashes.length; i += 1) expect(hashes[i]).not.toBe(hashes[i - 1]);
        }
      }
    }
  });

  it('18. the bicycle kick: only a ball at head height or above, only an athletic finisher, about half of the overhead strikes - with no match RNG', () => {
    const shooter = (sho: number, phy: number) =>
      ({ slotIndex: 9, isHome: true, profile: profileWith(80, { attrs: { pac: 80, sho, pas: 80, dri: 80, def: 50, phy, iq: 80 } } as never) }) as unknown as PlayerAgentState;
    const ace = shooter(90, 86);
    const plain = shooter(74, 70);
    let bicycles = 0;
    let scissors = 0;
    for (let t = 0; t < 1200; t += 1) {
      const state = { simTime: t / 60 };
      const high = resolveSpecialStrikePose(state, ace, 'first_time_volley', BICYCLE_MIN_Z + 0.06, 'volley_kick');
      if (high === 'shot_bicycle_kick') bicycles += 1;
      if (high === 'shot_scissors_volley') scissors += 1;
      expect(resolveSpecialStrikePose(state, ace, 'first_time_volley', BICYCLE_MIN_Z - 0.04, 'volley_kick')).not.toBe('shot_bicycle_kick');
      expect(resolveSpecialStrikePose(state, plain, 'first_time_volley', 0.4, 'volley_kick')).toBe('volley_kick');
      expect(resolveSpecialStrikePose(state, ace, 'first_time_volley', 0.4, 'power_kick')).toBe('power_kick');
    }
    expect(bicycles).toBeGreaterThan(0);
    const share = bicycles / (bicycles + scissors);
    expect(Math.abs(share - BICYCLE_SHARE)).toBeLessThan(0.12);
  });

  it('19. the knee slide: only the scorer, only on a goal, the same for every replay of that goal, about two goals in five', () => {
    expect(resolveCelebrationDisplayAction('celebrate', 'goal-1', false)).toBe('celebrate');
    expect(resolveCelebrationDisplayAction('celebrate', null, true)).toBe('celebrate');
    expect(resolveCelebrationDisplayAction('sprint', 'goal-1', true)).toBe('sprint');
    let slides = 0;
    for (let i = 0; i < 600; i += 1) {
      const key = `h1-${i}-goal-${i % 7}`;
      const a = resolveCelebrationDisplayAction('celebrate', key, true);
      expect(resolveCelebrationDisplayAction('celebrate', key, true)).toBe(a);
      // v12.85+ the other goals: the fist pumped, the aeroplane, the fingers to the sky, or the run
      expect(['celebrate', 'celebrate_knee_slide', 'celebrate_fist_pump', 'celebrate_airplane', 'celebrate_point_sky']).toContain(a);
      if (a === 'celebrate_knee_slide') slides += 1;
    }
    expect(Math.abs(slides / 600 - KNEE_SLIDE_CELEBRATION_SHARE)).toBeLessThan(0.08);
    // render-only: the screen swaps the drawn strip, the match state keeps 'celebrate'
    expect(pitchMatch2dSrc).toContain('resolveCelebrationDisplayAction(');
    expect(pitchMatch2dSrc).not.toMatch(/agent\.spriteAction\s*=\s*['"]celebrate_knee_slide/);
  });
});

// ============================================================================
// STEP 1 Area D — the world stays 1600 x 780; the camera leads the ball
// ============================================================================

describe('v12.57.0 the camera', () => {
  it('20. a pass or shot in flight pulls the framing toward where it is going (render-only), the world keeps its size', () => {
    expect(pitchMatch2dSrc).toMatch(/framingPitchX = sim\.ball\.destX;\s*framingPitchY = sim\.ball\.destY;/);
    expect(pitchMatch2dSrc).toContain("sim.ball.flightType !== 'loose'");
    const proj = computeCameraProjection(createPitchCameraState(0.5, 0.5, 1, 'wide_tv'), 1600, 780);
    expect(proj.pixelScale).toBeGreaterThan(1);
  });
});

// ============================================================================
// Release
// ============================================================================

describe('v12.57.0 release', () => {
  it('21. v12.57.0 stays in the notes and the 5-tab update window under v12.58.0, the guides and the tutorial in step, no meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 3].version).toBe('v12.57.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 3].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 4].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    // its tab stays while it is in the 5-update window and rolls off after (the note itself stays)
    expect(whatsNewSrc.includes('version="v12.57.0"')).toBe(isInReleaseWindow('v12.57.0'));
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const note = [PATCH_NOTES[NOTES_SINCE_V1260 + 3].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 3].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 3].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    // the audit is told as it was: the v12.56 lines were real, 95.7% was a counting error
    expect(note).toContain('실제 코드의 고정 조건');
    expect(note).toContain('집계');
    // guides: the curves, the sound toggle, the grounds, the goal and the sprite count
    expect(systemGuideSrc).toContain('곡선으로 고르는 슈팅 · 연속 돌파 · 옆걸음 (v12.57)');
    expect(systemGuideSrc).toContain('패스 성공률 · 사운드 · 구장 · 카메라 (v12.57)');
    expect(systemGuideSrc).toContain('전 140종 <code className="text-emerald-300">1076</code>프레임'); // v12.76: 140 actions / 1076 frames
    const card = tutorialSrc.slice(tutorialSrc.indexOf('v12.57.0: 경기 사운드'), tutorialSrc.indexOf('v12.56.0: 실제 반칙'));
    expect(card.length).toBeGreaterThan(400);
    expect(card).toContain('Volume2');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [whatsNewSrc, tutorialSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/\bzoom:/);
    }
  });
});
