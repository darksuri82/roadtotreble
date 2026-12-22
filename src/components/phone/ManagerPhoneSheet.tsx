import { Smartphone } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildPhoneMessages, buildPhoneThreads, countUnreadMessages, type PhoneThread } from '../../engine/managerPhoneEngine';
import { useDirectionalTab } from '../../hooks/useDirectionalTab';
import { useGame } from '../../store/GameContext';
import { BottomSheet } from '../common/BottomSheet';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { ClubOfficePanels, type ClubDeskTab } from '../club/ClubOfficePanels';
import { PhoneClubTab } from './PhoneClubTab';
import { PhoneThreadList, PhoneThreadView } from './PhoneMessagesTab';

export type PhoneTabId = 'messages' | 'desk' | 'club';

/** What the phone opens on. */
export interface PhoneTarget {
  tab: PhoneTabId;
  desk?: ClubDeskTab;
}

const PHONE_TABS: readonly PhoneTabId[] = ['messages', 'desk', 'club'];

/** v12.91 the manager's phone: texts, the club desk and the board, in a panel on the right (phones: full screen). */
export function ManagerPhoneSheet({ target, onClose }: { target: PhoneTarget; onClose: () => void }) {
  const { state, markPhoneRead } = useGame();
  const season = state.season;
  const hasDesk = Boolean(season?.clubBusiness);
  const { tab, slideClass, select } = useDirectionalTab(PHONE_TABS, target.tab === 'desk' && !hasDesk ? 'messages' : target.tab);
  const [desk, setDesk] = useState<ClubDeskTab>(target.desk ?? 'sponsor');
  const [threadKey, setThreadKey] = useState<string | null>(null);

  const events = season?.clubBusiness?.events;
  const inbox = season?.managerInbox;
  const threads = useMemo(() => buildPhoneThreads(buildPhoneMessages(events, inbox)), [events, inbox]);
  const thread = threadKey ? threads.find((t) => t.key === threadKey) : undefined;
  if (!season) return null;

  const seasonNumber = season.seasonNumber ?? 1;
  const unread = countUnreadMessages(events, inbox);
  const openThread = (t: PhoneThread) => {
    setThreadKey(t.key);
    const ids = t.messages.filter((m) => m.unread).map((m) => m.id);
    if (ids.length > 0) markPhoneRead(ids);
  };
  const openDesk = (next: ClubDeskTab) => {
    setDesk(next);
    setThreadKey(null);
    select('desk');
  };
  const when =
    state.phase === 'ucl'
      ? 'UEFA 챔피언스리그'
      : season.currentRound > 0
        ? `${season.currentRound}/${season.totalRounds}R`
        : '개막 전';

  return (
    <BottomSheet
      open
      onClose={onClose}
      variant="drawer"
      phoneFull
      zClass="z-[72]"
      id="manager-phone"
      title={
        <span className="flex items-center gap-1.5">
          <Smartphone className="h-4 w-4 text-slate-400" aria-hidden />
          핸드폰
        </span>
      }
      subtitle={
        <span className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
          <strong className="font-bold text-slate-200">{state.userClub.name}</strong>
          <span>· 시즌 {seasonNumber}</span>
          <span>· {when}</span>
          <span className="font-bold text-emerald-300">· €{season.budgetState?.transferCashM ?? 0}M</span>
        </span>
      }
      toolbar={
        <SegmentedTabs
          ariaLabel="핸드폰 메뉴"
          value={tab}
          onChange={(next) => {
            setThreadKey(null);
            select(next);
          }}
          items={[
            {
              id: 'messages' as const,
              label: '메시지',
              badge:
                unread > 0 ? (
                  <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-black leading-4 text-white tabular-nums">
                    {unread}
                  </span>
                ) : undefined,
            },
            ...(hasDesk ? [{ id: 'desk' as const, label: '구단 업무' }] : []),
            { id: 'club' as const, label: '구단 현황' },
          ]}
        />
      }
    >
      <div key={`${tab}-${thread ? thread.key : 'root'}`} className={thread ? 'tab-in-right' : slideClass}>
        {tab === 'messages' &&
          (thread ? (
            <PhoneThreadView
              thread={thread}
              seasonNumber={seasonNumber}
              onBack={() => setThreadKey(null)}
              onOpenDesk={hasDesk ? openDesk : undefined}
            />
          ) : (
            <PhoneThreadList threads={threads} seasonNumber={seasonNumber} onOpen={openThread} />
          ))}
        {tab === 'desk' && <ClubOfficePanels tab={desk} onTab={setDesk} />}
        {tab === 'club' && <PhoneClubTab />}
      </div>
    </BottomSheet>
  );
}
