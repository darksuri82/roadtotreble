import { describe, expect, it } from 'vitest';
import { getClubManager } from '../data/aiManagers';
import { FORMATIONS } from '../data/formations';
import {
  evaluateManagerFitDetail,
  evaluateManagerTeamEffect,
  JOKER_ASSIST_BOOST_SUPER_SUB,
  JOKER_SCORER_BOOST_DEFAULT,
  JOKER_SCORER_BOOST_SUPER_SUB,
  MANAGER_TRAITS,
  TOTAL_FOOTBALL_MAX_LINE_LIFT,
} from '../data/managerTraits';
import { pickChainAssister, pickChainScorer } from '../engine/attackChainEngine';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { buildAiClubRoster, getLeagueById } from '../engine/dataLoader';
import { simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import { evaluatePositionFit } from '../engine/positionEngine';
import {
  planAutoSubstitutions,
  SUPER_SUB_AUTO_MIN_SUBS,
} from '../engine/staminaEngine';
import {
  COACH_ADAPTATION_MITIGATION,
  computePitchCounterSeverity,
  evaluateAiPreMatchCounter,
  evaluateTacticalExposure,
  EXPOSURE_DANGER_THRESHOLD,
  EXPOSURE_WARNING_THRESHOLD,
  getExposureKeepMultiplier,
  MAX_COMBINED_EXPOSURE_MITIGATION,
  TOTAL_FOOTBALL_COUNTER_DAMAGE_REDUCTION,
  TOTAL_FOOTBALL_EXPOSURE_MITIGATION,
} from '../engine/tacticalAdaptationEngine';
import type {
  FormationId,
  ManagerTraitId,
  TacticalHistoryEntry,
} from '../types/game';
import type { Fixture, TacticId } from '../types/league';
import type { Player, PlaystyleId } from '../types/player';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeXI(opts: {
  ovr?: number;
  multiCount?: number;
  playstyles?: PlaystyleId[];
}): Player[] {
  const slots = FORMATIONS['4-3-3'].slots;
  const ovr = opts.ovr ?? 84;
  const multiCount = opts.multiCount ?? 0;
  return slots.map((slot, idx) => ({
    id: `v115-p-${idx}`,
    name: `V115-${idx}`,
    position: slot.position,
    // Outfield slots 1..multiCount become 3-position multi players
    mainPositions:
      idx >= 1 && idx <= multiCount
        ? [slot.subPosition, 'CM', 'RB']
        : [slot.subPosition],
    secondaryPositions: [],
    ovr,
    nationality: '잉글랜드',
    nationalityCode: 'GB',
    leagueId: 'epl',
    club: 'FC Test',
    att: slot.position === 'FW' ? ovr + 1 : ovr - 4,
    mid: slot.position === 'MF' ? ovr + 1 : ovr - 3,
    def: slot.position === 'DF' || slot.position === 'GK' ? ovr + 1 : ovr - 6,
    stamina: 82,
    playstyles: opts.playstyles ?? [],
    scoutNote: '',
    isLegend: false,
  }));
}

function repeatHistory(
  formation: FormationId,
  tactic: TacticId,
  count: number,
): TacticalHistoryEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    formation,
    tactic,
    round: i + 1,
    competition: 'league' as const,
  }));
}

