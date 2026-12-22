import {
  BookOpen,
  Crown,
  Globe,
  HelpCircle,
  Home,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatFormationShort } from '../../data/formations';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { LazyPatchNotesModal, LazySystemGuideModal } from './lazyDocModals';
import { getAchievementProgress } from '../../engine/legacyEngine';
import { playUiSfx, setUiSfxMuted } from '../../engine/uiSfx';
import { useUiSfxMuted } from '../../hooks/useUiSfxMuted';
import { useGame } from '../../store/GameContext';
import type { GamePhase } from '../../types/game';
import {
  type GuideTabId,
  OPEN_SOLO_TUTORIAL_EVENT,
  OPEN_SYSTEM_GUIDE_EVENT,
} from '../guide/guideNavigation';
import { SoloVisualTutorialModal } from '../guide/SoloVisualTutorialModal';
import { JerseySvg } from './JerseySvg';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { TacticsGuideModal } from './TacticsGuideModal';
import { ALL_ACHIEVEMENTS } from '../../data/achievements';
import { formatManagerTitle } from '../../utils/managerTitle';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';

const STEPS: { phase: GamePhase; label: string }[] = [
  { phase: 'setup', label: '전술' },
  { phase: 'manager_roulette', label: '특성' },
  { phase: 'draft', label: '드래프트' },
  { phase: 'league_select', label: '리그' },
  { phase: 'season', label: '리그·컵' },
  { phase: 'ucl', label: 'UCL' },
  { phase: 'season_end', label: '결산' },
];

// Flat broadcast toolbar link: text + mini icon, 1px divider, quiet hover background (no pill borders).
// On a phone every link is one 36px icon cell, so the club name keeps the rest of the bar.
const NAV_LINK_CLS =
  'items-center gap-1.5 border-l border-line min-w-9 justify-center px-2.5 max-sm:px-0 text-[11px] font-semibold text-slate-300 hover:bg-hover hover:text-white cursor-pointer whitespace-nowrap shrink-0';

