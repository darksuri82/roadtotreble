import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Crown,
  GraduationCap,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { MINIGAME_100_GOALS_TARGET } from '../../data/achievements';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { LazyPatchNotesModal, LazySystemGuideModal } from '../common/lazyDocModals';
import { STORY_SCENARIOS } from '../../data/story/storyRegistry';
import { getAchievementProgress } from '../../engine/legacyEngine';
import { getMasteryTotals } from '../../engine/masteryEngine';
import { createEmptyMasteryState } from '../../engine/masteryState';
import { getTotalStoryStars } from '../../engine/storyModeEngine';
import {
  buildHofOpponentPool,
  type MinigameOpponentProfile,
  pickRandomHofOpponent,
} from '../../engine/titleMinigameOpponents';
import { loadMinigameTotalGoals } from '../../engine/titleMinigameStorage';
import { evaluateHorizontalSwipe } from '../../hooks/useTabSwipeAndKeys';
import {
  GLOBAL_ALL_TIME_TOP_LIMIT,
  GLOBAL_DAILY_TOP_LIMIT,
  GLOBAL_WEEKLY_TOP_LIMIT,
} from '../../services/globalRankingService';
import { readCareerSaveSummary, useGame } from '../../store/GameContext';
import type { CareerSaveSummary } from '../../store/GameContext';
import {
  clearSaveRecoveryNotice,
  downloadSaveExport,
  readSaveRecoveryNotice,
} from '../../store/saveRecovery';
import { SaveFileMenu } from './SaveFileMenu';
import type { GamePhase } from '../../types/game';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { ProfileCustomizerModal } from '../common/ProfileCustomizerModal';
import {
  dismissWhatsNewForVersion,
  hasWhatsNewEverBeenDismissed,
  isWhatsNewDismissed,
  WhatsNewModal,
} from '../common/WhatsNewModal';
import {
  isSoloTutorialDismissed,
  SoloVisualTutorialModal,
} from '../guide/SoloVisualTutorialModal';
import { RoadToTrebleHeroSvg } from './RoadToTrebleHeroSvg';
import {
  type MinigameTouchInputState,
  TitleMinigameCanvas,
} from './TitleMinigameCanvas';
import { formatManagerTitle } from '../../utils/managerTitle';

let whatsNewClosedThisSession = false;

/** v15.6 nothing of this player's is kept here yet: no career, no finished season, no story star, no popup ever closed */
function isFirstVisit(seasonCount: number, storyStars: number): boolean {
  return (
    seasonCount === 0 &&
    storyStars === 0 &&
    !whatsNewClosedThisSession &&
    !hasWhatsNewEverBeenDismissed() &&
    !isSoloTutorialDismissed() &&
    readCareerSaveSummary() === null
  );
}

const ROAD_STAGES = [
  { label: '드래프트', accent: 'text-emerald-300' },
  { label: '5대 리그', accent: 'text-sky-300' },
  { label: '자국 컵', accent: 'text-rose-300' },
  { label: '챔피언스리그', accent: 'text-amber-300' },
] as const;

// Auxiliary menu cell: flat panel cell inside a 1px hairline grid (no icon boxes, no per-card borders)
const AUX_CELL_CLS =
  'group flex items-center justify-between gap-2 bg-panel px-3 py-2.5 text-left hover:bg-hover cursor-pointer touch-manipulation';

const CAREER_PHASE_LABEL: Partial<Record<GamePhase, string>> = {
  setup: '구단 설정',
  manager_roulette: '감독 선택',
  draft: '드래프트',
  league_select: '리그 선택',
  ucl: 'UCL',
  season_end: '시즌 결산',
  offseason: '오프시즌',
};

function describeCareerSave(summary: CareerSaveSummary): string {
  // progress first so a narrow screen truncates the club name, not the round
  const parts: string[] = [];
  parts.push(`시즌 ${summary.seasonNumber}/3${summary.phase === 'offseason' ? ' 준비' : ''}`);
  if (summary.phase === 'season' && summary.round !== null) {
    parts.push(
      summary.totalRounds ? `${summary.round}/${summary.totalRounds}R` : `${summary.round}R`,
    );
  } else {
    const label = CAREER_PHASE_LABEL[summary.phase];
    if (label) parts.push(label);
  }
  if (summary.clubName) parts.push(summary.clubName);
  return parts.join(' · ');
}

