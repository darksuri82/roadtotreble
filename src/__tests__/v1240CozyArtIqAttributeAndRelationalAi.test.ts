import { describe, expect, it } from 'vitest';
import { resolveManagerRigSourceFromAvatar } from '../components/common/PixelManagerAvatar';
import heroSvgSrc from '../components/setup/RoadToTrebleHeroSvg.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { CURATED_IQ_OVERRIDES } from '../data/attributeOverrides';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION } from '../data/patchNotes';
import uclTeams from '../data/uclTeams.json';
import {
  computePositionWeightedAttributeOvr,
  FIELD_ATTR_META,
  getPlayerAttributes,
  GK_ATTR_META,
  isFootballProdigy,
  readFieldAttr,
  resolveIqAgeTendency,
} from '../engine/attributeEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { CLUBHOUSE_CHARACTER_PRESENCE_SCALE } from '../engine/clubhouseCharacterSprites';
import { bakeManagerFrameGrid, MANAGER_RIG_EXPRESSIONS } from '../engine/clubhouseManagerRig';
import { ATLAS_PIXEL_SCALE, ATLAS_TILE_PX } from '../engine/clubhousePixelAtlas';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { resolveAgingIqDelta } from '../engine/dynastyAgingEngine';
import { hashPixelGrid } from '../engine/pitchPixelSprites';
import {
  BOUNCE_WALL_RADII,
  BOUNCE_WALL_STRENGTH,
  computeAttackingRelationalPlan,
  computeDefensiveRelationalPlan,
  createEmptyRelationalRoleRecord,
  detectCrossoverRun,
  ISO_CLEAR_MIN_DIST,
  ISO_CLEAR_RADIUS,
  OPEN_LANE_SAFETY_MIN,
  RELATIONAL_MAX_LATENCY_TICKS,
  relationalLaneSafety,
  resolveRelationalBlend,
  resolveRelationalCollabWeight,
  resolveRelationalIqNorm,
  solveMinCostMatching,
  STRETCH_MIN_SEPARATION,
} from '../engine/pitchRelationalSpatialAi';
import { createPitchSimState, stepPitchSim } from '../engine/pitchSimEngine';
import { RELATIONAL_ROLE_IDS } from '../engine/pitchSimTypes';
import type { PitchSimState, PlayerAgentState, SimVec2 } from '../engine/pitchSimTypes';
import { updateTeamAgentsTactical } from '../engine/pitchTacticalAiEngine';
import { resolveAgentComposure, resolveAgentFootballIq } from '../engine/pitchTacticalParams';
import { ROLE_KEY_GROWTH_STATS } from '../engine/roleDevelopmentEngine';
import { RPG_DEFAULT_CAMERA_MODE, RPG_DESKTOP_FOLLOW_VIEW_H, RPG_DESKTOP_FOLLOW_VIEW_W } from '../engine/rpgCameraEngine';
import { isYouthIqProdigyRoll, YOUTH_IQ_PRODIGY_HIGH_POT_RATE, YOUTH_IQ_PRODIGY_RATE } from '../engine/youthAcademyEngine';
import type { ManagerAvatarConfig } from '../types/game';
import type { Player, RoleGrowableStatKey } from '../types/player';
import { RELEASE_LATEST } from './releaseWindow';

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

const HOME_SQUAD = makeSquad(0);
const AWAY_SQUAD = makeSquad(2);

function makeSim(seed: string): PitchSimState {
  const sim = createPitchSimState({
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
    events: [],
    half: 1,
    startMinute: 20,
    endMinute: 45,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
  });
  sim.restart = null;
  sim.director = null;
  sim.activeSkillMove = null;
  sim.activeDuel = null;
  return sim;
}

function place(a: PlayerAgentState, x: number, y: number, vx = 0, vy = 0) {
  a.x = x;
  a.y = y;
  a.prevX = x;
  a.prevY = y;
  a.vx = vx;
  a.vy = vy;
  a.targetX = x;
  a.targetY = y;
}

const dist = (a: SimVec2, b: SimVec2) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Home CM (slot 6) on the ball at (0.45, 0.50), two away players on him, and every lane to a
 * team-mate covered by an away player standing in it (cover shadows).
 */
