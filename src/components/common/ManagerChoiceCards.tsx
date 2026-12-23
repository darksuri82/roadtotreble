import { classifyChoiceRiskTier, previewChoiceStakes, type ManagerChoiceStake } from '../../data/managerEvents';
import type { ActiveManagerEvent, ManagerEventOutcomeItem } from '../../types/condition';

function signed(value: number, unit = ''): string {
  return unit
    ? `${value > 0 ? '+' : value < 0 ? '-' : ''}€${Math.abs(value)}M`
    : `${value > 0 ? '+' : ''}${value}`;
}

function StakeChip({ stake }: { stake: ManagerChoiceStake }) {
  const value = stake.delta ?? stake.cashM ?? 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded bg-canvas px-1.5 py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${
        value >= 0 ? 'text-emerald-300' : 'text-rose-300'
      }`}
    >
      <span className="font-semibold text-slate-300">{stake.label}</span>
      {stake.cashM !== undefined ? signed(value, 'M') : signed(value)}
    </span>
  );
}

const TIER_TEXT = { high: 'text-rose-300', medium: 'text-amber-300', safe: 'text-slate-400' } as const;

/** v12.91 the answers of a manager event: one line of what is said, then what is at stake. */
export function ManagerChoiceCards({
  event,
  onSelect,
  disabled = false,
}: {
  event: ActiveManagerEvent;
  onSelect: (choiceId: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-2">
      {event.choices.map((choice) => {
        const tier = classifyChoiceRiskTier(choice);
        const { win, lose } = previewChoiceStakes(event, choice);
        return (
          <button
            key={choice.id}
            type="button"
            disabled={disabled}
            data-sfx="confirm"
            onClick={() => onSelect(choice.id)}
            className="block w-full rounded-lg border border-line-strong bg-raised p-3 text-left transition-colors duration-150 cursor-pointer hover:border-slate-400/60 hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 text-[13px] font-extrabold text-white break-keep">{choice.label}</span>
              <span className={`shrink-0 text-[11px] font-bold tabular-nums whitespace-nowrap ${TIER_TEXT[typeof choice.successChance === 'number' && choice.failEffect ? tier : 'safe']}`}>
                {typeof choice.successChance === 'number' && choice.failEffect ? (
                  <>성공 {Math.round(choice.successChance * 100)}%</>
                ) : (
                  '안정'
                )}
              </span>
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-slate-300 break-keep">{choice.quote}</span>
            {win.length > 0 && (
              <span className="mt-2 flex flex-wrap items-center gap-1">
                {win.map((s) => (
                  <StakeChip key={s.label} stake={s} />
                ))}
              </span>
            )}
            {lose.length > 0 && (
              <span className="mt-1 flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500">실패하면</span>
                {lose.map((s) => (
                  <StakeChip key={s.label} stake={s} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** What really changed after an answer. */
export function ManagerOutcomeChips({
  outcomes,
  settlementM = 0,
  ticketM = 0,
}: {
  outcomes: readonly (Pick<ManagerEventOutcomeItem, 'label' | 'delta' | 'limit'> & { note?: string })[];
  settlementM?: number;
  ticketM?: number;
}) {
  if (outcomes.length === 0 && settlementM === 0 && ticketM === 0) return null;
  const tone = (v: number) => (v > 0 ? 'text-emerald-300' : v < 0 ? 'text-rose-300' : 'text-slate-400');
  const chip = 'inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2 py-1 text-xs font-bold tabular-nums whitespace-nowrap';
  return (
    <div className="flex flex-wrap gap-1.5">
      {outcomes.map((o, i) => (
        <span key={`${o.label}-${i}`} className={chip}>
          <span className="text-slate-200">{o.label} 사기</span>
          <span className={tone(o.delta)}>{o.delta === 0 ? (o.note ?? '그대로') : signed(o.delta)}</span>
          {o.limit && <span className="text-[11px] font-semibold text-slate-400">{o.limit}</span>}
        </span>
      ))}
      {settlementM !== 0 && (
        <span className={chip}>
          <span className="text-slate-200">시즌 뒤 정산</span>
          <span className={tone(settlementM)}>{signed(settlementM, 'M')}</span>
        </span>
      )}
      {ticketM !== 0 && (
        <span className={chip}>
          <span className="text-slate-200">티켓 수익</span>
          <span className={tone(ticketM)}>{signed(ticketM, 'M')}</span>
        </span>
      )}
    </div>
  );
}