export function TitleScreen() {
  const {
    state,
    startNewCareer,
    resumeCareerSave,
    applyUserProfile,
    legacyState,
    legacyModalOpen,
    storyCodex,
    openStoryHub,
    openLegacyModal,
    openDreamMatch,
    openMixedTourney,
    openMultiplayer,
    recordTitleMinigameGoal,
  } = useGame();
  const [showGuide, setShowGuide] = useState(false);
  const [careerSave, setCareerSave] = useState<CareerSaveSummary | null>(() =>
    readCareerSaveSummary(),
  );
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<boolean>(() => readSaveRecoveryNotice());
  const [recoveryExported, setRecoveryExported] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showProfileCustomizer, setShowProfileCustomizer] = useState(false);
  // v15.6 a newcomer meets the tutorial first; what changed since the last version means nothing to him
  const [tutorialMode, setTutorialMode] = useState<'welcome' | 'onboarding' | 'replay' | null>(() =>
    isFirstVisit(legacyState.hallOfFame.length, getTotalStoryStars(storyCodex)) ? 'welcome' : null,
  );
  const [showWhatsNew, setShowWhatsNew] = useState<boolean>(
    () => tutorialMode === null && !whatsNewClosedThisSession && !isWhatsNewDismissed(CURRENT_APP_VERSION),
  );
  const [bannerPage, setBannerPage] = useState<1 | 2>(1);
  const [minigameSessionScore, setMinigameSessionScore] = useState<{
    player: number;
    rival: number;
  }>({ player: 0, rival: 0 });
  const [minigameResetSignal, setMinigameResetSignal] = useState(0);
  const [totalMinigameGoals, setTotalMinigameGoals] = useState<number>(() =>
    loadMinigameTotalGoals(),
  );
  const [padThumb, setPadThumb] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  const hofOpponentPool = useMemo(
    () =>
      buildHofOpponentPool({
        userHofEntries: legacyState.hallOfFame,
        excludeManagerName: state.manager.name,
      }),
    [legacyState.hallOfFame, state.manager.name],
  );
  const [currentHofOpponent, setCurrentHofOpponent] =
    useState<MinigameOpponentProfile>(() =>
      pickRandomHofOpponent(hofOpponentPool, {
        userPrimaryColor: state.userClub.primaryColor,
      }),
    );

  const touchInputRef = useRef<MinigameTouchInputState>({
    moveX: 0,
    moveY: 0,
    kickQueued: false,
  });
  const dpadPointerIdRef = useRef<number | null>(null);
  const bannerSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const achProgress = getAchievementProgress(legacyState);
  const masteryTotals = getMasteryTotals(legacyState.mastery ?? createEmptyMasteryState());
  const seasonCount = legacyState.hallOfFame.length;
  const storyStars = getTotalStoryStars(storyCodex);
  const maxStoryStars = STORY_SCENARIOS.length * 3;

  const isAnyModalOpen =
    showProfileCustomizer ||
    showGuide ||
    Boolean(tutorialMode) ||
    showPatchNotes ||
    showWhatsNew ||
    legacyModalOpen;

  const rollNextHofOpponent = useCallback(() => {
    setCurrentHofOpponent((prev) =>
      pickRandomHofOpponent(hofOpponentPool, {
        excludeId: prev.id,
        userPrimaryColor: state.userClub.primaryColor,
      }),
    );
  }, [hofOpponentPool, state.userClub.primaryColor]);

  const handleToggleBannerPage = useCallback(
    (nextPage: 1 | 2) => {
      setBannerPage((prev) => {
        if (prev === 1 && nextPage === 2) {
          rollNextHofOpponent();
        }
        return nextPage;
      });
      if (nextPage === 1) {
        touchInputRef.current.moveX = 0;
        touchInputRef.current.moveY = 0;
        touchInputRef.current.kickQueued = false;
        setPadThumb({ x: 0, y: 0 });
      }
    },
    [rollNextHofOpponent],
  );

  const handleBannerSwipeComplete = useCallback(
    (dx: number, dy: number) => {
      const dir = evaluateHorizontalSwipe(dx, dy);
      if (dir) {
        handleToggleBannerPage(bannerPage === 1 ? 2 : 1);
      }
    },
    [bannerPage, handleToggleBannerPage],
  );

  const handleScoreChange = useCallback(
    (player: number, rival: number) => {
      setMinigameSessionScore({ player, rival });
    },
    [],
  );

  const handlePlayerMinigameGoal = useCallback(() => {
    const res = recordTitleMinigameGoal();
    setTotalMinigameGoals(res.totalGoals);
  }, [recordTitleMinigameGoal]);

  const handleResetMinigameScore = useCallback(() => {
    setMinigameSessionScore({ player: 0, rival: 0 });
    rollNextHofOpponent();
    setMinigameResetSignal((n) => n + 1);
  }, [rollNextHofOpponent]);

  const updateDpadFromPointer = useCallback(
    (clientX: number, clientY: number, rect: DOMRect) => {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(18, rect.width * 0.36);
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        touchInputRef.current.moveX = 0;
        touchInputRef.current.moveY = 0;
        setPadThumb({ x: 0, y: 0 });
        return;
      }
      const clamped = Math.min(dist, maxR);
      const nx = dx / dist;
      const ny = dy / dist;
      const mag = clamped / maxR;
      touchInputRef.current.moveX = nx * mag;
      touchInputRef.current.moveY = ny * mag;
      setPadThumb({ x: nx * clamped * 0.65, y: ny * clamped * 0.65 });
    },
    [],
  );

  const clearDpad = useCallback(() => {
    dpadPointerIdRef.current = null;
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    setPadThumb({ x: 0, y: 0 });
  }, []);

  const handleStartSoloClick = () => {
    // v12.61: a career in progress is never overwritten by one tap
    if (careerSave && !confirmOverwrite) {
      setConfirmOverwrite(true);
      return;
    }
    setConfirmOverwrite(false);
    if (!isSoloTutorialDismissed()) {
      setTutorialMode('onboarding');
      return;
    }
    startNewCareer();
  };

  const handleResumeClick = () => {
    if (!resumeCareerSave()) {
      setCareerSave(null);
    }
  };

  const dismissRecoveryNotice = () => {
    clearSaveRecoveryNotice();
    setRecoveryNotice(false);
  };

  return (
    <>
      <div className="mx-auto flex min-h-[calc(100dvh-48px)] max-w-4xl flex-col justify-center px-3 py-2.5 sm:px-5 sm:py-6">
        {/* Official Road To Treble Hero */}
        <section className="relative overflow-hidden rounded-lg border border-line bg-panel px-3 py-3.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] sm:px-9 sm:py-7">
          <div className="relative mx-auto max-w-2xl">
            {/* Top utility row: season · version (left) / tutorial link (right) */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-semibold text-slate-500 tabular-nums min-w-0">
                <span className="whitespace-nowrap">2026-27</span>
                <span aria-hidden="true" className="h-3 w-px bg-line-strong" />
                <button
                  id="hero-version-badge"
                  type="button"
                  onClick={() => setShowWhatsNew(true)}
                  className="inline-flex min-h-9 items-center px-1 font-mono text-[11px] font-bold text-emerald-300 underline-offset-4 hover:text-emerald-200 hover:underline cursor-pointer whitespace-nowrap"
                  title="이번 업데이트 보기"
                >
                  {CURRENT_APP_VERSION}
                </button>
              </div>

              <button
                id="hero-tutorial-btn"
                type="button"
                onClick={() => setTutorialMode('replay')}
                className="btn-ghost min-h-9 shrink-0 gap-1.5 px-3 text-xs"
              >
                <GraduationCap className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                입문 튜토리얼
              </button>
            </div>

            {/* Official game title — crisp single-line championship wordmark */}
            <div className="mt-2 sm:mt-3 flex flex-col items-center select-none">
              <h1
                aria-label="ROAD TO TREBLE"
                className="font-display inline-flex items-baseline justify-center gap-2 sm:gap-2.5 text-[1.8rem] min-[400px]:text-[2.15rem] sm:text-[2.95rem] font-bold leading-none tracking-[0.06em] sm:tracking-[0.08em] whitespace-nowrap"
              >
                <span className="title-road-word">ROAD TO</span>
                <span className="relative inline-block pb-1 sm:pb-1.5">
                  <span className="title-treble-word">TREBLE</span>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] sm:h-[2.5px] bg-gradient-to-r from-amber-300/20 via-amber-200 to-amber-400/25"
                  />
                </span>
              </h1>
            </div>

            {/* High-density retro pixel "Road To Treble" 2-page centerpiece */}
            <div className="mx-auto mt-2.5 sm:mt-3.5 max-w-xl overflow-hidden rounded-lg border border-line-strong bg-[#060b14] shadow-[inset_0_1px_0_rgba(243,223,177,0.16)]">
              <div
                className="group relative touch-pan-y"
                onTouchStart={(e) => {
                  if (e.touches.length !== 1) {
                    bannerSwipeStartRef.current = null;
                    return;
                  }
                  const t = e.touches[0];
                  bannerSwipeStartRef.current = { x: t.clientX, y: t.clientY };
                }}
                onTouchEnd={(e) => {
                  const start = bannerSwipeStartRef.current;
                  bannerSwipeStartRef.current = null;
                  if (!start || e.touches.length > 0) return;
                  const t = e.changedTouches[0];
                  if (!t) return;
                  handleBannerSwipeComplete(t.clientX - start.x, t.clientY - start.y);
                }}
                onTouchCancel={() => {
                  bannerSwipeStartRef.current = null;
                }}
                onPointerDown={(e) => {
                  if (e.pointerType !== 'mouse' || e.button !== 0) return;
                  if (e.target instanceof HTMLElement && e.target.closest('button')) {
                    return;
                  }
                  bannerSwipeStartRef.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerUp={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  const start = bannerSwipeStartRef.current;
                  bannerSwipeStartRef.current = null;
                  if (!start) return;
                  handleBannerSwipeComplete(e.clientX - start.x, e.clientY - start.y);
                }}
                onPointerCancel={() => {
                  bannerSwipeStartRef.current = null;
                }}
              >
                {bannerPage === 1 ? (
                  <RoadToTrebleHeroSvg
                    managerAvatar={state.manager.avatar}
                    clubPrimaryColor={state.userClub.primaryColor}
                    clubSecondaryColor={state.userClub.secondaryColor}
                    clubPattern={state.userClub.pattern}
                  />
                ) : (
                  <TitleMinigameCanvas
                    managerName={state.manager.name}
                    managerAvatar={state.manager.avatar}
                    clubName={state.userClub.name}
                    clubPrimaryColor={state.userClub.primaryColor}
                    clubSecondaryColor={state.userClub.secondaryColor}
                    opponent={currentHofOpponent}
                    paused={isAnyModalOpen}
                    resetSignal={minigameResetSignal}
                    initialPlayerScore={minigameSessionScore.player}
                    initialRivalScore={minigameSessionScore.rival}
                    touchInputRef={touchInputRef}
                    onScoreChange={handleScoreChange}
                    onPlayerGoal={handlePlayerMinigameGoal}
                  />
                )}

                {/* Left / Right minimal frameless translucent arrows (zero box clutter on artwork) */}
                <button
                  id="title-banner-prev-btn"
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleBannerPage(bannerPage === 1 ? 2 : 1);
                  }}
                  aria-label="이전 화면"
                  title={bannerPage === 1 ? '미니 축구' : '첫 화면'}
                  className="absolute left-0.5 top-1/2 -translate-y-1/2 z-10 flex h-10 w-9 items-center justify-center rounded-md text-white/25 pointer-coarse:text-white/70 transition-colors duration-150 group-hover:text-white/70 hover:!bg-[#060b14]/35 hover:!text-white cursor-pointer touch-manipulation"
                >
                  <ChevronLeft className="h-3.5 w-3.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                </button>
                <button
                  id="title-banner-next-btn"
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleBannerPage(bannerPage === 1 ? 2 : 1);
                  }}
                  aria-label="다음 화면"
                  title={bannerPage === 1 ? '미니 축구' : '첫 화면'}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 z-10 flex h-10 w-9 items-center justify-center rounded-md text-white/25 pointer-coarse:text-white/70 transition-colors duration-150 group-hover:text-white/70 hover:!bg-[#060b14]/35 hover:!text-white cursor-pointer touch-manipulation"
                >
                  <ChevronRight className="h-3.5 w-3.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                </button>

                {/* Page 1 whisper-quiet ghost Easter Egg hint (no heavy box) */}
                {bannerPage === 1 && (
                  <button
                    id="title-minigame-hint-btn"
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleToggleBannerPage(2);
                    }}
                    className="hit-40 absolute bottom-1 right-2 z-10 inline-flex items-center gap-1 px-1 py-0.5 text-[11px] font-semibold text-emerald-200/85 transition-colors duration-150 hover:!text-emerald-200 cursor-pointer whitespace-nowrap touch-manipulation [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]"
                    title="1v1 미니 축구"
                  >
                    <span>미니 축구 ›</span>
                  </button>
                )}

                {/* Page dots only show where you are; the two arrows change the page */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5"
                >
                  {([1, 2] as const).map((page) => (
                    <span
                      key={page}
                      className={`h-1 rounded-full transition-colors duration-150 ${
                        bannerPage === page ? 'w-2.5 bg-emerald-400/75' : 'w-1 bg-white/25'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {bannerPage === 1 ? (
                <div className="grid grid-cols-4 divide-x divide-line border-t border-line bg-canvas text-[10px] font-bold sm:text-[11px]">
                  {ROAD_STAGES.map((stage, idx) => (
                    <div
                      key={stage.label}
                      className={`flex items-center justify-center gap-1.5 min-w-0 px-1 py-1.5 sm:py-2 ${stage.accent}`}
                    >
                      <span className="hidden sm:inline font-mono text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">
                        0{idx + 1}
                      </span>
                      <span className="truncate whitespace-nowrap">
                        {stage.label}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-stretch divide-x divide-line border-t border-line bg-canvas text-[10px] font-bold sm:text-[11px]">
                  {/* Controls HUD cell (matches Page 1 hairline broadcast strip) */}
                  <div className="flex flex-1 items-center justify-center gap-1.5 sm:gap-2 min-w-0 px-2 py-1.5 sm:py-2">
                    <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap">
                      <kbd className="rounded-[3px] border border-line-strong bg-raised px-1 py-px font-mono text-[10px] font-bold text-slate-200 leading-tight">
                        WASD/↑↓←→
                      </kbd>
                      <span className="text-sky-300">이동</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden sm:inline text-slate-600"
                    >
                      ·
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap">
                      <kbd className="rounded-[3px] border border-emerald-400/35 bg-emerald-500/10 px-1 py-px font-mono text-[10px] font-bold text-emerald-300 leading-tight">
                        SPACE
                      </kbd>
                      <span className="text-emerald-300">킥</span>
                    </span>

                    <span className="sm:hidden inline-flex items-center gap-1.5 whitespace-nowrap truncate">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                      />
                      <span className="text-slate-200">1v1 미니 축구</span>
                    </span>
                  </div>

                  {/* Cumulative Goals HUD cell */}
                  <div className="flex shrink-0 items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 whitespace-nowrap">
                    <span className="text-[10px] font-semibold text-slate-500">
                      누적 골
                    </span>
                    <span className="font-mono font-extrabold tabular-nums">
                      <span
                        className={
                          totalMinigameGoals >= MINIGAME_100_GOALS_TARGET
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }
                      >
                        {totalMinigameGoals}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500">
                        /{MINIGAME_100_GOALS_TARGET}
                      </span>
                    </span>
                    {totalMinigameGoals >= MINIGAME_100_GOALS_TARGET && (
                      <span
                        className="text-amber-300 text-[10px] leading-none"
                        title="업적 달성 · 터치라인의 전설"
                      >
                        ★
                      </span>
                    )}
                  </div>

                  {/* Flat hairline Reset HUD action cell */}
                  <button
                    id="title-minigame-reset-btn"
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleResetMinigameScore();
                    }}
                    className="group/reset flex shrink-0 items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-slate-400 hover:bg-hover hover:text-white cursor-pointer whitespace-nowrap touch-manipulation"
                    title="점수를 0:0으로 되돌립니다. 누적 골은 그대로입니다."
                  >
                    <RotateCcw className="h-3 w-3 shrink-0 text-slate-500 group-hover/reset:text-amber-300" />
                    <span className="hidden sm:inline">점수 리셋</span>
                    <span className="sm:hidden">리셋</span>
                  </button>
                </div>
              )}

              {/* Integrated Handheld Arcade Controller Deck (mobile / touch only, seamlessly attached to Page 2 stadium card) */}
              {bannerPage === 2 && (
                <div
                  aria-label="미니 축구 조작"
                  className="flex items-center justify-between gap-2 border-t border-line bg-[#0a101b] px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] lg:hidden [@media(pointer:coarse)]:flex select-none touch-none"
                >
                  {/* Left: Sculpted Tactile 8-Way Thumbstick Well */}
                  <div
                    role="application"
                    aria-label="이동"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      dpadPointerIdRef.current = e.pointerId;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      updateDpadFromPointer(
                        e.clientX,
                        e.clientY,
                        e.currentTarget.getBoundingClientRect(),
                      );
                    }}
                    onPointerMove={(e) => {
                      if (dpadPointerIdRef.current !== e.pointerId) return;
                      e.preventDefault();
                      updateDpadFromPointer(
                        e.clientX,
                        e.clientY,
                        e.currentTarget.getBoundingClientRect(),
                      );
                    }}
                    onPointerUp={(e) => {
                      if (dpadPointerIdRef.current !== e.pointerId) return;
                      clearDpad();
                    }}
                    onPointerCancel={(e) => {
                      if (dpadPointerIdRef.current !== e.pointerId) return;
                      clearDpad();
                    }}
                    className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full border border-line-strong bg-[#060a12] shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] touch-none select-none"
                  >
                    {/* Subtle precision crosshair lines */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-3 top-1/2 h-px -translate-y-1/2 bg-white/[0.06]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-3 left-1/2 w-px -translate-x-1/2 bg-white/[0.06]"
                    />
                    {/* Directional ticks with live tilt highlight */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-1 text-[7px] leading-none ${
                        padThumb.y < -5 ? 'text-emerald-300' : 'text-slate-600'
                      }`}
                    >
                      ▲
                    </span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-1 text-[7px] leading-none ${
                        padThumb.y > 5 ? 'text-emerald-300' : 'text-slate-600'
                      }`}
                    >
                      ▼
                    </span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-1 text-[7px] leading-none ${
                        padThumb.x < -5 ? 'text-emerald-300' : 'text-slate-600'
                      }`}
                    >
                      ◀
                    </span>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute right-1 text-[7px] leading-none ${
                        padThumb.x > 5 ? 'text-emerald-300' : 'text-slate-600'
                      }`}
                    >
                      ▶
                    </span>
                    {/* Tactile dark-steel thumb cap */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none flex h-8 w-8 items-center justify-center rounded-full border border-emerald-400/55 bg-gradient-to-b from-[#1a293d] to-[#0e1726] shadow-[0_2px_6px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.16)]"
                      style={{
                        transform: `translate(${padThumb.x}px, ${padThumb.y}px)`,
                      }}
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-400/75" />
                    </div>
                  </div>

                  {/* Center: Handheld Console Goal Progress Gauge & Speaker Grille */}
                  <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1.5 px-1">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 whitespace-nowrap tabular-nums">
                      <span>
                        {totalMinigameGoals >= MINIGAME_100_GOALS_TARGET
                          ? `${MINIGAME_100_GOALS_TARGET}골 달성`
                          : `${MINIGAME_100_GOALS_TARGET}골까지`}
                      </span>
                      {totalMinigameGoals >= MINIGAME_100_GOALS_TARGET && (
                        <span className="text-amber-300">★</span>
                      )}
                    </div>
                    <div className="h-1.5 w-20 overflow-hidden rounded-full border border-line bg-canvas">
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                          totalMinigameGoals >= MINIGAME_100_GOALS_TARGET
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                        style={{
                          transform: `scaleX(${Math.min(1, totalMinigameGoals / MINIGAME_100_GOALS_TARGET)})`,
                        }}
                      />
                    </div>
                    {/* Subtle handheld speaker-grille micro slits */}
                    <div
                      aria-hidden="true"
                      className="mt-0.5 flex items-center gap-1"
                    >
                      <span className="h-[2px] w-2 rounded-full bg-slate-800" />
                      <span className="h-[2px] w-3 rounded-full bg-slate-800" />
                      <span className="h-[2px] w-3 rounded-full bg-slate-800" />
                      <span className="h-[2px] w-2 rounded-full bg-slate-800" />
                    </div>
                  </div>

                  {/* Right: Symmetrical Circular Tactile Arcade KICK Button */}
                  <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-full border border-line bg-[#060a12] p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)]">
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        touchInputRef.current.kickQueued = true;
                      }}
                      onClick={(e) => {
                        e.currentTarget.blur();
                      }}
                      className="flex h-full w-full flex-col items-center justify-center rounded-full border border-emerald-400/60 bg-gradient-to-b from-emerald-500/28 to-emerald-700/18 shadow-[0_2px_6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(167,243,208,0.32)] active:translate-y-px active:from-emerald-500/45 active:to-emerald-600/35 cursor-pointer touch-none select-none whitespace-nowrap"
                    >
                      <span className="font-display text-[13px] font-bold leading-none tracking-[0.14em] text-emerald-200">
                        KICK
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Slim 1-line compact manager & club profile bar (~50px height) */}
            <div className="mx-auto mt-2.5 sm:mt-3.5 max-w-xl">
              <button
                id="title-profile-customizer-btn"
                type="button"
                onClick={() => setShowProfileCustomizer(true)}
                className="group flex h-[50px] w-full items-center justify-between gap-2 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-left hover:border-line-strong hover:bg-hover cursor-pointer touch-manipulation sm:px-3"
                title="감독 외형, 이름, 구단명, 유니폼을 바꿉니다"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="flex h-8 w-7 shrink-0 items-center justify-center">
                    <PixelManagerAvatar
                      avatar={state.manager.avatar}
                      clubPrimaryColor={state.userClub.primaryColor}
                      clubSecondaryColor={state.userClub.secondaryColor}
                      size={22}
                    />
                  </div>
                  <JerseySvg
                    primaryColor={state.userClub.primaryColor}
                    secondaryColor={state.userClub.secondaryColor}
                    pattern={state.userClub.pattern}
                    label={state.userClub.shortName}
                    size={26}
                  />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate text-xs sm:text-[13px] font-extrabold text-white">
                        {state.userClub.name}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-emerald-300 shrink-0">
                        {state.userClub.shortName}
                      </span>
                    </div>
                    <div className="truncate text-[10px] sm:text-[11px] text-slate-400">
                      {formatManagerTitle(state.manager.name)}
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-bold text-slate-300 group-hover:text-white whitespace-nowrap shrink-0">
                  <SlidersHorizontal className="h-3 w-3 text-emerald-400 shrink-0" />
                  바꾸기
                </span>
              </button>
            </div>

            {/* One solid CTA, three ghost mode entries */}
            <div className="mx-auto mt-3 sm:mt-4 max-w-xl space-y-2">
              {careerSave ? (
                <>
                  <button
                    id="title-resume-btn"
                    type="button"
                    onClick={handleResumeClick}
                    className="btn-primary group w-full gap-2 px-4 py-3 sm:px-6 sm:py-3.5 text-sm sm:text-base touch-manipulation"
                  >
                    <Play className="h-4 w-4 fill-current shrink-0" />
                    <span className="whitespace-nowrap">이어하기</span>
                    <span className="min-w-0 truncate text-[11px] sm:text-xs font-semibold opacity-80">
                      {describeCareerSave(careerSave)}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                  {!confirmOverwrite ? (
                    <button
                      id="title-start-btn"
                      type="button"
                      onClick={handleStartSoloClick}
                      className="btn-ghost w-full gap-2 px-4 py-2.5 text-xs sm:text-sm touch-manipulation"
                    >
                      새 커리어 시작
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/8 px-3 py-2">
                      <span className="min-w-0 flex-1 text-left text-[11px] sm:text-xs font-semibold text-rose-100 break-keep">
                        진행 중인 커리어를 덮어씁니다
                      </span>
                      <button
                        id="title-start-btn"
                        type="button"
                        onClick={handleStartSoloClick}
                        className="min-h-9 shrink-0 rounded-md border border-rose-400/55 px-2.5 py-1.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/15 touch-manipulation"
                      >
                        새로 시작
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmOverwrite(false)}
                        className="min-h-9 shrink-0 rounded-md border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-hover touch-manipulation"
                      >
                        취소
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  id="title-start-btn"
                  type="button"
                  onClick={handleStartSoloClick}
                  className="btn-primary group w-full gap-2 px-4 py-3 sm:px-6 sm:py-3.5 text-sm sm:text-base touch-manipulation"
                >
                  <Play className="h-4 w-4 fill-current shrink-0" />
                  <span className="whitespace-nowrap">새 커리어 시작</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              )}

              {recoveryNotice && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-raised px-3 py-2"
                >
                  <span className="min-w-0 flex-1 text-left text-[11px] font-semibold text-amber-100 break-keep">
                    {recoveryExported
                      ? '백업 파일을 내려받았습니다'
                      : '읽지 못한 세이브를 백업해 두었습니다'}
                  </span>
                  {!recoveryExported && (
                    <button
                      type="button"
                      onClick={() => setRecoveryExported(downloadSaveExport())}
                      className="min-h-9 shrink-0 rounded-md border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/15 touch-manipulation"
                    >
                      내보내기
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={dismissRecoveryNotice}
                    className="min-h-9 shrink-0 rounded-md border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-hover touch-manipulation"
                  >
                    닫기
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4 md:gap-2">
                <button
                  id="title-story-mode-btn"
                  type="button"
                  onClick={openStoryHub}
                  className="btn-ghost border-rose-400/40 text-rose-100 hover:bg-rose-500/12 min-w-0 gap-1 sm:gap-1.5 overflow-hidden px-1.5 py-2.5 sm:px-3 sm:py-3 text-[10.5px] sm:text-xs touch-manipulation"
                >
                  <span className="whitespace-nowrap truncate">스토리 모드</span>
                  <span className="hidden sm:inline font-mono text-[10px] font-bold text-amber-300 whitespace-nowrap tabular-nums">
                    ★ {storyStars}/{maxStoryStars}
                  </span>
                </button>

                <button
                  id="title-multiplayer-btn"
                  type="button"
                  onClick={() => openMultiplayer(null)}
                  className="btn-ghost border-sky-400/40 text-sky-100 hover:bg-sky-500/12 min-w-0 gap-1 sm:gap-1.5 overflow-hidden px-1.5 py-2.5 sm:px-3 sm:py-3 text-[10.5px] sm:text-xs touch-manipulation"
                >
                  <span className="whitespace-nowrap truncate">멀티플레이</span>
                  <span className="hidden sm:inline text-[10px] font-semibold text-sky-300 whitespace-nowrap">
                    1v1 · 리그
                  </span>
                </button>

                <button
                  id="title-dream-match-btn"
                  type="button"
                  onClick={() => openDreamMatch(null)}
                  className="btn-ghost border-amber-400/40 text-amber-100 hover:bg-amber-500/12 min-w-0 gap-1 sm:gap-1.5 overflow-hidden px-1.5 py-2.5 sm:px-3 sm:py-3 text-[10.5px] sm:text-xs touch-manipulation"
                >
                  <span className="whitespace-nowrap truncate">드림 매치</span>
                  <span className="hidden sm:inline text-[10px] font-semibold text-amber-300 whitespace-nowrap">
                    역대 팀
                  </span>
                </button>

                <button
                  id="title-mixed-tourney-btn"
                  type="button"
                  onClick={openMixedTourney}
                  className="btn-ghost border-amber-400/40 text-amber-100 hover:bg-amber-500/12 min-w-0 gap-1 sm:gap-1.5 overflow-hidden px-1.5 py-2.5 sm:px-3 sm:py-3 text-[10.5px] sm:text-xs touch-manipulation"
                >
                  <span className="whitespace-nowrap truncate">16강 토너먼트</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Auxiliary menu: one hairline-divided strip (5 columns on desktop; on mobile 2x2 with the codex as a slim row between) */}
        <nav
          aria-label="보조 메뉴"
          className="mt-2.5 sm:mt-3 grid grid-cols-2 md:grid-cols-[1fr_1.3fr_1fr_1fr_1.1fr] gap-px overflow-hidden rounded-lg border border-line bg-line"
        >
          <button
            id="title-legacy-card"
            type="button"
            onClick={() => openLegacyModal('hof')}
            className={AUX_CELL_CLS}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-white sm:text-[13px]">
                <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span className="truncate">명예의 전당</span>
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-500 truncate tabular-nums sm:text-[11px]">
                {seasonCount}시즌 · {achProgress.unlocked}/{achProgress.total}
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-slate-200 sm:block" />
          </button>

          <button
            id="title-global-top15-card"
            type="button"
            onClick={() => openLegacyModal('global_top15')}
            className={AUX_CELL_CLS}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-white sm:text-[13px] truncate">
                글로벌 랭킹
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 truncate tabular-nums sm:text-[11px]">
                역대 {GLOBAL_ALL_TIME_TOP_LIMIT} · 주간 {GLOBAL_WEEKLY_TOP_LIMIT} · 일일 {GLOBAL_DAILY_TOP_LIMIT}
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-sky-300 sm:block" />
          </button>

          <button
            id="title-mastery-card"
            type="button"
            onClick={() => openLegacyModal('mastery')}
            className={`${AUX_CELL_CLS} col-span-2 max-md:min-h-10 md:col-span-1`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3 md:block">
              <div className="text-[11px] font-bold text-white sm:text-[13px] truncate">
                마스터리 도감
              </div>
              <div
                aria-hidden="true"
                className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-line md:hidden"
              >
                <div className="h-full bg-emerald-500" style={{ width: `${masteryTotals.percent}%` }} />
              </div>
              <div className="shrink-0 text-[10px] font-mono text-slate-500 tabular-nums sm:text-[11px] md:mt-0.5">
                {masteryTotals.unlocked}/{masteryTotals.total}
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-emerald-300 sm:block" />
          </button>

          <button
            id="title-patchnotes-card"
            type="button"
            onClick={() => setShowPatchNotes(true)}
            className={AUX_CELL_CLS}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-white sm:text-[13px] truncate">
                패치노트
              </div>
              <div className="mt-0.5 text-[10px] font-mono text-slate-500 truncate tabular-nums sm:text-[11px]">
                {CURRENT_APP_VERSION}
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-sky-300 sm:block" />
          </button>

          <button
            id="title-guide-card"
            type="button"
            onClick={() => setShowGuide(true)}
            className={AUX_CELL_CLS}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-white sm:text-[13px] truncate">
                가이드
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 truncate sm:text-[11px]">
                전술 · 시너지 · 규칙
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-slate-200 sm:block" />
          </button>
        </nav>

        <SaveFileMenu />
      </div>

      {showProfileCustomizer && (
        <ProfileCustomizerModal
          initialNickname={state.manager.name}
          initialAvatar={state.manager.avatar}
          initialClubProfile={state.userClub}
          onApply={({ nickname, avatar, clubProfile }) =>
            applyUserProfile({
              clubProfile,
              managerName: nickname,
              managerAvatar: avatar,
            })
          }
          onClose={() => setShowProfileCustomizer(false)}
        />
      )}
      {showGuide && (
        <LazySystemGuideModal
          onClose={() => setShowGuide(false)}
          onOpenTutorial={() => {
            setShowGuide(false);
            setTutorialMode('replay');
          }}
        />
      )}
      {tutorialMode && (
        <SoloVisualTutorialModal
          key={tutorialMode}
          open={Boolean(tutorialMode)}
          mode={tutorialMode}
          onClose={() => {
            if (tutorialMode === 'welcome') {
              whatsNewClosedThisSession = true;
              dismissWhatsNewForVersion(CURRENT_APP_VERSION);
            }
            setTutorialMode(null);
          }}
          onProceed={startNewCareer}
        />
      )}
      {showPatchNotes && (
        <LazyPatchNotesModal onClose={() => setShowPatchNotes(false)} />
      )}
      {showWhatsNew && (
        <WhatsNewModal
          onClose={() => {
            whatsNewClosedThisSession = true;
            setShowWhatsNew(false);
          }}
          onOpenPatchNotes={() => {
            whatsNewClosedThisSession = true;
            setShowWhatsNew(false);
            setShowPatchNotes(true);
          }}
          onOpenTutorial={
            careerSave || seasonCount > 0
              ? undefined
              : () => {
                  whatsNewClosedThisSession = true;
                  setShowWhatsNew(false);
                  setTutorialMode('replay');
                }
          }
        />
      )}
    </>
  );
}
