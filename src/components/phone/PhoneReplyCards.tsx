import { classifyChoiceRiskTier, previewChoiceStakes } from '../../data/managerEvents';
import { PLEDGE_STAKES } from '../../engine/narrativePhoneEngine';
import type { ActiveManagerEvent } from '../../types/condition';
import type { ManagerInboxItem } from '../../types/managerPhone';

const signed = (value: number): string => `${value > 0 ? '+' : ''}${value}`;

function Stake({ label, value }: { label: string; value: number }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded bg-canvas px-1.5 py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${
        value >= 0 ? 'text-emerald-300' : 'text-rose-300'
      }`}
    >
      <span className="font-semibold text-slate-300">{label}</span>
      {signed(value)}
    </span>
  );
}

/** What a bold word to a rival is about: the match ahead, or the tie or the trophy it settles */
function pledgeWords(item: Pick<ManagerInboxItem, 'facts'>): readonly [won: string, lost: string] {
  const tie = item.facts?.tie;
  if (tie === 'final') return ['우승하면', '지면'];
  return tie ? ['올라가면', '떨어지면'] : ['이기면', '지면'];
}

interface StakeRow {
  when?: string;
  stakes: { label: string; value: number }[];
}

/**
 * v13.1.0 the replies to a rival manager, an old pupil or a reporter. A bold word to a rival has no odds:
 * the next match against him decides it.
 */
export function PhoneReplyCards({
  event,
  item,
  movesReputation,
  onSelect,
}: {
  event: ActiveManagerEvent;
  item: ManagerInboxItem;
  /** careers with a club office: a bold line in the papers moves how the club is seen */
  movesReputation: boolean;
  onSelect: (choiceId: string) => void;
}) {
  const { channel } = item;
  const [won, lost] = pledgeWords(item);
  return (
    <div className="space-y-2">
      {event.choices.map((choice) => {
        const isPledge = channel === 'rival_manager' && choice.id === 'bold';
        const hasOdds = typeof choice.successChance === 'number' && Boolean(choice.failEffect);
        const preview = previewChoiceStakes(event, choice);
        const seen = movesReputation && channel === 'press' && choice.id === 'bold';
        const read = (rows: typeof preview.win, reputation: number) => [
          ...rows.map((r) => ({ label: r.label, value: r.delta ?? 0 })),
          ...(seen ? [{ label: '구단 평판', value: reputation }] : []),
        ];
        const rows: StakeRow[] = isPledge
          ? [
              { when: won, stakes: [{ label: '팀 사기', value: PLEDGE_STAKES.win }] },
              { when: lost, stakes: [{ label: '팀 사기', value: PLEDGE_STAKES.loss }] },
            ]
          : [{ stakes: read(preview.win, 1) }, ...(hasOdds ? [{ when: '실패하면', stakes: read(preview.lose, -1) }] : [])];
        const tier = isPledge
          ? { text: '경기로 결정', tone: 'text-amber-300' }
          : hasOdds
            ? {
                text: `성공 ${Math.round((choice.successChance ?? 0) * 100)}%`,
                tone: classifyChoiceRiskTier(choice) === 'high' ? 'text-rose-300' : 'text-amber-300',
              }
            : { text: '안정', tone: 'text-slate-400' };
        return (
          <button
            key={choice.id}
            type="button"
            data-sfx="confirm"
            onClick={() => onSelect(choice.id)}
            className="block w-full rounded-lg border border-line-strong bg-raised p-3 text-left transition-colors duration-150 cursor-pointer hover:border-slate-400/60 hover:bg-hover"
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 text-[13px] font-extrabold text-white break-keep">{choice.label}</span>
              <span className={`shrink-0 text-[11px] font-bold tabular-nums whitespace-nowrap ${tier.tone}`}>{tier.text}</span>
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-slate-300 break-keep">{choice.quote}</span>
            {rows.some((r) => r.stakes.length > 0) && (
              <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                {rows
                  .filter((r) => r.stakes.length > 0)
                  .map((r) => (
                    <span key={r.when ?? 'win'} className="flex flex-wrap items-center gap-1">
                      {r.when && <span className="text-[11px] font-semibold text-slate-500">{r.when}</span>}
                      {r.stakes.map((s) => (
                        <Stake key={s.label} label={s.label} value={s.value} />
                      ))}
                    </span>
                  ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** How a reply turned out later: the match it was about, or the club's name in the papers */
export function PhoneReplyResult({ item, isWaiting }: { item: ManagerInboxItem; isWaiting: boolean }) {
  const result = item.facts?.result;
  if (!isWaiting && !result && !item.reputationDelta) return null;
  const [won, lost] = pledgeWords(item);
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-400 tabular-nums">
      {isWaiting && !result && `경기 전 · ${won} 팀 사기 ${signed(PLEDGE_STAKES.win)}, ${lost} ${PLEDGE_STAKES.loss}`}
      {result && <span className="whitespace-nowrap">경기 결과 {result}</span>}
      {item.reputationDelta ? <Stake label="구단 평판" value={item.reputationDelta} /> : null}
    </p>
  );
}
