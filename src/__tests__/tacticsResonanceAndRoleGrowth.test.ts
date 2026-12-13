import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { evaluatePostMatchAwakening } from '../engine/awakeningEngine';
import { getPlayerPotentialCap } from '../engine/dynastyAgingEngine';
import {
  evaluateHighPressureRoleContext,
  evaluatePlayerRoleMatchups,
  evaluateTacticFormationRoleFit,
  getFamiliarityExecutionScale,
  getRoleFamiliarityPct,
} from '../engine/playerRoleTacticsEngine';
import {
  classifyRoleGrowthBracket,
  computeMasteryQualityDelta,
  computePostMatchRoleGrowth,
  evaluateRoleMasteryProgress,
  resetRoleDevForNewSeason,
  ROLE_DEV_CAREER_STAT_CAP,
  ROLE_DEV_MAX_ELIGIBLE_OVR,
  ROLE_DEV_NON_YOUTH_SEASON_OVR_CAP,
  ROLE_DEV_SEASON_SINGLE_STAT_CAP,
  ROLE_DEV_SEASON_STAT_CAP,
} from '../engine/roleDevelopmentEngine';
import { evaluateUnifiedTacticalMatchup } from '../engine/unifiedTacticsEngine';
import { evaluateHomegrownYouthMatchExp } from '../engine/youthAcademyEngine';
import type { FormationId } from '../types/game';
import type {
  Player,
  PlayerAttributes,
  PlaystyleId,
  Position,
  SubPosition,
} from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  getRoleFamiliarityKey,
  ROLE_FAMILIARITY_INITIAL,
  ROLE_FAMILIARITY_MAX,
  type PlayerRoleId,
  type PlayerTacticsConfig,
  type RoleFamiliarityMap,
} from '../types/tactics';

function makePlayer(overrides: {
  id: string;
  name: string;
  position: Position;
  subPosition: SubPosition;
  ovr?: number;
  age?: number;
  playstyles?: PlaystyleId[];
  attrs?: Partial<PlayerAttributes>;
  isLegend?: boolean;
  isRetiringThisSeason?: boolean;
  isHomegrownYouth?: boolean;
  omitAttrs?: boolean;
}): Player {
  const ovr = overrides.ovr ?? 82;
  const baseAttrs: PlayerAttributes = {
    sho: overrides.attrs?.sho ?? 76,
    pas: overrides.attrs?.pas ?? 78,
    cro: overrides.attrs?.cro ?? 75,
    dri: overrides.attrs?.dri ?? 78,
    aer: overrides.attrs?.aer ?? 75,
    def: overrides.attrs?.def ?? 76,
    phy: overrides.attrs?.phy ?? 78,
    ...(overrides.position === 'GK'
      ? {
          gk: overrides.attrs?.gk ?? {
            div: 82,
            han: 81,
            ref: 83,
            kic: 78,
            pos: 82,
          },
        }
      : {}),
  };

  return {
    id: overrides.id,
    name: overrides.name,
    club: 'Test FC',
    leagueId: 'epl',
    nationality: 'Spain',
    nationalityCode: 'ES',
    position: overrides.position,
    mainPositions: [overrides.subPosition],
    secondaryPositions: [],
    ovr,
    att: ovr,
    mid: ovr,
    def: ovr,
    stamina: 85,
    scoutNote: 'Test player',
    age: overrides.age ?? 24,
    playstyles: overrides.playstyles ?? [],
    isLegend: overrides.isLegend ?? false,
    ...(overrides.omitAttrs ? {} : { attrs: baseAttrs }),
    ...(overrides.isRetiringThisSeason ? { isRetiringThisSeason: true } : {}),
    ...(overrides.isHomegrownYouth ? { isHomegrownYouth: true } : {}),
  };
}

function buildFormationSquad(
  formation: FormationId,
  overridesByIndex: Record<
    number,
    Partial<Parameters<typeof makePlayer>[0]>
  > = {},
): Player[] {
  const slots = FORMATIONS[formation].slots;
  return slots.map((slot, idx) => {
    const ov = overridesByIndex[idx] ?? {};
    return makePlayer({
      id: ov.id ?? `p-${formation}-${idx}`,
      name: ov.name ?? `Player ${idx + 1}`,
      position: ov.position ?? slot.position,
      subPosition: ov.subPosition ?? slot.subPosition,
      ovr: ov.ovr ?? 82,
      age: ov.age ?? 24,
      playstyles: ov.playstyles ?? [],
      attrs: ov.attrs,
      isLegend: ov.isLegend,
      isRetiringThisSeason: ov.isRetiringThisSeason,
      isHomegrownYouth: ov.isHomegrownYouth,
      omitAttrs: ov.omitAttrs,
    });
  });
}

function makeConfig(
  roles: Array<{ playerId: string; roleId: PlayerRoleId }>,
  focalPoint: PlayerTacticsConfig['focalPoint'] = null,
): PlayerTacticsConfig {
  return {
    ...createDefaultPlayerTacticsConfig(),
    individualRoles: roles,
    focalPoint,
  };
}

