import {
  ArrowRight,
  Coins,
  Dumbbell,
  Flame,
  GraduationCap,
  Newspaper,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useMemo } from 'react';
import { getLeagueById } from '../../engine/dataLoader';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { ensureSeasonOddsHistories } from '../../engine/oddsEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { GameState, TeamRatings } from '../../types/game';
import type { Player } from '../../types/player';
import { formatDecimal2, round2 } from '../../utils/numberFormat';
import { JerseySvg } from '../common/JerseySvg';
import { LiveOddsGraphPanel } from '../common/LiveOddsGraphPanel';
import { PixelYouthPortraitSvg } from '../common/PixelYouthPortraitSvg';

type MidSeasonGrade = 'S' | 'A' | 'B' | 'C' | 'D';

const GRADE_STYLE: Record<
  MidSeasonGrade,
  { badge: string; text: string; accent: string }
> = {
  S: {
    badge: 'border-amber-400/60 bg-amber-500/20 text-amber-200',
    text: '압도적인 전반기 페이스! 우승 트로피를 정조준하고 있습니다.',
    accent: 'text-amber-200',
  },
  A: {
    badge: 'border-emerald-400/55 bg-emerald-500/18 text-emerald-200',
    text: '탄탄한 상위권 경쟁력을 증명했습니다. 겨울 보강으로 방점을 찍을 시점입니다.',
    accent: 'text-emerald-200',
  },
  B: {
    badge: 'border-sky-400/50 bg-sky-500/16 text-sky-200',
    text: '안정적인 전반기를 보냈습니다. 후반기 반등과 유럽 대항전 도약이 충분히 가능합니다.',
    accent: 'text-sky-200',
  },
  C: {
    badge: 'border-orange-400/45 bg-orange-500/15 text-orange-200',
    text: '기복이 있었던 전반기입니다. 겨울 이적시장과 전술 재정비가 절실합니다.',
    accent: 'text-orange-200',
  },
  D: {
    badge: 'border-rose-400/50 bg-rose-500/18 text-rose-200',
    text: '위기의 전반기입니다. 단기 임대·바겐세일 등 즉각적인 반전 카드가 필요합니다.',
    accent: 'text-rose-200',
  },
};

function computeMidSeasonGrade(rank: number, leagueSize: number, ppg: number): MidSeasonGrade {
  if (rank === 1 || ppg >= 2.25) return 'S';
  if (rank <= 4 || ppg >= 1.85) return 'A';
  if (rank <= Math.ceil(leagueSize * 0.45) || ppg >= 1.45) return 'B';
  if (rank <= Math.ceil(leagueSize * 0.72) || ppg >= 1.1) return 'C';
  return 'D';
}

export interface MidSeasonReviewModalProps {
  state: GameState;
  ratings: TeamRatings;
  onProceed: () => void;
}

