import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { playUiSfx } from '../../engine/uiSfx';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type {
  ActiveManagerEvent,
  ManagerEventCategory,
  ManagerEventMatchContext,
  ManagerEventResolution,
  ManagerEventSceneId,
} from '../../types/condition';
import { getSceneMatchOutcome } from '../../data/managerEvents';
import { resolveAiManagerAppearance } from '../../engine/clubhouseCharacterSprites';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import { ManagerChoiceCards, ManagerOutcomeChips } from './ManagerChoiceCards';
import { PixelEventSceneBanner } from './PixelEventSceneBanner';

interface ManagerEventModalProps {
  activeEvent: ActiveManagerEvent | null;
  lastResolution: ManagerEventResolution | null;
  managerAvatar?: ManagerAvatarConfig;
  managerName?: string;
  userClub?: UserClubProfile;
  /** no head coach hired yet: the coaching staff speaks */
  hasHeadCoach?: boolean;
  /** v15.4 multiplayer: time left to answer */
  waitSlot?: ReactNode;
  onSelectChoice: (choiceId: string) => void;
  onDismissResolution: () => void;
}

const FALLBACK_SCENE: Record<ManagerEventCategory, ManagerEventSceneId> = {
  press_conference: 'press_official',
  locker_room: 'locker_home',
  commercial: 'commercial_boardroom',
};

const OUTCOME_LABEL = { W: '승', D: '무', L: '패' } as const;
const OUTCOME_CLASS = { W: 'text-emerald-300', D: 'text-slate-300', L: 'text-rose-300' } as const;

/** One line: the match this scene follows, and the line of the player it is about. */
function MatchLine({ ctx }: { ctx: ManagerEventMatchContext }) {
  const ps = ctx.playerStats;
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
      <span className="min-w-0 text-slate-300">
        <span className="mr-1.5 text-slate-500">{ctx.competitionLabel}</span>
        {ctx.opponentName}전{' '}
        <strong className="font-black text-white whitespace-nowrap">
          {ctx.userGoals}-{ctx.oppGoals}
        </strong>{' '}
        <strong className={OUTCOME_CLASS[ctx.outcome]}>{OUTCOME_LABEL[ctx.outcome]}</strong>
        {ctx.note && <span className="ml-1 text-slate-500">({ctx.note})</span>}
      </span>
      {ps && (
        <span className="text-slate-400">
          {ps.playerName} <strong className="text-slate-100">{ps.rating.toFixed(1)}</strong>
          {ps.goals > 0 && ` · ${ps.goals}골`}
          {ps.assists > 0 && ` · ${ps.assists}도움`}
          {ps.savesCount > 0 && ` · 선방 ${ps.savesCount}`}
        </span>
      )}
    </div>
  );
}