describe('1. Triple Resonance / Dissonance & Tactical Role Familiarity', () => {
  it('rewards wingplay + overlapping_wb + touchline_winger + target_man and penalizes wingplay width removal', () => {
    const squad = buildFormationSquad('4-3-3', {
      1: { id: 'rb', name: 'Wingback', attrs: { cro: 86, phy: 85, dri: 82 } },
      8: { id: 'rw', name: 'Winger', attrs: { cro: 85, dri: 87, phy: 84 } },
      9: { id: 'st', name: 'Striker', attrs: { aer: 88, phy: 87, sho: 85 } },
    });

    const resonantCfg = makeConfig(
      [
        { playerId: 'rb', roleId: 'overlapping_wb' },
        { playerId: 'rw', roleId: 'touchline_winger' },
        { playerId: 'st', roleId: 'target_man' },
      ],
      { playerId: 'rw', mode: 'iso_crack' },
    );
    const dissonantCfg = makeConfig([
      { playerId: 'rb', roleId: 'inverted_fb' },
      { playerId: 'rw', roleId: 'inside_forward' },
    ]);

    const resFit = evaluateTacticFormationRoleFit({
      starters: squad,
      formation: '4-3-3',
      tactic: 'wingplay',
      playerTactics: resonantCfg,
    });
    const disFit = evaluateTacticFormationRoleFit({
      starters: squad,
      formation: '4-3-3',
      tactic: 'wingplay',
      playerTactics: dissonantCfg,
    });

    expect(resFit.tone).toBe('resonance');
    expect(resFit.xgDelta).toBeGreaterThan(0.05);
    expect(disFit.tone).toBe('dissonance');
    expect(disFit.xgDelta).toBeLessThan(-0.04);
    expect(disFit.oppXgPenaltyDelta).toBeLessThan(0);
    expect(
      disFit.items.some((i) => i.label.includes('측면 폭')),
    ).toBe(true);
  });

  it('evaluates possession, counter, gegenpressing resonance vs dissonance symmetrically', () => {
    const squad433 = buildFormationSquad('4-3-3');
    // 4-3-3 slots: 0:GK, 1:RB, 2:CB, 3:CB, 4:LB, 5:CDM, 6:CM, 7:CM, 8:RW, 9:ST, 10:LW

    // Possession resonance vs dissonance
    const posRes = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'possession',
      playerTactics: makeConfig(
        [
          { playerId: squad433[5].id, roleId: 'regista' },
          { playerId: squad433[1].id, roleId: 'inverted_fb' },
          { playerId: squad433[2].id, roleId: 'ball_playing_cb' },
        ],
        { playerId: squad433[6].id, mode: 'playmaking' },
      ),
    });
    const posDis = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'possession',
      playerTactics: makeConfig([
        { playerId: squad433[2].id, roleId: 'covering_stopper' },
        { playerId: squad433[9].id, roleId: 'target_man' },
        { playerId: squad433[8].id, roleId: 'inside_forward' },
      ]),
    });
    expect(posRes.xgDelta).toBeGreaterThan(0.05);
    expect(posDis.xgDelta).toBeLessThan(-0.03);

    // Counter resonance vs dissonance
    const ctrRes = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'counter',
      playerTactics: makeConfig(
        [
          { playerId: squad433[2].id, roleId: 'covering_stopper' },
          { playerId: squad433[5].id, roleId: 'ball_winner_anchor' },
          { playerId: squad433[9].id, roleId: 'line_breaker_st' },
        ],
        { playerId: squad433[9].id, mode: 'finish' },
      ),
    });
    const ctrDis = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'counter',
      playerTactics: makeConfig([
        { playerId: squad433[6].id, roleId: 'free_roam_10' },
        { playerId: squad433[5].id, roleId: 'regista' },
        { playerId: squad433[1].id, roleId: 'overlapping_wb' },
        { playerId: squad433[4].id, roleId: 'overlapping_wb' },
      ]),
    });
    expect(ctrRes.xgDelta).toBeGreaterThan(0.04);
    expect(ctrRes.oppXgPenaltyDelta).toBeGreaterThan(0);
    expect(ctrDis.oppXgPenaltyDelta).toBeLessThan(-0.05);
    expect(ctrDis.tone).toBe('dissonance');

    // Gegenpressing resonance vs dissonance
    const ggRes = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'gegenpressing',
      playerTactics: makeConfig([
        { playerId: squad433[5].id, roleId: 'ball_winner_anchor' },
        { playerId: squad433[6].id, roleId: 'mezzala' },
        { playerId: squad433[9].id, roleId: 'line_breaker_st' },
        { playerId: squad433[1].id, roleId: 'overlapping_wb' },
      ]),
    });
    const ggDis = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'gegenpressing',
      playerTactics: makeConfig([
        { playerId: squad433[6].id, roleId: 'free_roam_10' },
        { playerId: squad433[9].id, roleId: 'target_man' },
      ]),
    });
    expect(ggRes.xgDelta).toBeGreaterThan(0.04);
    expect(ggDis.xgDelta).toBeLessThan(-0.04);
    expect(ggDis.oppXgPenaltyDelta).toBeLessThan(-0.03);
  });

  it('enforces formation structural rules: 3-5-2 LWB inverted_fb penalty, 4-4-2 2-mid no-anchor penalty, 4-3-3 triangle & 2-ST combo', () => {
    // 3-5-2: find LWB/RWB slot
    const slots352 = FORMATIONS['3-5-2'].slots;
    const squad352 = buildFormationSquad('3-5-2');
    const lwbIdx = slots352.findIndex((s) => s.subPosition === 'LWB');
    const cbIndices = slots352
      .map((s, i) => (s.subPosition === 'CB' ? i : -1))
      .filter((i) => i >= 0);
    const stIndices352 = slots352
      .map((s, i) => (s.subPosition === 'ST' ? i : -1))
      .filter((i) => i >= 0);

    expect(lwbIdx).toBeGreaterThanOrEqual(0);

    const bad352 = evaluateTacticFormationRoleFit({
      starters: squad352,
      formation: '3-5-2',
      tactic: 'balanced',
      playerTactics: makeConfig([
        { playerId: squad352[lwbIdx].id, roleId: 'inverted_fb' },
      ]),
    });
    expect(bad352.tone).toBe('dissonance');
    expect(bad352.xgDelta).toBeLessThan(-0.04);
    expect(bad352.oppXgPenaltyDelta).toBeLessThan(-0.04);

    const good352 = evaluateTacticFormationRoleFit({
      starters: squad352,
      formation: '3-5-2',
      tactic: 'balanced',
      playerTactics: makeConfig([
        { playerId: squad352[cbIndices[0]].id, roleId: 'covering_stopper' },
        { playerId: squad352[cbIndices[1]].id, roleId: 'ball_playing_cb' },
        { playerId: squad352[lwbIdx].id, roleId: 'overlapping_wb' },
        { playerId: squad352[stIndices352[0]].id, roleId: 'target_man' },
        { playerId: squad352[stIndices352[1]].id, roleId: 'line_breaker_st' },
      ]),
    });
    expect(good352.tone).toBe('resonance');
    expect(good352.xgDelta).toBeGreaterThan(0.06);
    expect(good352.items.some((i) => i.label.includes('빅앤스몰'))).toBe(true);

    // 4-4-2 2-mid without anchor -> structural gap penalty
    const slots442 = FORMATIONS['4-4-2'].slots;
    const squad442 = buildFormationSquad('4-4-2');
    const cmIdx442 = slots442.findIndex((s) => s.subPosition === 'CM');
    const bad442 = evaluateTacticFormationRoleFit({
      starters: squad442,
      formation: '4-4-2',
      tactic: 'balanced',
      playerTactics: makeConfig([
        { playerId: squad442[cmIdx442].id, roleId: 'free_roam_10' },
      ]),
    });
    expect(bad442.oppXgPenaltyDelta).toBeLessThan(-0.03);
    expect(bad442.items.some((i) => i.label.includes('2미들'))).toBe(true);

    // 4-3-3 3-mid triangle (anchor + regista + mezzala)
    const squad433 = buildFormationSquad('4-3-3');
    const tri433 = evaluateTacticFormationRoleFit({
      starters: squad433,
      formation: '4-3-3',
      tactic: 'balanced',
      playerTactics: makeConfig([
        { playerId: squad433[5].id, roleId: 'ball_winner_anchor' },
        { playerId: squad433[6].id, roleId: 'regista' },
        { playerId: squad433[7].id, roleId: 'mezzala' },
      ]),
    });
    expect(tri433.items.some((i) => i.label.includes('삼각 분업'))).toBe(true);
    expect(tri433.xgDelta).toBeGreaterThan(0.04);
  });

  it('clamps aggregate role matchup xG / defensive deltas symmetrically within [-0.22, +0.22] and scales by familiarity 75% -> 100% in 3 starts', () => {
    const squad = buildFormationSquad('4-3-3', {
      1: { id: 'rb', name: 'RB', attrs: { cro: 90, phy: 90, dri: 86 } },
      5: { id: 'dm', name: 'DM', attrs: { def: 90, phy: 88, pas: 86 } },
      8: { id: 'rw', name: 'RW', attrs: { cro: 90, dri: 90, phy: 86 } },
      9: { id: 'st', name: 'ST', attrs: { aer: 90, phy: 89, sho: 89 } },
    });
    const opp = buildFormationSquad('4-3-3');
    const cfg = makeConfig(
      [
        { playerId: 'rb', roleId: 'overlapping_wb' },
        { playerId: 'dm', roleId: 'ball_winner_anchor' },
        { playerId: 'rw', roleId: 'touchline_winger' },
        { playerId: 'st', roleId: 'target_man' },
      ],
      { playerId: 'rw', mode: 'iso_crack' },
    );

    const freshRes = evaluatePlayerRoleMatchups(
      {
        starters: squad,
        formation: '4-3-3',
        tactic: 'wingplay',
        managerTraitId: null,
        playerTactics: cfg,
        roleFamiliarity: {},
      },
      {
        starters: opp,
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
      },
    );

    const fullFam: RoleFamiliarityMap = {
      [getRoleFamiliarityKey('rb', 'overlapping_wb')]: 100,
      [getRoleFamiliarityKey('dm', 'ball_winner_anchor')]: 100,
      [getRoleFamiliarityKey('rw', 'touchline_winger')]: 100,
      [getRoleFamiliarityKey('st', 'target_man')]: 100,
    };
    const fullRes = evaluatePlayerRoleMatchups(
      {
        starters: squad,
        formation: '4-3-3',
        tactic: 'wingplay',
        managerTraitId: null,
        playerTactics: cfg,
        roleFamiliarity: fullFam,
      },
      {
        starters: opp,
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
      },
    );

    expect(fullRes.xgBonusDelta).toBeLessThanOrEqual(0.22);
    expect(fullRes.xgBonusDelta).toBeGreaterThanOrEqual(-0.22);
    expect(fullRes.oppXgPenaltyDelta).toBeLessThanOrEqual(0.22);
    expect(fullRes.oppXgPenaltyDelta).toBeGreaterThanOrEqual(-0.22);
    expect(getFamiliarityExecutionScale(ROLE_FAMILIARITY_INITIAL)).toBeLessThan(
      getFamiliarityExecutionScale(ROLE_FAMILIARITY_MAX),
    );
    expect(fullRes.xgBonusDelta).toBeGreaterThanOrEqual(freshRes.xgBonusDelta);

    // Verify 75% -> 100% progression in 3 starts via computePostMatchRoleGrowth
    let famMap: RoleFamiliarityMap = {};
    expect(getRoleFamiliarityPct(famMap, 'rb', 'overlapping_wb')).toBe(75);
    const starterIds = new Set(squad.map((p) => p.id));
    for (let r = 1; r <= 3; r += 1) {
      const res = computePostMatchRoleGrowth({
        starters: squad,
        bench: [],
        formation: '4-3-3',
        tactic: 'wingplay',
        managerTraitId: null,
        playerTactics: cfg,
        roleFamiliarity: famMap,
        starterIds,
        minutesByPlayerId: { rb: 90, dm: 90, rw: 90, st: 90 },
        ratingsByPlayerId: { rb: 7.0, dm: 7.0, rw: 7.0, st: 7.0 },
        goalsByPlayerId: {},
        assistsByPlayerId: {},
        momPlayerId: null,
        cleanSheet: false,
        round: r,
        competition: 'league',
      });
      famMap = res.nextRoleFamiliarity;
      if (r === 1) expect(getRoleFamiliarityPct(famMap, 'rb', 'overlapping_wb')).toBe(84);
      if (r === 2) expect(getRoleFamiliarityPct(famMap, 'rb', 'overlapping_wb')).toBe(93);
      if (r === 3) expect(getRoleFamiliarityPct(famMap, 'rb', 'overlapping_wb')).toBe(100);
    }
  });
});

