import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  getInboxAnswerAudience,
  getInboxAttachmentScene,
  getInboxPromptText,
  matchesLeftToAnswer,
  rebuildInboxEvent,
  toPhoneText,
  type PhoneMessage,
  type PhoneThread,
} from '../../engine/managerPhoneEngine';
import { findSenderClub, isPhoneStory } from '../../engine/narrativePhoneEngine';
import { useGame } from '../../store/GameContext';
import type { ClubBusinessEvent, ClubBusinessState } from '../../types/clubBusiness';
import type { SeasonState } from '../../types/game';
import { ManagerChoiceCards, ManagerOutcomeChips } from '../common/ManagerChoiceCards';
import { PixelEventSceneBanner } from '../common/PixelEventSceneBanner';
import type { ClubDeskTab } from '../club/ClubOfficePanels';
import { PhoneReplyCards, PhoneReplyResult } from './PhoneReplyCards';
import { ThreadPortrait } from './ThreadPortrait';
import { formatSignedEuroM, keepScoreTogether } from '../../utils/numberFormat';

function formatWhen(
  m: Pick<PhoneMessage, 'seasonNumber' | 'round' | 'competition' | 'roundLabel'>,
  currentSeason: number,
): string {
  // the league phase ends at 8R: a later step in an older save is a knockout leg, never "UCL 16R"
  const uclDay = m.roundLabel ?? (m.round > 8 ? 'UCL 토너먼트' : `UCL ${m.round}R`);
  const day = m.round <= 0 ? '개막 전' : m.competition === 'ucl' ? uclDay : `${m.round}R`;
  return m.seasonNumber === currentSeason ? day : `시즌 ${m.seasonNumber} · ${day}`;
}

/** The newest line of a thread, in the words that were written. */
function previewText(m: PhoneMessage, names: { teamName: string; managerName: string }): string {
  if (!m.item) return m.title ?? m.body ?? '';
  if (m.item.text) return m.item.text;
  return m.item.status === 'answered' ? `답장: ${m.item.chosenLabel ?? ''}` : getInboxPromptText(m.item, names);
}

/** Whose manager or player writes; nothing when the name says it already ('셀틱 감독') */
function theirClubName(thread: PhoneThread, season: SeasonState | null | undefined): string | undefined {
  if (thread.channel !== 'rival_manager' && thread.channel !== 'former_player') return undefined;
  const name = findSenderClub(season, thread.clubId)?.name;
  return name && !thread.senderName.includes(name) ? name : undefined;
}

interface DeskLink {
  tab: ClubDeskTab;
  label: string;
  /** false once the offer was taken or ran out: the text stays, the button goes */
  isLive: (biz: ClubBusinessState) => boolean;
}

/** Where a desk message can be acted on. */
const DESK_LINK: Partial<Record<ClubBusinessEvent['kind'], DeskLink>> = {
  sponsor_offer: { tab: 'sponsor', label: '제안 보기', isLive: (b) => b.offers.length > 0 },
  youth_offer: { tab: 'youth', label: '제안 보기', isLive: (b) => b.youthOffers.length > 0 },
  youth_scouted: { tab: 'youth', label: '후보 보기', isLive: (b) => b.scoutProspects.length > 0 },
  actions_refreshed: { tab: 'sponsor', label: '구단 업무 열기', isLive: (b) => b.actionsLeft > 0 },
};

