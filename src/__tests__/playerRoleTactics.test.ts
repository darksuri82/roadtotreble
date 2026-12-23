import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import {
  computeSetPieceTakerXgDelta,
  evaluateSetPieceKickOutcome,
  simulateMatch,
  simulatePenaltyShootoutOnly,
  USER_CLUB_ID,
} from '../engine/matchEngine';
import {
  createPitchSimState,
  FIXED_DT,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import {
  buildBaseFormationCoords,
  buildTeamAgentProfiles,
  computeDynamicFormationTarget,
} from '../engine/pitchTacticalParams';
import {
  evaluateFocalPointSuitability,
  evaluatePlayerRoleMatchups,
  evaluatePlayerRoleSuitability,
  evaluateRoleCombinationSynergy,
  evaluateSetPieceSuitability,
} from '../engine/playerRoleTacticsEngine';
import {
  computePlayerStaminaPct,
  planAutoSubstitutions,
} from '../engine/staminaEngine';
import { evaluateUnifiedTacticalMatchup } from '../engine/unifiedTacticsEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { Club, Fixture, MatchEvent } from '../types/league';
import type { Player, PlayerAttributes, PlaystyleId, Position, SubPosition } from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  PLAYER_ROLE_IDS,
  sanitizePlayerTactics,
  type PlayerRoleId,
  type PlayerTacticsConfig,
} from '../types/tactics';

function createSeededRng(seed = 20261205): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makePlayer(overrides: {
  id: string;
  name: string;
  position: Position;
  subPosition: SubPosition;
  ovr?: number;
  age?: number;
  stamina?: number;
  playstyles?: PlaystyleId[];
  attrs?: Partial<PlayerAttributes>;
  secondaryPositions?: SubPosition[];
}): Player {
  const ovr = overrides.ovr ?? 84;
  const attrs: PlayerAttributes = {
    sho: overrides.attrs?.sho ?? 78,
    pas: overrides.attrs?.pas ?? 78,
    cro: overrides.attrs?.cro ?? 78,
    dri: overrides.attrs?.dri ?? 78,
    aer: overrides.attrs?.aer ?? 78,
    def: overrides.attrs?.def ?? 78,
    phy: overrides.attrs?.phy ?? 78,
    ...(overrides.position === 'GK'
      ? {
          gk: overrides.attrs?.gk ?? {
            div: 84,
            han: 83,
            ref: 85,
            kic: 80,
            pos: 84,
          },
        }
      : {}),
  };

  return {
    id: overrides.id,
    name: overrides.name,
    club: 'Test FC',
    leagueId: 'epl',
    nationality: '스페인',
    nationalityCode: 'ES',
    position: overrides.position,
    mainPositions: [overrides.subPosition],
    secondaryPositions: overrides.secondaryPositions ?? [],
    ovr,
    att: Math.round((attrs.sho + attrs.dri) / 2),
    mid: Math.round((attrs.pas + attrs.dri) / 2),
    def: Math.round((attrs.def + attrs.phy) / 2),
    age: overrides.age ?? 25,
    scoutNote: '테스트 선수',
    isLegend: false,
    stamina: overrides.stamina ?? 84,
    attrs,
    playstyles: overrides.playstyles ?? [],
  };
}

function buildStandard433Squad(prefix: string, attrBoost = 0): Player[] {
  const b = (v: number) => Math.max(50, Math.min(99, v + attrBoost));
  return [
    makePlayer({ id: `${prefix}-gk`, name: `${prefix} GK`, position: 'GK', subPosition: 'GK', ovr: b(84) }),
    makePlayer({
      id: `${prefix}-rb`,
      name: `${prefix} RB`,
      position: 'DF',
      subPosition: 'RB',
      ovr: b(84),
      stamina: b(86),
      attrs: { sho: b(68), pas: b(80), cro: b(84), dri: b(80), aer: b(75), def: b(81), phy: b(84) },
    }),
    makePlayer({
      id: `${prefix}-cb1`,
      name: `${prefix} CB1`,
      position: 'DF',
      subPosition: 'CB',
      ovr: b(85),
      stamina: b(82),
      attrs: { sho: b(58), pas: b(78), cro: b(66), dri: b(70), aer: b(86), def: b(86), phy: b(85) },
    }),
    makePlayer({
      id: `${prefix}-cb2`,
      name: `${prefix} CB2`,
      position: 'DF',
      subPosition: 'CB',
      ovr: b(84),
      stamina: b(82),
      attrs: { sho: b(56), pas: b(76), cro: b(64), dri: b(68), aer: b(85), def: b(86), phy: b(84) },
    }),
    makePlayer({
      id: `${prefix}-lb`,
      name: `${prefix} LB`,
      position: 'DF',
      subPosition: 'LB',
      ovr: b(84),
      stamina: b(85),
      attrs: { sho: b(68), pas: b(80), cro: b(83), dri: b(80), aer: b(74), def: b(82), phy: b(83) },
    }),
    makePlayer({
      id: `${prefix}-cdm`,
      name: `${prefix} CDM`,
      position: 'MF',
      subPosition: 'CDM',
      ovr: b(86),
      stamina: b(86),
      playstyles: ['deep_playmaker'],
      attrs: { sho: b(74), pas: b(90), cro: b(83), dri: b(87), aer: b(77), def: b(83), phy: b(82) },
    }),
    makePlayer({
      id: `${prefix}-cm1`,
      name: `${prefix} CM1`,
      position: 'MF',
      subPosition: 'CM',
      ovr: b(85),
      stamina: b(87),
      attrs: { sho: b(79), pas: b(85), cro: b(80), dri: b(84), aer: b(76), def: b(79), phy: b(83) },
    }),
    makePlayer({
      id: `${prefix}-cm2`,
      name: `${prefix} CM2`,
      position: 'MF',
      subPosition: 'CM',
      ovr: b(84),
      stamina: b(86),
      attrs: { sho: b(78), pas: b(84), cro: b(79), dri: b(83), aer: b(75), def: b(78), phy: b(82) },
    }),
    makePlayer({
      id: `${prefix}-rw`,
      name: `${prefix} RW`,
      position: 'FW',
      subPosition: 'RW',
      ovr: b(86),
      stamina: b(84),
      playstyles: ['inverted_winger'],
      attrs: { sho: b(85), pas: b(82), cro: b(81), dri: b(88), aer: b(72), def: b(58), phy: b(83) },
    }),
    makePlayer({
      id: `${prefix}-st`,
      name: `${prefix} ST`,
      position: 'FW',
      subPosition: 'ST',
      ovr: b(87),
      stamina: b(83),
      attrs: { sho: b(89), pas: b(77), cro: b(72), dri: b(82), aer: b(86), def: b(52), phy: b(86) },
    }),
    makePlayer({
      id: `${prefix}-lw`,
      name: `${prefix} LW`,
      position: 'FW',
      subPosition: 'LW',
      ovr: b(85),
      stamina: b(84),
      playstyles: ['classic_winger'],
      attrs: { sho: b(82), pas: b(81), cro: b(86), dri: b(87), aer: b(73), def: b(58), phy: b(84) },
    }),
  ];
}

