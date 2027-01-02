import { didUserWinCup } from './cupEngine';
import { USER_CLUB_ID } from './matchEngine';
import type { GameState } from '../types/game';

/**
 * Single Active Blocking Modal Gate (v11.8.2)
 *
 * Guarantees that at most ONE blocking auto/post-match modal is mounted in the DOM
 * at any render frame across App.tsx, SeasonDashboard, UclDashboard, and SeasonSummary.
 *
 * Unified sequential priority order:
 *  0) Live scoreboard / multicast ticker (`soloTickerPlaying`) or 2D broadcast (`liveHalftime`) -> hold all post-match modals
 *  1) Post-match result summary / trophy celebration / league finale / UCL 36-team standings & milestone
 *  2) FFP opening audit notice (Round 1)
 *  3) Awakening celebration -> Awakening premonition
 *  4) Injury replacement alert
 *  5) Manager interview / club commercial event
 *  6) Tactical adaptation warning
 *  7) Mid-season staff coach hire
 *  8) Transfer market popup
 *  8.5) Season-end global ranking induction celebration
 *  9) Auto-advance / skip resume prompts (always last, once every event above is resolved)
 */
export type ActiveBlockingModalKey =
  | 'quick_skip_result'
  | 'ucl_skip_result'
  | 'cup_champion'
  | 'league_finale'
  | 'ucl_lp_standings'
  | 'ucl_milestone'
  | 'season_kickoff_briefing'
  | 'ffp_opening_notice'
  | 'awakening_celebration'
  | 'awakening_premonition'
  | 'injury_alert'
  | 'monthly_award'
  | 'manager_event'
  | 'tactical_adaptation'
  | 'mid_season_review'
  | 'staff_coach_hire'
  | 'transfer_market'
  | 'global_top15_celebration'
  | 'skip_resume_prompt'
  | 'live_auto_cup_prompt'
  | 'live_auto_resume_prompt';

export interface BlockingModalLocalFlags {
  dreamMatchOpen?: boolean;
  mixedTourneyOpen?: boolean;
  multiplayerOpen?: boolean;
  soloTickerPlaying?: boolean;
  /** SeasonDashboard: 1-match instant skip result modal open */
  leagueQuickSkipOpen?: boolean;
  /** v15.7 the result on show is of a match that was cut off (reload, closed tab) and settled on its own */
  resultInterrupted?: boolean;
  /** SeasonDashboard: FastSimModal actively running (defers transfer_market & resume prompts until handoff) */
  leagueFastSimRunning?: boolean;
  /** SeasonDashboard: Transfer tab currently selected (TransferMarketModal renders embedded inline) */
  leagueTransferTabActive?: boolean;
  /** SeasonDashboard: post-transfer skip resume prompt ready */
  leagueSkipResumePromptOpen?: boolean;
  /** SeasonDashboard: live auto-advance domestic cup alert prompt open */
  liveAutoCupPromptOpen?: boolean;
  /** SeasonDashboard: live auto-advance resume confirmation prompt open */
  liveAutoResumePromptOpen?: boolean;
  /** UclDashboard: 1-match instant skip result modal (#ucl-skip-result-modal) open */
  uclSkipResultOpen?: boolean;
  /** UclDashboard: UclLeaguePhaseFastSimModal open (defers lp_standings, milestone, transfer_market until closed) */
  uclLpFastSimOpen?: boolean;
  /** UclDashboard: manual open of 36-team League Phase standings modal */
  uclLpStandingsManualOpen?: boolean;
  /** UclDashboard: UclMulticastPopupBoard actively visible (defers lp_standings / milestone until multicast closed) */
  uclMulticastActive?: boolean;
  /** SeasonSummary: manual reopen of LeagueFinaleBannerModal */
  leagueFinaleBannerManualOpen?: boolean;
  /** SeasonSummary: Global Top15/Daily/Weekly celebration payload present */
  globalTop15CelebrationOpen?: boolean;
}

