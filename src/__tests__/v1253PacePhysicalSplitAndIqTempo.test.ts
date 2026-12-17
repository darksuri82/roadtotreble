import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import attributeGuideSrc from '../components/guide/AttributeRoutesGuideContent.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import legendPlayersRaw from '../data/legendPlayers.json';
import { CURATED_CLASSIC_BY_NAME } from '../data/attributeOverrides';
import { FORMATIONS } from '../data/formations';
import { HISTORICAL_SQUADS } from '../data/historicalSquadsData';
import {
  adoptCanonicalPacePhysical,
  FIELD_ATTR_META,
  getPlayerAttributes,
  resolveAttrPac,
  splitLegacyPacePhysical,
} from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { splitAgingBodyDelta } from '../engine/dynastyAgingEngine';
import { evaluateTakeOnEpv } from '../engine/pitchEpvDecision';
import { createPitchSimState, FIXED_DT } from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  applyAgentSteering,
  bodyGapM,
  CONTESTED_ESCAPE_SPEED_MS,
  isEligibleForSkillMove,
  PASS_ERROR_SPREAD_MAX,
  resolveFiftyFiftyWinChance,
  resolvePassErrorDraw,
  resolveGroundDuelStrength,
  SKILL_MOVE_CATALOG,
  SLIDE_REACH_M,
  stepBallPhysics,
  tryStartContestedBallDuel,
} from '../engine/pitchSkillBallPhysics';
import {
  CLEAR_TO_MATE_MAX_M,
  IQ_DECISION_QUICK_SEC,
  KEEPER_CLEAR_TO_MATE_MAX_M,
  LOOSE_DEF_CLOSE_DOWN_SEC,
  LOOSE_DEF_CONTEST_SLACK_SEC,
  resolveIqDecisionQuick,
  triggerOpenPlayBoxAction,
  updateTeamAgentsTactical,
} from '../engine/pitchTacticalAiEngine';
import { meterDist, meterSpeed } from '../engine/pitchBallRoll';
import type { Player, PlayerAttributes } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