/** v12.91 a scene after a match that mattered: picture, a line or two, three answers with their stakes. */
export function ManagerEventModal({
  activeEvent,
  lastResolution,
  managerAvatar,
  managerName,
  userClub,
  hasHeadCoach = true,
  waitSlot,
  onSelectChoice,
  onDismissResolution,
}: ManagerEventModalProps) {
  useBodyScrollLock(Boolean(activeEvent || lastResolution));
  // a gamble answers with its own sound (it replaces the click's); a safe answer keeps the button's
  const gamble = lastResolution?.wasRisky ? (lastResolution.riskSucceeded ? 'won' : 'lost') : null;
  useEffect(() => {
    if (gamble) playUiSfx(gamble === 'won' ? 'reveal' : 'error');
  }, [gamble]);
  const about = activeEvent ?? lastResolution?.target;
  const shown = activeEvent ?? lastResolution;
  if (!shown) return null;

  const sceneId = shown.sceneId ?? FALLBACK_SCENE[shown.category];
  const bench = about?.rivalBench;
  const title = activeEvent ? activeEvent.title : (lastResolution?.eventTitle ?? '');

  return (
    <div className="modal-backdrop fixed inset-0 z-[71] flex items-center justify-center p-3 sm:p-4">
      <div
        className="modal-panel flex w-full max-w-xl max-h-[90dvh] flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="manager-event-title"
      >
        <div className="shrink-0">
          <PixelEventSceneBanner
            sceneId={sceneId}
            eventId={about?.templateId}
            managerAvatar={managerAvatar}
            // the caption row under the picture is for the player in question; without one it has nothing to add
            managerName={about?.targetScope === 'player' ? managerName : undefined}
            userClub={userClub}
            targetScope={about?.targetScope}
            positionGroup={about?.positionGroup}
            targetPlayer={
              about?.targetScope === 'player' && about.targetPlayerName
                ? {
                    id: about.targetPlayerId,
                    age: about.targetPlayerAge,
                    name: about.targetPlayerName,
                    nationality: about.targetPlayerNationality,
                    nationalityCode: about.targetPlayerNationalityCode,
                    ovr: about.targetPlayerOvr,
                    position: about.targetPlayerPosition,
                    mainPosition: about.targetPlayerMainPosition,
                    ...(activeEvent
                      ? { morale: activeEvent.targetPlayerMorale, injured: activeEvent.targetPlayerInjured }
                      : {}),
                  }
                : null
            }
            compact={!activeEvent}
            rival={bench && resolveAiManagerAppearance({ name: bench.manager, clubPrimary: bench.primary, clubSecondary: bench.secondary }).avatarConfig}
            rivalColors={bench}
            occasion={`${about?.nextMatchLabel ?? ''}|${bench?.manager ?? about?.targetPlayerId ?? ''}`}
            matchOutcome={activeEvent ? getSceneMatchOutcome(activeEvent) : lastResolution?.matchOutcome}
          />
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-3 p-4">
          <div className="space-y-1">
            {activeEvent && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-slate-400 break-keep">
                  {hasHeadCoach ? activeEvent.speakerLabel : activeEvent.speakerLabel.replace('수석코치', '코치진')}
                </p>
                {waitSlot}
              </div>
            )}
            <h3 id="manager-event-title" className="modal-title">
              {title}
            </h3>
          </div>

          {activeEvent ? (
            <>
              {/* a scene before a match names that match; every other one follows the match just played */}
              {activeEvent.nextMatchLabel ? (
                <p className="text-xs text-slate-300 break-keep">
                  <span className="mr-1.5 text-slate-500">다음 경기</span>
                  {activeEvent.nextMatchLabel}
                </p>
              ) : (
                activeEvent.matchContext && <MatchLine ctx={activeEvent.matchContext} />
              )}
              <p className="text-sm leading-relaxed text-slate-100 break-keep">{activeEvent.prompt}</p>
              <ManagerChoiceCards event={activeEvent} onSelect={onSelectChoice} />
            </>
          ) : (
            lastResolution && (
              <>
                <p className="border-l-2 border-line-strong pl-3 text-xs leading-relaxed text-slate-400 break-keep">
                  {lastResolution.chosenQuote}
                </p>
                <p className="text-sm leading-relaxed text-slate-100 break-keep">
                  {lastResolution.wasRisky && (
                    <strong className={`mr-1.5 ${lastResolution.riskSucceeded ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {lastResolution.riskSucceeded ? '성공' : '실패'}
                    </strong>
                  )}
                  {lastResolution.reactionText}
                </p>
                <ManagerOutcomeChips
                  outcomes={lastResolution.outcomes}
                  settlementM={lastResolution.deferredCashDeltaM ?? 0}
                  ticketM={lastResolution.ticketRevenueDeltaM ?? 0}
                />
              </>
            )
          )}
        </div>

        {!activeEvent && (
          <div className="modal-footer shrink-0">
            <button type="button" onClick={onDismissResolution} className="btn-primary min-h-10 px-6 text-xs">
              확인
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
