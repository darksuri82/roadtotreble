import {
  Activity,
  Award,
  Briefcase,
  CheckCircle2,
  Coins,
  Flame,
  Megaphone,
  Mic,
  Ticket,
  Zap,
} from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type {
  ActiveManagerEvent,
  ManagerEventMatchContext,
  ManagerEventResolution,
  ManagerEventSceneId,
} from '../../types/condition';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import { PixelEventSceneBanner } from './PixelEventSceneBanner';
import { PixelStatusIcon } from './PixelStatusIcon';

interface ManagerEventModalProps {
  activeEvent: ActiveManagerEvent | null;
  lastResolution: ManagerEventResolution | null;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
  onSelectChoice: (choiceId: string) => void;
  onDismissResolution: () => void;
}

function MatchContextStatCard({
  ctx,
}: {
  ctx: ManagerEventMatchContext;
}) {
  const outcomeLabel =
    ctx.outcome === 'W' ? '승' : ctx.outcome === 'L' ? '패' : '무';
  const outcomeBadgeCls =
    ctx.outcome === 'W'
      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
      : ctx.outcome === 'L'
        ? 'border-rose-400/45 bg-rose-500/15 text-rose-300'
        : 'border-slate-500/45 bg-slate-700/40 text-slate-200';

  const ps = ctx.playerStats;
  const ratingColor = ps
    ? ps.rating >= 8.5
      ? 'text-amber-300 bg-amber-500/20 border-amber-400/45'
      : ps.rating >= 7.3
        ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40'
        : ps.rating <= 6.0
          ? 'text-rose-300 bg-rose-500/15 border-rose-400/45'
          : 'text-slate-200 bg-slate-800 border-slate-700'
    : '';

  return (
    <div className="rounded-xl border border-slate-700/80 bg-gradient-to-r from-[#0b121e] via-[#0e1726] to-[#0b121e] px-3.5 py-2.5 space-y-2">
      {/* Row 1: Last Match Scoreline & Team Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-300">
            <Activity className="h-3 w-3" />
            {ctx.competitionLabel}
          </span>
          <span className="font-extrabold text-white truncate">
            {ctx.userTeamName}
          </span>
          <span className="font-mono font-black text-amber-300">
            {ctx.userGoals} - {ctx.oppGoals}
          </span>
          <span className="font-bold text-slate-300 truncate">
            {ctx.opponentName}
          </span>
          <span
            className={`rounded border px-1.5 py-0.2 text-[10px] font-black ${outcomeBadgeCls}`}
          >
            {outcomeLabel}
            {ctx.note ? ` (${ctx.note})` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400 shrink-0">
          <span>
            xG <strong className="text-slate-200">{ctx.userXg.toFixed(2)}</strong>-
            {ctx.oppXg.toFixed(2)}
          </span>
          <span>·</span>
          <span>
            점유 <strong className="text-slate-200">{ctx.userPossession}%</strong>
          </span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">
            슈팅 <strong className="text-slate-200">{ctx.userShots}</strong>({ctx.userShotsOnTarget})
          </span>
        </div>
      </div>

      {/* Row 2: Highlighted Individual Player Match Stat Line (when available) */}
      {ps ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 pt-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
              {ps.subPosition}
            </span>
            <span className="font-extrabold text-white">{ps.playerName}</span>
            <span
              className={`rounded border px-1.5 py-0.2 font-mono text-[10px] font-black ${ratingColor}`}
            >
              평점 {ps.rating.toFixed(1)}
            </span>
            <span className="text-slate-300 font-semibold">
              {ps.goals}골 {ps.assists}도움
            </span>
            {ps.xg > 0 && (
              <span className="text-slate-400 font-mono text-[10px]">
                (xG {ps.xg.toFixed(2)})
              </span>
            )}
            {ps.dribbleBeats > 0 && (
              <span className="text-emerald-300 font-semibold text-[10px]">
                · 드리블 돌파 {ps.dribbleBeats}회
              </span>
            )}
            {ps.savesCount > 0 && (
              <span className="text-sky-300 font-semibold text-[10px]">
                · 선방 {ps.savesCount}회
              </span>
            )}
          </div>

          {ps.keyMoments.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {ps.keyMoments.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                    tag.includes('부진')
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                      : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
                  }`}
                >
                  {tag === '경기 MOM' && <Award className="h-2.5 w-2.5" />}
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : ctx.momPlayerName ? (
        <div className="flex items-center gap-1.5 border-t border-slate-800/90 pt-1.5 text-[11px] text-slate-400">
          <Award className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>
            직전 경기 MOM:{' '}
            <strong className="text-amber-200">{ctx.momPlayerName}</strong>
            {typeof ctx.momRating === 'number' && (
              <span className="ml-1 font-mono text-[10px] text-amber-300">
                ({ctx.momRating.toFixed(1)})
              </span>
            )}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function ManagerEventModal({
  activeEvent,
  lastResolution,
  managerAvatar,
  managerName,
  userClub,
  onSelectChoice,
  onDismissResolution,
}: ManagerEventModalProps) {
  useBodyScrollLock(Boolean(activeEvent || lastResolution));
  if (!activeEvent && !lastResolution) return null;

  // Phase 2: Resolution Report Modal
  if (!activeEvent && lastResolution) {
    const isPress = lastResolution.category === 'press_conference';
    const isCommercial = lastResolution.category === 'commercial';
    const sceneId: ManagerEventSceneId =
      lastResolution.sceneId ??
      (isCommercial
        ? 'commercial_boardroom'
        : isPress
          ? 'press_official'
          : 'locker_home');
    const deferredCash = lastResolution.deferredCashDeltaM ?? 0;
    const ticketDelta = lastResolution.ticketRevenueDeltaM ?? 0;
    const resolutionBorderCls = isCommercial
      ? deferredCash < 0
        ? 'border-2 border-rose-400/70 ring-1 ring-amber-400/25 shadow-[0_0_44px_-12px_rgba(244,63,94,0.45)]'
        : 'border-2 border-amber-400/75 ring-1 ring-emerald-400/20 shadow-[0_0_44px_-12px_rgba(245,158,11,0.45)]'
      : isPress
        ? 'border border-sky-500/45 shadow-2xl'
        : 'border border-emerald-500/40 shadow-2xl';
    return (
      <div className="modal-backdrop fixed inset-0 z-[71] flex items-center justify-center bg-slate-950/85 p-3 sm:p-4">
        <div
          className={`modal-panel flex w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-[#0e1520] ${resolutionBorderCls}`}
        >
          <div className="shrink-0">
            <PixelEventSceneBanner
              sceneId={sceneId}
              managerAvatar={managerAvatar}
              managerName={managerName}
              userClub={userClub}
              compact
            />
          </div>

          <div
            className={`flex shrink-0 items-center gap-2.5 border-b px-5 py-3.5 ${
              isCommercial
                ? deferredCash < 0
                  ? 'border-rose-400/40 bg-gradient-to-r from-rose-950/55 via-[#1c1419] to-[#0e1520]'
                  : 'border-amber-400/45 bg-gradient-to-r from-amber-950/60 via-[#1a1710] to-[#0e1520]'
                : isPress
                  ? 'border-sky-500/30 bg-gradient-to-r from-sky-950/60 via-[#121a28] to-[#0e1520]'
                  : 'border-emerald-500/30 bg-gradient-to-r from-emerald-950/60 via-[#121a28] to-[#0e1520]'
            }`}
          >
            {isCommercial ? (
              <Coins className={`h-5 w-5 shrink-0 ${deferredCash < 0 ? 'text-rose-400' : 'text-amber-300'}`} />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div
                className={`text-[11px] font-bold ${
                  isCommercial
                    ? deferredCash < 0
                      ? 'text-rose-300'
                      : 'text-amber-300'
                    : 'text-slate-400'
                }`}
              >
                {isCommercial
                  ? '💰 구단 재정 · 경영 결정 리포트'
                  : isPress
                    ? '기자회견 결과 리포트'
                    : '라커룸 연설 결과 리포트'}
              </div>
              <h3 className="truncate text-base font-extrabold text-white">
                {lastResolution.eventTitle}
              </h3>
            </div>
          </div>

          <div className="modal-scroll flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
            {/* Chosen Quote */}
            <div className="rounded-xl border border-slate-800 bg-[#090e16] p-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                  선택: {lastResolution.chosenLabel}
                </span>
                {lastResolution.wasRisky && (
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                      lastResolution.riskSucceeded
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                    }`}
                  >
                    {lastResolution.riskSucceeded
                      ? isCommercial
                        ? '⚡ 승부수 대성공!'
                        : '⚡ 도박 대성공!'
                      : isCommercial
                        ? '📉 리스크 적자 발생'
                        : '❄️ 역효과 발생'}
                  </span>
                )}
              </div>
              <p className="text-xs italic text-slate-300 leading-relaxed break-keep">
                {lastResolution.chosenQuote}
              </p>
            </div>

            {/* Reaction Commentary */}
            <div className="rounded-xl border border-slate-700/70 bg-[#121b29] px-4 py-3 text-sm font-medium text-slate-100 leading-relaxed break-keep">
              {lastResolution.reactionText}
            </div>

            {/* Deferred Commercial Financial & Ticket Impact Banner */}
            {isCommercial && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-400">
                  재정 · 흥행 반영 내역 (시즌 중 이적 현금 미변동)
                </div>
                <div className="flex flex-wrap gap-2">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                      deferredCash > 0
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                        : deferredCash < 0
                          ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                          : 'border-slate-700 bg-slate-800/80 text-slate-300'
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      시즌 종료 후 오프시즌 정산 반영 예정:{' '}
                      {deferredCash > 0
                        ? `+€${deferredCash}M`
                        : deferredCash < 0
                          ? `-€${Math.abs(deferredCash)}M`
                          : '€0M'}
                    </span>
                  </div>
                  {ticketDelta !== 0 && (
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                        ticketDelta > 0
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      <Ticket className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        시즌 티켓 흥행 수익:{' '}
                        {ticketDelta > 0 ? `+€${ticketDelta}M` : `-€${Math.abs(ticketDelta)}M`}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Intuitive Morale Outcome Chips */}
            {lastResolution.outcomes.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-400">사기 변화 내역</div>
                <div className="flex flex-wrap gap-2">
                  {lastResolution.outcomes.map((o, idx) => {
                    const positive = o.delta > 0;
                    return (
                      <div
                        key={`${o.label}-${idx}`}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold ${
                          positive
                            ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                            : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                        }`}
                      >
                        <PixelStatusIcon
                          variant={positive ? 'morale_high' : 'morale_low'}
                          size={14}
                        />
                        <span>{o.label}</span>
                        <span className={positive ? 'text-emerald-300' : 'text-rose-300'}>
                          사기 {o.delta > 0 ? `+${o.delta}` : o.delta}
                        </span>
                        <span className="text-[10px] font-semibold opacity-85">
                          ({o.note})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 justify-end border-t border-slate-800 bg-[#0b1018] px-5 py-3.5">
            <button
              type="button"
              onClick={onDismissResolution}
              className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              확인하고 계속하기
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeEvent) return null;

  // Phase 1: Interactive Prompt & 3 Choices with Pixel Art Backdrop + Custom Manager Avatar
  const isPress = activeEvent.category === 'press_conference';
  const isCommercial = activeEvent.category === 'commercial';
  const sceneId: ManagerEventSceneId =
    activeEvent.sceneId ??
    (isCommercial
      ? 'commercial_boardroom'
      : isPress
        ? 'press_official'
        : 'locker_home');

  const promptBorderCls = isCommercial
    ? 'border-2 border-amber-400/75 ring-1 ring-amber-300/20 shadow-[0_0_48px_-12px_rgba(245,158,11,0.48)]'
    : isPress
      ? 'border border-sky-500/45 shadow-2xl'
      : 'border border-slate-600/80 shadow-2xl';

  return (
    <div className="modal-backdrop fixed inset-0 z-[71] flex items-center justify-center bg-slate-950/85 p-3 sm:p-4">
      <div
        className={`modal-panel flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#0e1520] ${promptBorderCls}`}
      >
        {/* Situational Pixel-Art Backdrop Scene + Custom Manager Sprite + Target Player Card */}
        <div className="shrink-0">
          <PixelEventSceneBanner
            sceneId={sceneId}
            managerAvatar={managerAvatar}
            managerName={managerName}
            userClub={userClub}
            targetScope={activeEvent.targetScope}
            positionGroup={activeEvent.positionGroup}
            targetPlayer={
              activeEvent.targetScope === 'player' && activeEvent.targetPlayerName
                ? {
                    name: activeEvent.targetPlayerName,
                    nationality: activeEvent.targetPlayerNationality,
                    nationalityCode: activeEvent.targetPlayerNationalityCode,
                    ovr: activeEvent.targetPlayerOvr,
                    position: activeEvent.targetPlayerPosition,
                    mainPosition: activeEvent.targetPlayerMainPosition,
                    morale: activeEvent.targetPlayerMorale,
                    injured: activeEvent.targetPlayerInjured,
                  }
                : null
            }
          />
        </div>

        {/* Compact Title Strip */}
        <div
          className={`flex items-center gap-3 border-b px-5 py-3 shrink-0 ${
            isCommercial
              ? 'border-amber-400/40 bg-gradient-to-r from-amber-950/60 via-[#1a1610] to-[#0e1520]'
              : isPress
                ? 'border-sky-500/30 bg-gradient-to-r from-sky-950/55 via-[#131c2c] to-[#0e1520]'
                : 'border-indigo-400/30 bg-gradient-to-r from-indigo-950/45 via-[#141927] to-[#0e1520]'
          }`}
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              isCommercial
                ? 'border-amber-400/55 bg-amber-500/18 text-amber-300'
                : isPress
                  ? 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                  : 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300'
            }`}
          >
            {isCommercial ? (
              <Briefcase className="h-4 w-4" />
            ) : isPress ? (
              <Mic className="h-4 w-4" />
            ) : (
              <Megaphone className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${
                  isCommercial
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                    : isPress
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                      : 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                }`}
              >
                {activeEvent.contextBadge}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 truncate">
                {activeEvent.speakerLabel}
              </span>
              {isCommercial && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                  <Coins className="h-2.5 w-2.5 text-amber-300" />
                  오프시즌 재정 정산
                </span>
              )}
            </div>
            <h3 className="mt-0.5 text-sm sm:text-base font-extrabold text-white truncate">
              {activeEvent.title}
            </h3>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Last Match Score & Individual Player Stat Summary Card */}
          {activeEvent.matchContext && (
            <MatchContextStatCard ctx={activeEvent.matchContext} />
          )}

          {/* Prompt Box */}
          <div className="rounded-xl border border-slate-800 bg-[#090e16] p-3.5 sm:p-4 text-xs sm:text-sm text-slate-100 leading-relaxed break-keep">
            {activeEvent.prompt}
          </div>

          {/* 3 Choices */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-400">
              {isCommercial
                ? `${managerName ? `${managerName} 감독님의 ` : ''}구단 경영 방침을 선택하세요 (손익은 시즌 종료 후 오프시즌 정산에 일괄 반영)`
                : managerName
                  ? `${managerName} 감독님의 답변을 선택하세요`
                  : '감독님의 답변을 선택하세요'}
            </div>
            {activeEvent.choices.map((choice, idx) => {
              const tier =
                choice.riskTier ??
                (typeof choice.successChance === 'number' && choice.failEffect
                  ? choice.successChance <= 0.65 || choice.riskLabel?.includes('하이리스크')
                    ? 'high'
                    : 'medium'
                  : 'safe');
              const isHigh = tier === 'high';
              const isMedium = tier === 'medium';
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => onSelectChoice(choice.id)}
                  className={`group w-full rounded-xl border p-3 sm:p-3.5 text-left transition-colors cursor-pointer ${
                    isHigh
                      ? 'border-rose-500/35 bg-[#121520] hover:border-rose-400/75 hover:bg-rose-950/20'
                      : isMedium
                        ? 'border-amber-500/35 bg-[#121620] hover:border-amber-400/75 hover:bg-amber-950/20'
                        : 'border-slate-800 bg-[#101722] hover:border-emerald-400/65 hover:bg-emerald-950/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-black text-slate-200 group-hover:bg-emerald-500 group-hover:text-slate-950">
                        {idx + 1}
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold text-white break-keep">
                        {choice.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {choice.previewCashTag && (
                        <span className="rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-200 whitespace-nowrap">
                          {choice.previewCashTag}
                        </span>
                      )}
                      <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                        {choice.toneTag}
                      </span>
                      {isHigh ? (
                        <span
                          title={
                            isCommercial
                              ? '고위험 베팅: 대박 수익 가능, 실패 시 오프시즌 정산 적자·역풍 발생'
                              : '하이리스크 · 하이리턴: 성공 시 사기 대폭 상승(OVR 각성 가능), 실패 시 큰 역풍'
                          }
                          className="inline-flex items-center gap-0.5 rounded border border-rose-400/45 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-200 whitespace-nowrap"
                        >
                          <Flame className="h-2.5 w-2.5 text-rose-300" />
                          고위험
                        </span>
                      ) : isMedium ? (
                        <span
                          title={
                            isCommercial
                              ? '승부수: 높은 기대수익, 실패 시 손실·사기 하락 위험'
                              : '승부수: 성공 시 사기 상승(OVR +1 도달 가능), 실패 시 소폭 하락'
                          }
                          className="inline-flex items-center gap-0.5 rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 whitespace-nowrap"
                        >
                          <Zap className="h-2.5 w-2.5 text-amber-300" />
                          승부수
                        </span>
                      ) : (
                        <span
                          title={
                            isCommercial
                              ? '안정 선택: 적자 리스크 없는 안정적 구단 운영'
                              : '안정 답변: 역풍 위험 없이 안정적 사기 관리'
                          }
                          className="inline-flex items-center gap-0.5 rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 whitespace-nowrap"
                        >
                          안정
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 group-hover:text-slate-100 leading-relaxed pl-7 break-keep">
                    {choice.quote}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
