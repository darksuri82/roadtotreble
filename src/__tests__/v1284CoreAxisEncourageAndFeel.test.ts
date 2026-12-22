import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import tacticsGuideSrc from '../components/common/TacticsGuideModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { getClubManager } from '../data/aiManagers';
import { FORMATIONS } from '../data/formations';
import { buildAiPlayerTacticsConfig, resolveAiAceMark, AI_DEFENSIVE_FOCAL_PENALTY } from '../engine/aiPlayerTacticsEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { applyLiveFirstHalf } from '../engine/liveResolveMerge';
import { buildFocalTacticTrace } from '../engine/liveTacticTrace';
import {
  ENCOURAGE_CUE_FRESH_MS,
  ENCOURAGE_FX_PALETTE,
  ENCOURAGE_SFX,
  isEncourageCueFresh,
  resolveEncourageChipAlpha,
  resolveEncourageRings,
} from '../engine/pitchEncourageFx';
import {
  CAMERA_SHAKE_RECOIL_HZ,
  createPitchCameraState,
  triggerMicroCameraShake,
} from '../engine/pitchCameraEngine';
import {
  BREAKWATER_STEP_DEPTH,
  CORE_AXIS_STRENGTH_MIN,
  NO_LINE_MARSHAL_LIFT,
  findOpponentAce,
  resolveBreakwaterShadowBlend,
  resolveCoreAxisStrength,
  resolveLineMarshalLift,
  shouldBreakwaterStepIn,
} from '../engine/pitchCoreAxis';
import {
  LIVE_MOMENT_STRIKE_HOLD_SEC,
  resolveLiveMomentStrikeWindow,
  resolveLiveStrikeSlowMoGain,
} from '../engine/pitchLiveResolve';
import { PITCH_SFX_IDS, PITCH_SFX_RECIPES, renderSfxTake } from '../engine/pitchMatchSfxSynth';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState, PitchSimTeamInput } from '../engine/pitchSimTypes';
import {
  DEFENSIVE_FOCAL_STAMINA_MULT,
  evaluateFocalPointSuitability,
  getFocalPointStaminaMult,
} from '../engine/playerRoleTacticsEngine';
import { filterGrowthKeysForPlayer } from '../engine/roleDevelopmentEngine';
import { generateOpeningAcademyYouth } from '../engine/youthAcademyEngine';
import { resolveSwipeBody, SWIPE_BODY_SELECTOR } from '../hooks/useTabSwipeAndKeys';
import type { LiveHalftimeState, LivePitchTrace, MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';
import {
  createDefaultPlayerTacticsConfig,
  DEFENSIVE_FOCAL_POINT_MODES,
  FOCAL_POINT_MODES,
  isDefensiveFocalMode,
  isKeeperFocalMode,
  sanitizePlayerTactics,
  type FocalPointMode,
  type PlayerTacticsConfig,
} from '../types/tactics';

function rngOf(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SLOTS = FORMATIONS['4-3-3'].slots;
function squad(): Player[] {
  const used = new Set<string>();
  return SLOTS.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= 78 && p.ovr < 92);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}
const slotOf = (subs: string[]) => SLOTS.findIndex((s) => subs.includes(s.subPosition));

function buildSim(mode: FocalPointMode | null, slot: number, seed: string): { sim: PitchSimState; mine: Player[] } {
  const mine = squad();
  const league = LEAGUES[0];
  const opp = league.clubs[3];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const tactic: TacticId = 'balanced';
  const pt: PlayerTacticsConfig = {
    ...createDefaultPlayerTacticsConfig(),
    focalPoint: mode ? { playerId: mine[slot].id, mode } : null,
  };
  const home: PitchSimTeamInput = {
    formation: '4-3-3',
    tactic,
    starters: mine,
    chemistry: calculateChemistry('4-3-3', mine, tactic, null),
    managerTraitId: null,
    managerOvr: 84,
    enteredAtMinute: {},
    playerTactics: pt,
  };
  const away: PitchSimTeamInput = {
    formation: '4-3-3',
    tactic: 'balanced',
    starters: oppStarters,
    chemistry: calculateChemistry('4-3-3', oppStarters, 'balanced', null),
    managerTraitId: null,
    managerOvr: 82,
    enteredAtMinute: {},
  };
  const sim = createPitchSimState({
    seed,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home,
    away,
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: 52,
    homeShotsTarget: 6,
    awayShotsTarget: 5,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: 0.62,
    awayXgTarget: 0.45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  });
  return { sim, mine };
}

describe('v12.84.0 youth academy: multi-position youths and keepers', () => {
  it('youths come with several positions, few lone wing-backs / wide men, and keepers appear', () => {
    let outfield = 0;
    let gk = 0;
    let multiMain = 0;
    let loneNarrow = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const batch = generateOpeningAcademyYouth({
        leagueId: 'epl',
        userClubName: 'T',
        excludeIds: new Set(),
        rng: rngOf(seed * 7919),
      });
      for (const p of batch) {
        if (p.position === 'GK') {
          gk += 1;
          continue;
        }
        outfield += 1;
        if (p.mainPositions.length >= 2) multiMain += 1;
        if (
          p.mainPositions.length === 1 &&
          ['RWB', 'LWB', 'RM', 'LM'].includes(p.mainPositions[0]) &&
          p.secondaryPositions.length === 0
        ) {
          loneNarrow += 1;
        }
      }
    }
    expect(gk).toBeGreaterThan(0);
    expect(gk / (gk + outfield)).toBeLessThan(0.25);
    expect(multiMain / outfield).toBeGreaterThan(0.4);
    expect(loneNarrow / outfield).toBeLessThan(0.05);
  });
});