export function resolveActiveBlockingModal(
  state: GameState,
  flags: BlockingModalLocalFlags = {},
): ActiveBlockingModalKey | null {
  if (flags.dreamMatchOpen || flags.mixedTourneyOpen || flags.multiplayerOpen || flags.soloTickerPlaying) {
    return null;
  }

  const season = state.season;
  if (!season) return null;

  // Active 2D live broadcast (or uncommitted stream halftone) holds all post-match modals
  if (season.liveHalftime) {
    return null;
  }

  const isSeasonPhase = state.phase === 'season';
  const isUclPhase = state.phase === 'ucl';
  const isSeasonEndPhase = state.phase === 'season_end';
  const isPlayableSeason = isSeasonPhase || isUclPhase;

  if (!isPlayableSeason && !isSeasonEndPhase) {
    return null;
  }

  const ucl = season.ucl ?? null;

  // ── 1) Post-match result summary / trophy celebration / finale / UCL standings & milestone ──
  if (isSeasonPhase && flags.leagueQuickSkipOpen && season.lastUserMatch) {
    return 'quick_skip_result';
  }
  if (
    isUclPhase &&
    flags.uclSkipResultOpen &&
    season.userUclMatchHistory.length > 0
  ) {
    return 'ucl_skip_result';
  }

  const hasUncelebratedCupWin = Boolean(
    (isSeasonPhase || isSeasonEndPhase) &&
      season.cup?.completed &&
      didUserWinCup(season.cup, USER_CLUB_ID) &&
      !season.cupChampionCelebrated,
  );
  if (hasUncelebratedCupWin) {
    return 'cup_champion';
  }

  const hasLeagueFinaleBanner = Boolean(
    isSeasonEndPhase &&
      (season.pendingLeagueFinaleBanner || flags.leagueFinaleBannerManualOpen) &&
      season.standings.some((r) => r.teamId === USER_CLUB_ID),
  );
  if (hasLeagueFinaleBanner) {
    return 'league_finale';
  }

  const hasUclLpStandings = Boolean(
    isUclPhase &&
      ucl &&
      !flags.uclLpFastSimOpen &&
      !flags.uclMulticastActive &&
      (ucl.lpStandingsNoticePending || flags.uclLpStandingsManualOpen),
  );
  if (hasUclLpStandings) {
    return 'ucl_lp_standings';
  }

  const hasUclMilestone = Boolean(
    isUclPhase &&
      ucl &&
      !flags.uclLpFastSimOpen &&
      !flags.uclMulticastActive &&
      ucl.pendingMilestoneStage,
  );
  if (hasUclMilestone) {
    return 'ucl_milestone';
  }

  // ── 1.5) Season opening 3-tab briefing (0R right after draft/offseason, strictly before FFP notice) ──
  if (
    isSeasonPhase &&
    !state.storyMode &&
    season.pendingKickoffBriefing &&
    season.currentRound === 0
  ) {
    return 'season_kickoff_briefing';
  }

  // ── 2) FFP opening audit notice (Round 1) ──
  const hasPendingFfpNotice = Boolean(
    isPlayableSeason &&
      season.pendingFfpOpeningNotice &&
      season.budgetState &&
      season.budgetState.ffpTier >= 1,
  );
  if (hasPendingFfpNotice) {
    return 'ffp_opening_notice';
  }

  // ── 3) Awakening celebration -> Awakening premonition ──
  if ((season.pendingAwakeningAlerts?.length ?? 0) > 0) {
    return 'awakening_celebration';
  }
  if ((season.pendingPremonitionAlerts?.length ?? 0) > 0) {
    return 'awakening_premonition';
  }

  if (isPlayableSeason) {
    // ── 4) Injury replacement alert ──
    if ((season.pendingInjuryAlerts?.length ?? 0) > 0) {
      return 'injury_alert';
    }

    // ── 4.5) Monthly POTM / MOTM Award Ceremony (every 6 league rounds, suppressed during fast-sim) ──
    if (
      isSeasonPhase &&
      !state.storyMode &&
      Boolean(season.monthlyAwards?.pendingAwardModal) &&
      !flags.leagueFastSimRunning
    ) {
      return 'monthly_award';
    }

    // ── 5) Manager interview / club commercial event ──
    if (
      season.managerEvents?.activeEvent ||
      season.managerEvents?.lastResolution
    ) {
      return 'manager_event';
    }

    // ── 6) Tactical adaptation warning ──
    if (season.tacticalAdaptation?.pendingAlert) {
      return 'tactical_adaptation';
    }

    // ── 6.5) Mid-season halfway review (19R/17R right before winter staff coach & transfer market) ──
    // v12.88: the review hosts the coach pick as its last step, so 7) only shows on its own as a fallback
    if (
      isSeasonPhase &&
      season.pendingMidSeasonReview &&
      !flags.leagueFastSimRunning
    ) {
      return 'mid_season_review';
    }

    // ── 7) Mid-season staff coach hire ──
    if (
      season.staffCoach?.pendingSelection &&
      season.staffCoach.offeredCoachIds.length > 0
    ) {
      return 'staff_coach_hire';
    }

    // ── 8) Transfer market popup ──
    const canShowTransferPopup = Boolean(
      season.transferMarket.isOpen &&
        !(
          isSeasonPhase &&
          (flags.leagueFastSimRunning || flags.leagueTransferTabActive)
        ) &&
        !(isUclPhase && flags.uclLpFastSimOpen),
    );
    if (canShowTransferPopup) {
      return 'transfer_market';
    }

    // ── 9) Auto-advance / skip resume prompts (only once all events & transfer window clear) ──
    if (
      isSeasonPhase &&
      !flags.leagueFastSimRunning &&
      !season.transferMarket.isOpen
    ) {
      if (flags.leagueSkipResumePromptOpen) {
        return 'skip_resume_prompt';
      }
      if (flags.liveAutoCupPromptOpen) {
        return 'live_auto_cup_prompt';
      }
      if (flags.liveAutoResumePromptOpen) {
        return 'live_auto_resume_prompt';
      }
    }
  }

  // ── Season-end post-event celebration (Global Daily/Weekly Top ranking) ──
  if (
    isSeasonEndPhase &&
    !state.storyMode &&
    flags.globalTop15CelebrationOpen
  ) {
    return 'global_top15_celebration';
  }

  return null;
}

