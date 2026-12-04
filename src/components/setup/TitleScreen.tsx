import {
  ArrowRight,
  Crown,
  GraduationCap,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { STORY_SCENARIOS } from '../../data/story/storyRegistry';
import { getAchievementProgress } from '../../engine/legacyEngine';
import { getTotalStoryStars } from '../../engine/storyModeEngine';
import {
  GLOBAL_ALL_TIME_TOP_LIMIT,
  GLOBAL_DAILY_TOP_LIMIT,
  GLOBAL_WEEKLY_TOP_LIMIT,
} from '../../services/globalRankingService';
import { useGame } from '../../store/GameContext';
import { JerseySvg } from '../common/JerseySvg';
import { PatchNotesModal } from '../common/PatchNotesModal';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { ProfileCustomizerModal } from '../common/ProfileCustomizerModal';
import {
  isWhatsNewDismissed,
  WhatsNewModal,
} from '../common/WhatsNewModal';
import {
  isSoloTutorialDismissed,
  SoloVisualTutorialModal,
} from '../guide/SoloVisualTutorialModal';
import { SystemGuideModal } from '../guide/SystemGuideModal';
import { RoadToTrebleHeroSvg } from './RoadToTrebleHeroSvg';

let whatsNewClosedThisSession = false;

const ROAD_STAGES = [
  { label: '드래프트', accent: 'text-emerald-300' },
  { label: '5대 리그', accent: 'text-sky-300' },
  { label: '자국 컵', accent: 'text-rose-300' },
  { label: '챔피언스리그', accent: 'text-amber-300' },
] as const;

// Auxiliary menu cell: flat panel cell inside a 1px hairline grid (no icon boxes, no per-card borders)
const AUX_CELL_CLS =
  'group flex items-center justify-between gap-2 bg-panel px-3 py-2.5 text-left hover:bg-hover cursor-pointer touch-manipulation';

export function TitleScreen() {
  const {
    state,
    startNewCareer,
    applyUserProfile,
    legacyState,
    storyCodex,
    openStoryHub,
    openLegacyModal,
    openDreamMatch,
    openMultiplayer,
  } = useGame();
  const [showGuide, setShowGuide] = useState(false);
  const [showPatchNotes, setShowPatchNotes] = useState(false);
  const [showProfileCustomizer, setShowProfileCustomizer] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState<boolean>(
    () => !whatsNewClosedThisSession && !isWhatsNewDismissed(CURRENT_APP_VERSION),
  );
  const [tutorialMode, setTutorialMode] = useState<
    'onboarding' | 'replay' | null
  >(null);
  const achProgress = getAchievementProgress(legacyState);
  const seasonCount = legacyState.hallOfFame.length;
  const storyStars = getTotalStoryStars(storyCodex);
  const maxStoryStars = STORY_SCENARIOS.length * 3;

  const handleStartSoloClick = () => {
    if (!isSoloTutorialDismissed()) {
      setTutorialMode('onboarding');
      return;
    }
    startNewCareer();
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
                  className="font-mono font-bold text-emerald-300 underline-offset-4 hover:text-emerald-200 hover:underline cursor-pointer whitespace-nowrap"
                  title="주요 업데이트 안내 보기"
                >
                  {CURRENT_APP_VERSION}
                </button>
              </div>

              <button
                id="hero-tutorial-btn"
                type="button"
                onClick={() => setTutorialMode('replay')}
                className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-bold text-slate-300 underline-offset-4 hover:text-white hover:underline cursor-pointer whitespace-nowrap shrink-0"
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

            {/* High-density retro pixel "Road To Treble" centerpiece */}
            <div className="mx-auto mt-2.5 sm:mt-3.5 max-w-xl overflow-hidden rounded-lg border border-line-strong bg-[#060b14] shadow-[inset_0_1px_0_rgba(243,223,177,0.16)]">
              <RoadToTrebleHeroSvg
                managerAvatar={state.manager.avatar}
                clubPrimaryColor={state.userClub.primaryColor}
                clubSecondaryColor={state.userClub.secondaryColor}
                clubPattern={state.userClub.pattern}
              />
              <div className="grid grid-cols-4 divide-x divide-line border-t border-line bg-canvas text-[9.5px] font-bold sm:text-[11px]">
                {ROAD_STAGES.map((stage, idx) => (
                  <div
                    key={stage.label}
                    className={`flex items-center justify-center gap-1.5 min-w-0 px-1 py-1.5 sm:py-2 ${stage.accent}`}
                  >
                    <span className="hidden sm:inline font-mono text-[9px] font-semibold text-slate-600 tabular-nums shrink-0">
                      0{idx + 1}
                    </span>
                    <span className="truncate whitespace-nowrap">
                      {stage.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Slim 1-line compact manager & club profile bar (~50px height) */}
            <div className="mx-auto mt-2.5 sm:mt-3.5 max-w-xl">
              <button
                id="title-profile-customizer-btn"
                type="button"
                onClick={() => setShowProfileCustomizer(true)}
                className="group flex h-[50px] w-full items-center justify-between gap-2 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-left hover:border-line-strong hover:bg-hover cursor-pointer touch-manipulation sm:px-3"
                title="감독 외형 · 이름 · 구단명 · 유니폼 커스텀"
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
                      <span className="font-mono text-[9.5px] font-bold text-emerald-300 shrink-0">
                        {state.userClub.shortName}
                      </span>
                    </div>
                    <div className="truncate text-[10px] sm:text-[11px] text-slate-400">
                      {state.manager.name} 감독
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-bold text-slate-300 group-hover:text-white whitespace-nowrap shrink-0">
                  <SlidersHorizontal className="h-3 w-3 text-emerald-400 shrink-0" />
                  감독 커스텀
                </span>
              </button>
            </div>

            {/* One solid CTA, three ghost mode entries */}
            <div className="mx-auto mt-3 sm:mt-4 max-w-xl space-y-2">
              <button
                id="title-start-btn"
                type="button"
                onClick={handleStartSoloClick}
                className="btn-primary group w-full gap-2 px-4 py-3 sm:px-6 sm:py-3.5 text-sm sm:text-base touch-manipulation"
              >
                <Play className="h-4 w-4 fill-current shrink-0" />
                <span className="whitespace-nowrap">새 시즌 시작</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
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
                    역대 XI
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Auxiliary menu: one hairline-divided strip (2x2 on mobile, 4 columns on desktop) */}
        <nav
          aria-label="보조 메뉴"
          className="mt-2.5 sm:mt-3 grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-lg border border-line bg-line"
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
                역대 TOP {GLOBAL_ALL_TIME_TOP_LIMIT} · 주간 TOP {GLOBAL_WEEKLY_TOP_LIMIT} · 일일 {GLOBAL_DAILY_TOP_LIMIT}
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-sky-300 sm:block" />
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
                전술 · 케미 · 룰
              </div>
            </div>
            <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 group-hover:text-slate-200 sm:block" />
          </button>
        </nav>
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
        <SystemGuideModal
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
          onClose={() => setTutorialMode(null)}
          onProceed={startNewCareer}
        />
      )}
      {showPatchNotes && (
        <PatchNotesModal onClose={() => setShowPatchNotes(false)} />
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
        />
      )}
    </>
  );
}
