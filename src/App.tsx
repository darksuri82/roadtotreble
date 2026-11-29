import { useEffect } from 'react';
import { AwakeningCelebrationModal } from './components/common/AwakeningCelebrationModal';
import { AwakeningPremonitionModal } from './components/common/AwakeningPremonitionModal';
import { FfpOpeningNoticeModal } from './components/common/FfpOpeningNoticeModal';
import { HeaderNav } from './components/common/HeaderNav';
import { InjuryAlertModal } from './components/common/InjuryAlertModal';
import { InjuryReturnToast } from './components/common/InjuryReturnToast';
import { ManagerEventModal } from './components/common/ManagerEventModal';
import { StaffCoachHireModal } from './components/common/StaffCoachHireModal';
import { TacticalAdaptationModal } from './components/common/TacticalAdaptationModal';
import { DraftScreen } from './components/draft/DraftScreen';
import { DreamMatchArena } from './components/dream/DreamMatchArena';
import { OffseasonWizard } from './components/dynasty/OffseasonWizard';
import { LeagueSelect } from './components/league/LeagueSelect';
import { SeasonDashboard } from './components/league/SeasonDashboard';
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
    swapSquadPositions,
    resolveManagerEvent,
    dismissManagerEventResolution,
    dismissInjuryAlerts,
    dismissInjuryReturnToast,
    hireStaffCoach,
    skipStaffCoach,
    dismissFfpOpeningNotice,
    dismissAdaptationAlert,
    dismissAwakeningAlert,
    dismissPremonitionAlert,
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
  const canShowAwakeningPhase =
    !dreamMatchOpen &&
    !multiplayerOpen &&
    !soloTickerPlaying &&
    !state.season?.liveHalftime &&
    (state.phase === 'season' ||
      state.phase === 'ucl' ||
      state.phase === 'season_end');
  const isTransferOpen = Boolean(state.season?.transferMarket.isOpen);
  const hasPendingFfpNotice = Boolean(
    isPlayableSeason &&
      !isTransferOpen &&
      state.season?.pendingFfpOpeningNotice &&
      state.season?.budgetState &&
      state.season.budgetState.ffpTier >= 1,
  );
  // Awakening pops IMMEDIATELY after the match in which it occurred (even before transfer/coach/injury modals or on season_end)
  const pendingAwakeningAlert =
    canShowAwakeningPhase && !hasPendingFfpNotice
      ? (state.season?.pendingAwakeningAlerts?.[0] ?? null)
      : null;
  // v10.3.0: Premonition pops right after awakening (1-time concise notification, never overlapping)
  const pendingPremonitionAlert =
    canShowAwakeningPhase && !hasPendingFfpNotice && !pendingAwakeningAlert
      ? (state.season?.pendingPremonitionAlerts?.[0] ?? null)
      : null;
  // Mid-season Staff Coach fires alongside Window 2 (19R / 17R) — MUST NOT be blocked by isTransferOpen,
  // because SeasonDashboard & UclDashboard intentionally hold TransferMarketModal until StaffCoach is resolved!
  const hasPendingStaffCoach = Boolean(
    isPlayableSeason &&
      !hasPendingFfpNotice &&
      !pendingAwakeningAlert &&
      !pendingPremonitionAlert &&
      state.season?.staffCoach?.pendingSelection &&
      state.season.staffCoach.offeredCoachIds.length > 0,
  );
  const pendingInjuryAlerts =
    isPlayableSeason &&
    !hasPendingFfpNotice &&
    !pendingAwakeningAlert &&
    !pendingPremonitionAlert &&
    !hasPendingStaffCoach &&
    !isTransferOpen
      ? (state.season?.pendingInjuryAlerts ?? [])
      : [];
  const injuryReturnToasts =
    isPlayableSeason ? (state.season?.injuryReturnToasts ?? []) : [];
  const pendingAdaptationAlert =
    isPlayableSeason &&
    !hasPendingFfpNotice &&
    !pendingAwakeningAlert &&
    !pendingPremonitionAlert &&
    !hasPendingStaffCoach &&
    !isTransferOpen &&
    pendingInjuryAlerts.length === 0
      ? (state.season?.tacticalAdaptation?.pendingAlert ?? null)
      : null;
  const activeManagerEvent =
    isPlayableSeason &&
    !hasPendingFfpNotice &&
    !pendingAwakeningAlert &&
    !pendingPremonitionAlert &&
    !hasPendingStaffCoach &&
    !isTransferOpen &&
    pendingInjuryAlerts.length === 0 &&
    !pendingAdaptationAlert
      ? (state.season?.managerEvents?.activeEvent ?? null)
      : null;
  const lastManagerResolution =
    isPlayableSeason &&
    !hasPendingFfpNotice &&
    !pendingAwakeningAlert &&
    !pendingPremonitionAlert &&
    !hasPendingStaffCoach &&
    !isTransferOpen &&
    pendingInjuryAlerts.length === 0 &&
    !pendingAdaptationAlert
      ? (state.season?.managerEvents?.lastResolution ?? null)
      : null;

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
      <InjuryReturnToast
        toasts={injuryReturnToasts}
        onDismiss={dismissInjuryReturnToast}
      />
      {hasPendingFfpNotice && state.season?.budgetState && (
        <FfpOpeningNoticeModal
          budgetState={state.season.budgetState}
          managerAvatar={state.manager.avatar}
          managerName={state.manager.name}
          userClub={state.userClub}
          onDismiss={dismissFfpOpeningNotice}
        />
      )}
      {hasPendingStaffCoach && state.season?.staffCoach && (
        <StaffCoachHireModal
          offeredCoachIds={state.season.staffCoach.offeredCoachIds}
          activeTactic={activeTactic}
          onHire={hireStaffCoach}
          onSkip={skipStaffCoach}
        />
      )}
      <InjuryAlertModal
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
      {pendingAwakeningAlert && (
        <AwakeningCelebrationModal
          alert={pendingAwakeningAlert}
          onDismiss={dismissAwakeningAlert}
        />
      )}
      {pendingPremonitionAlert && (
        <AwakeningPremonitionModal
          alert={pendingPremonitionAlert}
          onDismiss={dismissPremonitionAlert}
        />
      )}
      {pendingAdaptationAlert && (
        <TacticalAdaptationModal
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
      <ManagerEventModal
        activeEvent={activeManagerEvent}
        lastResolution={lastManagerResolution}
        managerAvatar={state.manager.avatar}
        managerName={state.manager.name}
        userClub={state.userClub}
        onSelectChoice={resolveManagerEvent}
        onDismissResolution={dismissManagerEventResolution}
      />
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <GameRouter />
    </GameProvider>
  );
}