function setupPressedCarrier(sim: PitchSimState) {
  const h = sim.homeAgents;
  const a = sim.awayAgents;
  const homeSpots: [number, number][] = [
    [0.06, 0.5], // 0 GK
    [0.6, 0.3], // 1
    [0.22, 0.42], // 2
    [0.22, 0.58], // 3
    [0.72, 0.84], // 4
    [0.32, 0.4], // 5
    [0.45, 0.5], // 6 carrier
    [0.62, 0.5], // 7
    [0.72, 0.16], // 8
    [0.78, 0.52], // 9
    [0.6, 0.7], // 10
  ];
  homeSpots.forEach(([x, y], i) => place(h[i], x, y));
  const awaySpots: [number, number][] = [
    [0.97, 0.5], // GK
    [0.475, 0.49], // presser
    [0.43, 0.525], // presser
    [0.54, 0.503], // shadow: east lanes
    [0.525, 0.403], // shadow: north-east lanes
    [0.525, 0.597], // shadow: south-east lanes
    [0.335, 0.46], // shadow: CB 2
    [0.335, 0.54], // shadow: CB 3
    [0.25, 0.5], // shadow: keeper
    [0.385, 0.45], // shadow: slot 5
    [0.92, 0.92], // far away
  ];
  awaySpots.forEach(([x, y], i) => place(a[i], x, y));
  sim.possessionIsHome = true;
  sim.ball.ownerTeamIsHome = true;
  sim.ball.ownerIdx = 6;
  sim.ball.x = 0.452;
  sim.ball.y = 0.5;
  sim.ball.vx = 0;
  sim.ball.vy = 0;
  sim.ball.z = 0;
  return { carrierIdx: 6 };
}

const hasRole = (assignments: readonly ({ role: string } | null)[], role: string) =>
  assignments.flatMap((s, i) => (s && s.role === role ? [i] : []));

// ============================================================================
// Part A - warm faces, zoomed clubhouse, 2x atlas, hero banner
// ============================================================================

describe('v12.40 Part A: cozy art harmony', () => {
  it('A1. default / celebrate / shocked / dejected stay 4 distinct faces for male and female coaches', () => {
    const avatars: ManagerAvatarConfig[] = [
      { gender: 'male', skinTone: 'peach', hairStyle: 'slick', hairColor: 'brown', outfit: 'navy_coat' },
      { gender: 'female', skinTone: 'light', hairStyle: 'long_wave', hairColor: 'silver', outfit: 'female_blazer' },
    ];
    for (const av of avatars) {
      const src = resolveManagerRigSourceFromAvatar(av, '#1d4ed8', '#facc15');
      const hashes = new Set(MANAGER_RIG_EXPRESSIONS.map((e) => hashPixelGrid(bakeManagerFrameGrid(src, 'front', 0, e))));
      expect(hashes.size, av.gender).toBe(4);
    }
  });

  it('A2. clubhouse opens zoomed in (PC 360x192 follow view), 32px baked tiles, 1.15-1.22x characters', () => {
    expect(RPG_DEFAULT_CAMERA_MODE).toBe('follow_zoom');
    expect([360, 384]).toContain(RPG_DESKTOP_FOLLOW_VIEW_W);
    expect([192, 208]).toContain(RPG_DESKTOP_FOLLOW_VIEW_H);
    expect(ATLAS_PIXEL_SCALE).toBe(2);
    expect(ATLAS_TILE_PX).toBe(32);
    expect(CLUBHOUSE_CHARACTER_PRESENCE_SCALE).toBeGreaterThanOrEqual(1.15);
    expect(CLUBHOUSE_CHARACTER_PRESENCE_SCALE).toBeLessThanOrEqual(1.22);
  });

  it('A3. hero banner stays crisp pixel art; match views keep zero backdrop-blur / zoom', () => {
    expect(heroSvgSrc).toContain('crispEdges');
    expect(heroSvgSrc).not.toMatch(/zoom\s*:/);
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toMatch(/zoom\s*:/);
    }
    // v12.54.0 is current; v12.40.0 stays in the full patch notes
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
  });
});

// ============================================================================
// Part B - IQ (판단·침착), the 8th attribute
// ============================================================================

