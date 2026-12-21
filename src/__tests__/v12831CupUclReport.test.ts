import { describe, expect, it } from 'vitest';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { MatchResult } from '../types/league';
import type { PostMatchTacticsGrowthReport } from '../types/tactics';
import { findStoredMatchReport, isReportForMatch } from '../utils/tacticsReportMatch';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import matchDetailSrc from '../components/common/MatchDetailModal.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import { isInReleaseWindow, RELEASE_LATEST } from './releaseWindow';

function buildCareerWithFocalPoint(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  // a focal point makes every match write a tactics report
  const striker =
    st.starters.find((p) => p && p.position === 'FW') ??
    st.starters.find((p) => p && p.position !== 'GK');
  st = gameReducer(st, {
    type: 'SET_FOCAL_POINT',
    payload: { playerId: striker!.id, mode: 'finish' },
  });
  return st;
}

function dismissBlockers(st: GameState): GameState {
  let cur = st;
  for (let i = 0; i < 6; i += 1) {
    const s = cur.season;
    if (!s) return cur;
    if (s.pendingKickoffBriefing) cur = gameReducer(cur, { type: 'DISMISS_KICKOFF_BRIEFING' });
    else if (s.pendingFfpOpeningNotice) cur = gameReducer(cur, { type: 'DISMISS_FFP_OPENING_NOTICE' });
    else if (s.pendingMidSeasonReview) cur = gameReducer(cur, { type: 'DISMISS_MID_SEASON_REVIEW' });
    else if (s.managerEvents?.activeEvent) {
      cur = gameReducer(cur, {
        type: 'RESOLVE_MANAGER_EVENT',
        payload: { choiceId: s.managerEvents.activeEvent.choices[0].id },
      });
    } else if (s.managerEvents?.lastResolution) {
      cur = gameReducer(cur, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });
    } else if ((s.pendingInjuryAlerts?.length ?? 0) > 0) {
      cur = gameReducer(cur, { type: 'DISMISS_INJURY_ALERTS' });
      cur = gameReducer(cur, { type: 'AUTO_OPTIMIZE_LINEUP' });
    } else if (s.transferMarket.isOpen) {
      cur = gameReducer(cur, { type: 'TRANSFER_CLOSE_WINDOW' });
    } else return cur;
  }
  return cur;
}

const report = (over: Partial<PostMatchTacticsGrowthReport>): PostMatchTacticsGrowthReport => ({
  round: 8,
  competition: 'cup',
  resonanceTone: 'neutral',
  resonanceSummary: '',
  resonanceXgDelta: 0,
  statGains: [],
  pressureEvents: [],
  playstyleUnlocks: [],
  ...over,
});

const match = (over: Partial<MatchResult>): MatchResult =>
  ({ fixtureId: 'fa-r16-0', round: 1, competition: 'cup', ...over }) as MatchResult;