export function MidSeasonReviewModal({
  state,
  ratings,
  onProceed,
}: MidSeasonReviewModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onProceed, true);

  const season = state.season;
  const league = season ? getLeagueById(season.leagueId) : null;

  const { titleOddsHistory, mvpOddsHistory } = useMemo(() => {
    if (!season) {
      return { titleOddsHistory: [], mvpOddsHistory: [] };
    }
    return ensureSeasonOddsHistories({
      season,
      userStarters: state.starters,
      userBench: state.bench,
      userTeamOvrOverride: ratings.ovr,
    });
  }, [season, state.starters, state.bench, ratings.ovr]);

  const squadPlayers = useMemo(
    () =>
      [...state.starters, ...state.bench].filter(
        (p): p is Player => p !== null,
      ),
    [state.starters, state.bench],
  );

  const { topRatedAce, topScorer } = useMemo(() => {
    if (!season) return { topRatedAce: null, topScorer: null };
    const myStats = Object.values(season.allPlayerStats ?? {}).filter(
      (s) => s.teamId === USER_CLUB_ID && s.appearances >= 1,
    );
    const rated = [...myStats].sort(
      (a, b) => b.avgRating - a.avgRating || b.goals + b.assists - (a.goals + a.assists),
    )[0] ?? null;
    const scorer = [...myStats].sort(
      (a, b) => b.goals - a.goals || b.assists - a.assists || b.avgRating - a.avgRating,
    )[0] ?? null;
    return { topRatedAce: rated, topScorer: scorer };
  }, [season]);

  if (!season) return null;

  const userRank = getUserRank(season.standings, USER_CLUB_ID);
  const userRow = season.standings.find((r) => r.teamId === USER_CLUB_ID);
  const played = userRow?.played ?? season.currentRound;
  const won = userRow?.won ?? 0;
  const drawn = userRow?.drawn ?? 0;
  const lost = userRow?.lost ?? 0;
  const gf = userRow?.goalsFor ?? 0;
  const ga = userRow?.goalsAgainst ?? 0;
  const gd = userRow?.goalDifference ?? gf - ga;
  const pts = userRow?.points ?? 0;
  const ppg = played > 0 ? round2(pts / played) : 0;

  const grade = computeMidSeasonGrade(userRank, season.clubs.length, ppg);
  const gradeMeta = GRADE_STYLE[grade];

  const focusedIds = season.focusedDevelopmentPlayerIds ?? [];
  const focusedPlayers = focusedIds
    .map((id) => squadPlayers.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const midseasonAcademyEvents = (season.academyGrowthEvents ?? []).filter(
    (e) => e.checkpoint === 'midseason' && e.seasonNumber === (season.seasonNumber ?? 1),
  );
  const academyYouth = season.academyYouth ?? [];
  const clubPrimaryColor = state.userClub.primaryColor || '#10b981';
  const clubSecondaryColor = state.userClub.secondaryColor || '#f8fafc';

  const winterCashM = season.budgetState?.transferCashM ?? 0;
  const inSeasonRevM = season.budgetState?.inSeasonMatchRevenueM ?? 0;
  const winterHints =
    season.upcomingTransferHints?.windowType === 'winter'
      ? season.upcomingTransferHints
      : null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="midseason-review-modal-title"
    >
      <div className="modal-panel modal-panel--gold flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden break-keep">
        {/* Broadcast Header */}
        <div className="modal-header sm:px-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <JerseySvg
              primaryColor={clubPrimaryColor}
              secondaryColor={clubSecondaryColor}
              pattern={state.userClub.pattern}
              label={state.userClub.shortName}
              size={38}
            />
            <div className="min-w-0">
              <h2
                id="midseason-review-modal-title"
                className="modal-title modal-title--gold text-sm sm:text-base truncate"
              >
                전반기 중간점검 · {season.currentRound}R 반환점 리포트
              </h2>
              <p className="mt-0.5 pl-2.5 text-[11px] text-slate-400 truncate tabular-nums">
                {league?.koreanName ?? '유럽 리그'} 시즌 {season.seasonNumber ?? 1} · {state.userClub.name}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-md border px-2.5 py-1 font-display text-lg font-black leading-none tabular-nums ${gradeMeta.badge}`}
          >
            등급 {grade}
          </span>
        </div>

        {/* Scrollable Review Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5 space-y-4">
          {/* 1. First-Half Report Card */}
          <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs sm:text-sm font-black text-white">
                  전반기 성적표
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                경기당 승점 {formatDecimal2(ppg)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
              <div className="rounded-md border border-line bg-panel px-2.5 py-2">
                <div className="text-[10px] font-bold text-slate-400">현재 순위</div>
                <div className="mt-0.5 font-display text-xl font-black text-white">
                  {userRank}위
                  <span className="ml-1 text-[10px] font-semibold text-slate-500">
                    /{season.clubs.length}
                  </span>
                </div>
              </div>
              <div className="rounded-md border border-line bg-panel px-2.5 py-2">
                <div className="text-[10px] font-bold text-slate-400">승점</div>
                <div className="mt-0.5 font-display text-xl font-black text-emerald-300">
                  {pts}pt
                </div>
              </div>
              <div className="rounded-md border border-line bg-panel px-2.5 py-2">
                <div className="text-[10px] font-bold text-slate-400">전적 (승/무/패)</div>
                <div className="mt-0.5 font-display text-base sm:text-lg font-black text-white">
                  {won}승 {drawn}무 {lost}패
                </div>
              </div>
              <div className="rounded-md border border-line bg-panel px-2.5 py-2">
                <div className="text-[10px] font-bold text-slate-400">득실 (득/실)</div>
                <div
                  className={`mt-0.5 font-display text-base sm:text-lg font-black ${
                    gd > 0 ? 'text-emerald-300' : gd < 0 ? 'text-rose-300' : 'text-slate-200'
                  }`}
                >
                  {gd > 0 ? `+${gd}` : gd}{' '}
                  <span className="text-[10.5px] font-semibold text-slate-400">
                    ({gf}/{ga})
                  </span>
                </div>
              </div>
            </div>

            <div className={`rounded-md border border-line bg-panel/80 px-3 py-2 text-xs font-semibold ${gradeMeta.accent}`}>
              {gradeMeta.text}
            </div>
          </div>

          {/* 2. Embedded Live Title & MVP Odds Trend Graph (0R -> Halfway) */}
          <div className="rounded-lg border border-line bg-panel/70 p-3.5 space-y-2.5">
            <h3 className="hud-title hud-title--gold text-xs sm:text-[13px]">
              전반기 실시간 배당 추이 (0R → {season.currentRound}R)
            </h3>
            <LiveOddsGraphPanel
              titleHistory={titleOddsHistory}
              mvpHistory={mvpOddsHistory}
              totalRounds={season.totalRounds}
              currentRound={season.currentRound}
              userClubName={state.userClub.name}
              compact
              isModal
            />
          </div>

          {/* 3. First-Half Ace, Training Ground & 19R/17R Academy Growth / Breakthrough Report */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* First-Half Ace & Training Ground */}
            <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-300 shrink-0" />
                <h3 className="text-xs sm:text-[13px] font-black text-white">
                  전반기 핵심 에이스 & 훈련장
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="rounded-md border border-line bg-panel p-2.5">
                  <div className="text-[10px] font-bold text-slate-400">최고 평점 에이스</div>
                  {topRatedAce ? (
                    <>
                      <div className="mt-0.5 font-black text-white truncate">
                        {topRatedAce.playerName}
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-amber-300">
                        평점 {formatDecimal2(topRatedAce.avgRating)} · {topRatedAce.goals}G {topRatedAce.assists}A
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 text-slate-500">기록 집계 중</div>
                  )}
                </div>

                <div className="rounded-md border border-line bg-panel p-2.5">
                  <div className="text-[10px] font-bold text-slate-400">팀 최다 득점</div>
                  {topScorer ? (
                    <>
                      <div className="mt-0.5 font-black text-white truncate">
                        {topScorer.playerName}
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-emerald-300">
                        {topScorer.goals}득점 · {topScorer.assists}도움 ({topScorer.appearances}경기)
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 text-slate-500">기록 집계 중</div>
                  )}
                </div>
              </div>

              <div className="rounded-md border border-line bg-panel p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-300">
                    <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                    집중 육성 훈련장 ({focusedPlayers.length}/2)
                  </span>
                  <span className="text-[10px] text-slate-500">후반기 각성 가속</span>
                </div>
                {focusedPlayers.length === 0 ? (
                  <div className="text-[11px] text-slate-500">
                    현재 훈련장에 지정된 선수가 없습니다. 스쿼드 관리에서 최대 2명 지정할 수 있습니다.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {focusedPlayers.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/[0.08] px-2 py-0.5 text-[11px] font-bold text-emerald-200 tabular-nums"
                      >
                        <span>{p.name}</span>
                        <span className="text-slate-400">OVR {p.ovr}</span>
                        {p.isHomegrownYouth && (
                          <span className="text-[9.5px] text-amber-300">성골 +30%</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 19R/17R Residual Academy Growth & Breakthrough Report */}
            <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="text-xs sm:text-[13px] font-black text-white">
                    아카데미 잔류 유스 반환점 리포트
                  </h3>
                </div>
                <span className="text-[10.5px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                  대기 {academyYouth.length}/3명
                </span>
              </div>

              {midseasonAcademyEvents.length > 0 ? (
                <div className="space-y-1.5">
                  {midseasonAcademyEvents.slice(0, 3).map((ev) => {
                    const yObj = academyYouth.find((y) => y.id === ev.playerId);
                    return (
                      <div
                        key={ev.id}
                        className={`flex items-center justify-between gap-2.5 rounded-md border p-2 ${
                          ev.isBreakthrough
                            ? 'border-amber-400/55 bg-amber-500/[0.10]'
                            : 'border-line bg-panel'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="shrink-0 overflow-hidden rounded border border-line-strong bg-[#070d18] p-0.5">
                            <PixelYouthPortraitSvg
                              playerId={ev.playerId}
                              nationalityCode={yObj?.nationalityCode}
                              position={ev.position}
                              clubPrimaryColor={clubPrimaryColor}
                              clubSecondaryColor={clubSecondaryColor}
                              isBreakthrough={ev.isBreakthrough}
                              size={48}
                              className="rounded-[2px]"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-black text-white truncate">
                                {ev.playerName}
                              </span>
                              {ev.isBreakthrough && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1 py-px text-[9px] font-black text-amber-200 whitespace-nowrap">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  초신성 급부상
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-slate-400 truncate">
                              {ev.reportLine}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-mono text-xs font-black tabular-nums whitespace-nowrap shrink-0 ${
                            ev.isBreakthrough ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          {ev.oldOvr}→{ev.newOvr} (+{ev.ovrDelta})
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : academyYouth.length > 0 ? (
                <div className="space-y-1.5">
                  {academyYouth.slice(0, 3).map((y) => (
                    <div
                      key={y.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-line bg-panel p-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="shrink-0 overflow-hidden rounded border border-line-strong bg-[#070d18] p-0.5">
                          <PixelYouthPortraitSvg
                            playerId={y.id}
                            nationalityCode={y.nationalityCode}
                            position={y.position}
                            clubPrimaryColor={clubPrimaryColor}
                            clubSecondaryColor={clubSecondaryColor}
                            size={48}
                            className="rounded-[2px]"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {y.name}
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            아카데미 훈련 중 · €0 상시 콜업 대기
                          </div>
                        </div>
                      </div>
                      <span className="font-display text-sm font-black text-slate-200 tabular-nums shrink-0">
                        OVR {y.ovr}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state py-5 text-xs">
                  현재 대기 중인 유망주가 모두 1군으로 콜업되었습니다.
                </div>
              )}
            </div>
          </div>

          {/* 4. Winter Transfer Market Preview & Rumor Teaser */}
          <div className="rounded-lg border border-emerald-500/35 bg-canvas p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-emerald-400 shrink-0" />
                <h3 className="text-xs sm:text-[13px] font-black text-white">
                  겨울 이적시장 개장 프리뷰
                </h3>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <span className="text-[11px] text-slate-400">
                  확보 겨울 예산
                </span>
                <span className="font-display text-lg font-black text-emerald-300">
                  €{winterCashM}M
                </span>
                {inSeasonRevM > 0 && (
                  <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                    (전반기 수익 +€{inSeasonRevM}M)
                  </span>
                )}
              </div>
            </div>

            {winterHints && (winterHints.seededBargains.length > 0 || winterHints.seededMegaOffer) ? (
              <div className="space-y-1.5 text-[11px] text-slate-300">
                <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-300">
                  <Newspaper className="w-3.5 h-3.5 shrink-0" />
                  이적시장 개장 직전 포착된 핵심 매물 & 오퍼 동향
                </div>
                <ul className="space-y-1 pl-1">
                  {winterHints.seededBargains.slice(0, 2).map((b) => (
                    <li key={b.playerId} className="truncate">
                      • <strong className="text-amber-200">바겐세일 포착:</strong> {b.clubName}{' '}
                      <strong className="text-white">{b.playerName}</strong> (OVR {b.ovr}) — {b.bargainReason}
                    </li>
                  ))}
                  {winterHints.seededMegaOffer && (
                    <li className="truncate">
                      • <strong className="text-emerald-300">빅클럽 관심 감지:</strong>{' '}
                      {winterHints.seededMegaOffer.buyingClubName}이(가) 우리 팀 핵심{' '}
                      <strong className="text-white">
                        {winterHints.seededMegaOffer.targetPlayerName}
                      </strong>
                      에게 거액 현금 오퍼를 준비 중입니다.
                    </li>
                  )}
                </ul>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                바겐세일 급매 · 6개월 단기 임대 · 5대 리그 95구단 탐색 · 수석 코치 선임이 곧 개시됩니다.
              </p>
            )}
          </div>
        </div>

        {/* Fixed Broadcast Footer CTA */}
        <div className="modal-footer flex items-center justify-end sm:px-5 shrink-0">
          <button
            type="button"
            onClick={onProceed}
            className="btn-primary inline-flex min-h-10 items-center gap-1.5 px-5 text-xs sm:text-sm font-black whitespace-nowrap"
          >
            <span>반환점 일정 · 겨울 이적시장 진행</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
