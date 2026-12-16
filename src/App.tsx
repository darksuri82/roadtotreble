import { useEffect } from 'react';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import { AwakeningCelebrationModal } from './components/common/AwakeningCelebrationModal';
import { AwakeningPremonitionModal } from './components/common/AwakeningPremonitionModal';
import { FfpOpeningNoticeModal } from './components/common/FfpOpeningNoticeModal';
import { HeaderNav } from './components/common/HeaderNav';
import { InjuryAlertModal } from './components/common/InjuryAlertModal';
import { InjuryReturnToast } from './components/common/InjuryReturnToast';
import { ManagerEventModal } from './components/common/ManagerEventModal';
import { RolePlaystyleUnlockToast } from './components/common/RolePlaystyleUnlockToast';
import { SaveStatusToast } from './components/common/SaveStatusToast';
import { StaffCoachHireModal } from './components/common/StaffCoachHireModal';
import { TacticalAdaptationModal } from './components/common/TacticalAdaptationModal';
import { DraftScreen } from './components/draft/DraftScreen';
import { DreamMatchArena } from './components/dream/DreamMatchArena';
import { OffseasonWizard } from './components/dynasty/OffseasonWizard';
import { LeagueSelect } from './components/league/LeagueSelect';
import { MidSeasonReviewModal } from './components/league/MidSeasonReviewModal';
import { MonthlyAwardModal } from './components/league/MonthlyAwardModal';
import { SeasonDashboard } from './components/league/SeasonDashboard';
import { SeasonKickoffModal } from './components/league/SeasonKickoffModal';
import { SeasonSummary } from './components/league/SeasonSummary';
import { AchievementToast } from './components/legacy/AchievementToast';
import { LegacyHubModal } from './components/legacy/LegacyHubModal';
import { MultiplayerArena } from './components/multiplayer/MultiplayerArena';
import { FormationSelect } from './components/setup/FormationSelect';
import { ManagerRouletteScreen } from './components/setup/ManagerRouletteScreen';
import { TitleScreen } from './components/setup/TitleScreen';
import { StoryModeHub } from './components/story/StoryModeHub';
import { StorySetupScreen } from './components/story/StorySetupScreen';
import { UclDashboard } from './components/ucl/UclDashboard';
import { resetBodyScrollOnPhaseChange } from './hooks/useBodyScrollLock';
import { GameProvider, useGame } from './store/GameContext';

