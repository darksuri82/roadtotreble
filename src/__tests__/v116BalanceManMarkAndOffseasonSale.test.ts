import { describe, expect, it } from 'vitest';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { getClubManager } from '../data/aiManagers';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  evaluateLiveTouchlineImpact,
  evaluateManMarkSuitability,
} from '../engine/matchEngine';
import {
  estimateOffseasonListingValuation,
  generateOffseasonListingCashOffers,
} from '../engine/offseasonEngine';
import { evaluateTeamTacticalProfile } from '../engine/unifiedTacticsEngine';
import type { Player, Position, SubPosition } from '../types/player';

function makePlayer(overrides: Partial<Player> & { id: string }): Player {
  const pos: Position = overrides.position ?? 'DF';
  const ovr = overrides.ovr ?? 84;
  const mainPositions: SubPosition[] =
    overrides.mainPositions ??
    (pos === 'GK' ? ['GK'] : pos === 'DF' ? ['CB'] : pos === 'MF' ? ['CDM'] : ['ST']);
  return {
    name: overrides.name ?? `Player ${overrides.id}`,
    position: pos,
    mainPositions,
    secondaryPositions: overrides.secondaryPositions ?? [],
    ovr,
    att: overrides.att ?? (pos === 'FW' ? ovr + 3 : ovr - 12),
    mid: overrides.mid ?? (pos === 'MF' ? ovr + 1 : ovr - 4),
    def: overrides.def ?? (pos === 'DF' || pos === 'GK' ? ovr + 3 : ovr - 18),
    stamina: overrides.stamina ?? 86,
    age: overrides.age ?? 25,
    club: overrides.club ?? 'Test FC',
    nationality: overrides.nationality ?? 'England',
    nationalityCode: overrides.nationalityCode ?? 'GB-ENG',
    leagueId: overrides.leagueId ?? 'epl',
    playstyles: overrides.playstyles ?? [],
    isLegend: overrides.isLegend ?? false,
    scoutNote: '',
    ...overrides,
  };
}