describe('v11.5 manager trait rebalance', () => {
  describe('total_football: opponent-analysis resistance', () => {
    it('slows tactical exposure buildup by 38% at every streak length and never reaches danger alone', () => {
      expect(TOTAL_FOOTBALL_EXPOSURE_MITIGATION).toBeGreaterThanOrEqual(0.35);
      expect(TOTAL_FOOTBALL_EXPOSURE_MITIGATION).toBeLessThanOrEqual(0.4);

      for (let streak = 1; streak <= 12; streak += 1) {
        const history = repeatHistory('4-3-3', 'possession', streak);
        const base = evaluateTacticalExposure({
          history,
          formation: '4-3-3',
          tactic: 'possession',
        });
        const tf = evaluateTacticalExposure({
          history,
          formation: '4-3-3',
          tactic: 'possession',
          managerTraitId: 'total_football',
        });
        expect(tf.rawExposureScore).toBe(base.rawExposureScore);
        expect(tf.exposureScore).toBe(
          Math.round(base.rawExposureScore * (1 - TOTAL_FOOTBALL_EXPOSURE_MITIGATION)),
        );
        expect(tf.mitigatedByManager).toBe(true);
        expect(tf.tier).not.toBe('danger');
      }

      const h8 = repeatHistory('4-3-3', 'possession', 8);
      const base8 = evaluateTacticalExposure({ history: h8, formation: '4-3-3', tactic: 'possession' });
      const tf8 = evaluateTacticalExposure({
        history: h8,
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: 'total_football',
      });
      expect(base8.exposureScore).toBeGreaterThanOrEqual(EXPOSURE_DANGER_THRESHOLD);
      expect(base8.exposureScore).toBe(76);
      expect(tf8.exposureScore).toBe(47);

      // Warning tier entry is pushed back from 5 to 8 consecutive identical matches
      const tf7 = evaluateTacticalExposure({
        history: repeatHistory('4-3-3', 'possession', 7),
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: 'total_football',
      });
      expect(tf7.exposureScore).toBeLessThan(EXPOSURE_WARNING_THRESHOLD);
    });

    it('caps stacking with the tactical mastery coach at -60% combined', () => {
      expect(getExposureKeepMultiplier(null, null)).toBe(1);
      expect(getExposureKeepMultiplier('sys_tactical_mastery', null)).toBeCloseTo(
        1 - COACH_ADAPTATION_MITIGATION,
        6,
      );
      expect(getExposureKeepMultiplier(null, 'total_football')).toBeCloseTo(0.62, 6);
      // Uncapped multiplicative stack would be 0.55 * 0.62 = 0.341 (-65.9%)
      expect(getExposureKeepMultiplier('sys_tactical_mastery', 'total_football')).toBeCloseTo(
        1 - MAX_COMBINED_EXPOSURE_MITIGATION,
        6,
      );

      const h8 = repeatHistory('4-3-3', 'possession', 8);
      const coachOnly = evaluateTacticalExposure({
        history: h8,
        formation: '4-3-3',
        tactic: 'possession',
        staffCoachId: 'sys_tactical_mastery',
      });
      const both = evaluateTacticalExposure({
        history: h8,
        formation: '4-3-3',
        tactic: 'possession',
        staffCoachId: 'sys_tactical_mastery',
        managerTraitId: 'total_football',
      });
      expect(coachOnly.exposureScore).toBe(42);
      expect(both.exposureScore).toBe(30);
      expect(both.exposureScore).toBeGreaterThanOrEqual(
        Math.round(76 * (1 - MAX_COMBINED_EXPOSURE_MITIGATION)),
      );
    });

    it('recovers faster when varying only the formation or only the tactic', () => {
      const h8 = repeatHistory('4-3-3', 'possession', 8);
      for (const variation of [
        { formation: '4-2-3-1' as FormationId, tactic: 'possession' as TacticId },
        { formation: '4-3-3' as FormationId, tactic: 'counter' as TacticId },
      ]) {
        const base = evaluateTacticalExposure({ history: h8, ...variation });
        const tf = evaluateTacticalExposure({
          history: h8,
          ...variation,
          managerTraitId: 'total_football',
        });
        expect(base.rawExposureScore).toBeGreaterThan(0);
        // Residual raw exposure halved, then -38% on top
        expect(tf.rawExposureScore).toBeLessThanOrEqual(
          Math.ceil(base.rawExposureScore * 0.5) + 1,
        );
        expect(tf.exposureScore).toBeLessThan(base.exposureScore * 0.4);
      }
    });

    it('takes 40% less damage from an opponent counter at identical exposure', () => {
      expect(TOTAL_FOOTBALL_COUNTER_DAMAGE_REDUCTION).toBe(0.4);
      const exposure = evaluateTacticalExposure({
        history: repeatHistory('4-3-3', 'possession', 8),
        formation: '4-3-3',
        tactic: 'possession',
      });
      const common = {
        exposure,
        userTactic: 'possession' as TacticId,
        aiDefaultTactic: 'balanced' as TacticId,
        aiManager: { ovr: 91, traitId: 'tiki_taka' as ManagerTraitId, preferredTactics: [] },
        rng: () => 0.1,
      };
      const base = evaluateAiPreMatchCounter(common);
      const tf = evaluateAiPreMatchCounter({
        ...common,
        userManagerTraitId: 'total_football',
      });

      expect(base.counterStrength).toBeGreaterThan(0.9);
      // The opponent still attempts the counter, it just bites less
      expect(tf.counterStrength).toBe(base.counterStrength);
      expect(tf.overrideAiTactic).toBe(base.overrideAiTactic);

      const keys = [
        'userAttPenalty',
        'userMidPenalty',
        'userDefPenalty',
        'aiXgBonus',
        'userXgPenalty',
        'aiOppXgPenalty',
        'possessionPenalty',
        'matchupOvrPenalty',
      ] as const;
      for (const k of keys) {
        expect(Math.abs(base[k])).toBeGreaterThan(0);
        expect(tf[k]).toBeCloseTo(base[k] * 0.6, 1);
        expect(Math.abs(tf[k])).toBeLessThan(Math.abs(base[k]));
      }

      expect(computePitchCounterSeverity(76, 91, 'total_football')).toBeCloseTo(
        computePitchCounterSeverity(76, 91) * 0.6,
        2,
      );
    });

    it('loses far less xG than a normal manager when repeating one pattern against an elite tactician (skip-sim path)', () => {
      const epl = getLeagueById('epl');
      const opp = [...epl.clubs].sort(
        (a, b) => getClubManager(b).ovr - getClubManager(a).ovr,
      )[0];
      expect(getClubManager(opp).ovr).toBeGreaterThanOrEqual(85);
      const oppRoster = buildAiClubRoster(opp, 'epl');
      const userBase = epl.clubs.find((c) => c.id !== opp.id)!;
      const userStarters = buildAiClubRoster(userBase, 'epl').slice(0, 11);
      const userClub = {
        ...userBase,
        id: USER_CLUB_ID,
        name: 'User FC',
        shortName: 'USR',
        isUser: true,
      };
      const chem = calculateChemistry('4-3-3', userStarters, 'possession', null);
      const ratings = calculateTeamRatings(
        '4-3-3',
        userStarters,
        chem.total,
        null,
        chem.slotSynergies,
        'possession',
      );
      const fixture: Fixture = {
        id: 'v115-tf',
        round: 9,
        homeTeamId: USER_CLUB_ID,
        awayTeamId: opp.id,
        played: false,
      };
      const xgPair = (
        traitId: ManagerTraitId,
        history: TacticalHistoryEntry[] | undefined,
        seed: number,
      ) => {
        const res = simulateMatch(
          fixture,
          userClub,
          opp,
          userStarters,
          oppRoster,
          {
            userClubId: USER_CLUB_ID,
            formation: '4-3-3',
            tactic: 'possession',
            starters: userStarters,
            bench: [],
            ratings,
            chemistry: chem.total,
            slotSynergies: chem.slotSynergies,
            managerTraitId: traitId,
            tacticalHistory: history,
          },
          makeSeededRng(seed),
        );
        return { user: res.homeXg, opp: res.awayXg };
      };

      const history = repeatHistory('4-3-3', 'possession', 8);
      const normalClean = xgPair('big_game_hunter', undefined, 7);
      const normalRead = xgPair('big_game_hunter', history, 7);
      const tfClean = xgPair('total_football', undefined, 7);
      const tfRead = xgPair('total_football', history, 7);

      const normalSwing =
        normalClean.user - normalRead.user + (normalRead.opp - normalClean.opp);
      const tfSwing = tfClean.user - tfRead.user + (tfRead.opp - tfClean.opp);

      expect(normalSwing).toBeGreaterThan(0.3);
      // v12.67: the read barely moves total football either way - the opposing manager's switch to the
      // textbook counter tactic can even cost his own squad a little more than the shrunken penalty gives
      // (-0.09 xG with the EA FC 27 rosters), so the check is on the size of the swing
      expect(Math.abs(tfSwing)).toBeLessThan(normalSwing * 0.4);
    });
  });

  describe('total_football: multi-position bonus & position penalties', () => {
    it('gives +0.35 A·M·D per 3+-position starter up to +2.1 at 6 players', () => {
      expect(TOTAL_FOOTBALL_MAX_LINE_LIFT).toBe(2.1);
      const one = evaluateManagerTeamEffect({
        traitId: 'total_football',
        starters: makeXI({ multiCount: 1 }),
      });
      expect(one.matchedCount).toBe(1);
      expect(one.baseAttDelta).toBeCloseTo(0.35, 2);
      expect(one.baseMidDelta).toBeCloseTo(0.35, 2);
      expect(one.baseDefDelta).toBeCloseTo(0.35, 2);

      const six = evaluateManagerTeamEffect({
        traitId: 'total_football',
        starters: makeXI({ multiCount: 6 }),
      });
      expect(six.baseAttDelta).toBeCloseTo(2.1, 2);

      const eight = evaluateManagerTeamEffect({
        traitId: 'total_football',
        starters: makeXI({ multiCount: 8 }),
      });
      expect(eight.baseDefDelta).toBeCloseTo(2.1, 2);

      const detail = evaluateManagerFitDetail({
        traitId: 'total_football',
        starters: makeXI({ multiCount: 6 }),
      });
      expect(detail?.perPlayerStepLabel).toContain('+0.35');
      expect(detail?.milestones.at(-1)?.attDelta).toBeCloseTo(2.1, 2);
      expect(MANAGER_TRAITS.total_football.effectSummary).toContain('+0.35/명');
      expect(MANAGER_TRAITS.total_football.effectSummary).toContain('-38%');
    });

    it('relaxes position mismatch penalties to 0 / -1 / -4 (GK mismatch stays -15)', () => {
      const mid = {
        ovr: 85,
        mainPositions: ['CM' as const],
        secondaryPositions: ['CAM' as const],
      };
      expect(evaluatePositionFit(mid, 'CAM').penalty).toBe(-3);
      expect(evaluatePositionFit(mid, 'CDM').penalty).toBe(-6);
      expect(evaluatePositionFit(mid, 'ST').penalty).toBe(-15);
      expect(evaluatePositionFit(mid, 'CAM', 'total_football').penalty).toBe(0);
      expect(evaluatePositionFit(mid, 'CDM', 'total_football').penalty).toBe(-1);
      expect(evaluatePositionFit(mid, 'ST', 'total_football').penalty).toBe(-4);
      expect(evaluatePositionFit(mid, 'GK', 'total_football').penalty).toBe(-15);
    });
  });

  describe('buffed bottom-tier traits', () => {
    it('midfield_maestro converts midfield control into xG +0.08 / opponent xG -0.06 at 6 players', () => {
      const full = evaluateManagerTeamEffect({
        traitId: 'midfield_maestro',
        starters: makeXI({ playstyles: ['box_to_box'] }),
      });
      expect(full.baseMidDelta).toBeCloseTo(3.0, 2);
      expect(full.possessionBonus).toBeCloseTo(6, 2);
      expect(full.xgBonus).toBeCloseTo(0.08, 2);
      expect(full.oppXgPenalty).toBeCloseTo(0.06, 2);

      const none = evaluateManagerTeamEffect({
        traitId: 'midfield_maestro',
        starters: makeXI({}),
      });
      expect(none.xgBonus).toBe(0);
      expect(none.oppXgPenalty).toBe(0);
    });

    it('underdog_killer fires in near-even matches and has stronger low tiers', () => {
      const starters = makeXI({});
      const at = (gap: number) =>
        evaluateManagerTeamEffect({
          traitId: 'underdog_killer',
          starters,
          userAvgOvr: 84,
          oppAvgOvr: 84 + gap,
        });

      const clearFavourite = at(-2);
      expect(clearFavourite.isSituationalActive).toBe(false);
      expect(clearFavourite.situationalAttDelta).toBe(0);

      const nearEven = at(-1);
      expect(nearEven.isSituationalActive).toBe(true);
      expect(nearEven.situationalAttDelta).toBeCloseTo(1.2, 2);
      expect(nearEven.xgBonus).toBe(0);

      const even = at(0);
      expect(even.situationalMidDelta).toBeCloseTo(2.0, 2);
      expect(even.oppXgPenalty).toBeCloseTo(0.05, 2);

      const underdog = at(3);
      expect(underdog.situationalDefDelta).toBeCloseTo(2.8, 2);
      expect(underdog.xgBonus).toBeCloseTo(0.06, 2);
      expect(underdog.oppXgPenalty).toBeCloseTo(0.1, 2);

      const giantKiller = at(6);
      expect(giantKiller.situationalAttDelta).toBeCloseTo(3.5, 2);
      expect(giantKiller.xgBonus).toBeCloseTo(0.16, 2);
      expect(giantKiller.oppXgPenalty).toBeCloseTo(0.12, 2);
    });

    it('halftime_wizard second-half adjustment is A/M/D +2.0/+1.7/+1.4 · xG +0.24 (auto-sim +1.2/+1.0/+0.9 · +0.16)', () => {
      const starters = makeXI({});
      const live = evaluateManagerTeamEffect({
        traitId: 'halftime_wizard',
        starters,
        isSecondHalf: true,
        halftimeAdjusted: true,
      });
      expect(live.halftimeTacticMultiplier).toBe(1.8);
      expect(live.situationalAttDelta).toBeCloseTo(2.0, 2);
      expect(live.situationalMidDelta).toBeCloseTo(1.7, 2);
      expect(live.situationalDefDelta).toBeCloseTo(1.4, 2);
      expect(live.xgBonus).toBeCloseTo(0.24, 2);

      const trailing = evaluateManagerTeamEffect({
        traitId: 'halftime_wizard',
        starters,
        isSecondHalf: true,
        halftimeAdjusted: true,
        trailingAtHalftime: true,
      });
      expect(trailing.situationalAttDelta).toBeCloseTo(3.0, 2);
      expect(trailing.xgBonus).toBeCloseTo(0.36, 2);

      const quick = evaluateManagerTeamEffect({
        traitId: 'halftime_wizard',
        starters,
        isFullMatchQuickSim: true,
      });
      expect(quick.isSituationalActive).toBe(true);
      expect(quick.situationalAttDelta).toBeCloseTo(1.2, 2);
      expect(quick.situationalMidDelta).toBeCloseTo(1.0, 2);
      expect(quick.situationalDefDelta).toBeCloseTo(0.9, 2);
      expect(quick.xgBonus).toBeCloseTo(0.16, 2);
    });
  });

  describe('super_sub in auto / skip simulations', () => {
    const epl = getLeagueById('epl');
    const userBase = epl.clubs[4];
    const oppClub = epl.clubs[9];
    const userStarters = buildAiClubRoster(userBase, 'epl').slice(0, 11);
    const oppRoster = buildAiClubRoster(oppClub, 'epl');
    // Bench: 7 outfield players borrowed from two other clubs (unique ids)
    const bench = [
      ...buildAiClubRoster(epl.clubs[12], 'epl').slice(1, 5),
      ...buildAiClubRoster(epl.clubs[14], 'epl').slice(7, 10),
    ];
    const benchIds = new Set(bench.map((p) => p.id));
    const userClub = {
      ...userBase,
      id: USER_CLUB_ID,
      name: 'User FC',
      shortName: 'USR',
      isUser: true,
    };

    it('plans earlier (55~77) and at least 4 automatic substitutions for super_sub', () => {
      for (let seed = 1; seed <= 40; seed += 1) {
        const joker = planAutoSubstitutions({
          starters: userStarters,
          bench,
          formation: '4-3-3',
          tactic: 'balanced',
          managerTraitId: 'super_sub',
          rng: makeSeededRng(seed),
        });
        expect(joker.subs.length).toBeGreaterThanOrEqual(SUPER_SUB_AUTO_MIN_SUBS);
        expect(joker.subs.length).toBeLessThanOrEqual(5);
        expect(joker.subs[0].minute).toBeLessThanOrEqual(57);
        for (const s of joker.subs) {
          expect(s.minute).toBeGreaterThanOrEqual(55);
          expect(s.minute).toBeLessThanOrEqual(77);
        }

        const normal = planAutoSubstitutions({
          starters: userStarters,
          bench,
          formation: '4-3-3',
          tactic: 'balanced',
          managerTraitId: 'direct_football',
          rng: makeSeededRng(seed),
        });
        expect(normal.subs.length).toBeGreaterThanOrEqual(3);
        for (const s of normal.subs) {
          expect(s.minute).toBeGreaterThanOrEqual(60);
          expect(s.minute).toBeLessThanOrEqual(82);
        }
      }
    });

    it('weights fresh substitutes more as scorers and assisters under super_sub', () => {
      expect(JOKER_SCORER_BOOST_SUPER_SUB).toBeGreaterThan(JOKER_SCORER_BOOST_DEFAULT);
      const roster = [...userStarters];
      const fresh = roster.filter((p) => p.position === 'FW').slice(0, 1);
      const freshIds = new Set(fresh.map((p) => p.id));
      const count = (boost: number) => {
        const rng = makeSeededRng(99);
        let hits = 0;
        for (let i = 0; i < 4000; i += 1) {
          const scorer = pickChainScorer({
            roster,
            route: 'through_ball',
            freshSubIds: freshIds,
            freshSubBoost: boost,
            rng,
          });
          if (freshIds.has(scorer.id)) hits += 1;
        }
        return hits;
      };
      expect(count(JOKER_SCORER_BOOST_SUPER_SUB)).toBeGreaterThan(
        count(JOKER_SCORER_BOOST_DEFAULT) * 1.05,
      );

      const creator = roster.filter((p) => p.position === 'MF').slice(0, 1);
      const creatorIds = new Set(creator.map((p) => p.id));
      const scorerId = fresh[0].id;
      const assistCount = (boost: number) => {
        const rng = makeSeededRng(123);
        let hits = 0;
        for (let i = 0; i < 4000; i += 1) {
          const a = pickChainAssister({
            roster,
            scorerId,
            route: 'through_ball',
            freshSubIds: creatorIds,
            freshSubBoost: boost,
            rng,
          });
          if (a && creatorIds.has(a.id)) hits += 1;
        }
        return hits;
      };
      expect(assistCount(JOKER_ASSIST_BOOST_SUPER_SUB)).toBeGreaterThan(
        assistCount(1.0) * 1.05,
      );
    });

    it('raises xG and bench goal/assist involvement in skipped full-match sims (300 seeded matches per trait)', () => {
      const chem = calculateChemistry('4-3-3', userStarters, 'balanced', null);
      const ratings = calculateTeamRatings(
        '4-3-3',
        userStarters,
        chem.total,
        null,
        chem.slotSynergies,
        'balanced',
      );

      const run = (traitId: ManagerTraitId) => {
        const rng = makeSeededRng(20260115);
        let userXg = 0;
        let userGoals = 0;
        let benchGoals = 0;
        let benchAssists = 0;
        let subEvents = 0;
        let firstSubMinuteSum = 0;
        const matches = 300;
        for (let i = 0; i < matches; i += 1) {
          const isHome = i % 2 === 0;
          const fixture: Fixture = {
            id: `v115-ss-${traitId}-${i}`,
            round: (i % 38) + 1,
            homeTeamId: isHome ? USER_CLUB_ID : oppClub.id,
            awayTeamId: isHome ? oppClub.id : USER_CLUB_ID,
            played: false,
          };
          const res = simulateMatch(
            fixture,
            isHome ? userClub : oppClub,
            isHome ? oppClub : userClub,
            isHome ? userStarters : oppRoster,
            isHome ? oppRoster : userStarters,
            {
              userClubId: USER_CLUB_ID,
              formation: '4-3-3',
              tactic: 'balanced',
              starters: userStarters,
              bench,
              ratings,
              chemistry: chem.total,
              slotSynergies: chem.slotSynergies,
              managerTraitId: traitId,
              allowAutoSubs: true,
            },
            rng,
          );
          userXg += isHome ? res.homeXg : res.awayXg;
          userGoals += isHome ? res.homeGoals : res.awayGoals;
          const subs = res.events.filter((e) => e.type === 'sub' && e.isUserTeam && e.subInName);
          subEvents += subs.length;
          firstSubMinuteSum += Math.min(...subs.map((e) => e.minute));
          for (const e of res.events) {
            if (e.type !== 'goal' || !e.isUserTeam) continue;
            if (e.scorerId && benchIds.has(e.scorerId)) benchGoals += 1;
            if (e.assistId && benchIds.has(e.assistId)) benchAssists += 1;
          }
        }
        return {
          avgXg: userXg / matches,
          userGoals,
          benchGoals,
          benchAssists,
          avgSubs: subEvents / matches,
          avgFirstSubMinute: firstSubMinuteSum / matches,
        };
      };

      // Same squad, bench and ratings: only the manager trait differs (no trait-specific A·M·D for either)
      const normal = run('big_game_hunter');
      const joker = run('super_sub');

      expect(normal.avgSubs).toBeGreaterThanOrEqual(3);
      expect(joker.avgSubs).toBeGreaterThanOrEqual(4);
      expect(joker.avgFirstSubMinute).toBeLessThan(normal.avgFirstSubMinute - 3);

      // Team xG: quick-sim joker bonus (+0.18 xG, A/M/D +1.0/+0.8/+0.6, joker OVR +3.0) must be present
      expect(joker.avgXg).toBeGreaterThan(normal.avgXg + 0.15);

      // Goal / assist impact of substitutes
      expect(normal.benchGoals).toBeGreaterThan(0);
      expect(joker.benchGoals / joker.userGoals).toBeGreaterThan(
        (normal.benchGoals / normal.userGoals) * 1.25,
      );
      expect(joker.benchGoals + joker.benchAssists).toBeGreaterThan(
        (normal.benchGoals + normal.benchAssists) * 1.25,
      );
    });
  });
});
