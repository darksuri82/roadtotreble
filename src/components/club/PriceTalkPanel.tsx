import { Handshake } from 'lucide-react';
import { getTalkAskOptions, STANCE_LABELS } from '../../engine/clubBusinessEngine';
import { useGame } from '../../store/GameContext';
import type { ClubSaleTalk } from '../../types/clubBusiness';
import { formatSignedEuroM } from '../../utils/numberFormat';

interface PriceTalkPanelProps {
  talkId: string;
  kind: ClubSaleTalk['kind'];
  playerId: string;
  basePriceM: number;
  demandTag?: string;
  reasonType?: string;
  disabled?: boolean;
}

const STANCE_CLASS: Record<ClubSaleTalk['stance'], string> = {
  warm: 'border-emerald-400/40 text-emerald-300',
  firm: 'border-amber-400/40 text-amber-300',
  tough: 'border-rose-400/40 text-rose-300',
};

/**
 * v12.89 price haggling for tier careers: sale offers, renewals and youth sales share it.
 * Renders nothing in careers without a club desk (older saves, story mode).
 */
export function PriceTalkPanel({
  talkId,
  kind,
  playerId,
  basePriceM,
  demandTag,
  reasonType,
  disabled = false,
}: PriceTalkPanelProps) {
  const { state, runClubBusiness } = useGame();
  const biz = state.season?.clubBusiness;
  if (!biz || state.storyMode || basePriceM < 2) return null;
  const talk = biz.talks[talkId];
  const isRenewal = kind === 'renewal';

  if (!talk) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          runClubBusiness({
            kind: 'talk_open',
            id: talkId,
            talk: kind,
            playerId,
            basePriceM,
            demandTag,
            reasonType,
          })
        }
        className="btn-ghost min-h-8 gap-1.5 px-3 py-1 text-[11px] whitespace-nowrap"
      >
        <Handshake className="h-3.5 w-3.5 text-amber-300" />
        {isRenewal ? '에이전트와 협상' : '가격 협상'}
      </button>
    );
  }

  const options = getTalkAskOptions(talk);
  const movedM = Math.abs(talk.priceM - talk.basePriceM);
  const counterPriceM =
    talk.counterPct === null
      ? null
      : Math.max(1, Math.round(talk.basePriceM * (1 + ((isRenewal ? -1 : 1) * talk.counterPct) / 100)));

  return (
    <div className="w-full space-y-2 rounded-md border border-line bg-canvas px-2.5 py-2 text-[11px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-extrabold text-slate-200">{isRenewal ? '에이전트' : '구매 구단'}</span>
        <span className={`rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap ${STANCE_CLASS[talk.stance]}`}>
          {STANCE_LABELS[talk.stance]}
        </span>
        <span className="text-slate-400 tabular-nums whitespace-nowrap">
          인내심 {talk.patience}/{talk.maxPatience}
        </span>
        <span className="ml-auto font-bold text-white tabular-nums whitespace-nowrap">
          €{talk.priceM}M
          {movedM > 0 && !talk.closed && (
            <span className="ml-1 text-emerald-300">
              ({formatSignedEuroM(isRenewal ? -movedM : movedM)})
            </span>
          )}
        </span>
      </div>

      {talk.lastReply && (
        <p
          aria-live="polite"
          className={`break-keep ${talk.closed ? 'font-bold text-rose-300' : 'text-slate-300'}`}
        >
          “{talk.lastReply}”
        </p>
      )}

      {!talk.closed && counterPriceM !== null && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => runClubBusiness({ kind: 'talk_counter', id: talkId })}
          className="btn-ghost min-h-8 border-emerald-500/50 px-3 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10 tabular-nums whitespace-nowrap"
        >
          역제안 €{counterPriceM}M 받기
        </button>
      )}

      {!talk.closed && options.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5">
          {options.map((o) => (
            <button
              key={o.totalPct}
              type="button"
              disabled={disabled || o.chancePct <= 0}
              onClick={() => runClubBusiness({ kind: 'talk_ask', id: talkId, totalPct: o.totalPct })}
              className="flex min-h-10 flex-col items-center justify-center rounded-md border border-line bg-panel px-1 py-1 tabular-nums transition-colors duration-150 hover:border-line-strong hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <span className="text-xs font-extrabold text-white">€{o.priceM}M</span>
              <span className="text-[10px] text-slate-400">성사 {o.chancePct}%</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
