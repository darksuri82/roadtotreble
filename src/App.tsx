import { lazy, Suspense, useEffect } from 'react';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import { AwakeningCelebrationModal } from './components/common/AwakeningCelebrationModal';
import { AwakeningPremonitionModal } from './components/common/AwakeningPremonitionModal';
import { ChunkRecoveryScreen } from './components/common/ChunkRecovery';
import { FfpOpeningNoticeModal } from './components/common/FfpOpeningNoticeModal';
import { HeaderNav } from './components/common/HeaderNav';
import { InjuryAlertModal } from './components/common/InjuryAlertModal';
import { InjuryReturnToast } from './components/common/InjuryReturnToast';
import { type ChunkRecoveryProps, recoverChunk } from './components/common/lazyChunk';
import { ManagerEventModal } from './components/common/ManagerEventModal';
import { RolePlaystyleUnlockToast } from './components/common/RolePlaystyleUnlockToast';
import { SaveStatusToast } from './components/common/SaveStatusToast';
import { ScreenVeil } from './components/common/ScreenVeil';
import { ScreenSkeleton, type ScreenSkeletonShape } from './components/common/Skeletons';
import { StaffCoachHireModal } from './components/common/StaffCoachHireModal';
import { TacticalAdaptationModal } from './components/common/TacticalAdaptationModal';
import { DraftScreen } from './components/draft/DraftScreen';
import { OffseasonWizard } from './components/dynasty/OffseasonWizard';
import { LeagueSelect } from './components/league/LeagueSelect';
import { MidSeasonReviewModal } from './components/league/MidSeasonReviewModal';
import { MonthlyAwardModal } from './components/league/MonthlyAwardModal';
import { SeasonDashboard } from './components/league/SeasonDashboard';
import { SeasonKickoffModal } from './components/league/SeasonKickoffModal';
import { SeasonSummary } from './components/league/SeasonSummary';
import { AchievementToast } from './components/legacy/AchievementToast';
import { LegacyHubModal } from './components/legacy/LegacyHubModal';
import { MasteryToast } from './components/legacy/MasteryToast';
import { FormationSelect } from './components/setup/FormationSelect';
import { ManagerRouletteScreen } from './components/setup/ManagerRouletteScreen';
import { TitleScreen } from './components/setup/TitleScreen';
import { UclDashboard } from './components/ucl/UclDashboard';
import { isMatchResultModal } from './engine/blockingModalGate';
import { getLeagueById } from './engine/dataLoader';
import { resetBodyScrollOnPhaseChange } from './hooks/useBodyScrollLock';
import { useGlobalModalA11y } from './hooks/useGlobalModalA11y';
import { GameProvider, useGame } from './store/GameContext';
import { describeMatchStage } from './utils/matchStage';

/** v12.91 a screen file that did not arrive: a card in its place, with the header and the save intact. */
function ScreenRecovery({ status, onRetry }: ChunkRecoveryProps<object>) {
  const {
    multiplayerOpen,
    dreamMatchOpen,
    mixedTourneyOpen,
    closeMultiplayer,
    closeDreamMatch,
    closeMixedTourney,
    returnToTitle,
  } = useGame();
  if (status === 'opening') return <ScreenLoadingFallback />;
  return (
    <ChunkRecoveryScreen
      busy={status === 'retrying'}
      onRetry={onRetry}
      onLeave={
        multiplayerOpen
          ? closeMultiplayer
          : dreamMatchOpen
            ? closeDreamMatch
            : mixedTourneyOpen
              ? closeMixedTourney
              : returnToTitle
      }
    />
  );
}

// v12.68.0: multiplayer, dream match and story screens load on first open, not at start-up.
const MultiplayerArena = lazy(() =>
  recoverChunk(
    () => import('./components/multiplayer/MultiplayerArena').then((m) => ({ default: m.MultiplayerArena })),
    ScreenRecovery,
  ),
);
const DreamMatchArena = lazy(() =>
  recoverChunk(
    () => import('./components/dream/DreamMatchArena').then((m) => ({ default: m.DreamMatchArena })),
    ScreenRecovery,
  ),
);
const MixedTournamentArena = lazy(() =>
  recoverChunk(
    () => import('./components/tourney/MixedTournamentArena').then((m) => ({ default: m.MixedTournamentArena })),
    ScreenRecovery,
  ),
);
const StoryModeHub = lazy(() =>
  recoverChunk(
    () => import('./components/story/StoryModeHub').then((m) => ({ default: m.StoryModeHub })),
    ScreenRecovery,
  ),
);
const StorySetupScreen = lazy(() =>
  recoverChunk(
    () => import('./components/story/StorySetupScreen').then((m) => ({ default: m.StorySetupScreen })),
    ScreenRecovery,
  ),
);

