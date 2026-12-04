import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { buildMidSeasonReviewAnalytics } from '../engine/midSeasonAnalytics';
import {
  computeBallonDorOddsSnapshot,
  computeUclTitleOddsSnapshot,
  ensureSeasonOddsHistories,
  ensureUclOddsHistories,
  formatMvpEntryRecordText,
  formatTitleEntryRecordText,
} from '../engine/oddsEngine';
import {
  compactGameStateForStorage,
  createInitialState,
  gameReducer,
} from '../store/GameContext';
import type { GameState, MvpOddsEntry, TitleOddsEntry } from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';
import { formatOddsMultiplier } from '../utils/numberFormat';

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

function dismissTransientModals(st: GameState): GameState {
  let cur = st;
  if (cur.season?.pendingKickoffBriefing) {
    cur = gameReducer(cur, { type: 'DISMISS_KICKOFF_BRIEFING' });
  }
  if (cur.season?.pendingFfpOpeningNotice) {
    cur = gameReducer(cur, { type: 'DISMISS_FFP_OPENING_NOTICE' });
  }
  if (cur.season?.pendingMidSeasonReview) {
    cur = gameReducer(cur, { type: 'DISMISS_MID_SEASON_REVIEW' });
  }
  if (cur.season?.managerEvents?.activeEvent) {
    const firstChoice = cur.season.managerEvents.activeEvent.choices[0];
    if (firstChoice) {
      cur = gameReducer(cur, {
        type: 'RESOLVE_MANAGER_EVENT',
        payload: { choiceId: firstChoice.id },
      });
    }
  }
  if (cur.season?.managerEvents?.lastResolution) {
    cur = gameReducer(cur, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
  }
  if (cur.season?.pendingInjuryAlerts && cur.season.pendingInjuryAlerts.length > 0) {
    cur = gameReducer(cur, { type: 'DISMISS_INJURY_ALERTS' });
    cur = gameReducer(cur, { type: 'AUTO_OPTIMIZE_LINEUP' });
  }
  if (cur.season?.pendingAwakeningAlerts && cur.season.pendingAwakeningAlerts.length > 0) {
    cur = gameReducer(cur, { type: 'DISMISS_AWAKENING_ALERT' });
  }
  if (cur.season?.pendingPremonitionAlerts && cur.season.pendingPremonitionAlerts.length > 0) {
    cur = gameReducer(cur, { type: 'DISMISS_PREMONITION_ALERT' });
  }
  if (cur.season?.tacticalAdaptation?.pendingAlert) {
    cur = gameReducer(cur, { type: 'DISMISS_ADAPTATION_ALERT' });
  }
  if (cur.season?.staffCoach?.pendingSelection && cur.season.staffCoach.offeredCoachIds.length > 0) {
    cur = gameReducer(cur, {
      type: 'HIRE_STAFF_COACH',
      payload: { coachId: cur.season.staffCoach.offeredCoachIds[0] },
    });
  }
  if (cur.season?.transferMarket.isOpen) {
    cur = gameReducer(cur, { type: 'TRANSFER_CLOSE_WINDOW' });
  }
  return cur;
}

function advanceLeagueToRound(
  initial: GameState,
  targetRound: number,
  onRoundReached?: (round: number, state: GameState) => void,
): GameState {
  let st = dismissTransientModals(initial);
  let lastRound = st.season?.currentRound ?? 0;
  let guard = 0;
  while (
    st.phase === 'season' &&
    st.season &&
    st.season.currentRound < targetRound &&
    guard < 90
  ) {
    guard += 1;
    st = dismissTransientModals(st);
    st = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    st = dismissTransientModals(st);
    const curRound = st.season?.currentRound ?? lastRound;
    if (curRound > lastRound) {
      lastRound = curRound;
      onRoundReached?.(curRound, st);
    }
  }
  return st;
}

describe('v12.6.0 Patch B: Past-Round Odds Snapshots, UCL & Ballon dOr Odds, Mid-Season Broadcast Analytics', () => {
  it('1) Preserves exact 16R standings (W/D/L/pts/rank/GD) and player stats (matches/G/A/rating) inside a 30R odds history', () => {
    let st = buildDraftedLeagueState('epl');
    let capturedR16Row: {
      rank: number;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      points: number;
      gd: number;
    } | null = null;
    let capturedR16MvpPlayer: {
      playerId: string;
      appearances: number;
      goals: number;
      assists: number;
      avgRating: number;
    } | null = null;

    st = advanceLeagueToRound(st, 30, (round, curState) => {
      if (round === 16 && curState.season) {
        const idx = curState.season.standings.findIndex(
          (r) => r.teamId === USER_CLUB_ID,
        );
        const row = curState.season.standings[idx];
        capturedR16Row = {
          rank: idx + 1,
          played: row.played,
          won: row.won,
          drawn: row.drawn,
          lost: row.lost,
          points: row.points,
          gd: row.goalDifference,
        };
        const r16MvpSnap = curState.season.mvpOddsHistory?.find((s) => s.round === 16);
        const leadEntry = r16MvpSnap?.entries[0];
        if (leadEntry) {
          const rawStat = curState.season.allPlayerStats[leadEntry.playerId];
          if (rawStat) {
            capturedR16MvpPlayer = {
              playerId: rawStat.playerId,
              appearances: rawStat.appearances,
              goals: rawStat.goals,
              assists: rawStat.assists,
              avgRating: Math.round(rawStat.avgRating * 100) / 100,
            };
          }
        }
      }
    });

    expect(st.season).not.toBeNull();
    expect(st.season!.currentRound).toBe(30);
    expect(capturedR16Row).not.toBeNull();
    expect(capturedR16MvpPlayer).not.toBeNull();

    const titleHistory = st.season!.titleOddsHistory ?? [];
    const mvpHistory = st.season!.mvpOddsHistory ?? [];
    const snap16Title = titleHistory.find((s) => s.round === 16);
    const snap30Title = titleHistory.find((s) => s.round === 30);
    expect(snap16Title).toBeDefined();
    expect(snap30Title).toBeDefined();

    // User entry at 16R MUST exactly match 16R actual standings, NOT 30R!
    const user16 = snap16Title!.entries.find((e) => e.isUser)!;
    const user30 = snap30Title!.entries.find((e) => e.isUser)!;
    expect(user16).toBeDefined();
    expect(user30).toBeDefined();
    expect(user16.rank).toBe(capturedR16Row!.rank);
    expect(user16.played).toBe(16);
    expect(user16.wins).toBe(capturedR16Row!.won);
    expect(user16.draws).toBe(capturedR16Row!.drawn);
    expect(user16.losses).toBe(capturedR16Row!.lost);
    expect(user16.points).toBe(capturedR16Row!.points);
    expect(user16.goalDiff).toBe(capturedR16Row!.gd);
    expect(user30.played).toBe(30);
    expect(user16.played).not.toBe(user30.played);

    const formatted16 = formatTitleEntryRecordText(user16, 16);
    expect(formatted16).toContain(`${capturedR16Row!.rank}위`);
    expect(formatted16).toContain(
      `${capturedR16Row!.won}승 ${capturedR16Row!.drawn}무 ${capturedR16Row!.lost}패`,
    );
    expect(formatted16).toContain(`승점 ${capturedR16Row!.points}`);

    // 0R snapshot must display pre-season expectation
    const snap0 = titleHistory.find((s) => s.round === 0)!;
    expect(formatTitleEntryRecordText(snap0.entries[0], 0)).toContain('개막 전 예상');

    // MVP 16R snapshot must preserve 16R matches/goals/assists/avgRating (NOT mutated to 30R!)
    const snap16Mvp = mvpHistory.find((s) => s.round === 16)!;
    const mvp16Entry = snap16Mvp.entries.find(
      (e) => e.playerId === capturedR16MvpPlayer!.playerId,
    )!;
    expect(mvp16Entry).toBeDefined();
    expect(mvp16Entry.matches).toBe(capturedR16MvpPlayer!.appearances);
    expect(mvp16Entry.goals).toBe(capturedR16MvpPlayer!.goals);
    expect(mvp16Entry.assists).toBe(capturedR16MvpPlayer!.assists);
    expect(mvp16Entry.avgRating).toBeCloseTo(capturedR16MvpPlayer!.avgRating, 2);
    expect(mvp16Entry.matches!).toBeLessThanOrEqual(16);
    expect(formatMvpEntryRecordText(mvp16Entry, 16)).toContain(`${mvp16Entry.matches}경기`);

    // Standard storage compaction MUST keep 16R intact
    const compacted = compactGameStateForStorage(st);
    expect(compacted.season?.titleOddsHistory?.some((s) => s.round === 16)).toBe(true);
    expect(compacted.season?.mvpOddsHistory?.some((s) => s.round === 16)).toBe(true);

    // Legacy save formatting fallback (missing wins/draws/losses/matches) never crashes
    const legacyTitleEntry: TitleOddsEntry = {
      teamId: 'legacy-1',
      teamName: 'Legacy FC',
      shortName: 'LFC',
      primaryColor: '#10b981',
      isUser: true,
      rank: 2,
      points: 35,
      probabilityPct: 24.5,
      decimalOdds: 3.88,
      deltaProbPct: 1.2,
      deltaOdds: -0.2,
    };
    expect(formatTitleEntryRecordText(legacyTitleEntry, 16)).toBe('2위 · 승점 35');

    const legacyMvpEntry: MvpOddsEntry = {
      playerId: 'legacy-p1',
      playerName: 'Legacy Ace',
      teamId: 'legacy-1',
      teamName: 'Legacy FC',
      teamShortName: 'LFC',
      teamPrimaryColor: '#10b981',
      position: 'FW',
      isUserPlayer: true,
      avgRating: 7.65,
      goals: 12,
      assists: 4,
      momCount: 3,
      probabilityPct: 18.2,
      decimalOdds: 5.23,
      deltaProbPct: 0.5,
      deltaOdds: -0.1,
    };
    expect(formatMvpEntryRecordText(legacyMvpEntry, 16)).toContain('12골 4도움');
  }, 25000);

  it('2) Accumulates UCL Title Odds & Ballon dOr Odds across League Phase -> Knockout -> Final with 0% for eliminated teams and zero NaN/Infinity/0배', () => {
    let st = buildDraftedLeagueState('epl');
    // Finish full 38R regular season
    st = advanceLeagueToRound(st, 38);
    expect(st.phase).toBe('season_end');
    expect(st.season).not.toBeNull();

    // Force user club to rank 1 so UCL participation is guaranteed deterministically
    const forcedStandings = [...st.season!.standings].sort((a, b) =>
      a.teamId === USER_CLUB_ID ? -1 : b.teamId === USER_CLUB_ID ? 1 : b.points - a.points,
    );
    st = {
      ...st,
      season: {
        ...st.season!,
        standings: forcedStandings,
        ucl: null,
      },
    };

    // Enter 36-team UCL -> seeds opening snapshot (step 0)
    st = gameReducer(st, { type: 'ENTER_UCL_MODE' });
    expect(st.phase).toBe('ucl');
    expect(st.season!.ucl).not.toBeNull();
    expect(st.season!.uclTitleOddsHistory?.length).toBeGreaterThanOrEqual(1);
    expect(st.season!.ballonDorOddsHistory?.length).toBeGreaterThanOrEqual(1);

    // Fast-sim League Phase (MD1..MD8) -> should accumulate multiple MD snapshots
    st = gameReducer(st, { type: 'SIMULATE_UCL_LEAGUE_PHASE_TO_END' });
    expect(st.season!.ucl!.leaguePhaseRound).toBe(8);
    expect(st.season!.uclTitleOddsHistory!.length).toBeGreaterThanOrEqual(8);
    expect(st.season!.ballonDorOddsHistory!.length).toBeGreaterThanOrEqual(8);

    // Fast-sim remaining knockout rounds (PO -> R16 -> QF -> SF -> Final -> Completed)
    st = gameReducer(st, { type: 'SIMULATE_UCL_TO_END' });
    expect(st.season!.ucl!.completed).toBe(true);

    const uclHist = st.season!.uclTitleOddsHistory ?? [];
    const ballonHist = st.season!.ballonDorOddsHistory ?? [];
    // Must have opening + MD1..MD8 + knockout stages + final/completed
    expect(uclHist.length).toBeGreaterThanOrEqual(12);
    expect(ballonHist.length).toBeGreaterThanOrEqual(12);

    for (const snap of uclHist) {
      expect(snap.entries.length).toBeGreaterThanOrEqual(5);
      expect(snap.entries.some((e) => e.isUser)).toBe(true);
      for (const entry of snap.entries) {
        expect(Number.isFinite(entry.decimalOdds)).toBe(true);
        expect(Number.isFinite(entry.probabilityPct)).toBe(true);
        expect(entry.decimalOdds).toBeGreaterThanOrEqual(1.01);
        expect(entry.decimalOdds).toBeLessThanOrEqual(500);
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toContain('NaN');
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toContain('Infinity');
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toBe('0.00배');
        if (entry.isEliminated) {
          expect(entry.probabilityPct).toBe(0);
        } else {
          expect(entry.probabilityPct).toBeGreaterThan(0);
        }
      }
    }

    // Final completed snapshot: champion has 100% (1.01배), all eliminated entries have 0%
    const finalUclSnap = uclHist[uclHist.length - 1];
    const champId = st.season!.ucl!.championTeamId!;
    const champEntry = finalUclSnap.entries.find((e) => e.teamId === champId);
    expect(champEntry).toBeDefined();
    expect(champEntry!.probabilityPct).toBe(100);
    expect(champEntry!.isEliminated).toBe(false);
    for (const e of finalUclSnap.entries) {
      if (e.teamId !== champId) {
        expect(e.isEliminated).toBe(true);
        expect(e.probabilityPct).toBe(0);
      }
    }

    // Direct check: eliminated club in knockout stage always gets probabilityPct === 0
    const directFinalSnap = computeUclTitleOddsSnapshot({
      ucl: st.season!.ucl!,
      userTeamId: USER_CLUB_ID,
      topCount: 36,
    });
    const eliminatedEntries = directFinalSnap.entries.filter((e) => e.teamId !== champId);
    expect(eliminatedEntries.length).toBe(35);
    for (const elim of eliminatedEntries) {
      expect(elim.isEliminated).toBe(true);
      expect(elim.probabilityPct).toBe(0);
      expect(Number.isFinite(elim.decimalOdds)).toBe(true);
      expect(elim.decimalOdds).toBeGreaterThanOrEqual(1.01);
    }

    // Ballon d'Or history integrity checks
    for (const snap of ballonHist) {
      expect(snap.entries.length).toBeGreaterThanOrEqual(5);
      expect(snap.entries.some((e) => e.isUserPlayer)).toBe(true);
      for (const entry of snap.entries) {
        expect(Number.isFinite(entry.decimalOdds)).toBe(true);
        expect(Number.isFinite(entry.probabilityPct)).toBe(true);
        expect(entry.decimalOdds).toBeGreaterThanOrEqual(1.01);
        expect(entry.decimalOdds).toBeLessThanOrEqual(500);
        expect(entry.probabilityPct).toBeGreaterThanOrEqual(0.1);
        expect(entry.stageLabel).toBeTruthy();
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toContain('NaN');
        expect(formatOddsMultiplier(entry.decimalOdds)).not.toBe('0.00배');
      }
    }

    // Legacy save fallback for missing UCL/Ballon d'Or histories
    const legacyUclSeason = {
      ...st.season!,
      uclTitleOddsHistory: undefined,
      ballonDorOddsHistory: undefined,
    };
    const fallback = ensureUclOddsHistories({
      season: legacyUclSeason,
      userStarters: st.starters,
      userBench: st.bench,
    });
    expect(fallback.uclTitleOddsHistory.length).toBe(1);
    expect(fallback.ballonDorOddsHistory.length).toBe(1);

    // Direct Ballon d'Or snapshot check
    const directBallon = computeBallonDorOddsSnapshot({
      ucl: st.season!.ucl!,
      userLeagueStandings: st.season!.standings,
      userLeagueClubs: st.season!.clubs,
      leaguePlayerStats: st.season!.allPlayerStats,
      cupPlayerStats: st.season!.cupPlayerStats,
      uclPlayerStats: st.season!.uclPlayerStats,
      cup: st.season!.cup,
      otherLeagues: st.season!.otherLeagues,
      userStarters: st.starters,
      userBench: st.bench,
    });
    expect(directBallon.entries.length).toBeGreaterThanOrEqual(5);
    expect(directBallon.entries.some((e) => e.isUserPlayer)).toBe(true);
  }, 25000);

  it('3) Mid-Season Broadcast analytics (overachiever, underachiever big club, 4 team mini-awards, landscape) works safely for both 20-team (EPL) and 18-team (Bundesliga) leagues', () => {
    const leagues: Array<{ leagueId: LeagueId; halfRound: number; expectedSize: number; relStart: number }> = [
      { leagueId: 'epl', halfRound: 19, expectedSize: 20, relStart: 18 },
      { leagueId: 'bundesliga', halfRound: 17, expectedSize: 18, relStart: 16 },
    ];

    for (const cfg of leagues) {
      let st = buildDraftedLeagueState(cfg.leagueId);
      st = advanceLeagueToRound(st, cfg.halfRound);
      expect(st.season).not.toBeNull();
      expect(st.season!.currentRound).toBe(cfg.halfRound);

      const filledStarters = st.starters.filter((p): p is Player => p !== null);
      const chem = calculateChemistry(
        st.formation,
        filledStarters,
        st.season!.defaultTactic,
        st.manager.traitId,
      );
      const ratings = calculateTeamRatings(
        st.formation,
        filledStarters,
        chem.total,
        st.manager.traitId,
        chem.slotSynergies,
        st.season!.defaultTactic,
      );
      const { titleOddsHistory } = ensureSeasonOddsHistories({
        season: st.season!,
        userStarters: st.starters,
        userBench: st.bench,
        userTeamOvrOverride: ratings.ovr,
      });

      const analytics = buildMidSeasonReviewAnalytics({
        state: st,
        ratings,
        titleOddsHistory,
      });

      expect(analytics).not.toBeNull();
      expect(analytics!.leagueSize).toBe(cfg.expectedSize);
      expect(analytics!.played).toBe(cfg.halfRound);
      expect(['S', 'A', 'B', 'C', 'D']).toContain(analytics!.grade);
      expect(Number.isFinite(analytics!.ppg)).toBe(true);
      expect(Number.isFinite(analytics!.goalsPerMatch)).toBe(true);
      expect(Number.isFinite(analytics!.concededPerMatch)).toBe(true);

      // Home + Away played must equal total played
      expect(
        analytics!.homeRecord.played + analytics!.awayRecord.played,
      ).toBe(cfg.halfRound);

      // 4 Mini-Awards must all populate safely
      expect(analytics!.teamAwards.mvp).not.toBeNull();
      expect(analytics!.teamAwards.topScorer).not.toBeNull();
      expect(analytics!.teamAwards.topAssister).not.toBeNull();
      expect(analytics!.teamAwards.spotlightYouth).not.toBeNull();

      // League landscape & relegation boundary must match 20-team vs 18-team
      expect(analytics!.leagueLandscape.relegationStartRank).toBe(cfg.relStart);
      expect(analytics!.leagueLandscape.titleTop3.length).toBe(3);
      expect(analytics!.leagueLeaders.topScorers.length).toBe(3);
      expect(analytics!.leagueLeaders.topAssisters.length).toBe(3);
      expect(analytics!.leagueLeaders.topRatings.length).toBe(3);

      // 3 Hot Stories must all generate cleanly with valid ranks
      expect(analytics!.hotStories.biggestOverachiever).not.toBeNull();
      expect(analytics!.hotStories.biggestUnderachiever).not.toBeNull();
      expect(analytics!.hotStories.signatureMatch).not.toBeNull();
      expect(analytics!.hotStories.biggestOverachiever!.actualRank).toBeGreaterThanOrEqual(1);
      expect(analytics!.hotStories.biggestOverachiever!.actualRank).toBeLessThanOrEqual(cfg.expectedSize);
      expect(analytics!.hotStories.biggestUnderachiever!.actualRank).toBeGreaterThanOrEqual(1);
      expect(analytics!.hotStories.biggestUnderachiever!.actualRank).toBeLessThanOrEqual(cfg.expectedSize);

      // Winter Strategy diagnostics cover all 4 positions
      expect(analytics!.winterStrategy.positionDiagnostics.length).toBe(4);
      expect(analytics!.winterStrategy.priorityPosition).not.toBeNull();
    }
  }, 25000);

  it('7) Bulk sims (SIMULATE_TO_NEXT_TRANSFER & SKIP_TO_SEASON_END) record EVERY round 0R..38R and normal save keeps all rounds lossless', () => {
    let st = buildDraftedLeagueState('epl');
    st = dismissTransientModals(st);

    // Play 1R manually, then bulk-sim directly to Winter Transfer Window (19R)
    st = gameReducer(st, {
      type: 'SIMULATE_ONE_FAST_ROUND',
      payload: { stopAtTransfer: false },
    });
    st = dismissTransientModals(st);
    st = gameReducer(st, { type: 'SIMULATE_TO_NEXT_TRANSFER' });

    const midRound = st.season!.currentRound;
    expect(midRound).toBeGreaterThanOrEqual(2);
    const midTitleRounds = (st.season!.titleOddsHistory ?? []).map((s) => s.round);
    const midMvpRounds = (st.season!.mvpOddsHistory ?? []).map((s) => s.round);
    for (let r = 0; r <= midRound; r += 1) {
      expect(midTitleRounds).toContain(r);
      expect(midMvpRounds).toContain(r);
    }

    // Clear blocking modals (including winter transfer) and skip to season end (38R)
    st = dismissTransientModals(st);
    st = gameReducer(st, { type: 'SKIP_TO_SEASON_END' });

    const finalTitleRounds = (st.season!.titleOddsHistory ?? []).map((s) => s.round);
    const finalMvpRounds = (st.season!.mvpOddsHistory ?? []).map((s) => s.round);
    for (let r = 0; r <= st.season!.totalRounds; r += 1) {
      expect(finalTitleRounds).toContain(r);
      expect(finalMvpRounds).toContain(r);
    }

    // Normal storage compaction preserves every single round 0R..38R without dropping odd rounds
    const compacted = compactGameStateForStorage(st);
    const savedTitleRounds = (compacted.season?.titleOddsHistory ?? []).map((s) => s.round);
    const savedMvpRounds = (compacted.season?.mvpOddsHistory ?? []).map((s) => s.round);
    expect(savedTitleRounds.length).toBe(st.season!.totalRounds + 1);
    expect(savedMvpRounds.length).toBe(st.season!.totalRounds + 1);
  }, 25000);
});