describe('v12.40 Part B: IQ attribute', () => {
  const ucl = (uclTeams as unknown as { roster: Player[] }[]).flatMap((t) => t.roster);
  const everyone = [...ALL_PLAYERS, ...ucl];

  it('B1. field cards show 9 stats (3x3, v12.53 PAC beside PHY) incl. IQ, keepers 6 (3x2) incl. IQ', () => {
    expect(FIELD_ATTR_META).toHaveLength(9);
    expect(FIELD_ATTR_META.map((m) => m.key)).toEqual(['sho', 'pas', 'cro', 'dri', 'aer', 'def', 'pac', 'phy', 'iq']);
    expect(GK_ATTR_META).toHaveLength(6);
    expect(GK_ATTR_META.map((m) => m.key)).toContain('iq');
  });

  it('B2. every active / legend / classic / UCL player has an integer IQ 40..99 and the 8-stat OVR stays within +-2', () => {
    let worst = 0;
    for (const p of everyone) {
      const a = getPlayerAttributes(p);
      expect(Number.isInteger(a.iq), p.id).toBe(true);
      expect(a.iq, p.id).toBeGreaterThanOrEqual(40);
      expect(a.iq, p.id).toBeLessThanOrEqual(99);
      const d = Math.abs(computePositionWeightedAttributeOvr(p, a) - p.ovr);
      worst = Math.max(worst, d);
      expect(d, `${p.id} ${p.name}`).toBeLessThanOrEqual(2);
    }
    expect(worst).toBeLessThanOrEqual(2);
  });

  it('B3. curated prodigies read the game like veterans; football brains sit at 90-98', () => {
    const byId = new Map(everyone.map((p) => [p.id, p]));
    const prodigies = ['act-004', 'act-008', 'act-022', 'act-061', 'act-020', 'act-021', 'act-1128', 'act-105', 'act-044', 'act-260', 'act-154', 'act-027', 'act-0023'];
    for (const id of prodigies) {
      const p = byId.get(id);
      expect(p, id).toBeDefined();
      expect(getPlayerAttributes(p!).iq, `${id} ${p!.name}`).toBeGreaterThanOrEqual(84);
    }
    const ordinaryTeens = everyone.filter(
      (p) => !p.isLegend && (p.age ?? 30) <= 18 && p.ovr < 75 && CURATED_IQ_OVERRIDES[p.id] === undefined,
    );
    expect(ordinaryTeens.length).toBeGreaterThan(5);
    const teenAvg = ordinaryTeens.reduce((s, p) => s + getPlayerAttributes(p).iq, 0) / ordinaryTeens.length;
    const yamal = getPlayerAttributes(byId.get('act-004')!).iq;
    expect(yamal - teenAvg).toBeGreaterThanOrEqual(15);
    for (const id of ['cls-10s-cdm-01', 'cls-10s-cm-01', 'cls-10s-cm-02', 'leg-mf-08', 'leg-df-02', 'cls-00s-cb-01', 'leg-mf-05', 'leg-mf-06', 'act-003', 'act-002']) {
      const p = byId.get(id)!;
      const iq = getPlayerAttributes(p).iq;
      expect(iq, `${id} ${p.name}`).toBeGreaterThanOrEqual(90);
      expect(iq).toBeLessThanOrEqual(98);
    }
  });

  it('B4. age is a trend only: teens start lower, 30+ read the game better, prodigies are the exception', () => {
    expect(resolveIqAgeTendency(18)).toBeLessThanOrEqual(-3);
    expect(resolveIqAgeTendency(20)).toBeLessThanOrEqual(-3);
    expect(resolveIqAgeTendency(31)).toBeGreaterThanOrEqual(2);
    expect(resolveIqAgeTendency(35)).toBeLessThanOrEqual(5);
    const yamal = everyone.find((p) => p.id === 'act-004')!;
    expect(isFootballProdigy(yamal, getPlayerAttributes(yamal))).toBe(true);
    // a low-passing stopper centre-back is not punished for his passing
    const stoppers = everyone.filter(
      (p) =>
        !p.isLegend &&
        p.mainPositions[0] === 'CB' &&
        p.ovr >= 80 &&
        (p.age ?? 0) >= 23 &&
        getPlayerAttributes(p).pas <= 72 &&
        CURATED_IQ_OVERRIDES[p.id] === undefined,
    );
    expect(stoppers.length).toBeGreaterThan(5);
    for (const p of stoppers) {
      const a = getPlayerAttributes(p);
      expect(a.iq, p.name).toBeGreaterThanOrEqual(78);
      expect(a.iq, p.name).toBeLessThanOrEqual(90);
      expect(a.iq - a.pas, p.name).toBeGreaterThanOrEqual(5);
    }
  });

  it('B5. old saves without attrs.iq still resolve a valid integer IQ (no NaN / undefined)', () => {
    const base = ALL_PLAYERS.find((p) => p.position === 'MF' && !p.isLegend)!;
    const stored = getPlayerAttributes(base);
    const { iq: _dropped, ...legacyAttrs } = stored;
    void _dropped;
    const legacy: Player = { ...base, id: 'legacy-save-mf', attrs: { ...legacyAttrs } };
    const resolved = getPlayerAttributes(legacy);
    expect(Number.isFinite(resolved.iq)).toBe(true);
    expect(Number.isInteger(resolved.iq)).toBe(true);
    expect(Math.abs(computePositionWeightedAttributeOvr(legacy, resolved) - legacy.ovr)).toBeLessThanOrEqual(2);
    // a reader that never saw IQ falls back to a neutral read
    expect(Number.isFinite(readFieldAttr(legacyAttrs, 'iq'))).toBe(true);
    const bare: Player = { ...base, id: 'legacy-save-bare', attrs: undefined };
    expect(Number.isInteger(getPlayerAttributes(bare).iq)).toBe(true);
  });

  it('B6. ageing keeps IQ, role growth / youth carry IQ, and the 2D sockets read attrs.iq first', () => {
    for (const age of [31, 32, 33, 34, 35, 36, 37]) {
      expect(resolveAgingIqDelta(age, -4), `age ${age}`).toBeGreaterThanOrEqual(0);
    }
    expect(resolveAgingIqDelta(20, 3)).toBeGreaterThanOrEqual(2);
    const growable: RoleGrowableStatKey = 'iq';
    const withIq = Object.values(ROLE_KEY_GROWTH_STATS).filter((keys) => keys.includes(growable));
    expect(withIq.length).toBeGreaterThanOrEqual(3);
    expect(YOUTH_IQ_PRODIGY_RATE).toBeLessThan(YOUTH_IQ_PRODIGY_HIGH_POT_RATE);
    let rolls = 0;
    for (let k = 0; k < 2000; k += 1) if (isYouthIqProdigyRoll(`youth-${k}`, 70)) rolls += 1;
    expect(rolls / 2000).toBeGreaterThan(0.02);
    expect(rolls / 2000).toBeLessThan(0.1);

    const sim = makeSim('v1240-socket');
    const prof = { ...sim.homeAgents[6].profile };
    delete prof.footballIq;
    delete prof.composure;
    prof.attrs = { ...prof.attrs, iq: 93 };
    expect(resolveAgentFootballIq(prof)).toBe(93);
    prof.attrs = { ...prof.attrs, iq: 58 };
    expect(resolveAgentFootballIq(prof)).toBe(58);
    const calm = resolveAgentComposure({ ...prof, attrs: { ...prof.attrs, iq: 92 } }, { bigMatch: true });
    const nervy = resolveAgentComposure({ ...prof, attrs: { ...prof.attrs, iq: 58 } }, { bigMatch: true });
    expect(calm).toBeGreaterThan(nervy);
  });
});

