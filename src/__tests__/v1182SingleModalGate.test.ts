import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import fastSimSrc from '../components/league/FastSimModal.tsx?raw';
import seasonDashSrc from '../components/league/SeasonDashboard.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import mpLeagueDashSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import uclDashSrc from '../components/ucl/UclDashboard.tsx?raw';
import uclFastSimSrc from '../components/ucl/UclLeaguePhaseFastSimModal.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  resolveActiveBlockingModal,
  resolveMpActiveOverlayModal,
  type ActiveBlockingModalKey,
  type BlockingModalLocalFlags,
  type MpActiveOverlayModalKey,
  type MpOverlayModalInputs,
} from '../engine/blockingModalGate';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createUclTournamentState } from '../engine/uclEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type {
  AwakeningAlertItem,
  AwakeningPremonitionAlertItem,
  GameState,
} from '../types/game';
import type { Player } from '../types/player';

function makeAwakeningAlert(
  player: Player,
  round: number,
  ovrGain: number,
): AwakeningAlertItem {
  return {
    id: `awk-${player.id}-${round}`,
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    mainPosition: player.mainPositions[0] ?? 'CM',
    nationality: player.nationality,
    nationalityCode: player.nationalityCode,
    originalOvr: player.ovr,
    newOvr: player.ovr + ovrGain,
    ovrGain,
    round,
    competition: 'league',
    statDeltas: [],
    reason: '경기 지배력 폭발',
  };
}

function makePremonitionAlert(
  player: Player,
  round: number,
): AwakeningPremonitionAlertItem {
  return {
    id: `prem-${player.id}-${round}`,
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    mainPosition: player.mainPositions[0] ?? 'CM',
    nationality: player.nationality,
    nationalityCode: player.nationalityCode,
    ovr: player.ovr,
    expectedGainText: '+2~+3',
    round,
    competition: 'league',
    hintText: '집중 육성 숙련도가 임계점에 도달했습니다.',
  };
}

function buildSeasonState(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'START_DRAFT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  // Play 1 match so lastUserMatch exists
  st = gameReducer(st, { type: 'SIMULATE_SINGLE_MATCH_INSTANT' });
  return st;
}

function buildSimultaneousLeagueBurst(): {
  state: GameState;
  flags: BlockingModalLocalFlags;
} {
  const base = buildSeasonState();
  const season = base.season!;
  const starter0 = base.starters[0]!;
  const starter1 = base.starters[1]!;
  const starter2 = base.starters[2]!;

  const burstState: GameState = {
    ...base,
    phase: 'season',
    season: {
      ...season,
      liveHalftime: null,
      cupChampionCelebrated: false,
      cup: season.cup
        ? {
            ...season.cup,
            completed: true,
            championTeamId: USER_CLUB_ID,
          }
        : null,
      pendingFfpOpeningNotice: true,
      budgetState: {
        ...(season.budgetState ?? {
          capM: 850,
          initialSpentM: 920,
          excessM: 70,
          excessPct: 8.2,
          ffpTier: 1,
          transferCashM: 120,
          chemPenalty: -2,
          window2MaxAttempts: 2,
          scoreMultiplier: 0.96,
          extraLossMoraleDrop: 1,
        }),
        ffpTier: 1,
      },
      pendingAwakeningAlerts: [
        makeAwakeningAlert(starter0, season.currentRound, 3),
        makeAwakeningAlert(starter1, season.currentRound, 2),
      ],
      pendingPremonitionAlerts: [
        makePremonitionAlert(starter2, season.currentRound),
      ],
      pendingInjuryAlerts: [
        {
          playerId: starter0.id,
          playerName: starter0.name,
          position: starter0.position,
          mainPosition: starter0.mainPositions[0] ?? 'GK',
          nationality: starter0.nationality,
          nationalityCode: starter0.nationalityCode,
          ovr: starter0.ovr,
          isStarter: true,
          starterSlotIndex: 0,
          injury: {
            id: 'inj-1',
            name: '햄스트링 긴장',
            severity: 'moderate',
            matchesRemaining: 2,
            initialMatches: 2,
            canPlayThrough: false,
            playThroughPenalty: 0,
            recoveryMatchesRemaining: 2,
            occurredRound: season.currentRound,
            occurredCompetition: 'league',
          },
        },
      ],
      managerEvents: {
        ...(season.managerEvents ?? {
          usedEventIds: [],
          matchesSinceLastEvent: 0,
          activeEvent: null,
          lastResolution: null,
          teamMorale: 0,
          recentWinStreak: 0,
          recentLossStreak: 0,
          recentCleanSheetStreak: 0,
          recentUnbeatenStreak: 0,
        }),
        activeEvent: {
          templateId: 'test_press_1',
          category: 'press_conference',
          targetScope: 'team',
          title: '경기 후 공식 기자회견',
          speakerLabel: '현지 기자',
          contextBadge: '기자회견',
          prompt: '오늘 경기력에 대한 평가는?',
          choices: [
            {
              id: 'c1',
              label: '선수들을 칭찬한다',
              toneTag: '격려',
              quote: '모두 훌륭했습니다.',
              successEffect: {
                teamMoraleDelta: 1,
                reactionText: '라커룸 분위기가 한층 올라갑니다.',
              },
            },
          ],
        },
        lastResolution: null,
      },
      tacticalAdaptation: {
        history: [],
        highestAlertedTier: 'warning',
        pendingAlert: {
          id: 'adapt-1',
          tier: 'warning',
          exposureScore: 82,
          repeatedFormation: '4-3-3',
          repeatedTactic: 'possession',
          consecutiveCount: 6,
          triggeredAtRound: season.currentRound,
          headline: '상대 분석관의 전술 파훼 경고',
          detail: '동일 전술 반복으로 압박 패턴이 읽혔습니다.',
        },
      },
      staffCoach: {
        offeredCoachIds: ['tactic_gegenpressing', 'line_attack'],
        hiredCoachId: null,
        pendingSelection: true,
        completed: false,
      },
      transferMarket: {
        ...season.transferMarket,
        isOpen: true,
      },
    },
  };

  const flags: BlockingModalLocalFlags = {
    leagueQuickSkipOpen: true,
    leagueSkipResumePromptOpen: true,
    liveAutoCupPromptOpen: true,
    liveAutoResumePromptOpen: true,
  };

  return { state: burstState, flags };
}