describe('v12.84.0 slow-motion only on the decisive strike', () => {
  it('a routine finish plays at real time, only a big strike slows (a smooth curve)', () => {
    expect(resolveLiveStrikeSlowMoGain(0.05)).toBe(0);
    expect(resolveLiveStrikeSlowMoGain(0.5)).toBe(1);
    const a = resolveLiveStrikeSlowMoGain(0.2);
    const b = resolveLiveStrikeSlowMoGain(0.26);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });

  it('the build-up and a cleared chance get no slow-motion; the strike and a short beat do', () => {
    expect(resolveLiveMomentStrikeWindow(null, 'shot', 10)).toBe(0);
    expect(resolveLiveMomentStrikeWindow({ outcome: null, outcomeAt: null }, 'ground_pass', 10)).toBe(0);
    expect(resolveLiveMomentStrikeWindow({ outcome: null, outcomeAt: null }, 'shot', 10)).toBe(1);
    expect(resolveLiveMomentStrikeWindow({ outcome: 'cleared', outcomeAt: 10 }, null, 10.05)).toBe(0);
    expect(resolveLiveMomentStrikeWindow({ outcome: 'save', outcomeAt: 10 }, null, 10.1)).toBe(1);
    expect(resolveLiveMomentStrikeWindow({ outcome: 'save', outcomeAt: 10 }, null, 10 + LIVE_MOMENT_STRIKE_HOLD_SEC + 0.01)).toBe(0);
  });
});

describe('v12.84.0 one thump per impact (no shimmer)', () => {
  it('a same-size cue never restarts the thump, 4x has none, the push is low-frequency', () => {
    const cam = createPitchCameraState();
    triggerMicroCameraShake(cam, 'power_shot', 1);
    expect(cam.trauma).toBeGreaterThan(0.5);
    cam.shakeAge = 0.2;
    triggerMicroCameraShake(cam, 'gk_save', 1);
    expect(cam.shakeAge).toBe(0.2);
    triggerMicroCameraShake(cam, 'goal', 1);
    expect(cam.shakeAge).toBe(0);
    triggerMicroCameraShake(cam, 'goal', 4);
    expect(cam.trauma).toBe(0);
    expect(CAMERA_SHAKE_RECOIL_HZ).toBeLessThan(6);
  });
});