// ============================================================================
// Part C - relational spatial intelligence (5 control cases)
// ============================================================================

describe('v12.40 Part C: relational team-aware spatial AI', () => {
  it('C1. pressed carrier with <= 1 exit: one man checks in outside the cover shadows, another pins away (no overlap)', () => {
    const sim = makeSim('v1240-relief');
    const { carrierIdx } = setupPressedCarrier(sim);
    const plan = computeAttackingRelationalPlan({
      agents: sim.homeAgents,
      opponents: sim.awayAgents,
      carrierIdx,
      isHome: true,
      oppBacklineX: 0.7,
      defLineDiscipline: sim.awayDoctrine.lineDiscipline,
    });
    expect(plan.carrierPressed).toBe(true);
    expect(plan.openPassOptionCount).toBeLessThanOrEqual(1);
    const relief = hasRole(plan.assignments, 'relief_check_to_ball');
    const pin = hasRole(plan.assignments, 'stretch_pin_away');
    expect(relief).toHaveLength(1);
    expect(pin).toHaveLength(1);
    expect(relief[0]).not.toBe(pin[0]);
    const carrier = sim.homeAgents[carrierIdx];
    const rs = plan.assignments[relief[0]]!;
    const reliefDist = dist(rs, carrier);
    expect(reliefDist).toBeGreaterThanOrEqual(0.105);
    expect(reliefDist).toBeLessThanOrEqual(0.175);
    // he moves out of the cover shadow: the lane to his new spot is open, his old one was not
    const laneNew = relationalLaneSafety(carrier, rs, sim.awayAgents, sim.awayDoctrine.lineDiscipline);
    const laneOld = relationalLaneSafety(carrier, sim.homeAgents[relief[0]], sim.awayAgents, sim.awayDoctrine.lineDiscipline);
    expect(laneNew).toBeGreaterThanOrEqual(OPEN_LANE_SAFETY_MIN - 0.06);
    expect(laneNew - laneOld).toBeGreaterThan(0.3);
    // the pinning man goes the other way: away from the relief spot, never into the new lane
    const ps = plan.assignments[pin[0]]!;
    const pinMate = sim.homeAgents[pin[0]];
    expect(dist(ps, rs)).toBeGreaterThanOrEqual(STRETCH_MIN_SEPARATION - 1e-9);
    expect(dist(ps, rs)).toBeGreaterThan(dist(pinMate, rs));
    expect(ps.refIdx).toBeGreaterThan(0); // he drags his marker along
    // complementary slots: never two relief men, never everyone coming short
    const comers = plan.assignments.filter((s) => s && (s.role === 'relief_check_to_ball' || s.role === 'support_outlet'));
    expect(comers.length).toBeLessThanOrEqual(2);
    expect(hasRole(plan.assignments, 'depth_stretch').length + hasRole(plan.assignments, 'width_stretch').length).toBeGreaterThan(0);
  });

  it('C2. a dribbler isolated 1v1 out wide: nearby team-mates clear his space instead of crowding him', () => {
    const sim = makeSim('v1240-iso');
    const h = sim.homeAgents;
    const a = sim.awayAgents;
    const homeSpots: [number, number][] = [
      [0.06, 0.5], [0.4, 0.15], [0.32, 0.4], [0.32, 0.6], [0.64, 0.88], [0.45, 0.5],
      [0.55, 0.35], [0.78, 0.74], [0.75, 0.2], [0.84, 0.52], [0.7, 0.82],
    ];
    homeSpots.forEach(([x, y], i) => place(h[i], x, y));
    const awaySpots: [number, number][] = [
      [0.97, 0.5], [0.745, 0.8], [0.9, 0.62], [0.9, 0.42], [0.88, 0.22], [0.6, 0.55],
      [0.62, 0.3], [0.5, 0.68], [0.45, 0.3], [0.4, 0.5], [0.55, 0.15],
    ];
    awaySpots.forEach(([x, y], i) => place(a[i], x, y));
    h[10].profile.attrs = { ...h[10].profile.attrs, dri: 90 };
    const plan = computeAttackingRelationalPlan({
      agents: h,
      opponents: a,
      carrierIdx: 10,
      isHome: true,
      oppBacklineX: 0.88,
      defLineDiscipline: sim.awayDoctrine.lineDiscipline,
    });
    expect(plan.defendersNearCarrier).toBe(1);
    expect(plan.isoActive).toBe(true);
    expect(hasRole(plan.assignments, 'relief_check_to_ball')).toHaveLength(0);
    const carrier = h[10];
    for (const j of [4, 7]) {
      expect(dist(h[j], carrier)).toBeLessThanOrEqual(ISO_CLEAR_RADIUS);
      const s = plan.assignments[j];
      expect(s?.role, `slot ${j}`).toBe('clear_for_iso');
      expect(dist(s!, carrier)).toBeGreaterThanOrEqual(ISO_CLEAR_MIN_DIST - 1e-9);
      expect(dist(s!, carrier)).toBeGreaterThan(dist(h[j], carrier));
    }
    // the far striker is not part of it
    expect(plan.assignments[9]?.role).not.toBe('clear_for_iso');
  });

  it('C3. a team-mate steps out to press: the neighbour squeezes into the gap and the line slides across', () => {
    const sim = makeSim('v1240-cover');
    const h = sim.homeAgents;
    const a = sim.awayAgents;
    const anchors: SimVec2[] = [
      { x: 0.04, y: 0.5 }, { x: 0.22, y: 0.15 }, { x: 0.2, y: 0.38 }, { x: 0.2, y: 0.62 }, { x: 0.22, y: 0.85 },
      { x: 0.32, y: 0.5 }, { x: 0.38, y: 0.32 }, { x: 0.38, y: 0.68 }, { x: 0.5, y: 0.2 }, { x: 0.55, y: 0.5 }, { x: 0.5, y: 0.8 },
    ];
    anchors.forEach((p, i) => place(h[i], p.x, p.y));
    const presser = h.findIndex((ag) => ag.profile.subPosition === 'RB');
    expect(presser).toBe(4);
    place(h[presser], 0.33, 0.9);
    a.forEach((ag, i) => place(ag, i === 0 ? 0.97 : 0.6 + (i % 4) * 0.08, 0.15 + (i % 5) * 0.17));
    place(a[8], 0.37, 0.92); // their winger on the ball
    const plan = computeDefensiveRelationalPlan({
      agents: h,
      opponents: a,
      isHome: true,
      anchors,
      ball: { x: 0.372, y: 0.92 },
      oppCarrierIdx: 8,
      presserIdxs: [presser],
      lineDiscipline: sim.homeDoctrine.lineDiscipline,
    });
    expect(plan.vacatedGaps).toHaveLength(1);
    const gap = plan.vacatedGaps[0];
    const covers = hasRole(plan.assignments, 'cover_vacated_gap');
    expect(covers.length).toBeGreaterThanOrEqual(2);
    const first = covers.reduce((b, i) => (dist(anchors[i], gap) < dist(anchors[b], gap) ? i : b), covers[0]);
    const fs = plan.assignments[first]!;
    expect(dist(fs, gap)).toBeLessThan(dist(anchors[first], gap) - 0.08);
    // the next man slides towards the coverer's empty slot (cover + balance, no hole)
    const second = covers.find((i) => i !== first)!;
    const ss = plan.assignments[second]!;
    expect(dist(ss, anchors[first])).toBeLessThan(dist(anchors[second], anchors[first]));
    // the presser himself is never given a relational job
    expect(plan.assignments[presser]).toBeNull();
  });

  it('C4. free man in Zone 14 gets screened; crossing runners are handed over 1:1 (never two on one)', () => {
    // a) danger pocket
    const sim = makeSim('v1240-danger');
    const h = sim.homeAgents;
    const a = sim.awayAgents;
    const homeSpots: [number, number][] = [
      [0.04, 0.5], [0.17, 0.2], [0.15, 0.4], [0.15, 0.62], [0.17, 0.82], [0.33, 0.15],
      [0.42, 0.4], [0.4, 0.75], [0.6, 0.2], [0.62, 0.5], [0.6, 0.8],
    ];
    homeSpots.forEach(([x, y], i) => place(h[i], x, y));
    a.forEach((ag, i) => place(ag, i === 0 ? 0.97 : 0.62 + (i % 3) * 0.1, 0.2 + (i % 4) * 0.2));
    place(a[8], 0.45, 0.18); // carrier
    place(a[10], 0.25, 0.52); // free man in Zone 14
    const anchors = h.map((ag) => ({ x: ag.x, y: ag.y }));
    const plan = computeDefensiveRelationalPlan({
      agents: h,
      opponents: a,
      isHome: true,
      anchors,
      ball: { x: 0.452, y: 0.18 },
      oppCarrierIdx: 8,
      presserIdxs: [],
      lineDiscipline: sim.homeDoctrine.lineDiscipline,
    });
    expect(plan.freeMenIdxs).toContain(10);
    const screens = hasRole(plan.assignments, 'protect_danger_pocket');
    expect(screens).toHaveLength(1);
    const scr = plan.assignments[screens[0]]!;
    expect(scr.refIdx).toBe(10);
    // the screen point sits in the lane between the ball and the free man
    const lane = relationalLaneSafety({ x: 0.452, y: 0.18 }, a[10], [h[0], { ...h[1], x: scr.x, y: scr.y }], sim.homeDoctrine.lineDiscipline);
    expect(lane).toBeLessThan(0.3);

    // b) crossover hand-over: winger cuts in, full-back overlaps; both our men were drawn to the winger
    const sim2 = makeSim('v1240-handoff');
    const h2 = sim2.homeAgents;
    const a2 = sim2.awayAgents;
    const anchors2: SimVec2[] = [
      { x: 0.04, y: 0.5 }, { x: 0.2, y: 0.15 }, { x: 0.18, y: 0.38 }, { x: 0.18, y: 0.66 }, { x: 0.2, y: 0.85 },
      { x: 0.32, y: 0.5 }, { x: 0.4, y: 0.32 }, { x: 0.4, y: 0.68 }, { x: 0.55, y: 0.2 }, { x: 0.6, y: 0.5 }, { x: 0.55, y: 0.8 },
    ];
    anchors2.forEach((p, i) => place(h2[i], p.x, p.y));
    place(h2[4], 0.21, 0.875);
    place(h2[3], 0.198, 0.86);
    a2.forEach((ag, i) => place(ag, i === 0 ? 0.97 : 0.62 + (i % 3) * 0.1, 0.2 + (i % 4) * 0.2));
    place(a2[9], 0.42, 0.62); // carrier
    place(a2[10], 0.2, 0.88, -0.02, -0.05); // winger cutting in
    place(a2[4], 0.21, 0.8, -0.03, 0.05); // full-back going round the outside
    expect(detectCrossoverRun([a2[10], a2[4]])).toBe(true);
    // without the hand-over both men are nearest to the winger
    const nearestOpp = (p: SimVec2) => [a2[10], a2[4]].reduce((b, o) => (dist(o, p) < dist(b, p) ? o : b));
    expect(nearestOpp(h2[4])).toBe(a2[10]);
    expect(nearestOpp(h2[3])).toBe(a2[10]);
    const plan2 = computeDefensiveRelationalPlan({
      agents: h2,
      opponents: a2,
      isHome: true,
      anchors: anchors2,
      ball: { x: 0.422, y: 0.62 },
      oppCarrierIdx: 9,
      presserIdxs: [],
      lineDiscipline: sim2.homeDoctrine.lineDiscipline,
    });
    const marks = hasRole(plan2.assignments, 'handoff_mark');
    expect(marks.length).toBeGreaterThanOrEqual(2);
    const refs = marks.map((i) => plan2.assignments[i]!.refIdx);
    expect(new Set(refs).size).toBe(refs.length);
    expect(plan2.assignments[4]?.refIdx).toBe(10);
    expect(plan2.assignments[3]?.refIdx).toBe(4);
    // the matching itself is the exact minimum-cost one
    const pairs = solveMinCostMatching(
      [
        [0.04, 0.07],
        [0.24, 0.16],
      ],
      0.5,
    );
    expect(pairs).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it('C5. IQ drives the quality: 92 reads it fast and goes all the way, 55 is late and only part of the way', () => {
    expect(resolveRelationalIqNorm(40)).toBe(0);
    expect(resolveRelationalIqNorm(99)).toBe(1);
    const w92 = resolveRelationalCollabWeight(92);
    const w55 = resolveRelationalCollabWeight(55);
    expect(w92).toBeGreaterThanOrEqual(0.85);
    expect(w92).toBeLessThanOrEqual(1);
    expect(w55).toBeGreaterThanOrEqual(0.42);
    expect(w55).toBeLessThanOrEqual(0.65);
    for (let iq = 41; iq <= 99; iq += 1) {
      expect(resolveRelationalCollabWeight(iq)).toBeGreaterThanOrEqual(resolveRelationalCollabWeight(iq - 1));
    }
    // same spot, same role: the higher-IQ man reacts sooner and blends further onto it
    const slot = { role: 'cover_vacated_gap' as const, x: 0.2, y: 0.7, refIdx: -1, strength: 0.7, sinceTick: 100 };
    const t = 100 + 6;
    expect(resolveRelationalBlend({ ...slot, weight: w92 }, t)).toBeGreaterThan(resolveRelationalBlend({ ...slot, weight: w55 }, t) * 2);
    const late = 100 + RELATIONAL_MAX_LATENCY_TICKS;
    expect(resolveRelationalBlend({ ...slot, weight: w92 }, late)).toBeGreaterThan(resolveRelationalBlend({ ...slot, weight: w55 }, late));

    // live tactical tick: identical pressed-carrier picture, only the relief man's IQ differs
    const run = (iq: number) => {
      const sim = makeSim('v1240-iq-relief');
      setupPressedCarrier(sim);
      const probe = computeAttackingRelationalPlan({
        agents: sim.homeAgents,
        opponents: sim.awayAgents,
        carrierIdx: 6,
        isHome: true,
        oppBacklineX: 0.7,
        defLineDiscipline: sim.awayDoctrine.lineDiscipline,
      });
      const reliefIdx = hasRole(probe.assignments, 'relief_check_to_ball')[0];
      const mate = sim.homeAgents[reliefIdx];
      mate.profile.footballIq = iq;
      mate.profile.attrs = { ...mate.profile.attrs, iq };
      sim.simTime = 300.5 / 60;
      updateTeamAgentsTactical({ state: sim, isHome: true, effDt: 1 / 60, territorialShiftX: 0 });
      const plan = sim.relationalPlanHome!;
      const spot = plan.assignments[reliefIdx]!;
      expect(spot.role).toBe('relief_check_to_ball');
      sim.simTime = 308.5 / 60; // same plan window, 8 ticks later
      updateTeamAgentsTactical({ state: sim, isHome: true, effDt: 1 / 60, territorialShiftX: 0 });
      return { gap: Math.hypot(mate.targetX - spot.x, mate.targetY - spot.y), role: mate.relationalRole, weight: spot.weight };
    };
    const smart = run(92);
    const raw = run(55);
    expect(smart.weight).toBeGreaterThan(raw.weight);
    expect(smart.role).toBe('relief_check_to_ball');
    expect(smart.gap).toBeLessThan(raw.gap);
  });

  it('C6. a real half uses attacking and defending roles, deterministically', () => {
    expect(Object.keys(createEmptyRelationalRoleRecord()).sort()).toEqual([...RELATIONAL_ROLE_IDS].sort());
    const half = () => {
      const sim = makeSim('v1240-half');
      let ticks = 0;
      while (!sim.completed && ticks < 60 * 400) {
        stepPitchSim(sim, 1 / 60);
        ticks += 1;
      }
      return { rel: sim.stats.relationalRoleTicksById, passes: sim.stats.passesAttempted, x: sim.ball.x };
    };
    const a = half();
    const b = half();
    expect(a).toEqual(b);
    expect(a.rel.relief_check_to_ball).toBeGreaterThan(0);
    expect(a.rel.stretch_pin_away).toBeGreaterThan(0);
    expect(a.rel.cover_vacated_gap).toBeGreaterThan(0);
    expect(a.rel.depth_stretch + a.rel.width_stretch + a.rel.weak_side_balance).toBeGreaterThan(0);
  });

  it('C7. the regista / free 10 who just played the ball in offers the return at an open angle (A -> B -> A wall)', () => {
    const sim = makeSim('v1240-bounce');
    const { carrierIdx } = setupPressedCarrier(sim);
    const wallIdx = 5;
    const carrier = sim.homeAgents[carrierIdx];
    const wall = sim.homeAgents[wallIdx];
    const base = {
      agents: sim.homeAgents,
      opponents: sim.awayAgents,
      carrierIdx,
      isHome: true,
      oppBacklineX: 0.7,
      defLineDiscipline: sim.awayDoctrine.lineDiscipline,
    };
    const plan = computeAttackingRelationalPlan({ ...base, bounceIdx: wallIdx });
    const slot = plan.assignments[wallIdx];
    expect(slot?.role).toBe('relief_check_to_ball');
    expect(slot?.strength).toBe(BOUNCE_WALL_STRENGTH);
    const d = dist(slot!, carrier);
    expect(d).toBeGreaterThanOrEqual(BOUNCE_WALL_RADII[0] - 0.005);
    expect(d).toBeLessThanOrEqual(BOUNCE_WALL_RADII[BOUNCE_WALL_RADII.length - 1] + 0.005);
    const laneNew = relationalLaneSafety(carrier, slot!, sim.awayAgents, sim.awayDoctrine.lineDiscipline);
    const laneOld = relationalLaneSafety(carrier, wall, sim.awayAgents, sim.awayDoctrine.lineDiscipline);
    expect(laneNew).toBeGreaterThanOrEqual(laneOld);
    // the generic relief still goes to someone else, so the carrier keeps a second exit
    const reliefs = hasRole(plan.assignments, 'relief_check_to_ball');
    expect(reliefs).toContain(wallIdx);
    expect(reliefs.length).toBeLessThanOrEqual(2);
    // an excluded wall (scripted pattern) is never moved
    const scripted = computeAttackingRelationalPlan({ ...base, bounceIdx: wallIdx, excluded: new Set([wallIdx]) });
    expect(scripted.assignments[wallIdx]).toBeNull();
  });
});