describe('2. Age-Open Role Growth, High-Pressure Risk/Return & Static DB Immutability', () => {
  it('classifies age/OVR brackets accurately and excludes OVR 88+, age 30+, legends, and retiring players', () => {
    const youth = makePlayer({ id: 'y', name: 'Youth', position: 'MF', subPosition: 'CM', age: 19, ovr: 76 });
    const homegrown = makePlayer({ id: 'hy', name: 'HG Youth', position: 'MF', subPosition: 'CM', age: 18, ovr: 72, isHomegrownYouth: true });
    const primeLow = makePlayer({ id: 'p1', name: 'Prime 83', position: 'MF', subPosition: 'CM', age: 24, ovr: 83 });
    const primeHigh = makePlayer({ id: 'p2', name: 'Prime 86', position: 'MF', subPosition: 'CM', age: 25, ovr: 86 });
    const lateBloomer = makePlayer({ id: 'lb', name: 'Late 28', position: 'DF', subPosition: 'RB', age: 28, ovr: 82 });
    const lateHighOvr = makePlayer({ id: 'lb85', name: 'Late 85', position: 'DF', subPosition: 'RB', age: 28, ovr: 85 });
    const superstar = makePlayer({ id: 's88', name: 'Star 88', position: 'MF', subPosition: 'CM', age: 23, ovr: 88 });
    const vet30 = makePlayer({ id: 'v30', name: 'Vet 30', position: 'MF', subPosition: 'CM', age: 30, ovr: 82 });
    const legend = makePlayer({ id: 'leg', name: 'Legend', position: 'MF', subPosition: 'CM', age: 24, ovr: 84, isLegend: true });
    const retiring = makePlayer({ id: 'ret', name: 'Retiring', position: 'MF', subPosition: 'CM', age: 29, ovr: 81, isRetiringThisSeason: true });

    expect(classifyRoleGrowthBracket(youth)).toMatchObject({ bracket: 'youth', baseRate: 1.0, canGrowStats: true });
    expect(classifyRoleGrowthBracket(homegrown)).toMatchObject({ bracket: 'youth', baseRate: 1.2, canGrowStats: true });
    expect(classifyRoleGrowthBracket(primeLow)).toMatchObject({ bracket: 'prime_entry', baseRate: 0.72, canGrowStats: true });
    expect(classifyRoleGrowthBracket(primeHigh)).toMatchObject({ bracket: 'prime_entry', baseRate: 0.45, canGrowStats: true });
    expect(classifyRoleGrowthBracket(lateBloomer)).toMatchObject({ bracket: 'late_bloomer', baseRate: 0.45, bloomFormRate: 0.68, canGrowStats: true });
    expect(classifyRoleGrowthBracket(lateHighOvr)).toMatchObject({ bracket: 'complete', canGrowStats: false });
    expect(classifyRoleGrowthBracket(superstar)).toMatchObject({ bracket: 'complete', canGrowStats: false, canUnlockPlaystyle: false });
    expect(classifyRoleGrowthBracket(vet30)).toMatchObject({ bracket: 'complete', canGrowStats: false, canUnlockPlaystyle: false });
    expect(classifyRoleGrowthBracket(legend)).toMatchObject({ bracket: 'complete', canGrowStats: false, canUnlockPlaystyle: false });
    expect(classifyRoleGrowthBracket(retiring)).toMatchObject({ bracket: 'complete', canGrowStats: false, canUnlockPlaystyle: false });
  });

  it('grows role-specific sub-stats for Youth, Prime Entry, and Late Bloomer (with bloom form) without mutating originals, while blocking 88+/30+/legend', () => {
    const squad = buildFormationSquad('4-3-3', {
      1: {
        id: 'late-wb',
        name: 'Late WB',
        age: 28,
        ovr: 81,
        attrs: { cro: 74, phy: 76, pas: 75, def: 77, dri: 75, sho: 65, aer: 72 },
      },
      5: {
        id: 'prime-reg',
        name: 'Prime Regista',
        age: 24,
        ovr: 82,
        attrs: { pas: 79, dri: 77, def: 76, phy: 76, cro: 74, sho: 70, aer: 70 },
      },
      6: {
        id: 'youth-mez',
        name: 'Youth Mezzala',
        age: 19,
        ovr: 76,
        attrs: { pas: 74, dri: 73, phy: 74, def: 70, cro: 70, sho: 72, aer: 68 },
      },
      9: {
        id: 'star-st',
        name: 'Superstar 89',
        age: 23,
        ovr: 89,
        attrs: { sho: 90, phy: 88, dri: 86, pas: 80, cro: 75, aer: 84, def: 48 },
      },
      2: {
        id: 'vet-cb',
        name: 'Veteran 31',
        age: 31,
        ovr: 82,
        attrs: { def: 83, pas: 79, phy: 80, aer: 81, dri: 70, cro: 65, sho: 52 },
      },
    });

    // Freeze original snapshots to guarantee ZERO static DB mutation
    const originalPrimePas = squad[5].attrs!.pas;
    const originalPrimeDri = squad[5].attrs!.dri;
    const originalLateCro = squad[1].attrs!.cro;
    const originalStarAttrs = { ...squad[9].attrs! };

    const cfg = makeConfig([
      { playerId: 'late-wb', roleId: 'overlapping_wb' },
      { playerId: 'prime-reg', roleId: 'regista' },
      { playerId: 'youth-mez', roleId: 'mezzala' },
      { playerId: 'star-st', roleId: 'line_breaker_st' },
      { playerId: 'vet-cb', roleId: 'ball_playing_cb' },
    ]);

    let currentStarters: (Player | null)[] = [...squad];
    let fam: RoleFamiliarityMap = {};
    const starterIds = new Set(squad.map((p) => p.id));

    // v12.43.0: role stat progress threshold 4.5 → 5.5 (~22% slower) — 8 → 10 strong starts for the same 2 gains
    for (let r = 1; r <= 10; r += 1) {
      const res = computePostMatchRoleGrowth({
        starters: currentStarters,
        bench: [],
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
        playerTactics: cfg,
        roleFamiliarity: fam,
        starterIds,
        minutesByPlayerId: {
          'late-wb': 90,
          'prime-reg': 90,
          'youth-mez': 90,
          'star-st': 90,
          'vet-cb': 90,
        },
        ratingsByPlayerId: {
          'late-wb': 7.5, // triggers Late Bloomer Full Bloom Form (0.68x)
          'prime-reg': 7.4,
          'youth-mez': 7.4,
          'star-st': 8.2,
          'vet-cb': 7.8,
        },
        goalsByPlayerId: { 'star-st': 2 },
        assistsByPlayerId: { 'late-wb': 1, 'prime-reg': 1 },
        momPlayerId: 'star-st',
        cleanSheet: true,
        round: r,
        competition: 'league',
      });
      currentStarters = res.starters;
      fam = res.nextRoleFamiliarity;
    }

    // Original input objects MUST be completely untouched
    expect(squad[5].attrs!.pas).toBe(originalPrimePas);
    expect(squad[5].attrs!.dri).toBe(originalPrimeDri);
    expect(squad[1].attrs!.cro).toBe(originalLateCro);
    expect(squad[9].attrs).toEqual(originalStarAttrs);

    const afterLateWb = currentStarters[1]!;
    const afterPrimeReg = currentStarters[5]!;
    const afterYouthMez = currentStarters[6]!;
    const afterStarSt = currentStarters[9]!;
    const afterVetCb = currentStarters[2]!;

    // Late bloomer overlapping_wb grew CRO/PAC (v12.53: the overlap runs on pace, PHY is strength)
    expect(
      afterLateWb.attrs!.cro + (afterLateWb.attrs!.pac ?? afterLateWb.attrs!.phy),
    ).toBeGreaterThan(squad[1].attrs!.cro + (squad[1].attrs!.pac ?? squad[1].attrs!.phy));
    // Prime entry regista grew PAS/DRI
    expect(
      afterPrimeReg.attrs!.pas + afterPrimeReg.attrs!.dri,
    ).toBeGreaterThan(originalPrimePas + originalPrimeDri);
    // Youth mezzala grew PAS/DRI/PHY
    expect(afterYouthMez.roleDev!.seasonStatGains).toBeGreaterThanOrEqual(2);

    // Superstar 89 and Veteran 31 received ZERO stat gains and ZERO playstyle unlocks,
    // while familiarity STILL reached 100%!
    expect(afterStarSt.attrs).toEqual(originalStarAttrs);
    expect(afterStarSt.ovr).toBe(89);
    expect(afterVetCb.ovr).toBe(82);
    expect(afterVetCb.roleDev?.seasonStatGains ?? 0).toBe(0);
    expect(getRoleFamiliarityPct(fam, 'star-st', 'line_breaker_st')).toBe(100);
    expect(getRoleFamiliarityPct(fam, 'vet-cb', 'ball_playing_cb')).toBe(100);
  });

  it('triggers high-pressure risk & 50% veteran/anchor shield mitigation, awarding +45% exp on 7.0+ and morale -1 on <6.0', () => {
    const youngSquadNoShield = buildFormationSquad('4-3-3', {
      5: { id: 'kid', name: 'Kid Regista', age: 20, ovr: 76, attrs: { pas: 74, dri: 72, def: 68 } },
    });
    const squadWithVetShield = buildFormationSquad('4-3-3', {
      2: { id: 'vet', name: 'Vet CB', age: 30, ovr: 84 },
      5: { id: 'kid', name: 'Kid Regista', age: 20, ovr: 76, attrs: { pas: 74, dri: 72, def: 68 } },
    });
    const cfg = makeConfig([{ playerId: 'kid', roleId: 'regista' }]);

    const noShieldCtx = evaluateHighPressureRoleContext({
      player: youngSquadNoShield[5],
      suitabilityScore: 65,
      starters: youngSquadNoShield,
      playerTactics: cfg,
      opponentAvgOvr: 87,
      competition: 'ucl',
    });
    const shieldedCtx = evaluateHighPressureRoleContext({
      player: squadWithVetShield[5],
      suitabilityScore: 65,
      starters: squadWithVetShield,
      playerTactics: cfg,
      opponentAvgOvr: 87,
      competition: 'ucl',
    });

    expect(noShieldCtx.isHighPressureTest).toBe(true);
    expect(noShieldCtx.hasShieldMitigation).toBe(false);
    expect(shieldedCtx.hasShieldMitigation).toBe(true);
    expect(shieldedCtx.volatilityPenalty).toBeCloseTo(noShieldCtx.volatilityPenalty * 0.5, 4);

    // Breakthrough (rating 7.2 vs strong opponent -> +45% exp)
    const normalMatch = computePostMatchRoleGrowth({
      starters: youngSquadNoShield,
      bench: [],
      formation: '4-3-3',
      tactic: 'possession',
      managerTraitId: null,
      playerTactics: cfg,
      starterIds: new Set(youngSquadNoShield.map((p) => p.id)),
      minutesByPlayerId: { kid: 90 },
      ratingsByPlayerId: { kid: 7.2 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      momPlayerId: null,
      cleanSheet: false,
      round: 1,
      competition: 'league',
      opponentAvgOvr: 78,
    });
    const bigMatchBreakthrough = computePostMatchRoleGrowth({
      starters: youngSquadNoShield,
      bench: [],
      formation: '4-3-3',
      tactic: 'possession',
      managerTraitId: null,
      playerTactics: cfg,
      starterIds: new Set(youngSquadNoShield.map((p) => p.id)),
      minutesByPlayerId: { kid: 90 },
      ratingsByPlayerId: { kid: 7.2 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      momPlayerId: null,
      cleanSheet: false,
      round: 1,
      competition: 'ucl',
      opponentAvgOvr: 87,
    });

    expect(bigMatchBreakthrough.pressureEvents.some((e) => e.outcome === 'breakthrough')).toBe(true);
    expect(bigMatchBreakthrough.starters[5]!.roleDev!.progress).toBeGreaterThan(
      normalMatch.starters[5]!.roleDev!.progress * 1.4,
    );

    // Strain (rating 5.7 vs strong opponent -> morale -1)
    const bigMatchStrain = computePostMatchRoleGrowth({
      starters: youngSquadNoShield,
      bench: [],
      formation: '4-3-3',
      tactic: 'possession',
      managerTraitId: null,
      playerTactics: cfg,
      starterIds: new Set(youngSquadNoShield.map((p) => p.id)),
      minutesByPlayerId: { kid: 90 },
      ratingsByPlayerId: { kid: 5.7 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      momPlayerId: null,
      cleanSheet: false,
      round: 2,
      competition: 'ucl',
      opponentAvgOvr: 87,
    });
    expect(bigMatchStrain.pressureEvents.some((e) => e.outcome === 'strain')).toBe(true);
    expect(bigMatchStrain.moraleDeltaByPlayerId['kid']).toBe(-1);
  });
});

describe('3. 4-Layer Anti-Inflation Hard Caps & Core Safeguards', () => {
  it('enforces season +3 / single stat +2 / career +6 / non-youth OVR +1/season / potentialCap / OVR 88 stop across 3 seasons', () => {
    const baseSquad = buildFormationSquad('4-3-3', {
      5: {
        id: 'reg',
        name: 'Grow Regista',
        age: 20,
        ovr: 82,
        attrs: { pas: 82, dri: 82, def: 82, phy: 82, sho: 80, cro: 80, aer: 78 },
      },
      6: {
        id: 'hg',
        name: 'Homegrown Kid',
        age: 18,
        ovr: 74,
        isHomegrownYouth: true,
        attrs: { pas: 74, dri: 74, phy: 74, def: 72, sho: 72, cro: 72, aer: 70 },
      },
    });
    const cfg = makeConfig([
      { playerId: 'reg', roleId: 'regista' },
      { playerId: 'hg', roleId: 'mezzala' },
    ]);

    const potCap = getPlayerPotentialCap(baseSquad[5]);
    const statCeiling = Math.min(96, potCap + 4);
    let starters: (Player | null)[] = [...baseSquad];
    let fam: RoleFamiliarityMap = {};
    const starterIds = new Set(baseSquad.map((p) => p.id));

    for (let seasonIdx = 1; seasonIdx <= 3; seasonIdx += 1) {
      if (seasonIdx > 1) {
        starters = starters.map((p) => (p ? resetRoleDevForNewSeason(p) : null));
      }
      const startOvrReg = starters[5]!.ovr;
      const startOvrHg = starters[6]!.ovr;

      for (let r = 1; r <= 32; r += 1) {
        const res = computePostMatchRoleGrowth({
          starters,
          bench: [],
          formation: '4-3-3',
          tactic: 'possession',
          managerTraitId: null,
          playerTactics: cfg,
          roleFamiliarity: fam,
          starterIds,
          minutesByPlayerId: { reg: 90, hg: 90 },
          ratingsByPlayerId: { reg: 7.9, hg: 7.9 },
          goalsByPlayerId: { reg: 1, hg: 1 },
          assistsByPlayerId: { reg: 1, hg: 1 },
          momPlayerId: 'reg',
          cleanSheet: true,
          round: r,
          competition: 'league',
        });
        starters = res.starters;
        fam = res.nextRoleFamiliarity;
      }

      const regAfter = starters[5]!;
      const hgAfter = starters[6]!;
      const devReg = regAfter.roleDev!;

      // Guard 1: Season <= 3, single stat <= 2
      expect(devReg.seasonStatGains).toBeLessThanOrEqual(ROLE_DEV_SEASON_STAT_CAP);
      for (const v of Object.values(devReg.seasonStatGainsByKey)) {
        expect(v ?? 0).toBeLessThanOrEqual(ROLE_DEV_SEASON_SINGLE_STAT_CAP);
      }
      // Guard 2: Career <= 6, stat <= min(96, potentialCap + 4)
      expect(devReg.careerStatGains).toBeLessThanOrEqual(ROLE_DEV_CAREER_STAT_CAP);
      expect(regAfter.attrs!.pas).toBeLessThanOrEqual(statCeiling);
      expect(regAfter.attrs!.dri).toBeLessThanOrEqual(statCeiling);

      // Guard 3: Non-youth OVR gain <= +1 per season, <= potCap, <= 88 stop
      expect(regAfter.ovr - startOvrReg).toBeLessThanOrEqual(
        ROLE_DEV_NON_YOUTH_SEASON_OVR_CAP,
      );
      expect(regAfter.ovr).toBeLessThanOrEqual(Math.min(potCap, ROLE_DEV_MAX_ELIGIBLE_OVR + 1));

      // Homegrown youth MUST NOT receive independent OVR bump in roleDevelopmentEngine (no double OVR inflation)
      expect(hgAfter.ovr).toBe(startOvrHg);
    }

    // After 3 seasons, cumulative sub-stat gain must be strictly capped at 6 (3+3+0)
    expect(starters[5]!.roleDev!.careerStatGains).toBe(ROLE_DEV_CAREER_STAT_CAP);
  });

  it('integrates homegrown youth role exp into youthMatchExp without bypassing the existing season OVR cap, and keeps awakening bonus conservative (+8% only at 7.4+)', () => {
    const hg = makePlayer({
      id: 'hg-1',
      name: 'Academy Mid',
      position: 'MF',
      subPosition: 'CM',
      age: 18,
      ovr: 72,
      isHomegrownYouth: true,
    });
    const withoutRole = evaluateHomegrownYouthMatchExp({
      starters: [hg],
      bench: [],
      starterIds: new Set(['hg-1']),
      minutesByPlayerId: { 'hg-1': 90 },
      ratingsByPlayerId: { 'hg-1': 7.4 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      round: 1,
      competition: 'league',
    });
    const withRole = evaluateHomegrownYouthMatchExp({
      starters: [hg],
      bench: [],
      starterIds: new Set(['hg-1']),
      minutesByPlayerId: { 'hg-1': 90 },
      ratingsByPlayerId: { 'hg-1': 7.4 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      round: 1,
      competition: 'league',
      roleKeyStatsByPlayerId: { 'hg-1': ['pas', 'dri'] },
    });
    expect(withRole.starters[0]!.youthMatchExp!).toBeGreaterThan(
      withoutRole.starters[0]!.youthMatchExp!,
    );

    // Awakening gauge: +8% ONLY when roleActive && rating >= 7.4, 0% extra when rating < 7.4
    const awSquad = buildFormationSquad('4-3-3', {
      6: { id: 'aw-1', name: 'Focus Kid', position: 'MF', subPosition: 'CM', age: 20, ovr: 79 },
    });
    const baseAwParams = {
      starters: awSquad,
      bench: [] as (Player | null)[],
      formation: '4-3-3' as const,
      matchPlayedNumber: 5,
      round: 5,
      competition: 'league' as const,
      seasonNumber: 1 as const,
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      minutesByPlayerId: { 'aw-1': 90 },
      cleanSheet: false,
      allPlayerStats: {},
      conditionMap: {},
      managerTraitId: null,
      focusedPlayerIds: ['aw-1'],
      rng: () => 0.99,
    };
    const awBase76 = evaluatePostMatchAwakening({
      ...baseAwParams,
      ratingsByPlayerId: { 'aw-1': 7.6 },
    });
    const awRole76 = evaluatePostMatchAwakening({
      ...baseAwParams,
      ratingsByPlayerId: { 'aw-1': 7.6 },
      roleActivePlayerIds: new Set(['aw-1']),
    });
    const baseGain = awBase76.nextProgressByPlayerId?.['aw-1'] ?? 0;
    const roleGain = awRole76.nextProgressByPlayerId?.['aw-1'] ?? 0;
    expect(roleGain).toBeGreaterThan(baseGain);
    expect(roleGain / baseGain).toBeLessThanOrEqual(1.1);

    const awBase70 = evaluatePostMatchAwakening({
      ...baseAwParams,
      ratingsByPlayerId: { 'aw-1': 7.0 },
    });
    const awRole70 = evaluatePostMatchAwakening({
      ...baseAwParams,
      ratingsByPlayerId: { 'aw-1': 7.0 },
      roleActivePlayerIds: new Set(['aw-1']),
    });
    expect(awRole70.nextProgressByPlayerId?.['aw-1']).toBe(
      awBase70.nextProgressByPlayerId?.['aw-1'],
    );
  });
});

describe('4. Performance-Gated 3-Gate Playstyle Unlock & Legacy Save Compatibility', () => {
  it('blocks grind-only unlocks (20 starts at 6.4), deducts quality on <6.3, and enforces avg >= 7.10 + impact gate', () => {
    expect(computeMasteryQualityDelta(7.8, false)).toBe(1.8);
    expect(computeMasteryQualityDelta(7.0, true)).toBe(1.8);
    expect(computeMasteryQualityDelta(7.3, false)).toBe(1.2);
    expect(computeMasteryQualityDelta(6.9, false)).toBe(0.7);
    expect(computeMasteryQualityDelta(6.4, false)).toBe(0);
    expect(computeMasteryQualityDelta(6.1, false)).toBe(-0.5);

    // 1) Grind test: 20 starts at rating 6.4 -> 0 quality points, NEVER unlocks
    let grindSquad: (Player | null)[] = buildFormationSquad('4-3-3', {
      5: { id: 'reg-grind', name: 'Grind Regista', age: 23, ovr: 82, playstyles: [] },
    });
    const grindCfg = makeConfig([{ playerId: 'reg-grind', roleId: 'regista' }]);
    const grindStarterIds = new Set(grindSquad.map((p) => p!.id));
    for (let r = 1; r <= 20; r += 1) {
      const res = computePostMatchRoleGrowth({
        starters: grindSquad,
        bench: [],
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
        playerTactics: grindCfg,
        starterIds: grindStarterIds,
        minutesByPlayerId: { 'reg-grind': 90 },
        ratingsByPlayerId: { 'reg-grind': 6.4 },
        goalsByPlayerId: { 'reg-grind': 1 },
        assistsByPlayerId: {},
        momPlayerId: null,
        cleanSheet: true,
        round: r,
        competition: 'league',
      });
      grindSquad = res.starters;
      expect(res.playstyleUnlocks).toHaveLength(0);
    }
    const grindSummary = evaluateRoleMasteryProgress(grindSquad[5]!, 'regista');
    expect(grindSummary.matches).toBe(20);
    expect(grindSummary.qualityPoints).toBe(0);
    expect(grindSummary.gateAPassed).toBe(false);
    expect(grindSummary.gateBPassed).toBe(false);
    expect(grindSquad[5]!.playstyles).toEqual([]);

    // 2) Slump deduction test (<6.3 subtracts -0.5, floored at 0)
    let slumpSquad: (Player | null)[] = buildFormationSquad('4-3-3', {
      5: { id: 'reg-slump', name: 'Slump Regista', age: 23, ovr: 82, playstyles: [] },
    });
    const slumpCfg = makeConfig([{ playerId: 'reg-slump', roleId: 'regista' }]);
    const slumpIds = new Set(slumpSquad.map((p) => p!.id));
    // Match 1: 7.3 -> +1.2
    slumpSquad = computePostMatchRoleGrowth({
      starters: slumpSquad,
      bench: [],
      formation: '4-3-3',
      tactic: 'possession',
      managerTraitId: null,
      playerTactics: slumpCfg,
      starterIds: slumpIds,
      minutesByPlayerId: { 'reg-slump': 90 },
      ratingsByPlayerId: { 'reg-slump': 7.3 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      momPlayerId: null,
      cleanSheet: false,
      round: 1,
      competition: 'league',
    }).starters;
    expect(slumpSquad[5]!.roleDev!.masteryByRole.regista!.qualityPoints).toBe(1.2);
    // Match 2: 6.0 -> -0.5 -> 0.7
    slumpSquad = computePostMatchRoleGrowth({
      starters: slumpSquad,
      bench: [],
      formation: '4-3-3',
      tactic: 'possession',
      managerTraitId: null,
      playerTactics: slumpCfg,
      starterIds: slumpIds,
      minutesByPlayerId: { 'reg-slump': 90 },
      ratingsByPlayerId: { 'reg-slump': 6.0 },
      goalsByPlayerId: {},
      assistsByPlayerId: {},
      momPlayerId: null,
      cleanSheet: false,
      round: 2,
      competition: 'league',
    }).starters;
    expect(slumpSquad[5]!.roleDev!.masteryByRole.regista!.qualityPoints).toBe(0.7);

    // 3) Gate B block: >=11 matches, quality >=13.5 (v12.43.0), impact met, but avg < 7.10 -> blocked!
    const gateBPlayer = makePlayer({
      id: 'gate-b',
      name: 'Gate B Test',
      position: 'MF',
      subPosition: 'CDM',
      age: 23,
      ovr: 82,
      playstyles: [],
    });
    gateBPlayer.roleDev = {
      progress: 0,
      seasonStatGains: 0,
      seasonStatGainsByKey: {},
      careerStatGains: 0,
      seasonOvrGain: 0,
      unlockedPlaystylesCount: 0,
      unlockedPlaystyles: [],
      masteryByRole: {
        regista: {
          matches: 15,
          qualityPoints: 13.5,
          ratingSum: 15 * 6.95,
          goals: 3,
          assists: 5,
          cleanSheets: 6,
          momCount: 2,
          highRating75Count: 3,
          highRating74Count: 4,
          highRating73Count: 5,
        },
      },
    };
    const gateBCheck = evaluateRoleMasteryProgress(gateBPlayer, 'regista');
    expect(gateBCheck.gateAPassed).toBe(true);
    expect(gateBCheck.gateBPassed).toBe(false);
    expect(gateBCheck.gateCPassed).toBe(true);
    expect(gateBCheck.allGatesPassed).toBe(false);

    // 4) Gate C block: >=11 matches, quality >=13.5 (v12.43.0), avg >=7.10, but attack impact unmet -> blocked!
    const gateCPlayer = makePlayer({
      id: 'gate-c',
      name: 'Gate C Test',
      position: 'FW',
      subPosition: 'RW',
      age: 23,
      ovr: 82,
      playstyles: [],
    });
    gateCPlayer.roleDev = {
      progress: 0,
      seasonStatGains: 0,
      seasonStatGainsByKey: {},
      careerStatGains: 0,
      seasonOvrGain: 0,
      unlockedPlaystylesCount: 0,
      unlockedPlaystyles: [],
      masteryByRole: {
        inside_forward: {
          matches: 11,
          qualityPoints: 13.8,
          ratingSum: 11 * 7.25,
          goals: 2,
          assists: 2,
          cleanSheets: 0,
          momCount: 0,
          highRating75Count: 2,
          highRating74Count: 4,
          highRating73Count: 6,
        },
      },
    };
    const gateCCheck = evaluateRoleMasteryProgress(gateCPlayer, 'inside_forward');
    expect(gateCCheck.gateAPassed).toBe(true);
    expect(gateCCheck.gateBPassed).toBe(true);
    expect(gateCCheck.gateCPassed).toBe(false);
    expect(gateCCheck.allGatesPassed).toBe(false);
  });

  it('unlocks exact mapped playstyle once all 3 gates pass, and blocks further unlocks at 1 unlocked or 3 total playstyles', () => {
    // Regista -> deep_playmaker after 10 high-quality matches (avg >= 7.10, quality >= 12, impact met)
    let squad: (Player | null)[] = buildFormationSquad('4-3-3', {
      5: { id: 'reg-ok', name: 'Maestro', age: 23, ovr: 83, playstyles: ['box_to_box'] },
      1: {
        id: 'wb-full',
        name: 'Full 3 Styles',
        age: 23,
        ovr: 82,
        playstyles: ['ball_winner', 'box_to_box', 'stopper_cb'],
      },
    });
    const cfg = makeConfig([
      { playerId: 'reg-ok', roleId: 'regista' },
      { playerId: 'wb-full', roleId: 'overlapping_wb' },
    ]);
    const starterIds = new Set(squad.map((p) => p!.id));

    let totalUnlocks = 0;
    for (let r = 1; r <= 12; r += 1) {
      const res = computePostMatchRoleGrowth({
        starters: squad,
        bench: [],
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
        playerTactics: cfg,
        starterIds,
        minutesByPlayerId: { 'reg-ok': 90, 'wb-full': 90 },
        ratingsByPlayerId: { 'reg-ok': 7.5, 'wb-full': 7.8 },
        goalsByPlayerId: {},
        assistsByPlayerId: { 'reg-ok': 1, 'wb-full': 1 },
        momPlayerId: r <= 2 ? 'reg-ok' : null,
        cleanSheet: true,
        round: r,
        competition: 'league',
      });
      squad = res.starters;
      totalUnlocks += res.playstyleUnlocks.length;
      if (r < 10) {
        expect(res.playstyleUnlocks).toHaveLength(0);
      }
    }

    expect(totalUnlocks).toBe(1);
    expect(squad[5]!.playstyles).toContain('deep_playmaker');
    expect(squad[5]!.roleDev!.unlockedPlaystylesCount).toBe(1);
    // Player with 3 existing playstyles MUST NOT unlock a 4th
    expect(squad[1]!.playstyles).toHaveLength(3);
    expect(squad[1]!.playstyles).not.toContain('attacking_wingback');

    // Trying to unlock a second playstyle on a different role is blocked by 통산 1개 상한
    const secondRoleSummary = evaluateRoleMasteryProgress(squad[5]!, 'free_roam_10');
    expect(secondRoleSummary.eligible).toBe(false);
    expect(secondRoleSummary.blockedReason).toContain('통산 1개');
  });

  it('handles legacy saves without roleDev, attrs, or roleFamiliarity safely without crashing', () => {
    const legacySquad = buildFormationSquad('4-3-3', {
      5: { id: 'legacy-mid', name: 'Legacy Mid', age: 25, ovr: 81, omitAttrs: true },
    });
    expect(legacySquad[5].attrs).toBeUndefined();
    expect(legacySquad[5].roleDev).toBeUndefined();

    const cfg = makeConfig([{ playerId: 'legacy-mid', roleId: 'regista' }]);

    const fit = evaluateTacticFormationRoleFit({
      starters: legacySquad,
      formation: '4-3-3',
      tactic: 'possession',
      playerTactics: cfg,
      roleFamiliarity: undefined,
    });
    expect(fit.summaryLine.length).toBeGreaterThan(0);

    const unified = evaluateUnifiedTacticalMatchup(
      {
        formation: '4-3-3',
        tactic: 'possession',
        starters: legacySquad,
        managerTraitId: null,
        playerTactics: cfg,
        roleFamiliarity: undefined,
      },
      {
        formation: '4-4-2',
        tactic: 'counter',
        starters: buildFormationSquad('4-4-2'),
        managerTraitId: null,
      },
    );
    expect(Number.isFinite(unified.xgBonus)).toBe(true);

    const post = computePostMatchRoleGrowth({
      starters: legacySquad,
      bench: [],
      formation: '4-3-3',
      tactic: 'possession',
      managerTraitId: null,
      playerTactics: cfg,
      roleFamiliarity: undefined,
      starterIds: new Set(legacySquad.map((p) => p.id)),
      minutesByPlayerId: { 'legacy-mid': 90 },
      ratingsByPlayerId: { 'legacy-mid': 7.5 },
      goalsByPlayerId: {},
      assistsByPlayerId: { 'legacy-mid': 1 },
      momPlayerId: null,
      cleanSheet: false,
      round: 1,
      competition: 'league',
    });

    expect(post.report).not.toBeNull();
    expect(post.starters[5]!.attrs).toEqual(getPlayerAttributes(legacySquad[5]));
    expect(legacySquad[5].attrs).toBeUndefined(); // original untouched
    expect(post.nextRoleFamiliarity[getRoleFamiliarityKey('legacy-mid', 'regista')]).toBe(85);
  });
});