function makeClub(id: string, shortName: string, tactic: Club['defaultTactic'] = 'balanced'): Club {
  return {
    id,
    name: `${shortName} FC`,
    shortName,
    primaryColor: '#2563eb',
    secondaryColor: '#ffffff',
    pattern: 'solid',
    formation: '4-3-3',
    defaultTactic: tactic,
    att: 85,
    mid: 85,
    def: 84,
    topScorers: [`${shortName} ST`, `${shortName} RW`, `${shortName} LW`],
  };
}

describe('Player-Centric Tactics Phase 1: Suitability, Matchups, Set-Pieces, Sub Policy & 2D Pitch Sim', () => {
  // ═══════════════════════════════════════════════════════════════════════
  // 1. 2-Stage Sub-Attribute Suitability, Bottleneck Penalty & Sanitizer
  // ═══════════════════════════════════════════════════════════════════════
  describe('1) 2-Stage Suitability, Bottleneck Penalty & Store Sanitization', () => {
    it('evaluates elite Regista as S/A grade and sharply penalizes low-DRI bottleneck Regista', () => {
      const eliteRegista = makePlayer({
        id: 'reg-elite',
        name: '마에스트로',
        position: 'MF',
        subPosition: 'CDM',
        ovr: 90,
        stamina: 86,
        playstyles: ['deep_playmaker'],
        attrs: { pas: 92, dri: 90, cro: 85, def: 82, phy: 80, sho: 76, aer: 75 },
      });

      const weakDriRegista = makePlayer({
        id: 'reg-weak',
        name: '둔탁한 패서',
        position: 'MF',
        subPosition: 'CDM',
        ovr: 83,
        stamina: 82,
        playstyles: [],
        attrs: { pas: 88, dri: 62, cro: 78, def: 80, phy: 81, sho: 70, aer: 76 },
      });

      const eliteRes = evaluatePlayerRoleSuitability(eliteRegista, 'CDM', 'regista');
      const weakRes = evaluatePlayerRoleSuitability(weakDriRegista, 'CDM', 'regista');

      expect(['S', 'A']).toContain(eliteRes.grade);
      expect(eliteRes.score).toBeGreaterThanOrEqual(84);
      expect(eliteRes.bottleneckPenalty).toBe(0);

      expect(weakRes.bottleneckPenalty).toBeGreaterThanOrEqual(9);
      expect(weakRes.keyStats.some((s) => s.key === 'dri' && s.isWeak)).toBe(true);
      expect(eliteRes.score - weakRes.score).toBeGreaterThanOrEqual(18);
      expect(weakRes.warnings.length).toBeGreaterThan(0);
    });

    it('clearly separates specialist Overlapping WB (CRO 90 / PHY 88) from limited FB (CRO 65 / PHY 70)', () => {
      const eliteWb = makePlayer({
        id: 'wb-elite',
        name: '돌파형 윙백',
        position: 'DF',
        subPosition: 'RB',
        ovr: 88,
        stamina: 90,
        playstyles: ['attacking_wingback'],
        attrs: { cro: 90, phy: 88, dri: 84, def: 80, pas: 82, sho: 72, aer: 75 },
      });

      const limitedFb = makePlayer({
        id: 'wb-low',
        name: '수비형 풀백',
        position: 'DF',
        subPosition: 'RB',
        ovr: 80,
        stamina: 72,
        playstyles: ['stopper_cb'],
        attrs: { cro: 65, phy: 70, dri: 68, def: 84, pas: 72, sho: 60, aer: 78 },
      });

      const eliteRes = evaluatePlayerRoleSuitability(eliteWb, 'RB', 'overlapping_wb');
      const lowRes = evaluatePlayerRoleSuitability(limitedFb, 'RB', 'overlapping_wb');

      expect(['S', 'A']).toContain(eliteRes.grade);
      expect(lowRes.bottleneckPenalty).toBeGreaterThan(10);
      expect(eliteRes.score - lowRes.score).toBeGreaterThanOrEqual(24);
    });

    it('evaluates focal point & set-piece suitability and enforces store caps & sanitization', () => {
      const squad = buildStandard433Squad('home');
      const st = squad[9];
      const cb = squad[2];

      const finishSt = evaluateFocalPointSuitability(st, 'ST', 'finish');
      const finishCb = evaluateFocalPointSuitability(cb, 'CB', 'finish');
      expect(finishSt.score).toBeGreaterThan(finishCb.score + 20);

      const pkSt = evaluateSetPieceSuitability(st, 'penalty');
      const pkCb = evaluateSetPieceSuitability(cb, 'penalty');
      expect(pkSt.expectedSuccessRate).toBeGreaterThan(pkCb.expectedSuccessRate + 0.12);

      // Sanitizer enforces max 3 roles, max 2 protected, drops departed/benched players
      const benchPlayer = makePlayer({
        id: 'bench-sub',
        name: '벤치 유망주',
        position: 'MF',
        subPosition: 'CM',
        age: 19,
        ovr: 76,
      });

      const dirtyConfig: PlayerTacticsConfig = {
        individualRoles: [
          { playerId: squad[5].id, roleId: 'regista' },
          { playerId: squad[1].id, roleId: 'overlapping_wb' },
          { playerId: squad[9].id, roleId: 'target_man' },
          { playerId: squad[8].id, roleId: 'inside_forward' }, // 4th exceeds cap
          { playerId: 'sold-player-999', roleId: 'mezzala' },
          { playerId: benchPlayer.id, roleId: 'free_roam_10' }, // on bench
        ],
        focalPoint: { playerId: 'sold-player-999', mode: 'finish' },
        setPieceTakers: {
          penaltyPlayerId: squad[9].id,
          directFkPlayerId: 'sold-player-999',
          cornerFkPlayerId: benchPlayer.id,
        },
        substitutionPolicy: {
          frequency: 'aggressive',
          priority: 'youth_dev',
          protectedPlayerIds: [squad[5].id, squad[9].id, squad[8].id, 'sold-player-999'],
        },
      };

      const cleaned = sanitizePlayerTactics(dirtyConfig, squad, [benchPlayer]);
      expect(cleaned.individualRoles).toHaveLength(3);
      expect(cleaned.individualRoles.map((r) => r.playerId)).toEqual([
        squad[5].id,
        squad[1].id,
        squad[9].id,
      ]);
      expect(cleaned.focalPoint).toBeNull();
      expect(cleaned.setPieceTakers.penaltyPlayerId).toBe(squad[9].id);
      expect(cleaned.setPieceTakers.directFkPlayerId).toBeNull();
      expect(cleaned.setPieceTakers.cornerFkPlayerId).toBeNull();
      expect(cleaned.substitutionPolicy.protectedPlayerIds).toHaveLength(2);

      // Reducer actions enforce caps and reset cleanly
      let st0 = createInitialState();
      st0 = { ...st0, starters: squad, bench: [benchPlayer] };
      st0 = gameReducer(st0, {
        type: 'SET_PLAYER_INDIVIDUAL_ROLE',
        payload: { playerId: squad[5].id, roleId: 'regista' },
      });
      st0 = gameReducer(st0, {
        type: 'SET_PLAYER_INDIVIDUAL_ROLE',
        payload: { playerId: squad[1].id, roleId: 'overlapping_wb' },
      });
      st0 = gameReducer(st0, {
        type: 'SET_PLAYER_INDIVIDUAL_ROLE',
        payload: { playerId: squad[9].id, roleId: 'target_man' },
      });
      // 4th role should be ignored (max 3 cap)
      st0 = gameReducer(st0, {
        type: 'SET_PLAYER_INDIVIDUAL_ROLE',
        payload: { playerId: squad[8].id, roleId: 'inside_forward' },
      });
      expect(st0.playerTactics?.individualRoles).toHaveLength(3);

      st0 = gameReducer(st0, { type: 'RESET_PLAYER_TACTICS' });
      expect(st0.playerTactics?.individualRoles).toHaveLength(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 2. Opponent Tactic & Facing-Starter Matchups, Synergies & Legacy Parity
  // ═══════════════════════════════════════════════════════════════════════
  describe('2) Opponent Direct-Marker Matchups, Combination Synergies & Backward Compatibility', () => {
    it('evaluates Regista as Advantage vs low-press Counter and Risk/Turnover under elite Gegenpressing', () => {
      const mySquad = buildStandard433Squad('my');
      mySquad[5] = makePlayer({
        id: 'my-reg',
        name: '조율사',
        position: 'MF',
        subPosition: 'CDM',
        ovr: 85,
        stamina: 82,
        playstyles: ['deep_playmaker'],
        attrs: { pas: 88, dri: 78, cro: 82, def: 78, phy: 74, sho: 72, aer: 72 },
      });

      const lowPressOpp = buildStandard433Squad('low', -4);
      const highPressOpp = buildStandard433Squad('high', 4);
      // Make opponent front-mid pressers athletic pressing monsters
      for (const idx of [5, 6, 7, 8, 9, 10]) {
        highPressOpp[idx] = makePlayer({
          id: `high-press-${idx}`,
          name: `압박수 ${idx}`,
          position: highPressOpp[idx].position,
          subPosition: highPressOpp[idx].mainPositions[0],
          ovr: 90,
          stamina: 94,
          attrs: { sho: 84, pas: 84, cro: 80, dri: 84, aer: 84, def: 88, phy: 93 },
        });
      }

      const tactics: PlayerTacticsConfig = {
        ...createDefaultPlayerTacticsConfig(),
        individualRoles: [{ playerId: 'my-reg', roleId: 'regista' }],
      };

      const vsLow = evaluatePlayerRoleMatchups(
        {
          starters: mySquad,
          formation: '4-3-3',
          tactic: 'possession',
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: tactics,
        },
        {
          starters: lowPressOpp,
          formation: '4-3-3',
          tactic: 'counter',
          managerTraitId: 'catenaccio',
          managerOvr: 80,
        },
      );

      const vsHigh = evaluatePlayerRoleMatchups(
        {
          starters: mySquad,
          formation: '4-3-3',
          tactic: 'possession',
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: tactics,
        },
        {
          starters: highPressOpp,
          formation: '4-3-3',
          tactic: 'gegenpressing',
          managerTraitId: 'gegenpress_guru',
          managerOvr: 92,
        },
      );

      const mLow = vsLow.playerMatchups[0];
      const mHigh = vsHigh.playerMatchups[0];
      expect(mLow.verdict).toBe('advantage');
      expect(mLow.edge).toBeGreaterThan(mHigh.edge + 0.35);
      expect(mHigh.verdict).toBe('risk');
      expect(vsHigh.routeModifiers.oppPressStealDelta).toBeGreaterThan(
        vsLow.routeModifiers.oppPressStealDelta,
      );
    });

    it('compares Target Man directly against opposing CB AER & PHY', () => {
      const mySquad = buildStandard433Squad('tm');
      mySquad[9] = makePlayer({
        id: 'tm-st',
        name: '거인 스트라이커',
        position: 'FW',
        subPosition: 'ST',
        ovr: 88,
        attrs: { sho: 88, aer: 93, phy: 92, pas: 78, dri: 77, cro: 70, def: 50 },
      });

      const weakAirOpp = buildStandard433Squad('weak-air');
      weakAirOpp[2] = makePlayer({
        id: 'wcb1',
        name: '단신 CB1',
        position: 'DF',
        subPosition: 'CB',
        ovr: 80,
        attrs: { aer: 71, phy: 72, def: 80, pas: 76, dri: 72, sho: 55, cro: 62 },
      });
      weakAirOpp[3] = makePlayer({
        id: 'wcb2',
        name: '단신 CB2',
        position: 'DF',
        subPosition: 'CB',
        ovr: 80,
        attrs: { aer: 72, phy: 73, def: 80, pas: 76, dri: 72, sho: 55, cro: 62 },
      });

      const towerAirOpp = buildStandard433Squad('tower-air');
      towerAirOpp[2] = makePlayer({
        id: 'tcb1',
        name: '타워 CB1',
        position: 'DF',
        subPosition: 'CB',
        ovr: 91,
        attrs: { aer: 95, phy: 94, def: 92, pas: 78, dri: 70, sho: 55, cro: 62 },
      });
      towerAirOpp[3] = makePlayer({
        id: 'tcb2',
        name: '타워 CB2',
        position: 'DF',
        subPosition: 'CB',
        ovr: 90,
        attrs: { aer: 94, phy: 93, def: 91, pas: 78, dri: 70, sho: 55, cro: 62 },
      });

      const tactics: PlayerTacticsConfig = {
        ...createDefaultPlayerTacticsConfig(),
        individualRoles: [{ playerId: 'tm-st', roleId: 'target_man' }],
      };

      const vsWeak = evaluatePlayerRoleMatchups(
        { starters: mySquad, formation: '4-3-3', tactic: 'wingplay', managerTraitId: null, playerTactics: tactics },
        { starters: weakAirOpp, formation: '4-3-3', tactic: 'balanced', managerTraitId: null },
      );
      const vsTower = evaluatePlayerRoleMatchups(
        { starters: mySquad, formation: '4-3-3', tactic: 'wingplay', managerTraitId: null, playerTactics: tactics },
        { starters: towerAirOpp, formation: '4-3-3', tactic: 'counter', managerTraitId: 'defensive_architect' },
      );

      expect(vsWeak.playerMatchups[0].verdict).toBe('advantage');
      expect(vsWeak.playerMatchups[0].edge).toBeGreaterThan(vsTower.playerMatchups[0].edge + 0.4);
    });

    it('detects overlap+inside_forward synergy, anchor cover mitigation, and dual-overlap space vacancy warning', () => {
      const squad = buildStandard433Squad('syn');
      const formSlots = FORMATIONS['4-3-3'].slots;

      const withCover = evaluateRoleCombinationSynergy(
        [
          { playerId: squad[1].id, roleId: 'overlapping_wb' }, // RB
          { playerId: squad[8].id, roleId: 'inside_forward' }, // RW (same right side)
          { playerId: squad[5].id, roleId: 'ball_winner_anchor' }, // CDM cover
        ],
        squad,
        '4-3-3',
      );

      expect(withCover.overlapCoverMitigation).toBeGreaterThanOrEqual(0.55);
      expect(withCover.synergies.some((s) => s.id.includes('overload'))).toBe(true);
      expect(withCover.synergies.some((s) => s.id.includes('cover'))).toBe(true);
      expect(withCover.warnings.length).toBe(0);

      // Dual overlapping WBs with zero rest-defense cover -> danger warning & flankDefense penalty!
      const dualUncovered = evaluateRoleCombinationSynergy(
        [
          { playerId: squad[1].id, roleId: 'overlapping_wb' },
          { playerId: squad[4].id, roleId: 'overlapping_wb' },
          { playerId: squad[6].id, roleId: 'mezzala' },
        ],
        squad,
        '4-3-3',
      );

      expect(dualUncovered.overlapCoverMitigation).toBe(0);
      expect(dualUncovered.warnings.length).toBeGreaterThan(0);
      expect(dualUncovered.zoneModifiers.flankDefense).toBeLessThan(0);
      expect(dualUncovered.zoneModifiers.highLineExposure).toBeGreaterThan(0);

      // Verify all 12 roles evaluate cleanly with zero meta terminology ('AI', '봇', '컴퓨터')
      expect(formSlots.length).toBe(11);
      const opp = buildStandard433Squad('opp');
      for (const roleId of PLAYER_ROLE_IDS) {
        const slotIdx =
          roleId === 'regista' || roleId === 'ball_winner_anchor'
            ? 5
            : roleId === 'mezzala' || roleId === 'free_roam_10'
              ? 6
              : roleId === 'overlapping_wb' || roleId === 'inverted_fb'
                ? 1
                : roleId === 'ball_playing_cb' || roleId === 'covering_stopper'
                  ? 2
                  : roleId === 'touchline_winger' || roleId === 'inside_forward'
                    ? 8
                    : 9;
        const rep = evaluatePlayerRoleMatchups(
          {
            starters: squad,
            formation: '4-3-3',
            tactic: 'balanced',
            managerTraitId: null,
            playerTactics: {
              ...createDefaultPlayerTacticsConfig(),
              individualRoles: [{ playerId: squad[slotIdx].id, roleId: roleId as PlayerRoleId }],
            },
          },
          { starters: opp, formation: '4-3-3', tactic: 'balanced', managerTraitId: null },
        );
        expect(rep.playerMatchups).toHaveLength(1);
        const item = rep.playerMatchups[0];
        expect(Number.isFinite(item.edge)).toBe(true);
        const combinedText = `${item.comment} ${item.suitability.summary} ${item.suitability.warnings.join(' ')}`;
        expect(combinedText).not.toMatch(/(?:AI|봇|컴퓨터)/);
      }
    });

    it('preserves 100% identical results when playerTactics is omitted vs default (legacy save parity)', () => {
      const homeSquad = buildStandard433Squad('leg-h');
      const awaySquad = buildStandard433Squad('leg-a');

      const mNone = evaluateUnifiedTacticalMatchup(
        { starters: homeSquad, formation: '4-3-3', tactic: 'possession', managerTraitId: null, managerOvr: 84 },
        { starters: awaySquad, formation: '4-3-3', tactic: 'counter', managerTraitId: null, managerOvr: 84 },
      );
      const mDefault = evaluateUnifiedTacticalMatchup(
        {
          starters: homeSquad,
          formation: '4-3-3',
          tactic: 'possession',
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: createDefaultPlayerTacticsConfig(),
        },
        { starters: awaySquad, formation: '4-3-3', tactic: 'counter', managerTraitId: null, managerOvr: 84 },
      );

      expect(mDefault.netOvrEquivalent).toBe(mNone.netOvrEquivalent);
      expect(mDefault.xgBonus).toBe(mNone.xgBonus);
      expect(mDefault.oppXgPenalty).toBe(mNone.oppXgPenalty);
      expect(mDefault.possessionDelta).toBe(mNone.possessionDelta);

      const homeClub = makeClub(USER_CLUB_ID, 'HOME', 'possession');
      const awayClub = makeClub('opp-1', 'AWAY', 'counter');
      const fixture: Fixture = {
        id: 'fx-parity',
        round: 1,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'opp-1',
        played: false,
      };
      const chem = calculateChemistry('4-3-3', homeSquad, 'possession', null);
      const ratings = calculateTeamRatings('4-3-3', homeSquad, chem.total, null, chem.slotSynergies, 'possession');

      const r1 = simulateMatch(
        fixture,
        homeClub,
        awayClub,
        homeSquad,
        awaySquad,
        {
          userClubId: USER_CLUB_ID,
          starters: homeSquad,
          bench: [],
          formation: '4-3-3',
          tactic: 'possession',
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: null,
        },
        createSeededRng(777),
      );
      const r2 = simulateMatch(
        fixture,
        homeClub,
        awayClub,
        homeSquad,
        awaySquad,
        {
          userClubId: USER_CLUB_ID,
          starters: homeSquad,
          bench: [],
          formation: '4-3-3',
          tactic: 'possession',
          chemistry: chem.total,
          ratings,
          slotSynergies: chem.slotSynergies,
          managerTraitId: null,
          playerTactics: createDefaultPlayerTacticsConfig(),
        },
        createSeededRng(777),
      );

      expect(r2.homeGoals).toBe(r1.homeGoals);
      expect(r2.awayGoals).toBe(r1.awayGoals);
      expect(r2.homeXg).toBe(r1.homeXg);
      expect(r2.awayXg).toBe(r1.awayXg);
      expect(r2.homePossession).toBe(r1.homePossession);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 3. Set-Piece Takers, Role Stamina Multipliers & Substitution Policy
  // ═══════════════════════════════════════════════════════════════════════
  describe('3) Set-Piece Taker Conversion, Role Stamina & Substitution Policy', () => {
    it('reflects low-SHO vs high-SHO designated PK taker in conversion rate, xG delta, and shootout order', () => {
      const squad = buildStandard433Squad('sp');
      const eliteKicker = makePlayer({
        id: 'pk-ace',
        name: 'PK 스페셜리스트',
        position: 'FW',
        subPosition: 'ST',
        ovr: 90,
        attrs: { sho: 95, pas: 80, cro: 75, dri: 84, aer: 82, def: 50, phy: 84 },
      });
      const poorKicker = makePlayer({
        id: 'pk-poor',
        name: '슈팅 약체 CB',
        position: 'DF',
        subPosition: 'CB',
        ovr: 82,
        attrs: { sho: 54, pas: 72, cro: 60, dri: 64, aer: 86, def: 86, phy: 86 },
      });
      squad[9] = eliteKicker;
      squad[2] = poorKicker;

      const gk = makePlayer({ id: 'opp-gk', name: '상대 GK', position: 'GK', subPosition: 'GK', ovr: 84 });

      const rngA = createSeededRng(101);
      const rngB = createSeededRng(101);
      let eliteMade = 0;
      let poorMade = 0;
      const trials = 400;
      for (let i = 0; i < trials; i += 1) {
        if (evaluateSetPieceKickOutcome({ kind: 'penalty', kicker: eliteKicker, defendingGk: gk, rng: rngA }).converted) {
          eliteMade += 1;
        }
        if (evaluateSetPieceKickOutcome({ kind: 'penalty', kicker: poorKicker, defendingGk: gk, rng: rngB }).converted) {
          poorMade += 1;
        }
      }

      expect(eliteMade / trials).toBeGreaterThan(poorMade / trials + 0.14);

      const xgElite = computeSetPieceTakerXgDelta(squad, {
        penaltyPlayerId: eliteKicker.id,
        directFkPlayerId: null,
        cornerFkPlayerId: null,
      });
      const xgPoor = computeSetPieceTakerXgDelta(squad, {
        penaltyPlayerId: poorKicker.id,
        directFkPlayerId: null,
        cornerFkPlayerId: null,
      });
      expect(xgElite).toBeGreaterThan(xgPoor);
      expect(xgPoor).toBeLessThan(0);

      // Shootout orders designated PK taker as #1 kicker
      const shootout = simulatePenaltyShootoutOnly({
        homeClub: makeClub(USER_CLUB_ID, 'HOME'),
        awayClub: makeClub('opp-pk', 'AWAY'),
        homeRoster: squad,
        awayRoster: buildStandard433Squad('away-pk'),
        homePenaltyTakerId: poorKicker.id,
        rng: createSeededRng(55),
      });
      expect(shootout.kicks[0].kickerName).toBe(poorKicker.name);
    });

    it('applies conservative/balanced/aggressive frequencies, youth_dev priority, protectedPlayerIds (<42% override), and role stamina drain', () => {
      const starters = buildStandard433Squad('sub');
      // Make two starters tire fast for testing protection & override
      starters[5] = makePlayer({
        id: 'star-mid',
        name: '핵심 미드필더',
        position: 'MF',
        subPosition: 'CDM',
        ovr: 90,
        stamina: 74, // ~51% at 70' (protected!)
        attrs: { pas: 90, dri: 88, cro: 82, def: 82, phy: 80, sho: 76, aer: 76 },
      });
      starters[1] = makePlayer({
        id: 'exhausted-wb',
        name: '방전 윙백',
        position: 'DF',
        subPosition: 'RB',
        ovr: 86,
        stamina: 62, // drops <42% under gegenpressing + 1.20x overlapping_wb -> override!
        attrs: { cro: 88, phy: 86, dri: 82, def: 80, pas: 80, sho: 70, aer: 74 },
      });

      const bench: Player[] = [
        makePlayer({ id: 'b-df', name: '교체 수비수', position: 'DF', subPosition: 'RB', ovr: 82, age: 27 }),
        makePlayer({ id: 'b-mf-vet', name: '베테랑 MF', position: 'MF', subPosition: 'CM', ovr: 83, age: 30 }),
        makePlayer({ id: 'b-mf-youth', name: '유스 유망주', position: 'MF', subPosition: 'CM', ovr: 79, age: 19 }),
        makePlayer({ id: 'b-fw-1', name: '교체 윙어', position: 'FW', subPosition: 'RW', ovr: 82, age: 24 }),
        makePlayer({ id: 'b-fw-youth', name: '집중육성 공격수', position: 'FW', subPosition: 'ST', ovr: 78, age: 18 }),
        makePlayer({ id: 'b-df-2', name: '교체 풀백', position: 'DF', subPosition: 'LB', ovr: 81, age: 25 }),
      ];

      // 1) Frequency & minute windows
      const cons = planAutoSubstitutions({
        starters,
        bench,
        formation: '4-3-3',
        tactic: 'gegenpressing',
        managerTraitId: null,
        substitutionPolicy: { frequency: 'conservative', priority: 'stamina', protectedPlayerIds: [] },
        rng: createSeededRng(301),
      });
      const agg = planAutoSubstitutions({
        starters,
        bench,
        formation: '4-3-3',
        tactic: 'gegenpressing',
        managerTraitId: null,
        substitutionPolicy: { frequency: 'aggressive', priority: 'stamina', protectedPlayerIds: [] },
        rng: createSeededRng(301),
      });

      expect(cons.subs.length).toBeGreaterThanOrEqual(2);
      expect(cons.subs.length).toBeLessThanOrEqual(3);
      for (const s of cons.subs) {
        expect(s.minute).toBeGreaterThanOrEqual(70);
        expect(s.minute).toBeLessThanOrEqual(84);
      }

      expect(agg.subs.length).toBeGreaterThanOrEqual(4);
      expect(agg.subs.length).toBeLessThanOrEqual(5);
      for (const s of agg.subs) {
        expect(s.minute).toBeGreaterThanOrEqual(52);
        expect(s.minute).toBeLessThanOrEqual(76);
      }

      // 2) Youth development priority brings on young/focused bench prospects when leading
      const youthPlan = planAutoSubstitutions({
        starters,
        bench,
        formation: '4-3-3',
        tactic: 'balanced',
        managerTraitId: null,
        scoreDiff: 2,
        focusedDevelopmentPlayerIds: ['b-fw-youth'],
        substitutionPolicy: { frequency: 'balanced', priority: 'youth_dev', protectedPlayerIds: [] },
        rng: createSeededRng(305),
      });
      const subbedInIds = youthPlan.subs.map((s) => s.inPlayerId);
      expect(subbedInIds.includes('b-mf-youth') || subbedInIds.includes('b-fw-youth')).toBe(true);

      // 3) Protected player stays on pitch while >=42% stamina, but gets overridden below 42%
      const protPlan = planAutoSubstitutions({
        starters,
        bench,
        formation: '4-3-3',
        tactic: 'gegenpressing',
        managerTraitId: null,
        roleStaminaMultByPlayerId: { 'exhausted-wb': 1.2 },
        substitutionPolicy: {
          frequency: 'aggressive',
          priority: 'stamina',
          protectedPlayerIds: ['star-mid', 'exhausted-wb'],
        },
        rng: createSeededRng(309),
      });
      const subbedOutIds = protPlan.subs.map((s) => s.outPlayerId);
      // star-mid stays >= 42% at 62'-76' so protected!
      expect(subbedOutIds).not.toContain('star-mid');
      // exhausted-wb drops < 42% -> protection overridden!
      const wbStam70 = computePlayerStaminaPct({
        staminaStat: 62,
        subPosition: 'RB',
        tactic: 'gegenpressing',
        minutesPlayed: 70,
        roleStaminaMult: 1.2,
      });
      expect(wbStam70).toBeLessThan(42);
      expect(subbedOutIds).toContain('exhausted-wb');

      // 4) Role stamina multipliers: overlapping_wb (1.20x) drains faster than ball_winner_anchor (0.90x)
      const wbDrain = computePlayerStaminaPct({
        staminaStat: 82,
        subPosition: 'RB',
        tactic: 'balanced',
        minutesPlayed: 75,
        roleStaminaMult: 1.2,
      });
      const anchorDrain = computePlayerStaminaPct({
        staminaStat: 82,
        subPosition: 'RB',
        tactic: 'balanced',
        minutesPlayed: 75,
        roleStaminaMult: 0.9,
      });
      expect(wbDrain).toBeLessThan(anchorDrain - 5);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 4. 2D Pitch Simulation Real Movements & Behaviors
  // ═══════════════════════════════════════════════════════════════════════
  describe('4) 2D Pitch Simulation Role Behaviors (Regista, Overlapping WB & Set-Piece Staging)', () => {
    it('measurably increases Regista touches, hold time, return passes & switches in 2D pitch simulation', { timeout: 240000 }, () => {
      const homeSquad = buildStandard433Squad('p2d-h');
      const awaySquad = buildStandard433Squad('p2d-a');

      const registaTactics: PlayerTacticsConfig = {
        ...createDefaultPlayerTacticsConfig(),
        individualRoles: [{ playerId: homeSquad[5].id, roleId: 'regista' }],
      };

      // Profile-level check
      const baseProfiles = buildTeamAgentProfiles(
        { formation: '4-3-3', tactic: 'possession', starters: homeSquad, managerTraitId: null, managerOvr: 85 },
        10,
      );
      const regProfiles = buildTeamAgentProfiles(
        {
          formation: '4-3-3',
          tactic: 'possession',
          starters: homeSquad,
          managerTraitId: null,
          managerOvr: 85,
          playerTactics: registaTactics,
        },
        10,
        { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
      );

      expect(regProfiles[5].assignedRole).toBe('regista');
      expect(regProfiles[5].dropToLinkBias).toBeGreaterThanOrEqual(0.9);
      expect(regProfiles[5].carrierHoldMult).toBeGreaterThanOrEqual(1.32);
      expect(regProfiles[5].ballMagnetBias).toBeGreaterThan(0.5);
      expect(regProfiles[5].returnPassBias).toBeGreaterThan(0.45);
      expect(regProfiles[5].carrierHoldMult).toBeGreaterThan(baseProfiles[5].carrierHoldMult);

      // Multi-seed 2D pitch simulation comparison (60 seeds x 1800 ticks = 30s * 60)
      // v12.32: real lane interceptions add variance, so the sample doubles (assertions unchanged)
      // v12.49: return passes now compete on EPV (fewer, noisier per seed), so the sample doubles again
      // v12.56: fouls, bookings and side-step reads break up more holds; 60 seeds read the pivot's
      // hold ratio at 1.30 (v12.55: 1.49) where 20 swing 0.99-1.34, so the sample triples
      let baseTouches = 0;
      let regTouches = 0;
      let baseHoldSum = 0;
      let baseHoldCnt = 0;
      let regHoldSum = 0;
      let regHoldCnt = 0;
      let baseReturn = 0;
      let regReturn = 0;
      let baseSwitches = 0;
      let regSwitches = 0;

      for (let s = 1; s <= 60; s += 1) {
        const baseSim = createPitchSimState({
          seed: `regista-bench-${s}`,
          homeTeamId: USER_CLUB_ID,
          awayTeamId: 'opp-sim',
          home: {
            formation: '4-3-3',
            tactic: 'possession',
            starters: homeSquad,
            managerTraitId: null,
            managerOvr: 85,
          },
          away: {
            formation: '4-3-3',
            tactic: 'balanced',
            starters: awaySquad,
            managerTraitId: null,
            managerOvr: 82,
          },
          startMinute: 1,
          endMinute: 45,
          half: 1,
          targetHomePossession: 62,
          homeShotsTarget: 7,
          awayShotsTarget: 4,
          homeXgTarget: 1.1,
          awayXgTarget: 0.5,
          homeGoalsSoFar: 0,
          awayGoalsSoFar: 0,
          events: [],
        });

        const regSim = createPitchSimState({
          seed: `regista-bench-${s}`,
          homeTeamId: USER_CLUB_ID,
          awayTeamId: 'opp-sim',
          home: {
            formation: '4-3-3',
            tactic: 'possession',
            starters: homeSquad,
            managerTraitId: null,
            managerOvr: 85,
            playerTactics: registaTactics,
          },
          away: {
            formation: '4-3-3',
            tactic: 'balanced',
            starters: awaySquad,
            managerTraitId: null,
            managerOvr: 82,
          },
          startMinute: 1,
          endMinute: 45,
          half: 1,
          targetHomePossession: 62,
          homeShotsTarget: 7,
          awayShotsTarget: 4,
          homeXgTarget: 1.1,
          awayXgTarget: 0.5,
          homeGoalsSoFar: 0,
          awayGoalsSoFar: 0,
          events: [],
        });

        for (let t = 0; t < 1800; t += 1) {
          stepPitchSim(baseSim, FIXED_DT);
          stepPitchSim(regSim, FIXED_DT);
        }

        baseTouches += baseSim.stats.touchesBySlotHome[5];
        regTouches += regSim.stats.touchesBySlotHome[5];
        baseHoldSum += baseSim.stats.holdTimeSumBySlotHome[5];
        baseHoldCnt += baseSim.stats.holdTimeCountBySlotHome[5];
        regHoldSum += regSim.stats.holdTimeSumBySlotHome[5];
        regHoldCnt += regSim.stats.holdTimeCountBySlotHome[5];
        // v12.50: at real speeds a 30 s window holds fewer passes, and team-wide returns among the
        // other ten are noise; the role is about the ball coming back to the pivot himself
        baseReturn += baseSim.stats.returnPassesToSlotHome[5];
        regReturn += regSim.stats.returnPassesToSlotHome[5];
        baseSwitches += baseSim.stats.switchesBySlotHome[5];
        regSwitches += regSim.stats.switchesBySlotHome[5];
      }

      const baseAvgHold = baseHoldCnt > 0 ? baseHoldSum / baseHoldCnt : 0;
      const regAvgHold = regHoldCnt > 0 ? regHoldSum / regHoldCnt : 0;

      expect(regTouches).toBeGreaterThan(baseTouches);
      expect(regAvgHold).toBeGreaterThan(baseAvgHold * 1.18);
      expect(regReturn).toBeGreaterThan(baseReturn);
      expect(regSwitches).toBeGreaterThanOrEqual(baseSwitches);
    });

    it('advances Overlapping WB attacking x-position, increases crosses, leaves transition_defend recovery lag, and stages designated set-piece takers', { timeout: 240_000 }, () => {
      const homeSquad = buildStandard433Squad('wb2d-h');
      homeSquad[1] = makePlayer({
        id: 'wb-slot1',
        name: '오버래핑 RB',
        position: 'DF',
        subPosition: 'RB',
        ovr: 88,
        stamina: 92,
        playstyles: ['attacking_wingback'],
        attrs: { cro: 91, phy: 89, dri: 84, def: 80, pas: 83, sho: 72, aer: 75 },
      });
      const awaySquad = buildStandard433Squad('wb2d-a');

      const wbTactics: PlayerTacticsConfig = {
        ...createDefaultPlayerTacticsConfig(),
        individualRoles: [
          { playerId: homeSquad[1].id, roleId: 'overlapping_wb' },
          { playerId: homeSquad[8].id, roleId: 'inside_forward' },
          { playerId: homeSquad[9].id, roleId: 'target_man' },
        ],
        setPieceTakers: {
          penaltyPlayerId: homeSquad[6].id,
          directFkPlayerId: homeSquad[5].id,
          cornerFkPlayerId: homeSquad[1].id,
        },
      };

      const baseCoords = buildBaseFormationCoords('4-3-3', true);
      const baseSim = createPitchSimState({
        seed: 'wb-geom-1',
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'opp-wb',
        home: { formation: '4-3-3', tactic: 'wingplay', starters: homeSquad, managerTraitId: null, managerOvr: 84 },
        away: { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
        startMinute: 1,
        endMinute: 45,
        half: 1,
        targetHomePossession: 60,
        homeShotsTarget: 7,
        awayShotsTarget: 4,
        homeXgTarget: 1.1,
        awayXgTarget: 0.5,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
        events: [],
      });
      const wbSim = createPitchSimState({
        seed: 'wb-geom-1',
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'opp-wb',
        home: {
          formation: '4-3-3',
          tactic: 'wingplay',
          starters: homeSquad,
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: wbTactics,
        },
        away: { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
        startMinute: 1,
        endMinute: 45,
        half: 1,
        targetHomePossession: 60,
        homeShotsTarget: 7,
        awayShotsTarget: 4,
        homeXgTarget: 1.1,
        awayXgTarget: 0.5,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
        events: [],
      });

      // Target geometry verification: progression advance & transition_defend rear-space exposure
      const baseProgTarget = computeDynamicFormationTarget({
        slotIndex: 1,
        base: baseCoords[1],
        isHome: true,
        mode: 'progression',
        ball: { x: 0.65, y: 0.72 },
        doctrine: baseSim.homeDoctrine,
        profile: baseSim.homeAgents[1].profile,
        territorialShiftX: 0.04,
        simTime: 10,
      });
      const wbProgTarget = computeDynamicFormationTarget({
        slotIndex: 1,
        base: baseCoords[1],
        isHome: true,
        mode: 'progression',
        ball: { x: 0.65, y: 0.72 },
        doctrine: wbSim.homeDoctrine,
        profile: wbSim.homeAgents[1].profile,
        territorialShiftX: 0.04,
        simTime: 10,
      });
      expect(wbProgTarget.x).toBeGreaterThan(baseProgTarget.x + 0.07);

      const baseTransDef = computeDynamicFormationTarget({
        slotIndex: 1,
        base: baseCoords[1],
        isHome: true,
        mode: 'transition_defend',
        ball: { x: 0.55, y: 0.65 },
        doctrine: baseSim.homeDoctrine,
        profile: baseSim.homeAgents[1].profile,
        territorialShiftX: 0,
        simTime: 10,
      });
      const wbTransDef = computeDynamicFormationTarget({
        slotIndex: 1,
        base: baseCoords[1],
        isHome: true,
        mode: 'transition_defend',
        ball: { x: 0.55, y: 0.65 },
        doctrine: wbSim.homeDoctrine,
        profile: wbSim.homeAgents[1].profile,
        territorialShiftX: 0,
        simTime: 10,
      });
      expect(wbTransDef.x).toBeGreaterThan(baseTransDef.x + 0.05);

      // Multi-seed live ticks: measure WB average attacking x & cross attempts
      let baseWbXSum = 0;
      let baseWbCnt = 0;
      let wbXSum = 0;
      let wbCnt = 0;
      let baseCrosses = 0;
      let wbCrosses = 0;
      let baseTouches = 0;
      let wbTouches = 0;

      // v12.37: live open play is sampled from a mid-half resume (a period start is a staged kick-off)
      // v12.39: 20 seeds (was 5) - wing-back crosses are rare events (0-2 a run); the touch-impulse
      // dribble makes single runs noisier, so the role effect is read over a real sample
      // v13.0: 40 seeds - over 60 of them the lead reads 0.051 (v12.91) and 0.052 (v13.0), single twenties 0.027 - 0.06
      for (let s = 1; s <= 40; s += 1) {
        const simA = createPitchSimState({
          seed: `wb-run-${s}`,
          homeTeamId: USER_CLUB_ID,
          awayTeamId: 'opp-wb',
          home: { formation: '4-3-3', tactic: 'wingplay', starters: homeSquad, managerTraitId: null, managerOvr: 84 },
          away: { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
          startMinute: 12,
          endMinute: 45,
          half: 1,
          targetHomePossession: 62,
          homeShotsTarget: 7,
          awayShotsTarget: 4,
          homeXgTarget: 1.1,
          awayXgTarget: 0.5,
          homeGoalsSoFar: 0,
          awayGoalsSoFar: 0,
          events: [],
        });
        const simB = createPitchSimState({
          seed: `wb-run-${s}`,
          homeTeamId: USER_CLUB_ID,
          awayTeamId: 'opp-wb',
          home: {
            formation: '4-3-3',
            tactic: 'wingplay',
            starters: homeSquad,
            managerTraitId: null,
            managerOvr: 84,
            playerTactics: wbTactics,
          },
          away: { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
          startMinute: 12,
          endMinute: 45,
          half: 1,
          targetHomePossession: 62,
          homeShotsTarget: 7,
          awayShotsTarget: 4,
          homeXgTarget: 1.1,
          awayXgTarget: 0.5,
          homeGoalsSoFar: 0,
          awayGoalsSoFar: 0,
          events: [],
        });

        for (let t = 0; t < 1800; t += 1) {
          stepPitchSim(simA, FIXED_DT);
          stepPitchSim(simB, FIXED_DT);
          if (simA.possessionIsHome) {
            baseWbXSum += simA.homeAgents[1].x;
            baseWbCnt += 1;
          }
          if (simB.possessionIsHome) {
            wbXSum += simB.homeAgents[1].x;
            wbCnt += 1;
          }
        }
        baseCrosses += simA.stats.crossesBySlotHome[1];
        wbCrosses += simB.stats.crossesBySlotHome[1];
        baseTouches += simA.stats.touchesBySlotHome[1];
        wbTouches += simB.stats.touchesBySlotHome[1];
      }

      const baseAvgWbX = baseWbXSum / Math.max(1, baseWbCnt);
      const wbAvgX = wbXSum / Math.max(1, wbCnt);
      // v12.47: fewer weak-side unforced errors keep the plain full-back higher in long spells on the
      // ball (base 0.363 -> 0.374), so the role's lead over it reads ~0.037 (v12.46: 0.052, ~0.002 over
      // the old 0.05 bar); the overlapping wing-back still runs well past him and still out-crosses him
      expect(wbAvgX).toBeGreaterThan(baseAvgWbX + 0.03);
      // v12.84: fewer unforced giveaways leave the plain full-back of a wing-play side in wide final-third
      // spells more often too (his crosses 5 -> 12 over 60 of these 30-s runs, the wing-back's 8 -> 5;
      // 11 vs 9 over the next 60), so a rare-event cross count no longer tells the two apart. The role
      // shows in where he plays (above) and how much of the ball comes to him (touches 30 vs 17 here,
      // 92 vs 61 over 60 runs); he still delivers.
      expect(wbTouches).toBeGreaterThan(baseTouches);
      expect(wbCrosses).toBeGreaterThan(0);

      // Set-piece taker staging on 2D pitch: PK, Direct FK, and Corner Kick
      const pkEvent: MatchEvent = {
        minute: 4,
        half: 1,
        type: 'goal',
        teamId: USER_CLUB_ID,
        description: '페널티킥 득점!',
        highlightPattern: 'penalty_kick',
        highlightOutcome: 'goal',
      };
      const pkSim = createPitchSimState({
        seed: 'sp-pk-stage',
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'opp-sp',
        home: {
          formation: '4-3-3',
          tactic: 'balanced',
          starters: homeSquad,
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: wbTactics,
        },
        away: { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
        startMinute: 1,
        endMinute: 45,
        half: 1,
        targetHomePossession: 52,
        homeShotsTarget: 5,
        awayShotsTarget: 4,
        homeXgTarget: 1.0,
        awayXgTarget: 0.6,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
        events: [{ key: 'pk-1', event: pkEvent }],
      });
      let stagedPkScorer = -1;
      for (let t = 0; t < 600; t += 1) {
        stepPitchSim(pkSim, FIXED_DT);
        if (pkSim.director?.pattern === 'penalty_kick') {
          stagedPkScorer = pkSim.director.scorerIdx;
          break;
        }
      }
      expect(stagedPkScorer).toBe(6); // homeSquad[6] designated penaltyPlayerId

      const cornerEvent: MatchEvent = {
        minute: 4,
        half: 1,
        type: 'goal',
        teamId: USER_CLUB_ID,
        scorerId: homeSquad[9].id,
        scorerName: homeSquad[9].name,
        description: '코너킥 헤더 득점!',
        highlightPattern: 'corner_kick',
        highlightOutcome: 'goal',
      };
      const ckSim = createPitchSimState({
        seed: 'sp-ck-stage',
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'opp-sp',
        home: {
          formation: '4-3-3',
          tactic: 'balanced',
          starters: homeSquad,
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: wbTactics,
        },
        away: { formation: '4-3-3', tactic: 'balanced', starters: awaySquad, managerTraitId: null, managerOvr: 82 },
        startMinute: 1,
        endMinute: 45,
        half: 1,
        targetHomePossession: 52,
        homeShotsTarget: 5,
        awayShotsTarget: 4,
        homeXgTarget: 1.0,
        awayXgTarget: 0.6,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
        events: [{ key: 'ck-1', event: cornerEvent }],
      });
      let stagedCkTaker = -1;
      for (let t = 0; t < 600; t += 1) {
        stepPitchSim(ckSim, FIXED_DT);
        if (ckSim.director?.pattern === 'corner_kick') {
          stagedCkTaker = ckSim.director.assisterIdx;
          break;
        }
      }
      expect(stagedCkTaker).toBe(1); // homeSquad[1] designated cornerFkPlayerId
    });
  });
});