function ScreenLoadingFallback({ shape }: { shape?: ScreenSkeletonShape }) {
  return <ScreenSkeleton shape={shape} />;
}

function GameRouter() {
  const {
    state,
    activeTactic,
    chemistry,
    ratings,
    dreamMatchOpen,
    mixedTourneyOpen,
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

  // v12.68.0: focus moves into the top modal, Tab stays inside it, Escape falls back to its close button
  useGlobalModalA11y();

  // Guarantee body scroll lock is cleanly released and viewport scrolls to top on phase transitions (e.g. season_end -> offseason -> season)
  useEffect(() => {
    resetBodyScrollOnPhaseChange();
  }, [state.phase]);

  // v12.91 multiplayer, dream match and the tournament open over the same phase: they also start (and hand back) at the top
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [multiplayerOpen, dreamMatchOpen, mixedTourneyOpen]);

  const isPlayableSeason =
    !dreamMatchOpen &&
    !mixedTourneyOpen &&
    !multiplayerOpen &&
    !soloTickerPlaying &&
    !state.season?.liveHalftime &&
    (state.phase === 'season' || state.phase === 'ucl');

  // v15.7 the notices of a match wait until its result window is closed (they used to lie on its title)
  const noticesAllowed = isPlayableSeason && !isMatchResultModal(activeBlockingModal);
  const injuryReturnToasts =
    noticesAllowed ? (state.season?.injuryReturnToasts ?? []) : [];
  const rolePlaystyleToasts =
    noticesAllowed ? (state.season?.pendingRolePlaystyleToasts ?? []) : [];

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
  const matchStageContext = {
    leagueName: state.season ? getLeagueById(state.season.leagueId).koreanName : null,
    cup: state.season?.cup,
    uclCompleted: state.season?.ucl?.completed,
  };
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
      <ScreenVeil
        sceneKey={
          multiplayerOpen ? 'multiplayer' : dreamMatchOpen ? 'dream' : mixedTourneyOpen ? 'tourney' : state.phase
        }
      />
      <main className="flex-1 w-full max-w-full pb-10">
        {multiplayerOpen ? (
          <Suspense fallback={<ScreenLoadingFallback shape="lobby" />}>
            <MultiplayerArena />
          </Suspense>
        ) : dreamMatchOpen ? (
          <Suspense fallback={<ScreenLoadingFallback shape="versus" />}>
            <DreamMatchArena />
          </Suspense>
        ) : mixedTourneyOpen ? (
          <Suspense fallback={<ScreenLoadingFallback shape="versus" />}>
            <MixedTournamentArena />
          </Suspense>
        ) : (
          <>
            {state.phase === 'title' && <TitleScreen />}
            {state.phase === 'story_hub' && (
              <Suspense fallback={<ScreenLoadingFallback />}>
                <StoryModeHub />
              </Suspense>
            )}
            {state.phase === 'story_setup' && (
              <Suspense fallback={<ScreenLoadingFallback shape="pitch" />}>
                <StorySetupScreen />
              </Suspense>
            )}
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
      <AchievementToast waiting={injuryReturnToasts.length > 0 || rolePlaystyleToasts.length > 0} />
      <MasteryToast waiting={injuryReturnToasts.length > 0 || rolePlaystyleToasts.length > 0} />
      <SaveStatusToast open={saveFailed && !mixedTourneyOpen} onDismiss={dismissSaveFailed} />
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
          stageLabel={describeMatchStage(pendingAwakeningAlert, matchStageContext)}
          carriesOver={!state.storyMode}
          onDismiss={dismissAwakeningAlert}
          club={state.userClub}
        />
      )}
      {pendingPremonitionAlert && (
        <AwakeningPremonitionModal
          key={`premonition-${pendingPremonitionAlert.playerId}-${pendingPremonitionAlert.round}`}
          alert={pendingPremonitionAlert}
          stageLabel={describeMatchStage(pendingPremonitionAlert, matchStageContext)}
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
          hasHeadCoach={Boolean(state.season?.staffCoach?.hiredCoachId)}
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
          staffCoach={
            state.season.staffCoach?.pendingSelection &&
            state.season.staffCoach.offeredCoachIds.length > 0
              ? {
                  offeredCoachIds: state.season.staffCoach.offeredCoachIds,
                  activeTactic,
                  onHire: hireStaffCoach,
                  onSkip: skipStaffCoach,
                }
              : null
          }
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