export function PhoneThreadList({
  threads,
  seasonNumber,
  onOpen,
}: {
  threads: readonly PhoneThread[];
  seasonNumber: number;
  onOpen: (thread: PhoneThread) => void;
}) {
  const { state } = useGame();
  const names = { teamName: state.userClub.name, managerName: state.manager.name };
  if (threads.length === 0) return <p className="empty-state py-10 text-xs">받은 메시지가 없습니다.</p>;
  return (
    <ul className="-mx-2 divide-y divide-line">
      {threads.map((t) => {
        const last = t.messages[0];
        const waiting = t.messages.some((m) => m.item?.status === 'open');
        const clubName = theirClubName(t, state.season);
        return (
          <li key={t.key}>
            <button
              type="button"
              onClick={() => onOpen(t)}
              className="flex min-h-16 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors duration-150 cursor-pointer hover:bg-hover"
            >
              <span className="shrink-0">
                <ThreadPortrait thread={t} size={32} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  {/* the name is who writes, so the club gives way: without room for a readable piece of it, it wraps out of sight */}
                  <span className="flex h-5 min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 overflow-hidden">
                    <span className={`max-w-full shrink-0 truncate text-[13px] leading-5 ${t.unread > 0 ? 'font-black text-white' : 'font-bold text-slate-200'}`}>
                      {t.senderName}
                    </span>
                    {clubName && <span className="min-w-0 flex-1 basis-10 truncate text-[11px] leading-5 text-slate-400">{clubName}</span>}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                    {last.seasonNumber === seasonNumber ? formatWhen(last, seasonNumber) : `시즌 ${last.seasonNumber}`}
                  </span>
                </span>
                <span className="mt-0.5 flex items-center gap-2">
                  <span className={`min-w-0 flex-1 truncate text-xs ${t.unread > 0 ? 'text-slate-200' : 'text-slate-400'}`}>
                    {previewText(last, names)}
                  </span>
                  {waiting && <span className="shrink-0 text-[11px] font-bold text-amber-300">답장 대기</span>}
                  {t.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-rose-600 px-1.5 text-[11px] font-black leading-4 text-white tabular-nums">
                      {t.unread}
                    </span>
                  )}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const BUBBLE = 'max-w-[92%] rounded-lg rounded-tl-sm bg-raised px-3 py-2 text-[13px] leading-relaxed text-slate-100 break-keep';

function QuestionMessage({ message }: { message: PhoneMessage }) {
  const { state, answerInboxMessage } = useGame();
  const item = message.item!;
  const season = state.season;
  const event = useMemo(
    () =>
      rebuildInboxEvent(item, {
        starters: state.starters,
        bench: state.bench,
        conditionMap: season?.playerConditions ?? {},
        teamName: state.userClub.name,
        managerName: state.manager.name,
      }),
    [item, state.starters, state.bench, season?.playerConditions, state.userClub.name, state.manager.name],
  );
  const pressLabel = message.channel === 'media_office' ? '기자단 질문' : message.channel === 'press' ? '기자 질문' : null;
  const isStory = isPhoneStory(item);
  const { pledge } = season?.managerInbox ?? {};
  // the newest answer to that club is the word the next match against it settles
  const isWordOut =
    pledge?.stance === 'bold' &&
    !pledge.settled &&
    pledge.season === item.seasonNumber &&
    pledge.clubId === item.clubId &&
    item.channel === 'rival_manager' &&
    item.status === 'answered';
  const matchIndex = season?.managerInbox?.matchIndex ?? item.matchIndex;
  const left = matchesLeftToAnswer(item, matchIndex);
  const attached = item.status === 'open' ? getInboxAttachmentScene(item) : undefined;
  const audience = getInboxAnswerAudience(item);
  // no match is left to answer before once the season is over
  const deadline = state.phase === 'season_end' ? '' : left > 1 ? `앞으로 ${left}경기 안에 답장` : '다음 경기 전까지 답장';
  const answerNote = [deadline, audience ? `${audience} 전할 말` : ''].filter(Boolean).join(' · ');

  return (
    <>
      {attached && (
        <div className="w-60 max-w-full sm:w-70">
          <PixelEventSceneBanner
            sceneId={attached}
            managerAvatar={state.manager.avatar}
            userClub={state.userClub}
            targetScope={event?.targetScope}
            targetPlayer={
              event?.targetPlayerName
                ? {
                    id: event.targetPlayerId,
                    name: event.targetPlayerName,
                    nationalityCode: event.targetPlayerNationalityCode,
                    position: event.targetPlayerPosition,
                    mainPosition: event.targetPlayerMainPosition,
                    age: event.targetPlayerAge,
                  }
                : null
            }
            compact
            bare
          />
        </div>
      )}
      <div className={BUBBLE}>
        {pressLabel && <span className="mb-0.5 block text-[11px] font-bold text-slate-400">{pressLabel}</span>}
        {event?.prompt ?? getInboxPromptText(item, { teamName: state.userClub.name, managerName: state.manager.name })}
      </div>
      {item.status === 'open' &&
        (event ? (
          <div className="space-y-1.5 pt-1">
            {answerNote && <p className="text-[11px] text-slate-500 tabular-nums">{answerNote}</p>}
            {isStory ? (
              <PhoneReplyCards
                event={event}
                item={item}
                movesReputation={Boolean(season?.clubBusiness)}
                onSelect={(choiceId) => answerInboxMessage(item.id, choiceId)}
              />
            ) : (
              <ManagerChoiceCards event={event} onSelect={(choiceId) => answerInboxMessage(item.id, choiceId)} />
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">
            {item.channel === 'player' || item.channel === 'captain' ? '팀을 떠난 선수라 답할 수 없습니다.' : '지금은 답장할 수 없습니다.'}
          </p>
        ))}
      {item.status === 'expired' && <p className="text-[11px] text-slate-500">답하지 않고 넘어간 문자</p>}
      {item.status === 'answered' && (
        <>
          <div className="ml-auto max-w-[92%] rounded-lg rounded-tr-sm bg-emerald-500/14 px-3 py-2 text-[13px] leading-relaxed text-emerald-50 break-keep">
            <span className="mb-0.5 block text-[11px] font-bold text-emerald-300">{item.chosenLabel}</span>
            {toPhoneText(item.chosenQuote ?? '')}
          </div>
          {item.reactionText && <p className="text-xs leading-relaxed text-slate-300 break-keep">{item.reactionText}</p>}
          <ManagerOutcomeChips
            outcomes={item.outcomes ?? []}
            settlementM={(item.cashDeltaM ?? 0) - (item.ticketDeltaM ?? 0)}
            ticketM={item.ticketDeltaM ?? 0}
          />
          {isStory && <PhoneReplyResult item={item} isWaiting={isWordOut} />}
        </>
      )}
    </>
  );
}

function DeskMessage({ message, onOpenDesk }: { message: PhoneMessage; onOpenDesk?: (tab: ClubDeskTab) => void }) {
  const biz = useGame().state.season?.clubBusiness;
  const found = message.desk ? DESK_LINK[message.desk.kind] : undefined;
  const link = found && biz && found.isLive(biz) ? found : undefined;
  return (
    <>
      <div className={BUBBLE}>
        {message.title && <strong className="block font-extrabold text-white">{keepScoreTogether(message.title)}</strong>}
        {message.body && keepScoreTogether(message.body)}
        {message.cashDeltaM !== 0 && (
          <span
            className={`mt-1 block text-xs font-bold tabular-nums ${message.cashDeltaM > 0 ? 'text-emerald-300' : 'text-rose-300'}`}
          >
            {formatSignedEuroM(message.cashDeltaM)}
          </span>
        )}
      </div>
      {link && onOpenDesk && (
        <button type="button" onClick={() => onOpenDesk(link.tab)} className="btn-ghost min-h-9 px-3 text-[11px]">
          {link.label}
        </button>
      )}
    </>
  );
}

export function PhoneThreadView({
  thread,
  seasonNumber,
  onBack,
  onOpenDesk,
}: {
  thread: PhoneThread;
  seasonNumber: number;
  onBack: () => void;
  onOpenDesk?: (tab: ClubDeskTab) => void;
}) {
  const { state } = useGame();
  const clubName = theirClubName(thread, state.season);
  const newestRef = useRef<HTMLLIElement>(null);
  const newestId = thread.messages[0]?.id;
  // open on the start of the newest text (a question is longer than the screen)
  useLayoutEffect(() => {
    newestRef.current?.scrollIntoView({ block: 'start' });
  }, [newestId]);
  const ordered = [...thread.messages].reverse();

  return (
    <div className="space-y-4">
      <div className="sticky -top-3 z-10 -mx-4 -mt-3 flex items-center gap-3 border-b border-line bg-panel px-4 py-2">
        <button
          type="button"
          data-modal-close
          onClick={onBack}
          aria-label="메시지 목록으로"
          className="modal-close shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <ThreadPortrait thread={thread} size={64} />
        <div className="min-w-0">
          <h4 className="truncate text-sm font-black text-white">{thread.senderName}</h4>
          {clubName && <p className="truncate text-[11px] text-slate-400">{clubName}</p>}
        </div>
      </div>
      <ol className="space-y-4">
        {ordered.map((m, i) => {
          const when = formatWhen(m, seasonNumber);
          const showWhen = i === 0 || when !== formatWhen(ordered[i - 1], seasonNumber);
          return (
            <li key={m.id} ref={i === ordered.length - 1 ? newestRef : undefined} className="scroll-mt-24 space-y-1.5">
              {showWhen && <p className="text-center text-[11px] text-slate-500 tabular-nums">{when}</p>}
              {m.item?.templateId ? <QuestionMessage message={m} /> : <DeskMessage message={m} onOpenDesk={onOpenDesk} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
