import {
  BookOpen,
  Crown,
  Globe,
  HelpCircle,
  Home,
  ScrollText,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { getAchievementProgress } from '../../engine/legacyEngine';
import { useGame } from '../../store/GameContext';
import type { GamePhase } from '../../types/game';
import {
  type GuideTabId,
  OPEN_SOLO_TUTORIAL_EVENT,
  OPEN_SYSTEM_GUIDE_EVENT,
} from '../guide/guideNavigation';
import { SoloVisualTutorialModal } from '../guide/SoloVisualTutorialModal';
import { SystemGuideModal } from '../guide/SystemGuideModal';
import { JerseySvg } from './JerseySvg';
import { PatchNotesModal } from './PatchNotesModal';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { TacticsGuideModal } from './TacticsGuideModal';
import { ALL_ACHIEVEMENTS } from '../../data/achievements';

const STEPS: { phase: GamePhase; label: string }[] = [
  { phase: 'setup', label: '전술' },
  { phase: 'manager_roulette', label: '특성' },
  { phase: 'draft', label: '드래프트' },
  { phase: 'league_select', label: '리그' },
  { phase: 'season', label: '리그·컵' },
  { phase: 'ucl', label: '챔스' },
  { phase: 'season_end', label: '결산' },
];

// Flat broadcast toolbar link: text + mini icon, 1px divider, quiet hover background (no pill borders)
const NAV_LINK_CLS =
  'inline-flex items-center gap-1.5 border-l border-line px-2.5 text-[11px] font-semibold text-slate-300 hover:bg-hover hover:text-white cursor-pointer whitespace-nowrap shrink-0';

export function HeaderNav() {
  const {
    state,
    chemistry,
    ratings,
    legacyState,
    multiplayerOpen,
    openLegacyModal,
    returnToTitle,
  } = useGame();
  const [confirmReset, setConfirmReset] = useState(false);
  const [guideModalTab, setGuideModalTab] = useState<GuideTabId | null>(null);
  const [showTacticsGuide, setShowTacticsGuide] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showTutorialReplay, setShowTutorialReplay] = useState(false);

  useEffect(() => {
    const handleOpenGuide = (e: Event) => {
      const custom = e as CustomEvent<{ tab?: GuideTabId }>;
      setGuideModalTab(custom.detail?.tab ?? 'budget');
    };
    const handleOpenTutorial = () => {
      setGuideModalTab(null);
      setShowTutorialReplay(true);
    };
    window.addEventListener(OPEN_SYSTEM_GUIDE_EVENT, handleOpenGuide);
    window.addEventListener(OPEN_SOLO_TUTORIAL_EVENT, handleOpenTutorial);
    return () => {
      window.removeEventListener(OPEN_SYSTEM_GUIDE_EVENT, handleOpenGuide);
      window.removeEventListener(OPEN_SOLO_TUTORIAL_EVENT, handleOpenTutorial);
    };
  }, []);

  const currentStepIdx = STEPS.findIndex((s) => s.phase === state.phase);
  const achProgress = getAchievementProgress(legacyState);
  const isStoryMode = Boolean(state.storyMode);
  const isTitle =
    state.phase === 'title' || state.phase === 'story_hub' || multiplayerOpen;

  return (
    <>
      <header className="sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b border-line bg-canvas">
        <div className="mx-auto flex h-11 sm:h-12 w-full max-w-6xl items-stretch justify-between gap-2 sm:gap-3 px-2 sm:px-4">
          {/* Brand + Club / Manager */}
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            {!isTitle ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <JerseySvg
                  primaryColor={state.userClub.primaryColor}
                  secondaryColor={state.userClub.secondaryColor}
                  pattern={state.userClub.pattern}
                  label={state.userClub.shortName}
                  size={24}
                />
                <div className="hidden sm:flex h-7 w-6 items-center justify-center">
                  <PixelManagerAvatar
                    avatar={state.manager.avatar}
                    clubPrimaryColor={state.userClub.primaryColor}
                    clubSecondaryColor={state.userClub.secondaryColor}
                    size={20}
                  />
                </div>
              </div>
            ) : (
              <span className="h-4 w-[3px] rounded-[1px] bg-emerald-500 shrink-0" />
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="font-display text-[12px] sm:text-base font-bold tracking-wider text-white whitespace-nowrap truncate">
                  ROAD TO TREBLE
                </span>
                {isStoryMode && !isTitle && (
                  <span className="border-l border-line-strong pl-1.5 sm:pl-2 font-mono text-[9.5px] sm:text-[10px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                    <span className="hidden sm:inline">STORY </span>
                    {state.storyMode?.seasonLabel}
                  </span>
                )}
                {!isStoryMode &&
                  !isTitle &&
                  (state.dynasty?.isDynastyContinuation ||
                    (state.season?.seasonNumber ?? 1) >= 2) && (
                    <span className="border-l border-line-strong pl-1.5 sm:pl-2 font-mono text-[9.5px] sm:text-[10px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                      왕조 S{state.season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 2}/3
                    </span>
                  )}
                <button
                  type="button"
                  onClick={() => setShowPatchNotes(true)}
                  className={`${isTitle ? 'inline-flex' : 'hidden sm:inline-flex xl:hidden'} font-mono text-[10px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0 tabular-nums`}
                  title="패치노트 보기"
                >
                  {CURRENT_APP_VERSION}
                </button>
              </div>
              {!isTitle && (
                <p className="text-[10px] sm:text-[11px] leading-tight text-slate-400 truncate max-w-[130px] sm:max-w-[220px] md:max-w-none">
                  {state.userClub.name} · {state.manager.name} 감독 · {state.formation}
                </p>
              )}
            </div>
          </div>

          {/* Broadcast step indicator (xl desktop only so the toolbar never wraps) */}
          {!isTitle && !isStoryMode && (
            <nav
              aria-label="게임 진행 단계"
              className="hidden xl:flex items-stretch text-[10.5px] shrink-0"
            >
              {STEPS.map((step, idx) => {
                const active = idx === currentStepIdx;
                const passed = idx < currentStepIdx;
                return (
                  <span
                    key={step.phase}
                    aria-current={active ? 'step' : undefined}
                    className={`inline-flex items-center border-b-2 px-1.5 whitespace-nowrap tabular-nums ${
                      active
                        ? 'border-emerald-500 font-bold text-white'
                        : passed
                          ? 'border-transparent font-medium text-slate-400'
                          : 'border-transparent font-medium text-slate-600'
                    }`}
                  >
                    {idx + 1}.{step.label}
                  </span>
                );
              })}
            </nav>
          )}

          {/* Flat broadcast toolbar: text / mini-icon links split by 1px dividers */}
          <div className="flex items-stretch shrink-0">
            {!isTitle &&
              state.phase !== 'manager_roulette' &&
              state.phase !== 'setup' &&
              state.phase !== 'story_setup' && (
                <div className="hidden sm:flex items-center gap-2.5 border-l border-line px-2.5 text-[11px] tabular-nums whitespace-nowrap shrink-0">
                  <span className="inline-flex items-baseline gap-1 text-slate-500">
                    OVR
                    <strong className="font-display text-[13px] text-white">
                      {ratings.ovr || '-'}
                    </strong>
                  </span>
                  <span className="inline-flex items-baseline gap-1 text-slate-500">
                    케미
                    <strong className="font-display text-[13px] text-emerald-300">
                      {chemistry.total}
                    </strong>
                  </span>
                </div>
              )}

            <button
              id="open-patchnotes-btn"
              type="button"
              onClick={() => setShowPatchNotes(true)}
              className={NAV_LINK_CLS}
              title="버전별 패치노트 열기"
            >
              <ScrollText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden lg:inline xl:hidden">패치노트</span>
            </button>

            <button
              id="open-global-top15-btn"
              type="button"
              onClick={() => openLegacyModal('global_top15')}
              className={NAV_LINK_CLS}
              title="글로벌 랭킹 (역대 TOP 30 · 주간 TOP 10 · 당일 TOP 20 · 지난 날짜 TOP 3) 열기"
            >
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden lg:inline">글로벌 랭킹</span>
            </button>

            {!isTitle && (
              <>
                <button
                  id="open-legacy-btn"
                  type="button"
                  onClick={() => openLegacyModal('hof')}
                  className={`${NAV_LINK_CLS} hover:text-amber-200`}
                  title={`명예의 전당 및 ${ALL_ACHIEVEMENTS.length}종 히든 도전과제 열기`}
                >
                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="hidden lg:inline">레거시</span>
                  <span className="hidden lg:inline font-mono text-[10px] text-amber-300/90 tabular-nums">
                    {achProgress.unlocked}/{achProgress.total}
                  </span>
                </button>

                <button
                  id="open-tactics-guide-btn"
                  type="button"
                  onClick={() => setShowTacticsGuide(true)}
                  className={NAV_LINK_CLS}
                  title="전술 & 플레이스타일 상성 도감 · 부상 & 사기 가이드 열기"
                >
                  <BookOpen className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="hidden lg:inline">전술 도감</span>
                </button>

                <button
                  id="open-guide-btn"
                  type="button"
                  onClick={() => setGuideModalTab('budget')}
                  className={NAV_LINK_CLS}
                  title="게임 시스템 & 부상·사기 가이드 열기"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="hidden lg:inline">가이드</span>
                </button>

                <div className="flex items-stretch shrink-0 border-l border-line">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1 px-2 sm:px-2.5 text-[11px] font-semibold text-slate-500 hover:bg-hover hover:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                      title="타이틀로 (진행 상황은 저장됩니다)"
                      aria-label="타이틀로"
                    >
                      <Home className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden lg:inline xl:hidden">타이틀</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 px-1.5 text-[11px] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReset(false);
                          returnToTitle();
                        }}
                        className="rounded border border-emerald-500/50 px-2 py-1 font-bold text-emerald-300 hover:bg-emerald-500/15 cursor-pointer whitespace-nowrap"
                      >
                        타이틀로
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded border border-line-strong px-2 py-1 text-slate-300 hover:bg-hover cursor-pointer whitespace-nowrap"
                      >
                        취소
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {guideModalTab && (
        <SystemGuideModal
          initialTab={guideModalTab}
          onClose={() => setGuideModalTab(null)}
          onOpenTutorial={() => {
            setGuideModalTab(null);
            setShowTutorialReplay(true);
          }}
        />
      )}
      {showTutorialReplay && (
        <SoloVisualTutorialModal
          open={showTutorialReplay}
          mode="replay"
          onClose={() => setShowTutorialReplay(false)}
        />
      )}
      <TacticsGuideModal
        open={showTacticsGuide}
        onClose={() => setShowTacticsGuide(false)}
      />
      {showPatchNotes && (
        <PatchNotesModal onClose={() => setShowPatchNotes(false)} />
      )}
    </>
  );
}