describe('v11.6 Man-Mark Suitability (DEF/PHY/STA), Zone Ceiling Calibration & Offseason Player Sale Listing', () => {
  it('ranks high-DEF/PHY ball-winning CDM/CB far above attacking players for 1v1 man-marking and yields stronger xG suppression', () => {
    const oppAce = makePlayer({
      id: 'opp-ace',
      name: 'Kylian Ace',
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 91,
      att: 93,
      mid: 82,
      def: 40,
      attrs: { sho: 92, pas: 82, dri: 93, cro: 78, def: 38, phy: 82, aer: 74 },
    });

    const eliteStopper = makePlayer({
      id: 'my-stopper',
      name: 'Rodri Stopper',
      position: 'MF',
      mainPositions: ['CDM'],
      ovr: 90,
      att: 74,
      mid: 88,
      def: 91,
      stamina: 91,
      playstyles: ['ball_winner'],
      attrs: { sho: 75, pas: 88, dri: 82, cro: 74, def: 92, phy: 91, aer: 86 },
    });

    const weakAttacker = makePlayer({
      id: 'my-winger',
      name: 'Fragile Winger',
      position: 'FW',
      mainPositions: ['RW'],
      ovr: 84,
      att: 87,
      mid: 80,
      def: 46,
      stamina: 74,
      playstyles: ['inverted_winger'],
      attrs: { sho: 84, pas: 79, dri: 89, cro: 82, def: 44, phy: 62, aer: 58 },
    });

    const stopperSuit = evaluateManMarkSuitability(eliteStopper, oppAce);
    const wingerSuit = evaluateManMarkSuitability(weakAttacker, oppAce);

    expect(stopperSuit.score).toBeGreaterThanOrEqual(78);
    expect(stopperSuit.tier).toBe('optimal');
    expect(wingerSuit.tier).toBe('poor');
    expect(stopperSuit.score).toBeGreaterThan(wingerSuit.score + 30);

    const userRoster = [eliteStopper, weakAttacker];
    const oppRoster = [
      oppAce,
      makePlayer({ id: 'opp-2', position: 'MF', ovr: 82 }),
      makePlayer({ id: 'opp-3', position: 'DF', ovr: 81 }),
    ];

    const stopperImpact = evaluateLiveTouchlineImpact({
      directives: {
        tempo: 'balanced',
        manMark: {
          markerPlayerId: eliteStopper.id,
          markerPlayerName: eliteStopper.name,
          targetPlayerId: oppAce.id,
          targetPlayerName: oppAce.name,
        },
      },
      userRoster,
      oppRoster,
      evalMinute: 65,
    });

    const wingerImpact = evaluateLiveTouchlineImpact({
      directives: {
        tempo: 'balanced',
        manMark: {
          markerPlayerId: weakAttacker.id,
          markerPlayerName: weakAttacker.name,
          targetPlayerId: oppAce.id,
          targetPlayerName: oppAce.name,
        },
      },
      userRoster,
      oppRoster,
      evalMinute: 65,
    });

    // Elite DEF/PHY marker suppresses target share & opponent team xG substantially more
    expect(stopperImpact.markedTargetMult).toBeLessThan(wingerImpact.markedTargetMult);
    expect(stopperImpact.oppXgPenalty).toBeGreaterThan(wingerImpact.oppXgPenalty);
    expect(stopperImpact.oppXgPenalty).toBeGreaterThanOrEqual(0.24);
    // And causes less defensive shape loss than pulling an attacker out of position
    expect(stopperImpact.defDelta).toBeGreaterThan(wingerImpact.defDelta);
    expect(stopperImpact.defDelta).toBeLessThan(0);
  });

  it('prevents boxCompactness and pressResistance from slamming into 99 ceiling across ordinary EPL clubs', () => {
    const epl = LEAGUES.find((l) => l.id === 'epl')!;
    let cappedBox = 0;
    let cappedPressRes = 0;
    for (const c of epl.clubs) {
      const roster = buildAiClubRoster(c, 'epl').slice(0, 11);
      const mgr = getClubManager(c);
      const prof = evaluateTeamTacticalProfile({
        starters: roster,
        formation: c.formation,
        tactic: c.defaultTactic,
        managerTraitId: mgr.traitId,
        managerOvr: mgr.ovr,
      });
      if (prof.boxCompactness >= 98) cappedBox += 1;
      if (prof.pressResistance >= 98) cappedPressRes += 1;
    }
    expect(cappedBox).toBeLessThanOrEqual(2);
    expect(cappedPressRes).toBeLessThanOrEqual(2);
  });

  it('estimates offseason player listing valuation and generates 0..3 cash-only offers (including authentic 0-offer outcomes)', () => {
    const epl = LEAGUES.find((l) => l.id === 'epl')!;
    const star = makePlayer({
      id: 'sale-star',
      name: 'Prime Striker',
      position: 'FW',
      mainPositions: ['ST'],
      ovr: 88,
      age: 25,
    });
    const agingBackup = makePlayer({
      id: 'sale-old',
      name: 'Aging Backup',
      position: 'DF',
      mainPositions: ['CB'],
      ovr: 74,
      age: 35,
    });

    const starVal = estimateOffseasonListingValuation(star);
    const oldVal = estimateOffseasonListingValuation(agingBackup);

    expect(starVal.marketValueM).toBeGreaterThan(oldVal.marketValueM);
    expect(starVal.expectedMaxM).toBeGreaterThan(starVal.expectedMinM);
    expect(starVal.offerChancePct).toBeGreaterThan(oldVal.offerChancePct);

    // Deterministic RNG = 0.99 guarantees 0 offers (no club interest)
    const zeroOffers = generateOffseasonListingCashOffers({
      player: star,
      combinedStats: {},
      userLeagueId: 'epl',
      userLeagueClubs: epl.clubs,
      otherLeagues: {},
      rng: () => 0.99,
    });
    expect(zeroOffers).toHaveLength(0);

    // Deterministic low RNG generates 1..3 sorted cash-only offers
    let tick = 0;
    const seq = [0.1, 0.2, 0.4, 0.6, 0.3, 0.7, 0.5];
    const cashOffers = generateOffseasonListingCashOffers({
      player: star,
      combinedStats: {},
      userLeagueId: 'epl',
      userLeagueClubs: epl.clubs,
      otherLeagues: {},
      rng: () => seq[tick++ % seq.length],
    });
    expect(cashOffers.length).toBeGreaterThanOrEqual(1);
    expect(cashOffers.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < cashOffers.length; i += 1) {
      expect(cashOffers[i - 1].offerCashM).toBeGreaterThanOrEqual(cashOffers[i].offerCashM);
    }
  });

  it('keeps release docs and What\'s New popup synced to CURRENT_APP_VERSION with a strict 5-update cap', () => {
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES.some((entry) => entry.version === 'v11.6.0')).toBe(true);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBeLessThanOrEqual(WHATS_NEW_MAX_UPDATES);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
  });
});
