import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { resolveActiveBlockingModal } from '../engine/blockingModalGate';
import {
  generateWinterMarketSpecials,
  generateWinterMegaOffer,
} from '../engine/cashTransferEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { generateRoundNewsFeed } from '../engine/newsEngine';
import {
  appendSeasonOddsSnapshots,
  computeMvpOddsSnapshot,
  computeTitleOddsSnapshot,
  ensureSeasonOddsHistories,
} from '../engine/oddsEngine';
import { generateBigClubCashBids } from '../engine/offseasonEngine';
import { ensureUpcomingTransferHints } from '../engine/transferHintEngine';
import { ACADEMY_MAX_SLOTS } from '../engine/youthAcademyEngine';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
} from '../store/GameContext';
import type { GameState } from '../types/game';
import type { LeagueId } from '../types/league';
import {
  formatDecimal1,
  formatDecimal2,
  formatOddsMultiplier,
  formatOddsPct,
  formatSignedDelta1,
  round1,
  round2,
} from '../utils/numberFormat';

function buildDraftedLeagueState(leagueId: LeagueId = 'epl'): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId } });
  return st;
}

describe('v12.4.0: Float Guard, Live Odds Engine, Pre-Seeded Transfer Hints & Modal Gate', () => {
  it('1) Centralized numberFormat eradicates IEEE 754 float artifacts, -0.0, NaN, Infinity, and 0배', () => {
    // Classic IEEE 754 subtraction artifacts
    expect(round1(82.4 - 80.1)).toBe(2.3);
    expect(round1(0.3 - 0.1)).toBe(0.2);
    expect(round1(79.1 - 80.2)).toBe(-1.1);
    expect(round1(-0.0000001)).toBe(0);
    expect(Object.is(round1(-0.0), -0)).toBe(false);

    expect(formatDecimal1(2.29999999999999)).toBe('2.3');
    expect(formatDecimal1(-0.00000001)).toBe('0.0');
    expect(formatDecimal1(Number.NaN)).toBe('0.0');
    expect(formatDecimal1(Number.POSITIVE_INFINITY)).toBe('0.0');

    expect(formatSignedDelta1(2.29999999999999)).toBe('+2.3');
    expect(formatSignedDelta1(0.200000000000001)).toBe('+0.2');
    expect(formatSignedDelta1(-1.100000000000008)).toBe('-1.1');
    expect(formatSignedDelta1(-0.0)).toBe('—');
    expect(formatSignedDelta1(0.00000001, '0.0')).toBe('0.0');
    expect(formatSignedDelta1(Number.NaN)).toBe('—');

    expect(round2(1.6549999999)).toBe(1.65);
    expect(formatDecimal2(Number.NaN)).toBe('0.00');

    expect(formatOddsMultiplier(1.649999)).toBe('1.65배');
    expect(formatOddsMultiplier(0)).toBe('1.01배');
    expect(formatOddsMultiplier(Number.NaN)).toBe('1.01배');
    expect(formatOddsMultiplier(Number.POSITIVE_INFINITY)).toBe('1.01배');
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const formatted = formatOddsMultiplier(bad);
      expect(formatted).not.toContain('NaN');
      expect(formatted).not.toContain('Infinity');
      expect(formatted).not.toBe('0배');
      expect(formatted).not.toBe('0.00배');
    }
    expect(formatOddsPct(18.54999)).toBe('18.5%');
    expect(formatOddsPct(Number.NaN)).toBe('0.1%');
  });

  it('2) Title Odds & MVP Odds accumulate cleanly from 0R through simulated rounds with zero NaN/Infinity/0배 and always include user team/player', () => {
    let st = buildDraftedLeagueState('epl');
    expect(st.season).not.toBeNull();

    // 0R kickoff title odds snapshot must already be seeded on SELECT_LEAGUE
    const initTitleHistory = st.season!.titleOddsHistory ?? [];
    expect(initTitleHistory.length).toBe(1);
    expect(initTitleHistory[0].round).toBe(0);
    expect(initTitleHistory[0].entries.some((e) => e.isUser)).toBe(true);

    // Advance until 5 league rounds have completed (cup rounds may interleave)
    let guard = 0;
    while (st.season!.currentRound < 5 && guard < 15) {
      guard += 1;
      st = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
      if (st.season?.managerEvents?.activeEvent) {
        const firstChoice = st.season.managerEvents.activeEvent.choices[0];
        if (firstChoice) {
          st = gameReducer(st, {
            type: 'RESOLVE_MANAGER_EVENT',
            payload: { choiceId: firstChoice.id },
          });
          st = gameReducer(st, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
        }
      }
      if (st.season?.managerEvents?.lastResolution) {
        st = gameReducer(st, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
      }
      if (st.season?.pendingInjuryAlerts && st.season.pendingInjuryAlerts.length > 0) {
        st = gameReducer(st, { type: 'DISMISS_INJURY_ALERTS' });
        st = gameReducer(st, { type: 'AUTO_OPTIMIZE_LINEUP' });
      }
      if (st.season?.pendingAwakeningAlerts && st.season.pendingAwakeningAlerts.length > 0) {
        st = gameReducer(st, { type: 'DISMISS_AWAKENING_ALERT' });
      }
      if (st.season?.pendingPremonitionAlerts && st.season.pendingPremonitionAlerts.length > 0) {
        st = gameReducer(st, { type: 'DISMISS_PREMONITION_ALERT' });
      }
      if (st.season?.tacticalAdaptation?.pendingAlert) {
        st = gameReducer(st, { type: 'DISMISS_ADAPTATION_ALERT' });
      }
    }
    const season = st.season!;
    expect(season.currentRound).toBe(5);

    const titleHistory = season.titleOddsHistory ?? [];
    const mvpHistory = season.mvpOddsHistory ?? [];
    expect(titleHistory.length).toBeGreaterThanOrEqual(6); // 0R + 1R..5R
    expect(mvpHistory.length).toBeGreaterThanOrEqual(5); // 1R..5R

    for (const snap of titleHistory) {
      expect(snap.entries.length).toBeGreaterThanOrEqual(4);
      expect(snap.entries.some((e) => e.isUser)).toBe(true);
      for (const entry of snap.entries) {
        expect(Number.isFinite(entry.decimalOdds)).toBe(true);
        expect(Number.isFinite(entry.probabilityPct)).toBe(true);
        expect(entry.decimalOdds).toBeGreaterThanOrEqual(1.01);
        expect(entry.decimalOdds).toBeLessThanOrEqual(500);
        expect(entry.probabilityPct).toBeGreaterThanOrEqual(0.1);
        expect(entry.probabilityPct).toBeLessThanOrEqual(99.9);
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toContain('NaN');
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toBe('0.00배');
      }
    }

    for (const snap of mvpHistory) {
      expect(snap.entries.length).toBeGreaterThanOrEqual(4);
      expect(snap.entries.some((e) => e.isUserPlayer)).toBe(true);
      for (const entry of snap.entries) {
        expect(Number.isFinite(entry.decimalOdds)).toBe(true);
        expect(Number.isFinite(entry.probabilityPct)).toBe(true);
        expect(entry.decimalOdds).toBeGreaterThanOrEqual(1.01);
        expect(entry.decimalOdds).toBeLessThanOrEqual(500);
        expect(entry.probabilityPct).toBeGreaterThanOrEqual(0.1);
        expect(entry.probabilityPct).toBeLessThanOrEqual(99.9);
      }
    }

    // Even when user team is artificially placed dead last (20th), user team is STILL included
    const bottomStandings = [...season.standings].map((row, idx) =>
      row.teamId === USER_CLUB_ID
        ? { ...row, points: 0, won: 0, drawn: 0, lost: 10, goalDifference: -28 }
        : { ...row, points: 30 - idx, won: 9, drawn: 1, lost: 0 },
    );
    const forcedSnap = computeTitleOddsSnapshot({
      round: 10,
      totalRounds: season.totalRounds,
      clubs: season.clubs,
      standings: bottomStandings,
      userTeamId: USER_CLUB_ID,
    });
    expect(forcedSnap.entries.some((e) => e.teamId === USER_CLUB_ID && e.isUser)).toBe(true);

    // Direct MVP snapshot check
    const mvpSnap = computeMvpOddsSnapshot({
      round: season.currentRound,
      totalRounds: season.totalRounds,
      allPlayerStats: season.allPlayerStats,
      aiRosters: season.aiRosters,
      clubs: season.clubs,
      standings: season.standings,
      userStarters: st.starters,
      userBench: st.bench,
      userTeamId: USER_CLUB_ID,
    });
    expect(mvpSnap.entries.some((e) => e.isUserPlayer)).toBe(true);
  });

  it('3) Pre-seeded 14~18R (20-team) & 12~16R (18-team) hints match actual 19R/17R winter bargains, mega offers, and news 100%', () => {
    const cases: Array<{ leagueId: LeagueId; seedRound: number; windowRound: number }> = [
      { leagueId: 'epl', seedRound: 15, windowRound: 19 },
      { leagueId: 'bundesliga', seedRound: 13, windowRound: 17 },
    ];

    for (const { leagueId, seedRound, windowRound } of cases) {
      const base = buildDraftedLeagueState(leagueId);
      const seededSeason = {
        ...base.season!,
        currentRound: seedRound,
      };

      const hints = ensureUpcomingTransferHints({
        season: seededSeason,
        starters: base.starters,
        bench: base.bench,
      });
      expect(hints).not.toBeNull();
      expect(hints!.windowType).toBe('winter');
      expect(hints!.targetWindowRound).toBe(windowRound);
      expect(hints!.seededBargains.length).toBeGreaterThanOrEqual(2);
      expect(hints!.seededMegaOffer).not.toBeNull();

      // News engine at seedRound must produce rumor articles referencing the exact seeded bargain player
      const seasonWithHints = {
        ...seededSeason,
        upcomingTransferHints: hints,
      };
      const feedAtSeed = generateRoundNewsFeed({
        prevFeed: undefined,
        leagueId,
        seasonNumber: 1,
        round: seedRound,
        totalRounds: seededSeason.totalRounds,
        competition: 'league',
        userClubName: base.userClub.name,
        formation: base.formation,
        activeTactic: seededSeason.defaultTactic,
        clubs: seededSeason.clubs,
        aiRosters: seededSeason.aiRosters,
        standings: seededSeason.standings,
        transferWindows: seededSeason.transferWindows,
        completedWindows: seededSeason.transferMarket.completedWindows,
        lastUserMatch: null,
        fixtures: seededSeason.fixtures,
        starters: base.starters,
        bench: base.bench,
        allPlayerStats: seededSeason.allPlayerStats,
        upcomingTransferHints: hints,
      });
      const seededBargainNames = hints!.seededBargains.map((b) => b.playerName);
      expect(
        feedAtSeed.items.some((item) =>
          seededBargainNames.some((n) => item.headline.includes(n) || item.body.includes(n)),
        ),
      ).toBe(true);

      // At windowRound - 2, mega offer rumor must appear with the exact target player & buying club
      const feedBeforeWindow = generateRoundNewsFeed({
        prevFeed: feedAtSeed,
        leagueId,
        seasonNumber: 1,
        round: windowRound - 2,
        totalRounds: seededSeason.totalRounds,
        competition: 'league',
        userClubName: base.userClub.name,
        formation: base.formation,
        activeTactic: seededSeason.defaultTactic,
        clubs: seededSeason.clubs,
        aiRosters: seededSeason.aiRosters,
        standings: seededSeason.standings,
        transferWindows: seededSeason.transferWindows,
        completedWindows: seededSeason.transferMarket.completedWindows,
        lastUserMatch: null,
        fixtures: seededSeason.fixtures,
        starters: base.starters,
        bench: base.bench,
        allPlayerStats: seededSeason.allPlayerStats,
        upcomingTransferHints: hints,
      });
      expect(
        feedBeforeWindow.items.some(
          (item) =>
            item.headline.includes(hints!.seededMegaOffer!.targetPlayerName) &&
            item.headline.includes(hints!.seededMegaOffer!.buyingClubName),
        ),
      ).toBe(true);

      // Actual 19R/17R winter specials & mega offer must 100% honor the pre-seeded IDs
      const specials = generateWinterMarketSpecials({
        season: seasonWithHints,
        starters: base.starters,
        bench: base.bench,
        userRank: 4,
      });
      const actualBargainIds = new Set(
        specials.winterBargainPool.map((b) => b.player.id),
      );
      for (const seeded of hints!.seededBargains) {
        expect(actualBargainIds.has(seeded.playerId)).toBe(true);
      }

      const actualMega = generateWinterMegaOffer({
        season: seasonWithHints,
        starters: base.starters,
        bench: base.bench,
      });
      expect(actualMega).not.toBeNull();
      expect(actualMega!.player.id).toBe(hints!.seededMegaOffer!.targetPlayerId);
      expect(actualMega!.buyingClub.id).toBe(hints!.seededMegaOffer!.buyingClubId);
    }

    // Summer 33~37R hint aligns 100% with offseason generateBigClubCashBids
    const eplBase = buildDraftedLeagueState('epl');
    const summerHints = ensureUpcomingTransferHints({
      season: { ...eplBase.season!, currentRound: 35 },
      starters: eplBase.starters,
      bench: eplBase.bench,
    });
    expect(summerHints).not.toBeNull();
    expect(summerHints!.windowType).toBe('summer');
    expect(summerHints!.seededMegaOffer).not.toBeNull();

    const summerBids = generateBigClubCashBids({
      squad: [...eplBase.starters, ...eplBase.bench],
      combinedStats: eplBase.season!.allPlayerStats,
      userLeagueId: 'epl',
      userLeagueClubs: eplBase.season!.clubs,
      otherLeagues: eplBase.season!.otherLeagues ?? {},
      seededSummerHint: summerHints!.seededMegaOffer,
    });
    expect(summerBids.length).toBeGreaterThanOrEqual(1);
    expect(summerBids[0].player.id).toBe(summerHints!.seededMegaOffer!.targetPlayerId);
    expect(summerBids[0].buyingClub.id).toBe(summerHints!.seededMegaOffer!.buyingClubId);
  });

  it('4) Single Active Modal Gate opens SeasonKickoffModal FIRST after draft (with 3 youth, zero FFP overlap) and MidSeasonReviewModal BEFORE Winter Market', () => {
    let st = buildDraftedLeagueState('epl');
    expect(st.season!.currentRound).toBe(0);
    expect(st.season!.academyYouth?.length).toBe(ACADEMY_MAX_SLOTS);
    expect(st.season!.pendingKickoffBriefing).toBe(true);

    // Force FFP Tier 1 opening notice simultaneously to prove zero overlap & strict priority
    const withFfp: GameState = {
      ...st,
      season: {
        ...st.season!,
        pendingFfpOpeningNotice: true,
        budgetState: {
          ...st.season!.budgetState!,
          ffpTier: 1,
        },
      },
    };
    const defaultFlags = {
      leagueFastSimRunning: false,
      uclFastSimRunning: false,
      quickSkipModalOpen: false,
      uclGroupSummaryOpen: false,
      liveOverlayOpen: false,
    };

    // Priority: Kickoff Briefing FIRST -> then FFP Opening Notice (never overlapping)
    expect(resolveActiveBlockingModal(withFfp, defaultFlags)).toBe(
      'season_kickoff_briefing',
    );

    const afterKickoffDismiss = gameReducer(withFfp, {
      type: 'DISMISS_KICKOFF_BRIEFING',
    });
    expect(afterKickoffDismiss.season!.pendingKickoffBriefing).toBe(false);
    expect(resolveActiveBlockingModal(afterKickoffDismiss, defaultFlags)).toBe(
      'ffp_opening_notice',
    );

    // Mid-Season Review gate at 19R winter opening: must precede Staff Coach Hire & Transfer Market
    const atMidSeason: GameState = {
      ...afterKickoffDismiss,
      season: {
        ...afterKickoffDismiss.season!,
        currentRound: 19,
        pendingFfpOpeningNotice: false,
        pendingMidSeasonReview: true,
        midSeasonReviewShown: true,
        staffCoach: {
          hiredCoachId: null,
          pendingSelection: true,
          offeredCoachIds: ['sys_tactical_mastery', 'line_attack', 'tactic_possession'],
          completed: false,
        },
        transferMarket: {
          ...afterKickoffDismiss.season!.transferMarket,
          isOpen: true,
        },
      },
    };
    expect(resolveActiveBlockingModal(atMidSeason, defaultFlags)).toBe(
      'mid_season_review',
    );

    const afterMidDismiss = gameReducer(atMidSeason, {
      type: 'DISMISS_MID_SEASON_REVIEW',
    });
    expect(afterMidDismiss.season!.pendingMidSeasonReview).toBe(false);
    expect(resolveActiveBlockingModal(afterMidDismiss, defaultFlags)).toBe(
      'staff_coach_hire',
    );

    // Simulating match 1 also auto-clears pendingKickoffBriefing so post-match modals never get blocked
    st = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    expect(st.season!.pendingKickoffBriefing).toBe(false);
  });

  it('5) Legacy saves missing titleOddsHistory, mvpOddsHistory, and upcomingTransferHints safely hydrate with zero crash', () => {
    const base = buildDraftedLeagueState('epl');
    const legacy = JSON.parse(JSON.stringify(base)) as GameState;
    delete legacy.season!.titleOddsHistory;
    delete legacy.season!.mvpOddsHistory;
    delete legacy.season!.upcomingTransferHints;
    delete legacy.season!.pendingKickoffBriefing;
    delete legacy.season!.pendingMidSeasonReview;
    delete legacy.season!.recentMarketNewsCues;

    // Direct engine fallback
    const hydrated = ensureSeasonOddsHistories({
      season: legacy.season!,
      userStarters: legacy.starters,
      userBench: legacy.bench,
    });
    expect(hydrated.titleOddsHistory.length).toBeGreaterThanOrEqual(1);
    expect(hydrated.titleOddsHistory[0].entries.some((e) => e.isUser)).toBe(true);

    // appendSeasonOddsSnapshots on legacy season works seamlessly
    const appended = appendSeasonOddsSnapshots({
      season: legacy.season!,
      userStarters: legacy.starters,
      userBench: legacy.bench,
    });
    expect(appended.titleOddsHistory.length).toBeGreaterThanOrEqual(1);

    // Full localStorage save loader compatibility
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    const mockStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, v),
      removeItem: (k: string) => storageMap.delete(k),
      clear: () => storageMap.clear(),
    };
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: mockStorage },
    });
    try {
      storageMap.set('football_draft_game_state_v5', JSON.stringify(legacy));
      const loaded = loadSavedGameState();
      expect(loaded.season).not.toBeNull();
      expect(loaded.season!.leagueId).toBe('epl');
      expect(
        ensureSeasonOddsHistories({
          season: loaded.season!,
          userStarters: loaded.starters,
          userBench: loaded.bench,
        }).titleOddsHistory.length,
      ).toBeGreaterThanOrEqual(1);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
