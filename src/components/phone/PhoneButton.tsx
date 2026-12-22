import { Smartphone } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { countUnreadMessages } from '../../engine/managerPhoneEngine';
import { playUiSfx } from '../../engine/uiSfx';
import { useGame } from '../../store/GameContext';

/** v12.91 opens the manager's phone. The count pops once when a text arrives, with a short tone. */
export function PhoneButton({
  onOpen,
  disabled = false,
  className = '',
}: {
  onOpen: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const { state } = useGame();
  const season = state.season;
  const biz = season?.clubBusiness;
  const unread = countUnreadMessages(biz?.events, season?.managerInbox);
  const known = useRef(unread);
  useEffect(() => {
    if (unread > known.current) playUiSfx('message');
    known.current = unread;
  }, [unread]);
  if (!season || state.storyMode) return null;
  const canAct = biz && biz.actionsLeft > 0 && state.phase === 'season' && season.currentRound < season.totalRounds;

  return (
    <button
      id="manager-phone-btn"
      type="button"
      disabled={disabled}
      onClick={onOpen}
      aria-label={unread > 0 ? `핸드폰, 새 메시지 ${unread}개` : '핸드폰'}
      className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-md border border-line-strong bg-raised px-2 py-1.5 text-[11px] font-bold text-slate-100 whitespace-nowrap tabular-nums transition-colors duration-150 cursor-pointer touch-manipulation hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45 sm:px-2.5 sm:text-xs ${className}`}
    >
      <Smartphone className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden />
      <span className="truncate">핸드폰</span>
      {canAct && (
        <span className="shrink-0 rounded border border-emerald-400/40 px-1 py-px text-[10px] font-black leading-tight text-emerald-200">
          행동 {biz.actionsLeft}
        </span>
      )}
      {unread > 0 && (
        <span
          key={unread}
          className="pop-in shrink-0 rounded-full bg-rose-500 px-1.5 text-[10px] font-black leading-4 text-white"
        >
          {unread}
        </span>
      )}
    </button>
  );
}