/** v15.7 a match result is on show: the notices that came with it wait behind it. */
export function isMatchResultModal(key: ActiveBlockingModalKey | null): boolean {
  return key === 'quick_skip_result' || key === 'ucl_skip_result';
}

/**
 * Multiplayer League single sequential overlay modal queue (aligned with solo priority).
 */
export type MpActiveOverlayModalKey =
  | 'cast'
  | 'lp_ticker'
  | 'cup_champ'
  | 'lp_table'
  | 'milestone'
  | 'ffp_notice'
  | 'awakening'
  | 'premonition'
  | 'injury'
  | 'event'
  | 'adaptation'
  | 'staff_coach'
  | 'transfer'
  | 'summary'
  | 'editor'
  | 'league_start_consent'
  | 'ucl_preview';

export interface MpOverlayModalInputs {
  hasCast: boolean;
  hasPendingUclLpTickerModal: boolean;
  popupsAllowed: boolean;
  showCupChampion: boolean;
  cupPending: boolean;
  showLpTable: boolean;
  lpPending: boolean;
  showMilestone: boolean;
  milestonePending: boolean;
  hasVisibleFfpNotice: boolean;
  hasVisibleAwakening: boolean;
  hasVisiblePremonition: boolean;
  hasPendingInjury: boolean;
  hasPendingEvent: boolean;
  hasVisibleAdaptation: boolean;
  hasPendingStaffCoach: boolean;
  showTransfer: boolean;
  showSummary: boolean;
  showEditor: boolean;
  hasPendingLeagueStartConsent: boolean;
  showUclPreview: boolean;
}

export function resolveMpActiveOverlayModal(
  inputs: MpOverlayModalInputs,
): MpActiveOverlayModalKey | null {
  if (inputs.hasCast) return 'cast';
  if (inputs.hasPendingUclLpTickerModal) return 'lp_ticker';
  if (!inputs.popupsAllowed) return null;

  // 1) Post-match celebrations / 36-team LP standings / UCL milestones (with 1-frame latch hold)
  if (inputs.showCupChampion) return 'cup_champ';
  if (inputs.cupPending) return null;
  if (inputs.showLpTable) return 'lp_table';
  if (inputs.lpPending) return null;
  if (inputs.showMilestone) return 'milestone';
  if (inputs.milestonePending) return null;

  // 2) FFP opening notice
  if (inputs.hasVisibleFfpNotice) return 'ffp_notice';

  // 3) Awakening -> Premonition
  if (inputs.hasVisibleAwakening) return 'awakening';
  if (inputs.hasVisiblePremonition) return 'premonition';

  // 4) Injury replacement alert
  if (inputs.hasPendingInjury) return 'injury';

  // 5) Manager interview / event
  if (inputs.hasPendingEvent) return 'event';

  // 6) Tactical adaptation warning
  if (inputs.hasVisibleAdaptation) return 'adaptation';

  // 7) Mid-season staff coach hire
  if (inputs.hasPendingStaffCoach) return 'staff_coach';

  // 8) Transfer market
  if (inputs.showTransfer) return 'transfer';

  // 8.5) League season summary (placed after awakening/premonition/cup so ack never skips unseen R38 popups)
  if (inputs.showSummary) return 'summary';

  // 9) Manual squad editor & ready-consent overlays
  if (inputs.showEditor) return 'editor';
  if (inputs.hasPendingLeagueStartConsent) return 'league_start_consent';
  if (inputs.showUclPreview) return 'ucl_preview';

  return null;
}
