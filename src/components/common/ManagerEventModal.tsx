import { Award, Coins, Ticket } from 'lucide-react';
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
import { formatManagerTitle } from '../../utils/managerTitle';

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
  mainPosition,
}: {
  ctx: ManagerEventMatchContext;
  /** the header's main position: the match line names the slot played only when it differs */
  mainPosition?: string;
}) {
  const outcomeLabel =
    ctx.outcome === 'W' ? '승' : ctx.outcome === 'L' ? '패' : '무';
  const outcomeBadgeCls =
    ctx.outcome === 'W'
      ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
      : ctx.outcome === 'L'
        ? 'border-rose-400/40 bg-rose-500/10 text-rose-300'
        : 'border-line-strong bg-slate-400/7 text-slate-200';

  const ps = ctx.playerStats;
  const ratingColor = ps
    ? ps.rating >= 8.5
      ? 'text-amber-300 bg-amber-500/10 border-amber-400/40'
      : ps.rating >= 7.3
        ? 'text-emerald-300 bg-emerald-500/10 border-emerald-400/40'
        : ps.rating <= 6.0
          ? 'text-rose-300 bg-rose-500/10 border-rose-400/40'
          : 'text-slate-200 bg-slate-400/7 border-line-strong'
    : '';

  return (
    <div className="rounded-md border border-line bg-canvas px-3.5 py-2.5 space-y-2">
      {/* Row 1: Last Match Scoreline & Team Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="hud-chip text-sky-300">{ctx.competitionLabel}</span>
          <span className="min-w-0 font-extrabold text-white truncate">
            {ctx.userTeamName}
          </span>
          <span className="font-black tabular-nums text-amber-300 whitespace-nowrap">
            {ctx.userGoals} - {ctx.oppGoals}
          </span>
          <span className="min-w-0 font-bold text-slate-300 truncate">
            {ctx.opponentName}
          </span>
          <span
            className={`rounded border px-1.5 py-px text-[10px] font-black whitespace-nowrap ${outcomeBadgeCls}`}
          >
            {outcomeLabel}
            {ctx.note ? ` (${ctx.note})` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10px] tabular-nums text-slate-400 shrink-0 whitespace-nowrap">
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="hud-chip"
              title={
                mainPosition && mainPosition !== ps.subPosition
                  ? `주 포지션 ${mainPosition} · 이 경기 ${ps.subPosition} 출전`
                  : undefined
              }
            >
              {ps.subPosition}
              {mainPosition && mainPosition !== ps.subPosition ? ' 출전' : ''}
            </span>
            <span className="font-extrabold text-white">{ps.playerName}</span>
            <span
              className={`rounded border px-1.5 py-px text-[10px] font-black tabular-nums whitespace-nowrap ${ratingColor}`}
            >
              평점 {ps.rating.toFixed(1)}
            </span>
            <span className="text-slate-300 font-semibold tabular-nums whitespace-nowrap">
              {ps.goals}골 {ps.assists}도움
            </span>
            {ps.xg > 0 && (
              <span className="text-slate-400 tabular-nums text-[10px] whitespace-nowrap">
                (xG {ps.xg.toFixed(2)})
              </span>
            )}
            {ps.dribbleBeats > 0 && (
              <span className="text-emerald-300 font-semibold text-[10px] tabular-nums whitespace-nowrap">
                · 드리블 돌파 {ps.dribbleBeats}회
              </span>
            )}
            {ps.savesCount > 0 && (
              <span className="text-sky-300 font-semibold text-[10px] tabular-nums whitespace-nowrap">
                · 선방 {ps.savesCount}회
              </span>
            )}
          </div>

          {ps.keyMoments.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {ps.keyMoments.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-px text-[10px] font-extrabold whitespace-nowrap ${
                    tag.includes('부진')
                      ? 'bg-rose-500/10 text-rose-300 border border-rose-400/35'
                      : 'bg-amber-500/10 text-amber-200 border border-amber-400/35'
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
        <div className="flex items-center gap-1.5 border-t border-line pt-1.5 text-[11px] text-slate-400">
          <Award className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>
            직전 경기 MOM:{' '}
            <strong className="text-amber-200">{ctx.momPlayerName}</strong>
            {typeof ctx.momRating === 'number' && (
              <span className="ml-1 tabular-nums text-[10px] text-amber-300">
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
    const resolutionBorderCls =
      isCommercial && deferredCash < 0 ? 'modal-panel--crimson' : '';
    return (
      <div className="modal-backdrop fixed inset-0 z-[71] flex items-center justify-center p-3 sm:p-4">
        <div
          className={`modal-panel flex w-full max-w-lg max-h-[90dvh] flex-col overflow-hidden ${resolutionBorderCls}`}
        >
          <div className="shrink-0">
            <PixelEventSceneBanner
              sceneId={sceneId}
              managerAvatar={managerAvatar}
              managerName={managerName}
              userClub={userClub}
              targetScope={lastResolution.target?.targetScope}
              positionGroup={lastResolution.target?.positionGroup}
              targetPlayer={
                lastResolution.target?.targetScope === 'player' && lastResolution.target.targetPlayerName
                  ? {
                      name: lastResolution.target.targetPlayerName,
                      nationality: lastResolution.target.targetPlayerNationality,
                      nationalityCode: lastResolution.target.targetPlayerNationalityCode,
                      ovr: lastResolution.target.targetPlayerOvr,
                      position: lastResolution.target.targetPlayerPosition,
                      mainPosition: lastResolution.target.targetPlayerMainPosition,
                    }
                  : null
              }
              compact
            />
          </div>

          <div className="modal-header shrink-0 sm:px-5">
            <div className="min-w-0">
              <div
                className={`mb-1 text-[11px] font-semibold break-keep ${
                  isCommercial
                    ? deferredCash < 0
                      ? 'text-rose-300'
                      : 'text-amber-300'
                    : isPress
                      ? 'text-sky-300'
                      : 'text-slate-400'
                }`}
              >
                {isCommercial
                  ? '💰 구단 재정 · 경영 결정 리포트'
                  : isPress
                    ? '기자회견 결과 리포트'
                    : '라커룸 연설 결과 리포트'}
              </div>
              <h3
                className={`modal-title ${
                  isCommercial
                    ? deferredCash < 0
                      ? 'modal-title--crimson'
                      : 'modal-title--gold'
                    : isPress
                      ? 'modal-title--sky'
                      : ''
                }`}
              >
                {lastResolution.eventTitle}
              </h3>
            </div>
          </div>

          <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3.5">
            {/* Chosen Quote */}
            <div className="rounded-md bg-canvas p-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hud-chip max-w-full whitespace-normal break-keep">
                  선택: {lastResolution.chosenLabel}
                </span>
                {lastResolution.wasRisky && (
                  <span
                    className={`rounded px-1.5 py-px text-[10px] font-extrabold whitespace-nowrap ${
                      lastResolution.riskSucceeded
                        ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-400/40'
                        : 'bg-rose-500/10 text-rose-300 border border-rose-400/40'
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
            <div className="text-[13px] sm:text-sm font-medium text-slate-100 leading-relaxed break-keep">
              {lastResolution.reactionText}
            </div>

            {/* Deferred Commercial Financial & Ticket Impact Banner */}
            {isCommercial && (
              <div className="space-y-2">
                <div className="hud-title hud-title--mono text-xs">
                  재정 · 흥행 반영 내역 (시즌 중 이적 현금 미변동)
                </div>
                <div className="flex flex-wrap gap-2">
                  <div
                    className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-extrabold tabular-nums break-keep ${
                      deferredCash > 0
                        ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                        : deferredCash < 0
                          ? 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                          : 'border-line bg-slate-400/7 text-slate-300'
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
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-extrabold tabular-nums whitespace-nowrap ${
                        ticketDelta > 0
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                          : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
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
                <div className="hud-title hud-title--mono text-xs">사기 변화 내역</div>
                <div className="flex flex-wrap gap-2">
                  {lastResolution.outcomes.map((o, idx) => {
                    const positive = o.delta > 0;
                    return (
                      <div
                        key={`${o.label}-${idx}`}
                        className={`inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md border px-2.5 py-1.5 text-xs font-extrabold tabular-nums ${
                          positive
                            ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                            : 'border-sky-400/40 bg-sky-500/10 text-sky-200'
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
                        <span className="text-[10px] font-semibold text-slate-400">
                          ({o.note})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="modal-footer shrink-0 sm:px-5">
            <button
              type="button"
              onClick={onDismissResolution}
              className="btn-primary px-5 py-2 text-xs"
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

  return (
    <div className="modal-backdrop fixed inset-0 z-[71] flex items-center justify-center p-3 sm:p-4">
      <div className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden">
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

        {/* Clean Title Strip */}
        <div className="modal-header shrink-0 sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`hud-chip ${
                  isCommercial
                    ? 'border-amber-400/50 bg-amber-500/12 text-amber-200'
                    : isPress
                      ? 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                      : 'border-indigo-400/35 bg-indigo-500/12 text-indigo-200'
                }`}
              >
                {activeEvent.contextBadge}
              </span>
              <span className="min-w-0 text-[11px] font-semibold text-slate-400 truncate">
                {activeEvent.speakerLabel}
              </span>
              {isCommercial && (
                <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200">오프시즌 재정 정산</span>
              )}
            </div>
            <h3
              className={`modal-title mt-1.5 ${
                isCommercial ? 'modal-title--gold' : isPress ? 'modal-title--sky' : ''
              }`}
            >
              {activeEvent.title}
            </h3>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3.5">
          {/* Last Match Score & Individual Player Stat Summary Card */}
          {activeEvent.matchContext && (
            <MatchContextStatCard
              ctx={activeEvent.matchContext}
              mainPosition={
                activeEvent.targetScope === 'player' &&
                activeEvent.matchContext.playerStats?.playerName === activeEvent.targetPlayerName
                  ? (activeEvent.targetPlayerMainPosition ?? undefined)
                  : undefined
              }
            />
          )}

          {/* Prompt Box */}
          <div className="rounded-md bg-canvas p-3.5 sm:p-4 text-[13px] sm:text-sm text-slate-100 leading-relaxed break-keep">
            {activeEvent.prompt}
          </div>

          {/* 3 Choices */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-400 break-keep">
              {isCommercial
                ? `${managerName ? `${formatManagerTitle(managerName)}님의 ` : ''}구단 경영 방침을 선택하세요 (손익은 시즌 종료 후 오프시즌 정산에 일괄 반영)`
                : managerName
                  ? `${formatManagerTitle(managerName)}님의 답변을 선택하세요`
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
                  className={`group w-full rounded-lg border p-3 sm:p-3.5 text-left transition-colors duration-150 cursor-pointer hover:bg-hover ${
                    isHigh
                      ? 'border-rose-500/35 hover:border-rose-400/70'
                      : isMedium
                        ? 'border-amber-500/35 hover:border-amber-400/70'
                        : 'border-line-strong hover:border-emerald-400/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-400/10 text-[10px] font-black tabular-nums text-slate-300 group-hover:bg-emerald-500/20 group-hover:text-emerald-200">
                        {idx + 1}
                      </span>
                      <span className="text-xs sm:text-sm font-extrabold text-white break-keep">
                        {choice.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {choice.previewCashTag && (
                        <span className="hud-chip border-emerald-500/35 bg-emerald-500/12 text-emerald-200">
                          {choice.previewCashTag}
                        </span>
                      )}
                      <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                        {choice.toneTag}
                      </span>
                      {typeof choice.successChance === 'number' && choice.failEffect && (
                        <span className="text-[10px] font-bold tabular-nums text-slate-300 whitespace-nowrap">
                          성공 {Math.round(choice.successChance * 100)}%
                        </span>
                      )}
                      {isHigh ? (
                        <span
                          title={
                            isCommercial
                              ? '고위험 베팅: 대박 수익 가능, 실패 시 오프시즌 정산 적자·역풍 발생'
                              : '하이리스크 · 하이리턴: 성공 시 사기 대폭 상승(OVR 각성 가능), 실패 시 큰 역풍'
                          }
                          className="inline-flex items-center rounded border border-rose-400/45 bg-rose-500/10 px-1.5 py-px text-[10px] font-extrabold text-rose-200 whitespace-nowrap"
                        >
                          고위험
                        </span>
                      ) : isMedium ? (
                        <span
                          title={
                            isCommercial
                              ? '승부수: 높은 기대수익, 실패 시 손실·사기 하락 위험'
                              : '승부수: 성공 시 사기 상승(OVR +1 도달 가능), 실패 시 소폭 하락'
                          }
                          className="inline-flex items-center rounded border border-amber-400/45 bg-amber-500/10 px-1.5 py-px text-[10px] font-extrabold text-amber-200 whitespace-nowrap"
                        >
                          승부수
                        </span>
                      ) : (
                        <span
                          title={
                            isCommercial
                              ? '안정 선택: 적자 리스크 없는 안정적 구단 운영'
                              : '안정 답변: 역풍 위험 없이 안정적 사기 관리'
                          }
                          className="hud-chip"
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