function makeSquad(offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

const HOME = makeSquad(0);
const AWAY = makeSquad(2);

function withAttrs(p: Player, over: Record<string, number>): Player {
  return { ...p, playstyles: [], attrs: { ...getPlayerAttributes(p), ...over } } as Player;
}

function makeSim(seed: string, home: Player[] = HOME): PitchSimState {
  return createPitchSimState({
    seed,
    homeTeamId: 'home-club',
    awayTeamId: 'away-club',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: home,
      chemistry: calculateChemistry('4-3-3', home, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: AWAY,
      chemistry: calculateChemistry('4-3-3', AWAY, 'balanced', null),
      managerTraitId: null,
      managerOvr: 83,
    },
    targetHomePossession: 52,
    homeShotsTarget: 11,
    awayShotsTarget: 10,
    homeXgTarget: 1.5,
    awayXgTarget: 1.2,
    events: [],
    half: 1,
    startMinute: 1,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
}

function agentWith(sim: PitchSimState, idx: number, over: Record<string, number>, home = true): PlayerAgentState {
  const a = (home ? sim.homeAgents : sim.awayAgents)[idx];
  a.profile = { ...a.profile, attrs: { ...a.profile.attrs, ...over }, heightTier: 'M' };
  a.staminaPct = 100;
  return a;
}

/** 4 s flat out from a standing start; returns top speed (m/s) and metres covered. */
function sprint(sim: PitchSimState, ag: PlayerAgentState): { top: number; metres: number } {
  ag.x = 0.2;
  ag.vx = 0;
  ag.vy = 0;
  ag.startupPaceTimer = 0;
  ag.staminaPct = 100;
  let top = 0;
  for (let i = 1; i <= 240; i += 1) {
    applyAgentSteering({
      agent: ag,
      targetX: 0.95,
      targetY: ag.y,
      sprintDemand: 1,
      teammates: sim.homeAgents,
      doctrine: sim.homeDoctrine,
      dt: FIXED_DT,
      skipSeparation: true,
      noArriveSlowdown: true,
    });
    top = Math.max(top, meterSpeed(ag.vx, ag.vy));
  }
  return { top, metres: (ag.x - 0.2) * 105 };
}

// ============================================================================
// 1. Speed (PAC) and physical (PHY) are two stats
// ============================================================================

describe('v12.53.0 PAC / PHY split', () => {
  it('1. the sheet shows PAC (속도) and PHY (피지컬) apart, and vision (PAS) is not IQ', () => {
    const keys = FIELD_ATTR_META.map((m) => m.key);
    expect(keys).toEqual(['sho', 'pas', 'cro', 'dri', 'aer', 'def', 'pac', 'phy', 'iq']);
    const label = (k: string) => FIELD_ATTR_META.find((m) => m.key === k)!.fullLabel;
    expect(label('pac')).toBe('속도');
    expect(label('phy')).toBe('피지컬');
    expect(label('pas')).toContain('시야');
    expect(label('iq')).toContain('판단');
    expect(label('iq')).not.toContain('시야');
    // every current player carries a real speed rating, independent of strength
    const both = ALL_PLAYERS.filter((p) => p.position !== 'GK');
    expect(both.every((p) => typeof getPlayerAttributes(p).pac === 'number')).toBe(true);
    const fastLight = both.filter((p) => getPlayerAttributes(p).pac >= 88 && getPlayerAttributes(p).phy <= 68);
    const strongSlow = both.filter((p) => getPlayerAttributes(p).phy >= 82 && getPlayerAttributes(p).pac <= 68);
    const bothElite = both.filter((p) => getPlayerAttributes(p).phy >= 80 && getPlayerAttributes(p).pac >= 85);
    expect(fastLight.length).toBeGreaterThan(20);
    expect(strongSlow.length).toBeGreaterThan(20);
    expect(bothElite.length).toBeGreaterThan(5);
  });

  it('2. legends and historical squads carry their real pace / strength', () => {
    const legends = legendPlayersRaw as Player[];
    expect(legends.every((p) => typeof p.attrs?.pac === 'number')).toBe(true);
    const leg = (name: string) => legends.find((p) => p.name === name)!.attrs!;
    expect(leg('리오넬 메시').pac!).toBeGreaterThanOrEqual(88);
    expect(leg('리오넬 메시').phy).toBeLessThanOrEqual(72);
    expect(leg('크리스티아누 호날두').pac!).toBeGreaterThanOrEqual(93);
    expect(leg('크리스티아누 호날두').phy).toBeGreaterThanOrEqual(84);
    expect(leg('안드레아 피를로').pac!).toBeLessThanOrEqual(66);
    expect(leg('티에리 앙리').pac!).toBeGreaterThanOrEqual(94);
    const cls = (name: string) => CURATED_CLASSIC_BY_NAME[name];
    expect(cls('버질 판 다이크').phy).toBeGreaterThan(cls('세르히오 부스케츠').phy + 10);
    expect(cls('세르히오 부스케츠').pac!).toBeLessThanOrEqual(56);
    for (const bundle of Object.values(HISTORICAL_SQUADS)) {
      for (const p of [...bundle.starters, ...bundle.bench]) {
        expect(typeof p.attrs?.pac, p.name).toBe('number');
      }
    }
  });

  it('3. a race is won on PAC: equal strength, PAC 70 vs 90 → ~10.7 vs ~12.5 m/s and metres apart', () => {
    const home = HOME.slice();
    home[9] = withAttrs(HOME[9], { pac: 70, phy: 80, dri: 80 });
    home[10] = withAttrs(HOME[10], { pac: 90, phy: 80, dri: 80 });
    const sim = makeSim('v1253-race', home);
    const slow = sim.homeAgents[9];
    const quick = sim.homeAgents[10];
    // v12.54 broadcast tempo: field sprint 10.3 + pacNorm x 4.15 (v12.53 9.4 + 3.75)
    expect(slow.profile.baseMaxSpeed * 1.1 * 105).toBeCloseTo(11.78, 1);
    expect(quick.profile.baseMaxSpeed * 1.1 * 105).toBeCloseTo(13.76, 1);
    const s = sprint(sim, slow);
    const q = sprint(sim, quick);
    expect(q.top - s.top).toBeGreaterThan(1.5);
    expect(q.metres - s.metres).toBeGreaterThan(5);
  });

  it('4. strength alone does not make a man quicker: PHY 60 vs 95 at the same PAC run alike', () => {
    const home = HOME.slice();
    home[9] = withAttrs(HOME[9], { pac: 80, phy: 60, dri: 80 });
    home[10] = withAttrs(HOME[10], { pac: 80, phy: 95, dri: 80 });
    const sim = makeSim('v1253-strength-pace', home);
    expect(sim.homeAgents[9].profile.baseMaxSpeed).toBeCloseTo(sim.homeAgents[10].profile.baseMaxSpeed, 9);
    expect(sim.homeAgents[9].profile.baseMaxAccel).toBeCloseTo(sim.homeAgents[10].profile.baseMaxAccel, 9);
  });

  it('5. strong-but-slow wins the shoulder duel and the header; quick-but-light gets away 1v1', () => {
    const sim = makeSim('v1253-duels');
    const strongSlow = agentWith(sim, 9, { pac: 60, phy: 92, dri: 78, def: 78, aer: 78 });
    const quickLight = agentWith(sim, 10, { pac: 95, phy: 62, dri: 78, def: 78, aer: 78 });
    expect(resolveGroundDuelStrength(strongSlow, 'carrier', 0)).toBeGreaterThan(
      resolveGroundDuelStrength(quickLight, 'carrier', 0) + 12,
    );
    expect(resolveGroundDuelStrength(strongSlow, 'tackler', 0)).toBeGreaterThan(
      resolveGroundDuelStrength(quickLight, 'tackler', 0) + 12,
    );
    expect(resolveFiftyFiftyWinChance(strongSlow, quickLight, true, 0.01, 0.01)).toBeGreaterThan(0.6);
    // 1v1 take-on value: a quick carrier against a slow marker beats him more often, and the reverse
    const base = {
      isHome: true,
      x: 0.62,
      y: 0.5,
      dri: 80,
      markerDef: 78,
      markerPhy: 78,
      covered: false,
      pressure01: 0.4,
      composureNorm: 0.6,
      iqNorm: 0.6,
      teammates: sim.homeAgents,
      defenders: sim.awayAgents,
      atkDoctrine: sim.homeDoctrine,
    };
    const quickVsSlow = evaluateTakeOnEpv({ ...base, pac: 94, markerPac: 64 });
    const slowVsQuick = evaluateTakeOnEpv({ ...base, pac: 64, markerPac: 94 });
    expect(quickVsSlow.pBeat - slowVsQuick.pBeat).toBeGreaterThan(0.12);
  });

  it('6. the full-tilt stepover burst needs real pace, not strength', () => {
    const sim = makeSim('v1253-skill');
    const spec = SKILL_MOVE_CATALOG.stepover_burst;
    const strongSlow = agentWith(sim, 9, { dri: 90, pac: 70, phy: 95 });
    const quick = agentWith(sim, 10, { dri: 90, pac: 86, phy: 60 });
    strongSlow.y = 0.3;
    quick.y = 0.3;
    expect(isEligibleForSkillMove(strongSlow, spec, 0.6, 0.05)).toBe(false);
    expect(isEligibleForSkillMove(quick, spec, 0.6, 0.05)).toBe(true);
  });
});

// ============================================================================
// 2. IQ sets the speed of the decision
// ============================================================================

describe('v12.53.0 IQ decision tempo', () => {
  it('7. IQ 95 decides ~0.14 s sooner than IQ 55, centred on IQ 75 (average tempo unchanged)', () => {
    expect(resolveIqDecisionQuick(75)).toBeCloseTo(0, 9);
    expect(resolveIqDecisionQuick(95) - resolveIqDecisionQuick(55)).toBeCloseTo(IQ_DECISION_QUICK_SEC, 9);
    expect(resolveIqDecisionQuick(99)).toBe(resolveIqDecisionQuick(95));
    expect(resolveIqDecisionQuick(40)).toBe(resolveIqDecisionQuick(55));
    let prev = -Infinity;
    for (let iq = 55; iq <= 95; iq += 5) {
      const v = resolveIqDecisionQuick(iq);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });

  it('8. the decision speed reads IQ only: vision (PAS) changes nothing about it', () => {
    // the helper takes IQ alone, so a great passer with a slow head still decides slowly
    const visionary = { pas: 95, iq: 60 };
    const quickHead = { pas: 70, iq: 92 };
    expect(resolveIqDecisionQuick(quickHead.iq)).toBeGreaterThan(resolveIqDecisionQuick(visionary.iq) + 0.08);
  });
});

// ============================================================================
// 3. Old saves and ageing
// ============================================================================

describe('v12.53.0 saves and ageing', () => {
  it('9. an old one-`phy` sheet is split by profile: a young winger is quicker than strong, a veteran CB the other way', () => {
    const winger = splitLegacyPacePhysical(
      { id: 'x1', position: 'FW', mainPositions: ['RW'], playstyles: ['line_breaker'], age: 20, nationalityCode: 'FR' },
      84,
    );
    expect(winger.pac).toBeGreaterThan(winger.phy + 10);
    const cb = splitLegacyPacePhysical(
      { id: 'x2', position: 'DF', mainPositions: ['CB'], playstyles: ['stopper_cb'], age: 33, nationalityCode: 'DE' },
      84,
    );
    expect(cb.phy).toBeGreaterThan(cb.pac + 10);
    const gk = splitLegacyPacePhysical(
      { id: 'x3', position: 'GK', mainPositions: ['GK'], playstyles: ['shot_stopper'], age: 28, nationalityCode: 'IT' },
      84,
    );
    expect(gk.pac).toBe(62);
  });

  it('10. a saved player without PAC adopts the real PAC/PHY, keeping his growth since', () => {
    const canonical: PlayerAttributes = { sho: 80, pas: 80, cro: 70, dri: 82, aer: 60, def: 50, pac: 92, phy: 66 };
    const grown: PlayerAttributes = { sho: 83, pas: 83, cro: 73, dri: 85, aer: 63, def: 53, phy: 80 };
    const merged = adoptCanonicalPacePhysical(grown, canonical);
    expect(merged.pac).toBe(95);
    expect(merged.phy).toBe(69);
    expect(merged.sho).toBe(83);
    // already split → untouched
    expect(adoptCanonicalPacePhysical(merged, canonical)).toBe(merged);
    // a legacy stored sheet still resolves with a speed rating
    const legacy = { ...ALL_PLAYERS[0], attrs: { sho: 80, pas: 80, cro: 70, dri: 82, aer: 60, def: 50, phy: 80 } } as Player;
    expect(typeof getPlayerAttributes(legacy).pac).toBe('number');
    expect(resolveAttrPac({ phy: 77 })).toBe(77);
  });

  it('11. ageing takes speed first; strength holds longer (a 34-year-old keeps more PHY than PAC)', () => {
    const young = splitAgingBodyDelta(20, 2);
    expect(young.phyDelta).toBe(3);
    expect(young.pacDelta).toBe(2);
    const at30 = splitAgingBodyDelta(30, -3);
    expect(at30.pacDelta).toBe(-3);
    expect(at30.phyDelta).toBe(-1);
    const at34 = splitAgingBodyDelta(34, -4);
    expect(at34.pacDelta).toBe(-4);
    expect(at34.phyDelta).toBe(-2);
    const at36 = splitAgingBodyDelta(36, -5);
    expect(at36.phyDelta).toBe(-4);
  });
});

// ============================================================================
// A 50:50 the ball has been struck through, and the release
// ============================================================================

/** Receiver (home 9) and his marker (away 4) meet a dropping ball near the far touch line. */
function contestedScene(seed: string): { sim: PitchSimState; rcv: PlayerAgentState; riv: PlayerAgentState } {
  const sim = makeSim(seed);
  for (const ag of [...sim.homeAgents, ...sim.awayAgents]) {
    ag.x = ag.isHome ? 0.2 : 0.8;
    ag.y = 0.3;
    ag.vx = 0;
    ag.vy = 0;
  }
  const rcv = sim.homeAgents[9];
  const riv = sim.awayAgents[4];
  sim.ball.ownerIdx = null;
  sim.ball.ownerTeamIsHome = null;
  sim.ball.x = 0.6;
  sim.ball.y = 0.9;
  sim.ball.z = 0.1;
  sim.ball.vx = 0;
  sim.ball.vy = 0;
  sim.ball.vz = 0;
  rcv.x = 0.6 - 1 / 105;
  rcv.y = 0.9;
  riv.x = 0.6 + 1 / 105;
  riv.y = 0.9;
  return { sim, rcv, riv };
}

describe('v12.53.0 a 50:50 needs the ball within reach', () => {
  it('12. a ball struck clean through the scrum ends the duel loose; nobody takes it from 11 m', () => {
    expect(CONTESTED_ESCAPE_SPEED_MS).toBe(12);
    const { sim, rcv, riv } = contestedScene('v1253-duel-escape');
    expect(tryStartContestedBallDuel(sim, rcv, true, true, -0.2)).toBe(true);
    // struck clean through between them at 30 m/s, infield (the clearance of a third man)
    sim.ball.vx = 0;
    sim.ball.vy = -30 / 68;
    let ended = false;
    for (let i = 0; i < 40; i += 1) {
      stepBallPhysics(sim, FIXED_DT);
      if (sim.ball.ownerIdx !== null) {
        const ag = (sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[sim.ball.ownerIdx];
        expect(bodyGapM(ag, sim.ball.x, sim.ball.y)).toBeLessThanOrEqual(SLIDE_REACH_M + 0.3);
      }
      if (!sim.activeDuel) {
        ended = true;
        break;
      }
    }
    expect(ended).toBe(true);
    expect(sim.ball.ownerIdx).toBeNull();
    expect(Math.min(bodyGapM(rcv, sim.ball.x, sim.ball.y), bodyGapM(riv, sim.ball.x, sim.ball.y))).toBeGreaterThan(SLIDE_REACH_M);
  });

  it('13. a ball that stays between them is still decided: the winner takes it at his feet', () => {
    const { sim, rcv } = contestedScene('v1253-duel-keep');
    expect(tryStartContestedBallDuel(sim, rcv, true, true, -0.2)).toBe(true);
    for (let i = 0; i < 60 && sim.activeDuel; i += 1) stepBallPhysics(sim, FIXED_DT);
    expect(sim.activeDuel).toBeNull();
    expect(sim.ball.ownerIdx).not.toBeNull();
    const ag = (sim.ball.ownerTeamIsHome ? sim.homeAgents : sim.awayAgents)[sim.ball.ownerIdx!];
    expect(bodyGapM(ag, sim.ball.x, sim.ball.y)).toBeLessThanOrEqual(SLIDE_REACH_M);
  });
});


// ============================================================================
// 4. Passes miss by a little, rarely by a lot; a clearance goes to a man
// ============================================================================

function clearPitchFor(sim: PitchSimState): void {
  for (const ag of sim.homeAgents) {
    ag.x = 0.08;
    ag.y = 0.1 + ag.slotIndex * 0.07;
    ag.vx = 0;
    ag.vy = 0;
  }
  for (const ag of sim.awayAgents) {
    ag.x = 0.9;
    ag.y = 0.1 + ag.slotIndex * 0.07;
    ag.vx = 0;
    ag.vy = 0;
  }
  sim.restart = null;
  sim.director = null;
  sim.kickoffPending = null;
  sim.activeDuel = null;
  sim.activeSkillMove = null;
}

describe('v12.53.0 pass execution', () => {
  it('15. a pass takes its passer\'s error as a spread: most go close, a clearly bad one is rare', () => {
    const n = 20000;
    let sum = 0;
    let over15 = 0;
    let over2 = 0;
    let max = 0;
    for (let i = 0; i < n; i += 1) {
      const r = resolvePassErrorDraw((i + 0.5) / n);
      sum += r;
      if (r > 1.5) over15 += 1;
      if (r > 2) over2 += 1;
      max = Math.max(max, r);
    }
    expect(sum / n).toBeGreaterThan(0.7);
    expect(sum / n).toBeLessThan(0.8);
    expect(over15 / n).toBeLessThan(0.06);
    expect(over2 / n).toBeLessThan(0.01);
    expect(max).toBeLessThanOrEqual(PASS_ERROR_SPREAD_MAX);
    // half of all passes go within ~0.7 of the old fixed miss
    expect(resolvePassErrorDraw(0.5)).toBeLessThan(0.75);
  });

  it('16. a clearance from the box is dropped on a team-mate it can reach, never 29 m toward a man 55 m away', () => {
    expect(CLEAR_TO_MATE_MAX_M).toBe(45);
    expect(KEEPER_CLEAR_TO_MATE_MAX_M).toBe(60);
    const noShot = (() => undefined) as unknown as Parameters<typeof triggerOpenPlayBoxAction>[3];
    // a centre-back in his box, the striker 38 m up: the ball goes to the striker
    const sim = makeSim('v1253-box-clear');
    clearPitchFor(sim);
    const cb = sim.homeAgents[2];
    cb.x = 0.1;
    cb.y = 0.42;
    const st = sim.homeAgents[9];
    st.x = 0.46;
    st.y = 0.55;
    sim.ball.ownerTeamIsHome = true;
    sim.ball.ownerIdx = 2;
    sim.ball.x = cb.x;
    sim.ball.y = cb.y;
    triggerOpenPlayBoxAction(sim, cb, true, noShot);
    expect(sim.ball.passTargetIdx).toBe(9);
    expect(meterDist(sim.ball.destX - st.x, sim.ball.destY - st.y)).toBeLessThan(6);
    // nobody within 45 m: it is cleared into the channel, meant for nobody
    const sim2 = makeSim('v1253-box-clear-far');
    clearPitchFor(sim2);
    const cb2 = sim2.homeAgents[2];
    cb2.x = 0.1;
    cb2.y = 0.42;
    sim2.homeAgents[9].x = 0.7;
    sim2.homeAgents[9].y = 0.5;
    sim2.ball.ownerTeamIsHome = true;
    sim2.ball.ownerIdx = 2;
    sim2.ball.x = cb2.x;
    sim2.ball.y = cb2.y;
    triggerOpenPlayBoxAction(sim2, cb2, true, noShot);
    expect(sim2.ball.passTargetIdx).toBeNull();
    expect(Math.abs(sim2.ball.destY - 0.5)).toBeGreaterThan(0.25);
  });
});

// ============================================================================
// 5. Defending a highlight: go for a loose ball he can win, close down, or keep his place
// ============================================================================

function looseBallHighlight(seed: string, defGapM: number, atkGapM: number): { sim: PitchSimState; def: PlayerAgentState } {
  const sim = makeSim(seed);
  clearPitchFor(sim);
  // away attacks (toward x = 0), home defends; an open-play highlight is on
  sim.director = {
    isHomeAttack: false,
    stage: 'approach',
    pattern: 'through_ball_1v1',
    outcome: 'goal',
    scorerIdx: 9,
    assisterIdx: 8,
    defenderIdx: 4,
    approachPhase: 'pass_to_actor',
  } as unknown as PitchSimState['director'];
  sim.possessionIsHome = false;
  for (const ag of sim.homeAgents) ag.x = 0.6;
  for (const ag of sim.awayAgents) ag.x = 0.95;
  sim.ball.ownerIdx = null;
  sim.ball.ownerTeamIsHome = null;
  sim.ball.flightType = 'loose';
  sim.ball.flightProgress = 1;
  sim.ball.x = 0.35;
  sim.ball.y = 0.5;
  sim.ball.z = 0;
  sim.ball.vx = 0;
  sim.ball.vy = 0;
  const def = sim.homeAgents[6];
  def.x = 0.35 - defGapM / 105;
  def.y = 0.5;
  const atk = sim.awayAgents[7];
  atk.x = 0.35 + atkGapM / 105;
  atk.y = 0.5;
  return { sim, def };
}

describe('v12.53.0 defending a loose ball in a highlight', () => {
  it('17. first or level to it: he goes for it flat out', () => {
    expect(LOOSE_DEF_CONTEST_SLACK_SEC).toBe(0.3);
    const { sim, def } = looseBallHighlight('v1253-loose-engage', 2, 7);
    updateTeamAgentsTactical({ state: sim, isHome: true, effDt: FIXED_DT, territorialShiftX: 0 });
    expect(def.offBallIntent).toBe('gegenpress_swarm');
    expect(sim.stats.looseCloseDownTicks ?? 0).toBe(0);
    expect(meterDist(def.targetX - sim.ball.x, def.targetY - sim.ball.y)).toBeLessThan(1.5);
  });

  it('18. their man has it first but he is not far behind: he closes him down goal-side; far behind: he keeps his place', () => {
    expect(LOOSE_DEF_CLOSE_DOWN_SEC).toBe(1.5);
    const near = looseBallHighlight('v1253-loose-close', 6, 1);
    updateTeamAgentsTactical({ state: near.sim, isHome: true, effDt: FIXED_DT, territorialShiftX: 0 });
    expect(near.sim.stats.looseCloseDownTicks ?? 0).toBe(1);
    // goal-side: between the ball and his own goal (home defends x = 0)
    expect(near.def.targetX).toBeLessThan(near.sim.ball.x);
    const far = looseBallHighlight('v1253-loose-hold', 22, 1);
    updateTeamAgentsTactical({ state: far.sim, isHome: true, effDt: FIXED_DT, territorialShiftX: 0 });
    expect(far.sim.stats.looseCloseDownTicks ?? 0).toBe(0);
    expect(far.def.offBallIntent).not.toBe('gegenpress_swarm');
    expect(meterDist(far.def.targetX - far.sim.ball.x, far.def.targetY - far.sim.ball.y)).toBeGreaterThan(8);
  });
});

describe('v12.53.0 release', () => {
  it('19. v12.53.0 stays in the notes under v12.58.0 (its tab rolled off the 5-tab update window), the guides in step and without meta words', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].version).toBe('v12.53.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 7].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 8].version).toBe('v12.52.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 8].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    // v12.58.0: the v12.53.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.53.0"');
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    // the v12.48.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.48.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.48.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 7].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 7].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 7].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // guides: speed and strength apart, IQ decides faster, vision stays on PAS
    expect(systemGuideSrc).toContain('속도(PAC)가 높을수록');
    expect(attributeGuideSrc).toContain('PAC · 속도');
    expect(attributeGuideSrc).toContain('(시야)는 PAS가 맡습니다');
    expect(tutorialSrc).toContain('필드 9대');
  });
});