describe('v12.84.0 tab slide moves the body only', () => {
  it('a host with a [data-swipe-body] moves that body; a host without one moves as a whole', () => {
    const body = { id: 'body' } as unknown as HTMLElement;
    const withBody = {
      querySelector: (sel: string) => (sel === SWIPE_BODY_SELECTOR ? body : null),
    } as unknown as HTMLElement;
    const bare = { querySelector: () => null } as unknown as HTMLElement;
    expect(resolveSwipeBody(withBody)).toBe(body);
    expect(resolveSwipeBody(bare)).toBe(bare);
  });
});

describe('v12.84.0 touchline orders: colour pulse and their own sound', () => {
  it('each order has its own calm colour and its own short sound', () => {
    const kinds = ['lift', 'demand', 'calm', 'player'] as const;
    const sfx = new Set(kinds.map((k) => ENCOURAGE_SFX[k]));
    expect(sfx.size).toBe(4);
    const rings = new Set(kinds.map((k) => ENCOURAGE_FX_PALETTE[k].ring));
    expect(rings.size).toBe(4);
    for (const k of kinds) {
      const id = ENCOURAGE_SFX[k];
      expect(PITCH_SFX_IDS).toContain(id);
      const take = renderSfxTake(PITCH_SFX_RECIPES[id], id, 0, 16000);
      expect(take.length).toBeGreaterThan(0);
      expect(take.length / 16000).toBeLessThan(1.2);
      let peak = 0;
      for (const v of take) peak = Math.max(peak, Math.abs(v));
      expect(peak).toBeGreaterThan(0.01);
      expect(peak).toBeLessThanOrEqual(1);
    }
  });

  it('the pulse grows and fades, a personal word gets a third ring, a stale tap is not played late', () => {
    expect(resolveEncourageRings(0.2, 0, 'lift').length).toBeGreaterThan(0);
    expect(resolveEncourageRings(0, 0, 'lift')).toEqual([]);
    expect(resolveEncourageRings(5, 0, 'lift')).toEqual([]);
    const playerRings = resolveEncourageRings(0.45, 0, 'player');
    expect(playerRings.length).toBe(3);
    expect(resolveEncourageChipAlpha(0.3, 'calm')).toBeGreaterThan(0.5);
    expect(resolveEncourageChipAlpha(5, 'calm')).toBe(0);
    expect(isEncourageCueFresh(1000, 1000 + ENCOURAGE_CUE_FRESH_MS - 1)).toBe(true);
    expect(isEncourageCueFresh(1000, 1000 + ENCOURAGE_CUE_FRESH_MS + 1)).toBe(false);
  });
});