export function HeaderNav() {
  const {
    state,
    chemistry,
    legacyState,
    multiplayerOpen,
    openLegacyModal,
    returnToTitle,
  } = useGame();
  const [confirmReset, setConfirmReset] = useState(false);
  const [guideModalTab, setGuideModalTab] = useState<GuideTabId | null>(null);
  const [guideModalSection, setGuideModalSection] = useState<string | undefined>(undefined);
  const [showTacticsGuide, setShowTacticsGuide] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showTutorialReplay, setShowTutorialReplay] = useState(false);
  const sfxMuted = useUiSfxMuted();

  useEffect(() => {
    const handleOpenGuide = (e: Event) => {
      const custom = e as CustomEvent<{ tab?: GuideTabId; section?: string }>;
      setGuideModalTab(custom.detail?.tab ?? 'budget');
      setGuideModalSection(custom.detail?.section);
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
  // The title screen already has its own version badge and 글로벌 랭킹 / 패치노트 rows.
  const isTitleScreen = state.phase === 'title' && !multiplayerOpen;
  // v12.88 one season format everywhere ("시즌 2/3"); the offseason already counts the season it builds
  const starterOvr = starterAverageOvr(state.starters);
  const seasonNo =
    state.phase === 'offseason' && state.dynasty?.offseason
      ? state.dynasty.offseason.targetSeasonNumber
      : (state.season?.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 2);
  const seasonChip = isStoryMode
    ? { mode: '스토리 ', label: state.storyMode?.seasonLabel ?? '' }
    : state.dynasty?.isDynastyContinuation || (state.season?.seasonNumber ?? 1) >= 2
      ? { mode: '왕조 ', label: `시즌 ${seasonNo}/3` }
      : null;
  // v12.91 in a career a phone keeps five links: 패치노트 is on the title screen, 글로벌 랭킹 is a tab of 명예의 전당
  const careerDesktopOnly = isTitle ? 'inline-flex' : 'hidden sm:inline-flex';
  // while the bar asks 타이틀로/취소 on a phone, the other links step aside so the club name stays readable
  const linkCls = confirmReset ? `${NAV_LINK_CLS} max-sm:hidden` : NAV_LINK_CLS;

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

            {/* v12.91 in a career the club name leads the bar (the brand and the name used to cut each other) */}
            {isTitle ? (
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <span className="font-display truncate whitespace-nowrap text-[12px] sm:text-base font-bold tracking-wider text-white">
                  ROAD TO TREBLE
                </span>
                {!isTitleScreen && (
                  <button
                    type="button"
                    onClick={() => setShowPatchNotes(true)}
                    className="hit-40 inline-flex shrink-0 cursor-pointer whitespace-nowrap font-mono text-[11px] font-bold tabular-nums text-emerald-400 hover:text-emerald-300"
                    title="패치노트"
                  >
                    {CURRENT_APP_VERSION}
                  </button>
                )}
              </div>
            ) : (
              <div className="min-w-0">
                <p
                  className="truncate text-[12px] max-sm:tracking-tight sm:text-[13px] font-extrabold leading-tight text-white"
                  title={state.userClub.name}
                >
                  {state.userClub.name}
                </p>
                <p className="mt-0.5 truncate text-[11px] leading-tight text-slate-400 tabular-nums">
                  {seasonChip && (
                    <>
                      <span className="font-bold text-amber-300">
                        <span className="max-sm:hidden">{seasonChip.mode}</span>
                        {seasonChip.label}
                      </span>
                      {' · '}
                    </>
                  )}
                  <span className={seasonChip ? 'hidden 2xl:inline' : 'max-sm:hidden'}>{formatManagerTitle(state.manager.name)} · </span>
                  {formatFormationShort(state.formation)}
                </p>
              </div>
            )}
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
                    선발 OVR
                    <strong className="font-display text-[13px] text-white">
                      {starterOvr > 0 ? formatDecimal1(starterOvr) : '-'}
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

            {!isTitleScreen && (
            <>
            <button
              id="open-patchnotes-btn"
              type="button"
              onClick={() => setShowPatchNotes(true)}
              className={`${careerDesktopOnly} ${linkCls}`}
              title="패치노트"
            >
              <ScrollText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden lg:inline xl:hidden">패치노트</span>
            </button>

            <button
              id="open-global-top15-btn"
              type="button"
              onClick={() => openLegacyModal('global_top15')}
              className={`${careerDesktopOnly} ${linkCls}`}
              title="글로벌 랭킹"
            >
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden lg:inline xl:hidden">글로벌 랭킹</span>
            </button>
            </>
            )}

            {!isTitle && (
              <>
                <button
                  id="open-legacy-btn"
                  type="button"
                  onClick={() => openLegacyModal('hof')}
                  className={`inline-flex ${linkCls} hover:text-amber-200`}
                  title={`명예의 전당 · 업적 ${ALL_ACHIEVEMENTS.length}개`}
                >
                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="hidden lg:inline">명예의 전당</span>
                  <span className="hidden lg:inline xl:hidden font-mono text-[10px] text-amber-300/90 tabular-nums">
                    {achProgress.unlocked}/{achProgress.total}
                  </span>
                </button>

                <button
                  id="open-tactics-guide-btn"
                  type="button"
                  onClick={() => setShowTacticsGuide(true)}
                  className={`inline-flex ${linkCls}`}
                  title="전술 도감"
                >
                  <BookOpen className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="hidden lg:inline">전술 도감</span>
                </button>

                <button
                  id="open-guide-btn"
                  type="button"
                  onClick={() => {
                    setGuideModalSection(undefined);
                    setGuideModalTab('budget');
                  }}
                  className={`inline-flex ${linkCls}`}
                  title="가이드북"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="hidden lg:inline">가이드</span>
                </button>
              </>
            )}

            <button
              id="toggle-ui-sfx-btn"
              type="button"
              data-sfx="none"
              onClick={() => {
                setUiSfxMuted(!sfxMuted);
                if (sfxMuted) playUiSfx('confirm');
              }}
              aria-label={sfxMuted ? '화면 소리 켜기' : '화면 소리 끄기'}
              aria-pressed={!sfxMuted}
              title={sfxMuted ? '화면 소리 켜기' : '화면 소리 끄기'}
              className={`inline-flex ${linkCls}`}
            >
              {sfxMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              )}
            </button>

            {!isTitle && (
              <div className="flex items-stretch shrink-0 border-l border-line">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1 min-w-9 justify-center px-2.5 max-sm:px-0 text-[11px] font-semibold text-slate-500 hover:bg-hover hover:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                    title="타이틀로 (자동 저장됨)"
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
                      className="rounded border border-emerald-500/50 h-9 px-2.5 font-bold text-emerald-300 hover:bg-emerald-500/15 cursor-pointer whitespace-nowrap"
                    >
                      타이틀로
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded border border-line-strong h-9 px-2.5 text-slate-300 hover:bg-hover cursor-pointer whitespace-nowrap"
                    >
                      취소
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {guideModalTab && (
        <LazySystemGuideModal
          initialTab={guideModalTab}
          initialSection={guideModalSection}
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
        <LazyPatchNotesModal onClose={() => setShowPatchNotes(false)} />
      )}
    </>
  );
}