describe('v12.83.1 cup · UCL tactics report and the UCL 감독·효과 tab', () => {
  it('1) a report finds its match by match id; older reports fall back to round + competition', () => {
    // a cup record carries the stage number, the report the league round: the match id decides
    expect(isReportForMatch(report({ fixtureId: 'fa-r16-0' }), match({}))).toBe(true);
    expect(isReportForMatch(report({ fixtureId: 'fa-qf-0' }), match({}))).toBe(false);
    expect(isReportForMatch(report({ fixtureId: 'fa-r16-0', competition: 'ucl' }), match({}))).toBe(false);
    // older saves: no match id
    expect(isReportForMatch(report({ round: 1 }), match({}))).toBe(true);
    expect(isReportForMatch(report({ round: 8 }), match({}))).toBe(false);
    expect(
      isReportForMatch(report({ round: 3, competition: 'league' }), match({ round: 3, competition: undefined })),
    ).toBe(true);
  });

  it('2) a result opened from the bracket or a UCL tie reads the stored report from the history', () => {
    const stored = report({ fixtureId: 'ucl-r16-2-leg2', competition: 'ucl' });
    const season = {
      userMatchHistory: [],
      userCupMatchHistory: [],
      userUclMatchHistory: [
        match({ fixtureId: 'ucl-r16-2-leg1', competition: 'ucl' }),
        match({ fixtureId: 'ucl-r16-2-leg2', competition: 'ucl', tacticsGrowthReport: stored }),
      ],
    };
    expect(findStoredMatchReport(match({ fixtureId: 'ucl-r16-2-leg2', competition: 'ucl' }), season)).toBe(stored);
    // the other leg has no report of its own and must not borrow this one
    expect(findStoredMatchReport(match({ fixtureId: 'ucl-r16-2-leg1', competition: 'ucl' }), season)).toBeNull();
    // the same id in another competition is another match
    expect(findStoredMatchReport(match({ fixtureId: 'ucl-r16-2-leg2', competition: 'cup' }), season)).toBeNull();
    expect(findStoredMatchReport(match({}), null)).toBeNull();
  });

  it('3) a played season: every cup match keeps its own report, then a UCL match reaches the UCL screen', () => {
    let st = dismissBlockers(buildCareerWithFocalPoint());
    st = gameReducer(st, { type: 'SKIP_TO_SEASON_END' });
    expect(st.phase).toBe('season_end');
    const season = st.season!;

    const cupMatches = season.userCupMatchHistory;
    expect(cupMatches.length).toBeGreaterThan(0);
    for (const m of cupMatches) {
      expect(m.competition).toBe('cup');
      expect(m.tacticsGrowthReport?.competition).toBe('cup');
      expect(m.tacticsGrowthReport?.fixtureId).toBe(m.fixtureId);
    }
    // the bracket keeps its own copy of the result: the detail view still finds the report
    const bracketResults = Object.values(season.cup?.rounds ?? {})
      .flat()
      .map((n) => n.result ?? null)
      .filter(
        (r): r is MatchResult =>
          r !== null && (r.homeTeamId === USER_CLUB_ID || r.awayTeamId === USER_CLUB_ID),
      );
    expect(bracketResults.length).toBe(cupMatches.length);
    for (const r of bracketResults) {
      expect(findStoredMatchReport(r, season)?.fixtureId).toBe(r.fixtureId);
    }
    // league matches keep theirs as before
    const lastLeague = season.userMatchHistory[season.userMatchHistory.length - 1];
    expect(lastLeague.tacticsGrowthReport?.competition).toBe('league');
    expect(lastLeague.tacticsGrowthReport?.fixtureId).toBe(lastLeague.fixtureId);

    // force a top-four finish so the UCL is always entered
    st = {
      ...st,
      season: {
        ...season,
        standings: [...season.standings].sort((a, b) =>
          a.teamId === USER_CLUB_ID ? -1 : b.teamId === USER_CLUB_ID ? 1 : b.points - a.points,
        ),
        ucl: null,
      },
    };
    st = gameReducer(st, { type: 'ENTER_UCL_MODE' });
    expect(st.phase).toBe('ucl');
    st = dismissBlockers(st);
    const before = st.season!.userUclMatchHistory.length;
    st = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
    const after = st.season!;
    expect(after.userUclMatchHistory.length).toBe(before + 1);
    const uclMatch = after.userUclMatchHistory[after.userUclMatchHistory.length - 1];
    expect(uclMatch.tacticsGrowthReport?.competition).toBe('ucl');
    expect(uclMatch.tacticsGrowthReport?.fixtureId).toBe(uclMatch.fixtureId);
    // the UCL screen reads its own last match
    expect(after.ucl?.lastUserMatch?.fixtureId).toBe(uclMatch.fixtureId);
    expect(after.ucl?.lastUserMatch?.tacticsGrowthReport).toBe(uclMatch.tacticsGrowthReport);
  }, 120000);

  it('4) the UCL squad screen has the 감독·효과 tab with the next UCL opponent', () => {
    expect(uclDashboardSrc).toContain(
      "['tactics', 'effects', 'training', 'academy', 'growth', 'stats']",
    );
    expect(uclDashboardSrc).toContain('id="ucl-squad-effects-tab-btn"');
    expect(uclDashboardSrc).toContain("onClick={() => setSquadRightTab('effects')}");
    expect(uclDashboardSrc).toContain("squadRightTab === 'effects' ? (\n                  <ManagerTacticsEffectsGuide");
    expect(uclDashboardSrc).toContain(
      '(nextHome.id === USER_CLUB_ID ? nextAway : nextHome).defaultTactic',
    );
  });

  it('5) the detail views and the quick result popups read the right report', () => {
    expect(matchDetailSrc).toContain('activeMatch.tacticsGrowthReport ?? findReport?.(activeMatch) ?? null');
    expect(seasonDashboardSrc).toContain('findReport={(m) => findStoredMatchReport(m, season)}');
    expect(uclDashboardSrc).toContain('findReport={(m) => findStoredMatchReport(m, season)}');
    // the league popup no longer borrows another match's report
    expect(seasonDashboardSrc).toContain('isReportForMatch(lastReport, m) ? lastReport : null');
    expect(seasonDashboardSrc).not.toContain('m.tacticsGrowthReport ?? season.lastPostMatchTacticsReport');
    expect(uclDashboardSrc).toContain('<PostMatchTacticsReportCard report={lastMatch.tacticsGrowthReport} compact />');
    // the report keeps its round: tactical exposure still counts by it
    expect(gameContextSrc).toContain('const fixtureId = userMatchResult.fixtureId;');
    expect(gameContextSrc).toContain('const attached = attachReportToMatch(season.ucl.lastUserMatch);');
  });

  it('6) release window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.83.1');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.83.0');
    expect(isInReleaseWindow('v12.83.1')).toBe(false); // rolled off with v12.88.0
  });
});