describe('v12.84.0 team core axis: attack 3 + defence 2', () => {
  it('five modes, two of them defensive; only the line commander may be a keeper', () => {
    expect(FOCAL_POINT_MODES).toEqual(['finish', 'playmaking', 'iso_crack', 'line_marshal', 'breakwater']);
    expect([...DEFENSIVE_FOCAL_POINT_MODES]).toEqual(['line_marshal', 'breakwater']);
    expect(isDefensiveFocalMode('line_marshal')).toBe(true);
    expect(isDefensiveFocalMode('finish')).toBe(false);
    expect(isDefensiveFocalMode(null)).toBe(false);
    expect(isKeeperFocalMode('line_marshal')).toBe(true);
    expect(isKeeperFocalMode('breakwater')).toBe(false);
  });

  it('the sanitizer keeps a keeper line commander and drops a keeper on any other axis', () => {
    const xi = squad();
    const gk = xi[0];
    expect(gk.position).toBe('GK');
    const keep = sanitizePlayerTactics(
      { ...createDefaultPlayerTacticsConfig(), focalPoint: { playerId: gk.id, mode: 'line_marshal' } },
      xi,
      [],
    );
    expect(keep.focalPoint).toEqual({ playerId: gk.id, mode: 'line_marshal' });
    for (const mode of ['breakwater', 'finish'] as const) {
      const drop = sanitizePlayerTactics(
        { ...createDefaultPlayerTacticsConfig(), focalPoint: { playerId: gk.id, mode } },
        xi,
        [],
      );
      expect(drop.focalPoint).toBeNull();
    }
    // an old save's attacking axis is left exactly as it was
    const st = xi[slotOf(['ST'])];
    const old = sanitizePlayerTactics(
      { ...createDefaultPlayerTacticsConfig(), focalPoint: { playerId: st.id, mode: 'finish' } },
      xi,
      [],
    );
    expect(old.focalPoint).toEqual({ playerId: st.id, mode: 'finish' });
  });

  it('a centre-back fits the line commander far better than a striker; the axes cost less legs than a scorer', () => {
    const xi = squad();
    const cb = xi[slotOf(['CB'])];
    const st = xi[slotOf(['ST'])];
    const cbFit = evaluateFocalPointSuitability(cb, 'CB', 'line_marshal');
    const stFit = evaluateFocalPointSuitability(st, 'ST', 'line_marshal');
    expect(cbFit.score).toBeGreaterThan(stFit.score);
    const keeperFit = evaluateFocalPointSuitability(xi[0], 'GK', 'line_marshal');
    expect(keeperFit.score).toBeGreaterThan(0);
    expect(getFocalPointStaminaMult('line_marshal')).toBeLessThan(getFocalPointStaminaMult('finish'));
    expect(getFocalPointStaminaMult('breakwater')).toBeLessThan(getFocalPointStaminaMult('finish'));
    // a keeper never grows DEF from the axis, an outfielder never grows keeper stats
    expect(filterGrowthKeysForPlayer(xi[0], ['def', 'iq', 'gk_pos'])).toEqual(['iq', 'gk_pos']);
    expect(filterGrowthKeysForPlayer(cb, ['def', 'iq', 'gk_pos'])).toEqual(['def', 'iq']);
  });

  it('pure reads: strength bounds, the line lift, the shadow ramp and the step-in reach', () => {
    const { sim } = buildSim('line_marshal', slotOf(['CB']), 'v1284-pure');
    const cb = sim.homeAgents[slotOf(['CB'])];
    const s = resolveCoreAxisStrength(cb.profile);
    expect(s).toBeGreaterThanOrEqual(CORE_AXIS_STRENGTH_MIN);
    expect(s).toBeLessThanOrEqual(1);
    const lift = resolveLineMarshalLift(sim.homeAgents);
    expect(lift.discLift).toBeGreaterThan(0);
    expect(lift.trapStepMult).toBeGreaterThan(1);
    expect(lift.readWindowMult).toBeGreaterThan(1);
    expect(lift.holdGain).toBeGreaterThan(0);
    expect(resolveLineMarshalLift(sim.awayAgents)).toEqual(NO_LINE_MARSHAL_LIFT);
    expect(findOpponentAce(sim.awayAgents)?.slotIndex).not.toBe(0);

    expect(resolveBreakwaterShadowBlend(0.3, 1)).toBe(0);
    const mid = resolveBreakwaterShadowBlend(0.6, 1);
    const deep = resolveBreakwaterShadowBlend(0.8, 1);
    expect(mid).toBeGreaterThan(0);
    expect(deep).toBeGreaterThan(mid);
    expect(deep).toBeLessThanOrEqual(0.62);
    expect(resolveBreakwaterShadowBlend(0.8, 0.2)).toBeLessThan(deep);

    // an away carrier (attacks toward x = 0) at the edge of our box, the breakwater beside him
    const carrierX = 1 - BREAKWATER_STEP_DEPTH - 0.04;
    const carrier = { x: carrierX, y: 0.5, isHome: false };
    expect(shouldBreakwaterStepIn({ x: carrierX + 0.05, y: 0.5 }, carrier)).toBe(true);
    expect(shouldBreakwaterStepIn({ x: carrierX + 0.4, y: 0.5 }, carrier)).toBe(false);
    expect(shouldBreakwaterStepIn({ x: 0.7, y: 0.5 }, { x: 0.6, y: 0.5, isHome: false })).toBe(false);
  });

  it('the match plays the same twice with a defensive axis and keeps its ledger', { timeout: 60000 }, () => {
    const run = (seed: string) => {
      const { sim } = buildSim('breakwater', slotOf(['CDM', 'CM']), seed);
      for (let t = 0; t < 60 * 60; t += 1) stepPitchSim(sim, FIXED_DT);
      return sim;
    };
    const a = run('v1284-det');
    const b = run('v1284-det');
    expect(a.homeAgents.map((p) => [p.x, p.y])).toEqual(b.homeAgents.map((p) => [p.x, p.y]));
    expect(a.ball.x).toBe(b.ball.x);
    const ledger = a.stats.coreAxis;
    expect(ledger).toBeDefined();
    const regains = (ledger?.regainsBySlotHome ?? []).reduce((x, y) => x + y, 0) +
      (ledger?.regainsBySlotAway ?? []).reduce((x, y) => x + y, 0);
    expect(regains).toBeGreaterThan(0);
    // a step-in is counted once per onset, never once per frame
    expect(ledger?.breakwaterStepIns[0] ?? 0).toBeLessThan(30);
  });

  it('the report line reads what a defensive axis did; an attacking axis keeps its old line', () => {
    const trace: LivePitchTrace = {
      teamTouches: 200,
      teamShots: 9,
      byPlayerId: {
        cb: { touches: 20, shots: 0, takeOns: 0, passes: 18, regains: 7, deepRegains: 3 },
        st: { touches: 30, shots: 4, takeOns: 2, passes: 12 },
      },
      trapSteps: 11,
      oppOffsides: 3,
      oppTouches: 180,
      oppShots: 6,
      oppAce: { playerId: 'x', name: '에이스', touches: 18, shots: 1 },
    } as LivePitchTrace;
    const def = buildFocalTacticTrace({ trace, focalPoint: { playerId: 'cb', mode: 'line_marshal' }, playerName: 'CB' });
    expect(def?.defense).toEqual({
      regains: 7,
      deepRegains: 3,
      trapSteps: 11,
      oppOffsides: 3,
      oppShots: 6,
      aceName: '에이스',
      aceShots: 1,
      aceTouchSharePct: 10,
    });
    const atk = buildFocalTacticTrace({ trace, focalPoint: { playerId: 'st', mode: 'finish' }, playerName: 'ST' });
    expect(atk?.defense).toBeUndefined();
    expect(atk?.shots).toBe(4);
  });

  it('opponents rarely pick a defensive axis, and never man-mark ours', () => {
    expect(AI_DEFENSIVE_FOCAL_PENALTY).toBeGreaterThan(0);
    let def = 0;
    let atk = 0;
    for (const league of LEAGUES) {
      for (const club of league.clubs) {
        const xi = buildAiClubRoster(club, league.id).slice(0, 11);
        const mgr = getClubManager(club);
        const plan = buildAiPlayerTacticsConfig({
          starters: xi,
          formation: club.formation,
          tactic: (club.defaultTactic ?? 'balanced') as TacticId,
          managerOvr: mgr.ovr,
          managerTraitId: mgr.traitId ?? null,
        });
        const mode = plan.config.focalPoint?.mode;
        if (isDefensiveFocalMode(mode)) def += 1;
        else if (mode) atk += 1;
      }
    }
    expect(atk).toBeGreaterThan(def * 4);

    const xi = squad();
    const cb = xi[slotOf(['CB'])];
    const mark = resolveAiAceMark({
      managerOvr: 90,
      userPlayerTactics: { ...createDefaultPlayerTacticsConfig(), focalPoint: { playerId: cb.id, mode: 'line_marshal' } },
      userStarters: xi,
    });
    expect(mark).toBeNull();
  });
});