function GameRouter() {
  const {
    state,
    activeTactic,
    chemistry,
    ratings,
    dreamMatchOpen,
    multiplayerOpen,
    soloTickerPlaying,
    activeBlockingModal,
    swapSquadPositions,
    resolveManagerEvent,
    dismissManagerEventResolution,
    dismissInjuryAlerts,
    dismissInjuryReturnToast,
    dismissRolePlaystyleToast,
    hireStaffCoach,
    skipStaffCoach,
    dismissFfpOpeningNotice,
    dismissKickoffBriefing,
    dismissMidSeasonReview,
    dismissMonthlyAwardModal,
    dismissAdaptationAlert,
    dismissAwakeningAlert,
    dismissPremonitionAlert,
    saveFailed,
    dismissSaveFailed,
  } = useGame();

  // Guarantee body scroll lock is cleanly released and viewport scrolls to top on phase transitions (e.g. season_end -> offseason -> season)
  useEffect(() => {
    resetBodyScrollOnPhaseChange();
  }, [state.phase]);

  const isPlayableSeason =
    !dreamMatchOpen &&
    !multiplayerOpen &&
    !soloTickerPlaying &&
    !state.season?.liveHalftime &&
    (state.phase === 'season' || state.phase === 'ucl');

  const injuryReturnToasts =
    isPlayableSeason ? (state.season?.injuryReturnToasts ?? []) : [];
  const rolePlaystyleToasts =
    isPlayableSeason ? (state.season?.pendingRolePlaystyleToasts ?? []) : [];

  // Single Active Blocking Modal Gate (resolved synchronously via resolveActiveBlockingModal in GameContext)
  // Priority: 1) Match/Trophy/Finale/UCL -> 1.5) Season Kickoff -> 2) FFP -> 3) Awakening -> Premonition -> 4) Injury -> 5) Manager Event -> 6) Adaptation -> 6.5) Mid-Season Review -> 7) Staff Coach -> 8) Transfer -> 9) Resume
  const hasPendingKickoffBriefing = Boolean(
    activeBlockingModal === 'season_kickoff_briefing' && state.season,
  );
  const hasPendingFfpNotice = Boolean(
    activeBlockingModal === 'ffp_opening_notice' &&
      state.season?.budgetState &&
      state.season.budgetState.ffpTier >= 1,
  );
  const pendingAwakeningAlert =
    activeBlockingModal === 'awakening_celebration'
      ? (state.season?.pendingAwakeningAlerts?.[0] ?? null)
      : null;
  const pendingPremonitionAlert =
    activeBlockingModal === 'awakening_premonition' && !pendingAwakeningAlert
      ? (state.season?.pendingPremonitionAlerts?.[0] ?? null)
      : null;
  const pendingInjuryAlerts =
    activeBlockingModal === 'injury_alert' && !pendingAwakeningAlert
      ? (state.season?.pendingInjuryAlerts ?? [])
      : [];
  const pendingMonthlyAward =
    activeBlockingModal === 'monthly_award'
      ? (state.season?.monthlyAwards?.pendingAwardModal ?? null)
      : null;
  const activeManagerEvent =
    activeBlockingModal === 'manager_event'
      ? (state.season?.managerEvents?.activeEvent ?? null)
      : null;
  const lastManagerResolution =
    activeBlockingModal === 'manager_event'
      ? (state.season?.managerEvents?.lastResolution ?? null)
      : null;
  const pendingAdaptationAlert =
    activeBlockingModal === 'tactical_adaptation'
      ? (state.season?.tacticalAdaptation?.pendingAlert ?? null)
      : null;
  const hasPendingMidSeasonReview = Boolean(
    activeBlockingModal === 'mid_season_review' && state.season,
  );
  const hasPendingStaffCoach = Boolean(
    activeBlockingModal === 'staff_coach_hire' &&
      !pendingAwakeningAlert &&
      !pendingPremonitionAlert &&
      state.season?.staffCoach?.pendingSelection &&
      state.season.staffCoach.offeredCoachIds.length > 0,
  );

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col">
      <HeaderNav />
      <main className="flex-1 w-full max-w-full pb-10">
        {multiplayerOpen ? (
          <MultiplayerArena />
        ) : dreamMatchOpen ? (
          <DreamMatchArena />
        ) : (
          <>
            {state.phase === 'title' && <TitleScreen />}
            {state.phase === 'story_hub' && <StoryModeHub />}
            {state.phase === 'story_setup' && <StorySetupScreen />}
            {state.phase === 'manager_roulette' && <ManagerRouletteScreen />}
            {state.phase === 'setup' && <FormationSelect />}
            {state.phase === 'draft' && <DraftScreen />}
            {state.phase === 'league_select' && <LeagueSelect />}
            {state.phase === 'season' && <SeasonDashboard />}
            {state.phase === 'ucl' && <UclDashboard />}
            {state.phase === 'season_end' && <SeasonSummary />}
            {state.phase === 'offseason' && <OffseasonWizard />}
          </>
        )}
      </main>
      <LegacyHubModal />
      <AchievementToast />
      <SaveStatusToast open={saveFailed} onDismiss={dismissSaveFailed} />
      <InjuryReturnToast
        toasts={injuryReturnToasts}
        onDismiss={dismissInjuryReturnToast}
      />
      <RolePlaystyleUnlockToast
        toasts={rolePlaystyleToasts}
        onDismiss={dismissRolePlaystyleToast}
      />
      {hasPendingKickoffBriefing && state.season && (
        <SeasonKickoffModal
          key={`kickoff-${state.season.seasonNumber ?? 1}-${state.season.leagueId}`}
          state={state}
          chemistry={chemistry}
          ratings={ratings}
          onStartSeason={dismissKickoffBriefing}
        />
      )}
      {hasPendingFfpNotice && state.season?.budgetState && (
        <FfpOpeningNoticeModal
          key={`ffp-${state.season.seasonNumber ?? 1}-${state.season.leagueId}`}
          budgetState={state.season.budgetState}
          managerAvatar={state.manager.avatar}
          managerName={state.manager.name}
          userClub={state.userClub}
          onDismiss={dismissFfpOpeningNotice}
        />
      )}
      {pendingAwakeningAlert && (
        <AwakeningCelebrationModal
          key={`awakening-${pendingAwakeningAlert.playerId}-${pendingAwakeningAlert.round}`}
          alert={pendingAwakeningAlert}
          onDismiss={dismissAwakeningAlert}
        />
      )}
      {pendingPremonitionAlert && (
        <AwakeningPremonitionModal
          key={`premonition-${pendingPremonitionAlert.playerId}-${pendingPremonitionAlert.round}`}
          alert={pendingPremonitionAlert}
          onDismiss={dismissPremonitionAlert}
        />
      )}
      {pendingInjuryAlerts.length > 0 && (
        <InjuryAlertModal
          key={`injury-${pendingInjuryAlerts.map((a) => a.playerId).join(',')}`}
          alerts={pendingInjuryAlerts}
          formation={state.formation}
          starters={state.starters}
          bench={state.bench}
          chemistry={chemistry}
          ratings={ratings}
          managerTraitId={state.manager.traitId}
          conditionMap={state.season?.playerConditions}
          onSwapSlots={swapSquadPositions}
          onConfirmClose={dismissInjuryAlerts}
        />
      )}
      {pendingMonthlyAward && state.season && (
        <MonthlyAwardModal
          key={pendingMonthlyAward.id}
          award={pendingMonthlyAward}
          leagueId={state.season.leagueId}
          onDismiss={dismissMonthlyAwardModal}
        />
      )}
      {(activeManagerEvent || lastManagerResolution) && (
        <ManagerEventModal
          key={`event-${activeManagerEvent ? activeManagerEvent.templateId : `res:${lastManagerResolution?.eventTitle ?? 'done'}`}`}
          activeEvent={activeManagerEvent}
          lastResolution={lastManagerResolution}
          managerAvatar={state.manager.avatar}
          managerName={state.manager.name}
          userClub={state.userClub}
          onSelectChoice={resolveManagerEvent}
          onDismissResolution={dismissManagerEventResolution}
        />
      )}
      {pendingAdaptationAlert && (
        <TacticalAdaptationModal
          key={`adaptation-${pendingAdaptationAlert.id}`}
          alert={pendingAdaptationAlert}
          managerAvatar={state.manager.avatar}
          managerName={state.manager.name}
          userClub={state.userClub}
          onDismiss={dismissAdaptationAlert}
          onGoToTactics={() => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('rtt:go-to-tactics'));
            }
          }}
        />
      )}
      {hasPendingMidSeasonReview && state.season && (
        <MidSeasonReviewModal
          key={`midseason-${state.season.seasonNumber ?? 1}-r${state.season.currentRound}`}
          state={state}
          ratings={ratings}
          onProceed={dismissMidSeasonReview}
        />
      )}
      {hasPendingStaffCoach && state.season?.staffCoach && (
        <StaffCoachHireModal
          key={`staff-coach-${state.season.staffCoach.offeredCoachIds.join(',')}`}
          offeredCoachIds={state.season.staffCoach.offeredCoachIds}
          activeTactic={activeTactic}
          onHire={hireStaffCoach}
          onSkip={skipStaffCoach}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <GameProvider>
        <GameRouter />
      </GameProvider>
    </AppErrorBoundary>
  );
}
