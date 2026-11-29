import {
  ArrowRight,
  ChevronRight,
  Crown,
  Flame,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type {
  DynastySeasonNumber,
  TrophyCabinetItem,
} from '../../types/dynasty';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import type { Player } from '../../types/player';
import { PixelTrophySvg } from '../common/PixelTrophySvg';
import {
  SeasonBridgePixelSceneSvg,
  type SeasonBridgeSceneMood,
} from './SeasonBridgePixelSceneSvg';

export interface SeasonBridgeAwakenedHighlight {
  playerId: string;
  playerName: string;
  position: string;
  originalOvr: number;
  afterOvr: number;
  ovrGain: number;
}

export interface SeasonBridgeStoryModalProps {
  open: boolean;
  onClose: () => void;
  onProceedToOffseason: () => void;
  seasonNumber: 1 | 2;
  userClub: UserClubProfile;
  managerName: string;
  managerAvatar: ManagerAvatarConfig;
  leagueKoreanName: string;
  finalLeagueRank: number;
  leaguePoints: number;
  leagueRecord: string;
  leagueLosses: number;
  cupResultLabel: string;
  cupWon: boolean;
  uclResultLabel: string;
  uclWon: boolean;
  uclRunnerUp?: boolean;
  isTreble: boolean;
  seasonScore: number;
  seasonGrade: string;
  priorLeagueTitles: number;
  priorUclTitles: number;
  seasonTrophies: TrophyCabinetItem[];
  thisSeasonAwakened: SeasonBridgeAwakenedHighlight[];
  topAceSummary: {
    name: string;
    position: string;
    goals: number;
    assists: number;
    avgRating: number;
    cleanSheets: number;
  } | null;
  highlightBadges: string[];
  retiringCandidate?: Player | null;
}

export function resolveSeasonBridgeNarrative(params: {
  seasonNumber: 1 | 2;
  clubName: string;
  managerName: string;
  leagueKoreanName: string;
  finalLeagueRank: number;
  leagueLosses: number;
  cupWon: boolean;
  uclWon: boolean;
  uclRunnerUp?: boolean;
  isTreble: boolean;
  priorLeagueTitles: number;
  priorUclTitles: number;
}): {
  mood: SeasonBridgeSceneMood;
  kicker: string;
  title: string;
  narration: string;
  nextChapterHook: string;
} {
  const {
    seasonNumber,
    clubName,
    managerName,
    leagueKoreanName,
    finalLeagueRank,
    leagueLosses,
    cupWon,
    uclWon,
    uclRunnerUp,
    isTreble,
    priorLeagueTitles,
    priorUclTitles,
  } = params;

  const isBackToBackIntoS3 =
    seasonNumber === 2 &&
    ((priorLeagueTitles >= 1 && finalLeagueRank === 1) ||
      (priorUclTitles >= 1 && uclWon));

  if (isBackToBackIntoS3) {
    return {
      mood: 'threepeat_tunnel',
      kicker: 'THE FINAL CHAPTER · 쓰리핏의 문턱',
      title: '두 번의 정상, 이제 역사에 남을 3연패 라스트 댄스',
      narration: `${clubName}은 두 시즌 연속 왕좌를 지켜내며 유럽 전역에 왕조의 위엄을 각인했습니다. 이제 ${managerName} 감독 앞에는 단 한 번의 시즌, 누구도 쉽게 범접할 수 없는 쓰리핏(3연패)의 문이 열렸습니다.`,
      nextChapterHook: '마지막 오프시즌에서 세대교체와 전력을 가다듬고 시즌 3 라스트 댄스에 돌입합니다.',
    };
  }

  if (isTreble || uclWon) {
    return {
      mood: 'treble_ucl',
      kicker: isTreble ? 'IMMORTAL TREBLE · 유럽 완전 제패' : 'KINGS OF EUROPE · 빅이어의 밤',
      title: isTreble
        ? '유럽 정상에 깃발을 꽂은 밤, 이제 전 유럽의 표적이 된다'
        : '별빛 아래 들어 올린 빅이어, 왕좌를 지켜낼 시간',
      narration: `${managerName} 감독이 이끈 ${clubName}은 축포가 터지는 밤 유럽 최정상에 우뚝 섰습니다. 하지만 정상을 지키는 일은 오르는 것보다 더 가혹합니다 — 이제 모든 강호가 당신의 전술을 연구하며 도전해 올 것입니다.`,
      nextChapterHook: `시즌 ${seasonNumber + 1} 디펜딩 챔피언의 무게를 견뎌낼 여름 오프시즌이 시작됩니다.`,
    };
  }

  if (finalLeagueRank === 1) {
    const isUnbeaten = leagueLosses === 0;
    return {
      mood: 'league_double',
      kicker: isUnbeaten
        ? 'INVINCIBLE CHAMPIONS · 무패의 제왕'
        : cupWon
          ? 'DOMESTIC DOUBLE · 국내 무대 평정'
          : `${leagueKoreanName} CHAMPIONS`,
      title: '챔피언의 자격을 증명했다 — 더 높은 무대와 연패를 향해',
      narration: `홈 구장을 가득 메운 환호 속에서 ${clubName}이 ${leagueKoreanName} 정상에 섰습니다. ${managerName} 감독의 축구가 옳았음을 증명한 지금, 시선은 자연스럽게 연패와 유럽 정복으로 향합니다.`,
      nextChapterHook: `우승 상금을 발판 삼아 시즌 ${seasonNumber + 1} 왕조 방어전을 준비합니다.`,
    };
  }

  if (finalLeagueRank <= 4 || uclRunnerUp || cupWon) {
    return {
      mood: 'near_miss',
      kicker: uclRunnerUp || finalLeagueRank === 2 ? 'SO CLOSE · 한 끗 차의 결의' : 'CONTENDER · 정상 도약 예고',
      title:
        uclRunnerUp || finalLeagueRank === 2
          ? '한 끗 차이로 놓친 정상, 다음 시즌 반드시 되찾는다'
          : '유럽 무대의 발판을 마련했다 — 이제 우승을 겨냥할 때',
      narration: `석양이 내려앉은 훈련장에서 ${managerName} 감독과 선수들은 지난 시즌의 아쉬움을 조용히 되새깁니다. 우승에 필요한 마지막 퍼즐은 이미 선명합니다.`,
      nextChapterHook: `여름 오프시즌 유스 콜업과 정밀 보강으로 시즌 ${seasonNumber + 1} 정상 탈환에 나섭니다.`,
    };
  }

  return {
    mood: 'rebuild',
    kicker: 'REBUILDING · 새벽 전술실의 다짐',
    title: '뼈아픈 시즌을 거름 삼아, 대대적 리빌딩으로 반격한다',
    narration: `빗방울이 떨어지는 터치라인을 뒤로하고, ${clubName}의 새벽 전술실에 불이 켜집니다. 흔들렸던 시즌은 끝났습니다 — ${managerName} 감독은 젊은 피와 과감한 개편으로 완전히 다른 팀을 예고합니다.`,
    nextChapterHook: `시즌 ${seasonNumber + 1} 대반전을 향한 여름 리빌딩을 시작합니다.`,
  };
}

export function SeasonBridgeStoryModal({
  open,
  onClose,
  onProceedToOffseason,
  seasonNumber,
  userClub,
  managerName,
  managerAvatar,
  leagueKoreanName,
  finalLeagueRank,
  leaguePoints,
  leagueRecord,
  leagueLosses,
  cupResultLabel,
  cupWon,
  uclResultLabel,
  uclWon,
  uclRunnerUp = false,
  isTreble,
  seasonScore,
  seasonGrade,
  priorLeagueTitles,
  priorUclTitles,
  seasonTrophies,
  thisSeasonAwakened,
  topAceSummary,
  highlightBadges,
}: SeasonBridgeStoryModalProps) {
  useBodyScrollLock(open);
  const [step, setStep] = useState<1 | 2>(1);
  const [revealedCount, setRevealedCount] = useState<number>(0);

  const narrative = useMemo(
    () =>
      resolveSeasonBridgeNarrative({
        seasonNumber,
        clubName: userClub.name,
        managerName,
        leagueKoreanName,
        finalLeagueRank,
        leagueLosses,
        cupWon,
        uclWon,
        uclRunnerUp,
        isTreble,
        priorLeagueTitles,
        priorUclTitles,
      }),
    [
      seasonNumber,
      userClub.name,
      managerName,
      leagueKoreanName,
      finalLeagueRank,
      leagueLosses,
      cupWon,
      uclWon,
      uclRunnerUp,
      isTreble,
      priorLeagueTitles,
      priorUclTitles,
    ],
  );

  // Reset to step 1 when opened
  useEffect(() => {
    if (!open) return;
    const resetTimer = window.setTimeout(() => {
      setStep(1);
      setRevealedCount(0);
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [open]);

  // Crisp, snappy stagger reveal on Step 2 (tap anywhere to reveal all instantly)
  useEffect(() => {
    if (!open || step !== 2) return;
    const t1 = window.setTimeout(() => setRevealedCount(1), 60);
    const t2 = window.setTimeout(() => setRevealedCount(2), 180);
    const t3 = window.setTimeout(() => setRevealedCount(3), 300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [open, step]);

  if (!open) return null;

  const nextSeasonNum = (seasonNumber + 1) as DynastySeasonNumber;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/88 p-2.5 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`시즌 ${seasonNumber} 종료 · 왕조 브릿지`}
        className="modal-panel relative flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#0b111b] shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header on Step 2; Floating Close Button on Step 1 */}
        {step === 1 ? (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2.5 right-2.5 z-10 rounded-lg border border-slate-700/80 bg-slate-950/85 p-1.5 text-slate-300 hover:text-white cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-gradient-to-r from-[#16140f] via-[#101723] to-[#0c121c] px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/45 bg-amber-500/15 text-amber-300">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-black tracking-wider text-amber-300 uppercase">
                  SEASON {seasonNumber} HARVEST
                </div>
                <h2 className="text-sm sm:text-base font-black text-white truncate">
                  이번 시즌의 수확 · {userClub.name}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer shrink-0"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Single Unified Scrollable Content */}
        <div
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y break-keep"
          onClick={() => {
            if (step === 2 && revealedCount < 3) setRevealedCount(3);
          }}
        >
          {step === 1 && (
            <SeasonBridgePixelSceneSvg
              mood={narrative.mood}
              userClub={userClub}
              managerAvatar={managerAvatar}
              managerName={managerName}
              seasonNumber={seasonNumber}
            />
          )}
          <div className="p-4 sm:p-5 space-y-4">
          {step === 1 ? (
            <>
              <div className="space-y-2">
                <div className="text-[10.5px] font-black tracking-wider text-amber-300/90 uppercase">
                  {narrative.kicker}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-white leading-snug">
                  {narrative.title}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  {narrative.narration}
                </p>
              </div>

              {/* Clean 3-Metric Season Ribbon */}
              <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                <div className="rounded-xl border border-slate-800 bg-[#101723] px-2.5 py-2.5">
                  <div className="text-[10px] font-bold text-slate-400">
                    {leagueKoreanName}
                  </div>
                  <div className="mt-0.5 font-display text-lg sm:text-xl font-black text-white leading-none">
                    #{finalLeagueRank}
                  </div>
                  <div className="mt-1 text-[10px] text-slate-400 truncate">
                    {leaguePoints}점 · {leagueRecord}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#101723] px-2.5 py-2.5">
                  <div className="text-[10px] font-bold text-slate-400">
                    컵 · UCL
                  </div>
                  <div className="mt-0.5 text-xs sm:text-sm font-black text-amber-200 leading-tight">
                    컵 {cupResultLabel}
                  </div>
                  <div className="mt-1 text-[10.5px] font-bold text-sky-300 truncate">
                    UCL {uclResultLabel}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/8 px-2.5 py-2.5">
                  <div className="text-[10px] font-bold text-amber-300/90">
                    시즌 평가
                  </div>
                  <div className="mt-0.5 font-display text-lg sm:text-xl font-black text-amber-300 leading-none">
                    {seasonGrade}
                  </div>
                  <div className="mt-1 text-[10px] text-amber-200/80">
                    {seasonScore.toLocaleString()} PTS
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2.5 text-xs text-emerald-100">
                <span className="font-extrabold text-emerald-300 mr-1.5">
                  NEXT →
                </span>
                {narrative.nextChapterHook}
              </div>
            </>
          ) : (
            <div className="space-y-3.5">
              {/* Block 1: Trophies Added to Cabinet */}
              <div
                className={`rounded-xl border border-amber-400/35 bg-gradient-to-br from-[#17130d] via-[#101622] to-[#0c111b] p-3.5 space-y-2.5 transition-all duration-300 ${
                  revealedCount >= 1
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-black text-amber-200">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    트로피 보관함 신규 입고
                  </div>
                  <span className="rounded bg-amber-400/20 border border-amber-400/40 px-1.5 py-px text-[10px] font-black text-amber-200 tabular-nums">
                    +{seasonTrophies.length}개 진열
                  </span>
                </div>

                {seasonTrophies.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {seasonTrophies.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-[#0a0f17]/90 px-2.5 py-2"
                      >
                        <PixelTrophySvg variant={t.variant} size={28} />
                        <div className="min-w-0">
                          <div className="text-[11px] font-black text-white truncate">
                            {t.competitionLabel}
                          </div>
                          <div className="text-[9.5px] text-amber-200/85 truncate">
                            {t.recipientName}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    이번 시즌에는 신규 트로피가 없었지만, 다음 시즌 보관함을 채울 토대를 쌓았습니다.
                  </p>
                )}
              </div>

              {/* Block 2: This Season's Awakened Players & Team Ace */}
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 transition-all duration-300 ${
                  revealedCount >= 2
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-2'
                }`}
              >
                <div className="rounded-xl border border-rose-500/30 bg-[#141019] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-black text-rose-200">
                    <span className="inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-orange-400" />
                      이번 시즌 포텐 각성
                    </span>
                    <span className="text-[10.5px] tabular-nums">
                      {thisSeasonAwakened.length}명
                    </span>
                  </div>
                  {thisSeasonAwakened.length > 0 ? (
                    <div className="space-y-1.5">
                      {thisSeasonAwakened.slice(0, 3).map((a) => (
                        <div
                          key={a.playerId}
                          className="flex items-center justify-between rounded-lg border border-rose-500/25 bg-[#1b121b] px-2.5 py-1.5 text-xs tabular-nums"
                        >
                          <span className="font-bold text-white truncate">
                            {a.playerName}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({a.position})
                            </span>
                          </span>
                          <span className="font-black text-orange-300 shrink-0">
                            {a.originalOvr}→{a.afterOvr} (+{a.ovrGain})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      이번 시즌 신규 각성 없음 · 훈련장 ⚡꿈틀 선수는 오프시즌 +2~+3 보장
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-[#0d171c] p-3 space-y-2">
                  <div className="inline-flex items-center gap-1 text-xs font-black text-emerald-200">
                    <Star className="w-3.5 h-3.5 text-emerald-400" />
                    시즌 팀 핵심 에이스
                  </div>
                  {topAceSummary ? (
                    <div className="rounded-lg border border-emerald-500/25 bg-[#091217] px-3 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white truncate">
                          {topAceSummary.name}{' '}
                          <span className="text-[10px] text-slate-400">
                            ({topAceSummary.position})
                          </span>
                        </span>
                        <span className="font-display text-sm font-black text-emerald-300 tabular-nums">
                          ★ {topAceSummary.avgRating.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 tabular-nums">
                        {topAceSummary.position === 'GK' || topAceSummary.position === 'DF'
                          ? `클린시트 ${topAceSummary.cleanSheets}회 · ${topAceSummary.goals}골 ${topAceSummary.assists}도움`
                          : `${topAceSummary.goals}골 ${topAceSummary.assists}도움 (공격P ${topAceSummary.goals + topAceSummary.assists})`}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      팀 전체가 고른 활약으로 시즌을 완주했습니다.
                    </p>
                  )}
                </div>
              </div>

              {/* Block 3: Season Highlight Milestones */}
              {highlightBadges.length > 0 && (
                <div
                  className={`rounded-xl border border-slate-800 bg-[#0f1622] p-3 space-y-2 transition-all duration-300 ${
                    revealedCount >= 3
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 translate-y-2'
                  }`}
                >
                  <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-300">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                    시즌 주요 대기록 · 하이라이트
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {highlightBadges.map((b) => (
                      <span
                        key={b}
                        className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-100"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Clean Footer Navigation */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-[#0e1521] px-4 py-3">
          <div className="flex items-center gap-2">
            {/* Step dots */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  step === 1 ? 'w-5 bg-amber-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
                aria-label="1단계"
              />
              <button
                type="button"
                onClick={() => setStep(2)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  step === 2 ? 'w-5 bg-amber-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
                aria-label="2단계"
              />
            </div>
            <button
              type="button"
              onClick={onProceedToOffseason}
              className="text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
            >
              바로 오프시즌으로 건너뛰기
            </button>
          </div>

          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <span>이번 시즌의 수확 보기</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              id="bridge-start-offseason-btn"
              type="button"
              onClick={onProceedToOffseason}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 shadow-lg hover:brightness-105 cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-4 h-4" />
              <span>시즌 {nextSeasonNum} 오프시즌 준비 시작</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