describe('v12.84.0 the half-time read speaks of the half the pitch played', () => {
  const goal = (minute: number, teamId: string): MatchEvent => ({
    minute,
    half: 1,
    type: 'goal',
    teamId,
    scorerId: `${teamId}9`,
    scorerName: `${teamId}9`,
    description: 'goal',
  });
  it('a planned deficit that the pitch levelled no longer reads as a deficit, and its xG is the pitch xG', () => {
    const ht = {
      homeTeamId: 'H',
      awayTeamId: 'A',
      isUserHome: false,
      homeGoals: 1,
      awayGoals: 0,
      homeShots: 6,
      awayShots: 5,
      homeShotsOnTarget: 3,
      awayShotsOnTarget: 2,
      homeXg: 0.62,
      awayXg: 0.7,
      homePossession: 50,
      homeTactic: 'wingplay',
      awayTactic: 'possession',
      homeFormation: '4-2-3-1',
      awayFormation: '4-3-3',
      userTacticAtKickoff: 'possession',
      userFormationAtKickoff: '4-3-3',
      firstHalfEvents: [goal(30, 'H')],
      tacticalHint: '전반 내용(xG 0.70 vs 0.62)은 밀리지 않았습니다.',
      recommendedTactic: 'possession',
      tacticalHintContext: { oppManagerName: '상대', oppManagerOvr: 80 },
    } as unknown as LiveHalftimeState;
    const out = applyLiveFirstHalf(ht, {
      half: 1,
      upToMinute: 45,
      events: [goal(12, 'H'), goal(40, 'A')],
      metrics: {
        homeShots: 2,
        awayShots: 2,
        homeShotsOnTarget: 1,
        awayShotsOnTarget: 1,
        homeXg: 0.2,
        awayXg: 0.1,
        homePossession: 49,
      },
    });
    expect(out.homeGoals).toBe(1);
    expect(out.awayGoals).toBe(1);
    expect(out.tacticalHint).not.toContain('밀리지 않았습니다');
    expect(out.tacticalHint).not.toContain('0.70');
    expect(out.tacticalHint).toContain('팽팽');
  });

  it('an old half-time state without its tactics keeps its read as it was', () => {
    const ht = {
      homeTeamId: 'H',
      awayTeamId: 'A',
      homeGoals: 0,
      awayGoals: 0,
      homeShots: 1,
      awayShots: 1,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXg: 0.1,
      awayXg: 0.1,
      homePossession: 50,
      firstHalfEvents: [],
      tacticalHint: 'old',
      recommendedTactic: 'counter',
    } as unknown as LiveHalftimeState;
    const out = applyLiveFirstHalf(ht, {
      half: 1,
      upToMinute: 45,
      events: [],
      metrics: { homeShots: 1, awayShots: 1, homeShotsOnTarget: 0, awayShotsOnTarget: 0, homeXg: 0.1, awayXg: 0.1, homePossession: 50 },
    });
    expect(out.tacticalHint).toBe('old');
    expect(out.recommendedTactic).toBe('counter');
  });
});

