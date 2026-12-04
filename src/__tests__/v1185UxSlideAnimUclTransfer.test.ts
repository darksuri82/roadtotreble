import { describe, expect, it } from 'vitest';
import cupChampionSrc from '../components/league/CupChampionModal.tsx?raw';
import leagueFinaleSrc from '../components/league/LeagueFinaleBannerModal.tsx?raw';
import offseasonSaleSrc from '../components/dynasty/OffseasonPlayerSaleModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import formationSelectSrc from '../components/setup/FormationSelect.tsx?raw';
import managerRouletteSrc from '../components/setup/ManagerRouletteScreen.tsx?raw';
import newsFeedModalSrc from '../components/common/NewsFeedModal.tsx?raw';
import pitchBoardSrc from '../components/common/PitchBoard.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import { resolveActiveBlockingModal } from '../engine/blockingModalGate';
import {
  evaluateHorizontalSwipe,
  SWIPE_AXIS_RATIO,
  SWIPE_MIN_DX,
} from '../hooks/useTabSwipeAndKeys';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { loadStoryScenarioBundle } from '../data/story/storyRegistry';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';

function createLeagueEndStateQualifiedForUcl(): GameState {
  let st = gameReducer(createInitialState(), { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  st = gameReducer(st, { type: 'DISMISS_FFP_OPENING_NOTICE' });
  st = gameReducer(st, { type: 'SKIP_TO_SEASON_END' });

  // Force user standing into 1st place (with ucl: null, matching natural Top-4 league finish)
  const standings = [...st.season!.standings];
  const userIdx = standings.findIndex((r) => r.isUser);
  if (userIdx > 0) {
    const [userRow] = standings.splice(userIdx, 1);
    standings.unshift(userRow);
  }
  return {
    ...st,
    phase: 'season_end',
    season: {
      ...st.season!,
      standings,
      ucl: null,
      pendingLeagueFinaleBanner: false,
      cupChampionCelebrated: true,
      pendingAwakeningAlerts: [],
      pendingPremonitionAlerts: [],
      pendingInjuryAlerts: [],
      managerEvents: st.season!.managerEvents
        ? {
            ...st.season!.managerEvents,
            activeEvent: null,
            lastResolution: null,
          }
        : undefined,
      tacticalAdaptation: st.season!.tacticalAdaptation
        ? { ...st.season!.tacticalAdaptation, pendingAlert: null }
        : undefined,
      staffCoach: st.season!.staffCoach
        ? { ...st.season!.staffCoach, pendingSelection: false }
        : undefined,
    },
  };
}

describe('v11.8.5 UX Slide · Swipe/Keys · Animation Diet · Manual UCL Special Transfer', () => {
  it('enforces strict horizontal swipe thresholds (|dx| >= 56 && |dx| > |dy| * 1.6)', () => {
    expect(SWIPE_MIN_DX).toBe(56);
    expect(SWIPE_AXIS_RATIO).toBe(1.6);

    // Below min dx
    expect(evaluateHorizontalSwipe(-55, 0)).toBeNull();
    expect(evaluateHorizontalSwipe(55, 0)).toBeNull();

    // Vertical scroll or shallow diagonal must be rejected
    expect(evaluateHorizontalSwipe(-60, 40)).toBeNull(); // 60 <= 40 * 1.6 (64)
    expect(evaluateHorizontalSwipe(60, -38)).toBeNull(); // 60 <= 38 * 1.6 (60.8)
    expect(evaluateHorizontalSwipe(10, 140)).toBeNull();

    // Clear intentional horizontal swipe accepted
    expect(evaluateHorizontalSwipe(-56, 0)).toBe('left');
    expect(evaluateHorizontalSwipe(56, 0)).toBe('right');
    expect(evaluateHorizontalSwipe(-80, 45)).toBe('left'); // 80 > 72
    expect(evaluateHorizontalSwipe(90, -50)).toBe('right'); // 90 > 80
  });

  it('never opens transfer market on season_end or ENTER_UCL_MODE and enters league_phase directly without softlock', () => {
    const atSeasonEnd = createLeagueEndStateQualifiedForUcl();
    expect(atSeasonEnd.phase).toBe('season_end');
    expect(atSeasonEnd.season!.transferMarket.isOpen).toBe(false);
    expect(resolveActiveBlockingModal(atSeasonEnd)).toBeNull();

    // Enter UCL -> advances directly to league_phase (UCL special_transfer removed in Phase 1)
    const inUcl = gameReducer(atSeasonEnd, { type: 'ENTER_UCL_MODE' });
    expect(inUcl.phase).toBe('ucl');
    expect(inUcl.season!.ucl?.stage).toBe('league_phase');
    expect(inUcl.season!.transferMarket.isOpen).toBe(false);
    expect(resolveActiveBlockingModal(inUcl)).toBeNull();
  }, 20000);

  it('enters UCL R16 directly in Story Mode without special_transfer or softlock', async () => {
    const munBundle = await loadStoryScenarioBundle('0708_manutd');
    const setup = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle: munBundle },
    });
    const started = gameReducer(setup, {
      type: 'START_STORY_SEASON',
      payload: { bundle: munBundle },
    });
    const atSeasonEnd: GameState = {
      ...started,
      phase: 'season_end',
      season: {
        ...started.season!,
        currentRound: 38,
        pendingLeagueFinaleBanner: false,
        cupChampionCelebrated: true,
        pendingAwakeningAlerts: [],
        pendingPremonitionAlerts: [],
      },
    };

    const inUcl = gameReducer(atSeasonEnd, { type: 'ENTER_UCL_MODE' });
    expect(inUcl.phase).toBe('ucl');
    expect(inUcl.season!.ucl?.isDirectR16).toBe(true);
    expect(inUcl.season!.ucl?.stage).toBe('r16');
    expect(inUcl.season!.transferMarket.isOpen).toBe(false);
    expect(resolveActiveBlockingModal(inUcl)).toBeNull();
  });

  it('verifies animation diet, mobile slide pagination, swipe guards, and removal of UCL special transfer buttons', () => {
    // Ceremony modals carry dedicated ceremony entrance; everyday utility modals dropped fade-up/stagger-in
    expect(cupChampionSrc).toContain('modal-panel--ceremony');
    expect(leagueFinaleSrc).toContain('modal-panel--ceremony');
    expect(whatsNewSrc).not.toContain('fade-up');
    expect(offseasonSaleSrc).not.toContain('stagger-in');
    expect(offseasonSaleSrc).not.toContain('fade-up');

    // Mobile 2x2 formation slide & manager trait slide + swipe guards
    expect(formationSelectSrc).toContain('FORMATIONS_PER_MOBILE_PAGE = 4');
    expect(formationSelectSrc).toContain('useSwipeAndArrowKeys');
    expect(managerRouletteSrc).toContain('TRAITS_PER_MOBILE_PAGE = 6');
    expect(managerRouletteSrc).toContain('useSwipeAndArrowKeys');
    expect(newsFeedModalSrc).toContain('useTabSwipeAndKeys');
    expect(pitchBoardSrc).toContain('data-no-swipe="true"');

    // UclDashboard no longer exposes removed UCL special transfer buttons
    expect(uclDashboardSrc).not.toContain('id="ucl-open-special-transfer-btn"');
    expect(uclDashboardSrc).not.toContain('id="ucl-skip-special-transfer-btn"');
  });
});