describe('v11.8.2 Single Active Blocking Modal Gate — Zero Overlap, Zero 1-Frame Flash, Zero Deadlock', () => {
  it('1) drains an all-at-once League simultaneous burst strictly 1 modal at a time in exact unified priority order with zero deadlock', () => {
    let { state, flags } = buildSimultaneousLeagueBurst();

    // While live scoreboard ticker or overlay arena is active, ALL post-match modals stay held
    expect(
      resolveActiveBlockingModal(state, { ...flags, soloTickerPlaying: true }),
    ).toBeNull();
    expect(
      resolveActiveBlockingModal(state, { ...flags, multiplayerOpen: true }),
    ).toBeNull();
    expect(
      resolveActiveBlockingModal(state, { ...flags, dreamMatchOpen: true }),
    ).toBeNull();

    const observedOrder: Array<ActiveBlockingModalKey | null> = [];
    const step = () => {
      const k = resolveActiveBlockingModal(state, flags);
      observedOrder.push(k);
      return k;
    };

    // 1. 1-match skip result modal
    expect(step()).toBe('quick_skip_result');
    flags = { ...flags, leagueQuickSkipOpen: false };

    // 2. Domestic Cup celebration
    expect(step()).toBe('cup_champion');
    state = gameReducer(state, { type: 'MARK_CUP_CELEBRATED' });

    // 3. FFP opening notice
    expect(step()).toBe('ffp_opening_notice');
    state = gameReducer(state, { type: 'DISMISS_FFP_OPENING_NOTICE' });

    // 4. Awakening celebration (2 players -> drains sequentially without skipping)
    expect(step()).toBe('awakening_celebration');
    state = gameReducer(state, { type: 'DISMISS_AWAKENING_ALERT' });
    expect(step()).toBe('awakening_celebration');
    state = gameReducer(state, { type: 'DISMISS_AWAKENING_ALERT' });

    // 5. Premonition
    expect(step()).toBe('awakening_premonition');
    state = gameReducer(state, { type: 'DISMISS_PREMONITION_ALERT' });

    // 6. Injury replacement alert
    expect(step()).toBe('injury_alert');
    state = gameReducer(state, { type: 'DISMISS_INJURY_ALERTS' });

    // 7. Manager interview / commercial event (prompt -> resolution -> dismiss)
    expect(step()).toBe('manager_event');
    state = {
      ...state,
      season: {
        ...state.season!,
        managerEvents: {
          ...state.season!.managerEvents!,
          activeEvent: null,
          lastResolution: {
            eventTitle: '경기 후 공식 기자회견',
            category: 'press_conference',
            chosenLabel: '선수들을 칭찬한다',
            chosenQuote: '모두 훌륭했습니다.',
            wasRisky: false,
            riskSucceeded: true,
            reactionText: '라커룸 분위기가 한층 올라갑니다.',
            outcomes: [],
          },
        },
      },
    };
    expect(step()).toBe('manager_event');
    state = gameReducer(state, { type: 'DISMISS_MANAGER_EVENT_RESOLUTION' });

    // 8. Tactical adaptation warning
    expect(step()).toBe('tactical_adaptation');
    state = gameReducer(state, { type: 'DISMISS_ADAPTATION_ALERT' });

    // 9. Mid-season staff coach hire (NOT blocked by transferMarket.isOpen!)
    expect(step()).toBe('staff_coach_hire');
    state = gameReducer(state, { type: 'SKIP_STAFF_COACH' });

    // 10. Transfer market modal
    expect(step()).toBe('transfer_market');
    state = {
      ...state,
      season: {
        ...state.season!,
        transferMarket: {
          ...state.season!.transferMarket,
          isOpen: false,
        },
      },
    };

    // 11. Auto-advance / skip resume prompts (strictly last, one by one)
    expect(step()).toBe('skip_resume_prompt');
    flags = { ...flags, leagueSkipResumePromptOpen: false };

    expect(step()).toBe('live_auto_cup_prompt');
    flags = { ...flags, liveAutoCupPromptOpen: false };

    expect(step()).toBe('live_auto_resume_prompt');
    flags = { ...flags, liveAutoResumePromptOpen: false };

    // Fully drained
    expect(step()).toBeNull();

    expect(observedOrder).toEqual([
      'quick_skip_result',
      'cup_champion',
      'ffp_opening_notice',
      'awakening_celebration',
      'awakening_celebration',
      'awakening_premonition',
      'injury_alert',
      'manager_event',
      'manager_event',
      'tactical_adaptation',
      'staff_coach_hire',
      'transfer_market',
      'skip_resume_prompt',
      'live_auto_cup_prompt',
      'live_auto_resume_prompt',
      null,
    ]);
  });

  it('2) drains UCL simultaneous burst (1-match skip + 36-team LP standings + milestone + events + transfer) synchronously with zero 1-frame delay', () => {
    const { state: leagueBurst } = buildSimultaneousLeagueBurst();
    const season = leagueBurst.season!;
    const userClub = season.clubs.find((c) => c.id === USER_CLUB_ID)!;
    const top4Standings = [
      ...season.standings.filter((r) => r.teamId === USER_CLUB_ID),
      ...season.standings.filter((r) => r.teamId !== USER_CLUB_ID),
    ];
    const created = createUclTournamentState({
      userLeagueId: 'epl',
      userClub,
      userSquad: [
        ...leagueBurst.starters.filter((p): p is Player => p !== null),
        ...leagueBurst.bench.filter((p): p is Player => p !== null),
      ],
      userLeagueClubs: season.clubs,
      userLeagueStandings: top4Standings,
      userAiRosters: season.aiRosters,
      otherLeagues: season.otherLeagues ?? {},
      userParticipated: true,
    });

    let uclState: GameState = {
      ...leagueBurst,
      phase: 'ucl',
      season: {
        ...season,
        pendingFfpOpeningNotice: false,
        pendingAwakeningAlerts: season.pendingAwakeningAlerts!.slice(0, 1),
        userUclMatchHistory: [season.lastUserMatch!],
        ucl: {
          ...created.ucl,
          stage: 'r16',
          leaguePhaseRound: 8,
          lpStandingsNoticePending: true,
          pendingMilestoneStage: 'r16',
        },
        uclPlayerStats: created.uclPlayerStats,
      },
    };
    let flags: BlockingModalLocalFlags = { uclSkipResultOpen: true };

    // 1) UCL 1-match skip result modal first
    expect(resolveActiveBlockingModal(uclState, flags)).toBe('ucl_skip_result');
    flags = { ...flags, uclSkipResultOpen: false };

    // While UclLeaguePhaseFastSimModal or UclMulticastPopupBoard is open, standings/milestone hold
    // while interrupt events (awakening/injury/etc.) still take precedence cleanly
    expect(
      resolveActiveBlockingModal(uclState, { ...flags, uclLpFastSimOpen: true }),
    ).toBe('awakening_celebration');
    expect(
      resolveActiveBlockingModal(uclState, {
        ...flags,
        uclMulticastActive: true,
      }),
    ).toBe('awakening_celebration');

    // 2) Normal close of skip modal -> LP 36-team standings -> R16 milestone -> Awakening -> Premonition -> Injury -> Event -> Adaptation -> StaffCoach -> Transfer
    expect(resolveActiveBlockingModal(uclState, flags)).toBe('ucl_lp_standings');
    uclState = gameReducer(uclState, { type: 'DISMISS_UCL_LP_STANDINGS_NOTICE' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('ucl_milestone');
    uclState = gameReducer(uclState, { type: 'DISMISS_UCL_MILESTONE' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('awakening_celebration');
    uclState = gameReducer(uclState, { type: 'DISMISS_AWAKENING_ALERT' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('awakening_premonition');
    uclState = gameReducer(uclState, { type: 'DISMISS_PREMONITION_ALERT' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('injury_alert');
    uclState = gameReducer(uclState, { type: 'DISMISS_INJURY_ALERTS' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('manager_event');
    uclState = {
      ...uclState,
      season: {
        ...uclState.season!,
        managerEvents: {
          ...uclState.season!.managerEvents!,
          activeEvent: null,
          lastResolution: null,
        },
      },
    };

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('tactical_adaptation');
    uclState = gameReducer(uclState, { type: 'DISMISS_ADAPTATION_ALERT' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('staff_coach_hire');
    uclState = gameReducer(uclState, { type: 'SKIP_STAFF_COACH' });

    expect(resolveActiveBlockingModal(uclState, flags)).toBe('transfer_market');
    uclState = {
      ...uclState,
      season: {
        ...uclState.season!,
        transferMarket: { ...uclState.season!.transferMarket, isOpen: false },
      },
    };
    expect(resolveActiveBlockingModal(uclState, flags)).toBeNull();

    // DISMISS_UCL_MILESTONE with keepChampion preserves 'champion' milestone
    const champState: GameState = {
      ...uclState,
      season: {
        ...uclState.season!,
        ucl: { ...uclState.season!.ucl!, pendingMilestoneStage: 'champion' },
      },
    };
    const kept = gameReducer(champState, {
      type: 'DISMISS_UCL_MILESTONE',
      payload: { keepChampion: true },
    });
    expect(kept.season?.ucl?.pendingMilestoneStage).toBe('champion');
    const cleared = gameReducer(kept, { type: 'DISMISS_UCL_MILESTONE' });
    expect(cleared.season?.ucl?.pendingMilestoneStage).toBeNull();
  });

  it('3) attaches pendingLeagueFinaleBanner synchronously on season -> season_end and ignores stale season flags', () => {
    const base = buildSeasonState();
    const nearEnd: GameState = {
      ...base,
      season: {
        ...base.season!,
        currentRound: base.season!.totalRounds - 1,
        pendingInjuryAlerts: [],
        pendingAwakeningAlerts: [],
        pendingPremonitionAlerts: [],
        pendingFfpOpeningNotice: false,
        managerEvents: base.season!.managerEvents
          ? { ...base.season!.managerEvents, activeEvent: null, lastResolution: null }
          : undefined,
        tacticalAdaptation: base.season!.tacticalAdaptation
          ? { ...base.season!.tacticalAdaptation, pendingAlert: null }
          : undefined,
      },
    };
    const finished = gameReducer(nearEnd, { type: 'SKIP_TO_SEASON_END' });
    expect(finished.phase).toBe('season_end');
    expect(finished.season?.pendingLeagueFinaleBanner).toBe(true);

    const starter0 = finished.starters[0]!;
    const starter1 = finished.starters[1]!;
    const summaryBurst: GameState = {
      ...finished,
      season: {
        ...finished.season!,
        cupChampionCelebrated: false,
        cup: {
          ...finished.season!.cup!,
          completed: true,
          championTeamId: USER_CLUB_ID,
        },
        pendingAwakeningAlerts: [makeAwakeningAlert(starter0, 38, 2)],
        pendingPremonitionAlerts: [makePremonitionAlert(starter1, 38)],
      },
    };

    // Stale leagueQuickSkipOpen from season phase must NEVER block season_end
    const flags: BlockingModalLocalFlags = {
      leagueQuickSkipOpen: true,
      globalTop15CelebrationOpen: true,
    };

    let cur = summaryBurst;
    expect(resolveActiveBlockingModal(cur, flags)).toBe('cup_champion');
    cur = gameReducer(cur, { type: 'MARK_CUP_CELEBRATED' });

    expect(resolveActiveBlockingModal(cur, flags)).toBe('league_finale');
    cur = gameReducer(cur, { type: 'DISMISS_LEAGUE_FINALE_BANNER' });

    expect(resolveActiveBlockingModal(cur, flags)).toBe('awakening_celebration');
    cur = gameReducer(cur, { type: 'DISMISS_AWAKENING_ALERT' });

    expect(resolveActiveBlockingModal(cur, flags)).toBe('awakening_premonition');
    cur = gameReducer(cur, { type: 'DISMISS_PREMONITION_ALERT' });

    expect(resolveActiveBlockingModal(cur, flags)).toBe('global_top15_celebration');
    expect(
      resolveActiveBlockingModal(cur, {
        ...flags,
        globalTop15CelebrationOpen: false,
      }),
    ).toBeNull();
  }, 15_000);

  it('4) prevents FastSimModal (19R StaffCoach <-> TransferMarket) and Transfer Tab deadlocks', () => {
    const { state } = buildSimultaneousLeagueBurst();
    // Isolate Round 19 Window 2 case: only staffCoach + transferMarket active while FastSim is running
    const r19State: GameState = {
      ...state,
      season: {
        ...state.season!,
        cupChampionCelebrated: true,
        pendingFfpOpeningNotice: false,
        pendingAwakeningAlerts: [],
        pendingPremonitionAlerts: [],
        pendingInjuryAlerts: [],
        managerEvents: {
          ...state.season!.managerEvents!,
          activeEvent: null,
          lastResolution: null,
        },
        tacticalAdaptation: {
          ...state.season!.tacticalAdaptation!,
          pendingAlert: null,
        },
        staffCoach: {
          offeredCoachIds: ['tactic_gegenpressing'],
          hiredCoachId: null,
          pendingSelection: true,
          completed: false,
        },
        transferMarket: {
          ...state.season!.transferMarket,
          isOpen: true,
        },
      },
    };

    // During FastSim, StaffCoach fires BEFORE TransferMarket handoff (zero deadlock!)
    expect(
      resolveActiveBlockingModal(r19State, { leagueFastSimRunning: true }),
    ).toBe('staff_coach_hire');

    // Once StaffCoach resolves, FastSim regains control (null) to perform 650ms handoff to transfer
    const afterCoach = gameReducer(r19State, { type: 'SKIP_STAFF_COACH' });
    expect(
      resolveActiveBlockingModal(afterCoach, { leagueFastSimRunning: true }),
    ).toBeNull();

    // Once FastSim pauses for transfer (leagueFastSimRunning: false), transfer_market opens
    expect(
      resolveActiveBlockingModal(afterCoach, { leagueFastSimRunning: false }),
    ).toBe('transfer_market');

    // While viewing the embedded Transfer tab, popup transfer_market does not double-mount,
    // and resume prompts stay blocked while transferMarket.isOpen is true
    expect(
      resolveActiveBlockingModal(afterCoach, {
        leagueTransferTabActive: true,
        liveAutoResumePromptOpen: true,
        leagueSkipResumePromptOpen: true,
      }),
    ).toBeNull();
  });

  it('5) drains Multiplayer League resolveMpActiveOverlayModal strictly sequentially and holds on 1-frame latch pending flags', () => {
    const allActive: MpOverlayModalInputs = {
      hasCast: true,
      hasPendingUclLpTickerModal: true,
      popupsAllowed: true,
      showCupChampion: false,
      cupPending: true,
      showLpTable: false,
      lpPending: true,
      showMilestone: false,
      milestonePending: true,
      hasVisibleFfpNotice: true,
      hasVisibleAwakening: true,
      hasVisiblePremonition: true,
      hasPendingInjury: true,
      hasPendingEvent: true,
      hasVisibleAdaptation: true,
      hasPendingStaffCoach: true,
      showTransfer: true,
      showSummary: true,
      showEditor: true,
      hasPendingLeagueStartConsent: true,
      showUclPreview: true,
    };

    // Live cast and LP ticker dominate
    expect(resolveMpActiveOverlayModal(allActive)).toBe('cast');
    let cur: MpOverlayModalInputs = { ...allActive, hasCast: false };
    expect(resolveMpActiveOverlayModal(cur)).toBe('lp_ticker');

    // When cupPending is waiting 1 tick to latch, lower-priority modals MUST NOT flash (returns null)
    cur = { ...cur, hasPendingUclLpTickerModal: false };
    expect(resolveMpActiveOverlayModal(cur)).toBeNull();

    // Latch cup -> lp_table -> milestone -> ffp -> awakening -> premonition -> injury -> event -> adaptation -> staff_coach -> transfer -> summary -> editor -> league_start_consent -> ucl_preview
    cur = { ...cur, cupPending: false, showCupChampion: true };
    const sequence: Array<MpActiveOverlayModalKey | null> = [];
    const expectNext = (
      expected: MpActiveOverlayModalKey | null,
      patch?: Partial<MpOverlayModalInputs>,
    ) => {
      const got = resolveMpActiveOverlayModal(cur);
      sequence.push(got);
      expect(got).toBe(expected);
      if (patch) cur = { ...cur, ...patch };
    };

    expectNext('cup_champ', { showCupChampion: false });
    // lpPending holds before lp_table latches (zero 1-frame flash!)
    expectNext(null, { lpPending: false, showLpTable: true });
    expectNext('lp_table', { showLpTable: false });
    // milestonePending holds before milestone latches
    expectNext(null, { milestonePending: false, showMilestone: true });
    expectNext('milestone', { showMilestone: false });
    expectNext('ffp_notice', { hasVisibleFfpNotice: false });
    expectNext('awakening', { hasVisibleAwakening: false });
    expectNext('premonition', { hasVisiblePremonition: false });
    expectNext('injury', { hasPendingInjury: false });
    expectNext('event', { hasPendingEvent: false });
    expectNext('adaptation', { hasVisibleAdaptation: false });
    expectNext('staff_coach', { hasPendingStaffCoach: false });
    expectNext('transfer', { showTransfer: false });
    expectNext('summary', { showSummary: false });
    expectNext('editor', { showEditor: false });
    expectNext('league_start_consent', { hasPendingLeagueStartConsent: false });
    expectNext('ucl_preview', { showUclPreview: false });
    expectNext(null);

    expect(sequence.filter((k) => k !== null)).toEqual([
      'cup_champ',
      'lp_table',
      'milestone',
      'ffp_notice',
      'awakening',
      'premonition',
      'injury',
      'event',
      'adaptation',
      'staff_coach',
      'transfer',
      'summary',
      'editor',
      'league_start_consent',
      'ucl_preview',
    ]);
  });

  it('6) enforces source-level single modal gate, conditional mounting, unique keys, and v11.8.2 release sync', () => {
    // App.tsx conditionally mounts InjuryAlertModal & ManagerEventModal with unique keys through activeBlockingModal
    expect(appSrc).toContain('activeBlockingModal');
    expect(appSrc).toContain('{pendingInjuryAlerts.length > 0 && (');
    expect(appSrc).toContain('{(activeManagerEvent || lastManagerResolution) && (');

    // Dashboards & FastSim share activeBlockingModal, and FastSimModal no longer nests a duplicate CupChampionModal
    expect(seasonDashSrc).toContain("activeBlockingModal === 'quick_skip_result'");
    expect(seasonDashSrc).toContain("activeBlockingModal === 'cup_champion'");
    expect(seasonDashSrc).toContain("activeBlockingModal === 'transfer_market'");
    expect(fastSimSrc).toContain('activeBlockingModal');
    expect(fastSimSrc).not.toContain('<CupChampionModal');
    expect(uclDashSrc).toContain("activeBlockingModal === 'ucl_skip_result'");
    expect(uclDashSrc).toContain("activeBlockingModal === 'ucl_lp_standings'");
    expect(uclDashSrc).toContain("activeBlockingModal === 'ucl_milestone'");
    expect(uclFastSimSrc).toContain('activeBlockingModal');
    expect(seasonSummarySrc).toContain("activeBlockingModal === 'league_finale'");
    expect(seasonSummarySrc).toContain('autoOpenEpilogue={activeBlockingModal === null}');
    expect(mpLeagueDashSrc).toContain('resolveMpActiveOverlayModal');

    // Release metadata & 5-update rolling cap in WhatsNewModal
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(PATCH_NOTES.some((e) => e.version === 'v11.8.2')).toBe(true);
    expect(WHATS_NEW_TAB_COUNT).toBe(WHATS_NEW_MAX_UPDATES);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