describe('v12.84.0 release', () => {
  it('patch notes, the What\'s New window, the guides and the tutorial', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((note) => note.version === 'v12.84.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.83.1');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.84.0"')).toBe(isInReleaseWindow('v12.84.0'));
    expect(whatsNewSrc).not.toContain('version="v12.80.0"'); // rolled off with v12.84.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const w of ['라인 지휘', '방파제', '슬로모션', '투지 요구', '침착 유지', '유스']) expect(note).toContain(w);
    const sheet = whatsNewSrc.slice(whatsNewSrc.indexOf('version="v12.84.0"'), whatsNewSrc.indexOf("activeTab === 'v12831'"));
    expect(sheet).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b/);
    expect(systemGuideSrc).toContain('extraStaminaPct(DEFENSIVE_FOCAL_STAMINA_MULT.line_marshal)');
    expect(Math.round((DEFENSIVE_FOCAL_STAMINA_MULT.line_marshal - 1) * 100)).toBe(6);
    expect(systemGuideSrc).toContain('수비 중심축');
    expect(systemGuideSrc).not.toContain('0.42배');
    expect(tacticsGuideSrc).toContain('팀 중심축 (최대 1명)');
    for (const src of [whatsNewSrc, systemGuideSrc, tutorialSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toContain('transition-all');
    }
  });
});
