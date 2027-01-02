import { FORMATIONS } from '../../data/formations';
import { coverUnavailableStarters } from '../../engine/conditionEngine';
import type { PlayerConditionMap } from '../../types/condition';
import type { FormationId, ManagerTraitId } from '../../types/game';
import type { Player } from '../../types/player';

interface InjuryCoverLineProps {
  formation: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  managerTraitId: ManagerTraitId | null;
  conditionMap?: PlayerConditionMap;
}

/** v12.91 the starters who are out of the next match and who kicks off for them (nothing when all are fit). */
export function InjuryCoverLine({ formation, starters, bench, managerTraitId, conditionMap }: InjuryCoverLineProps) {
  const { covers } = coverUnavailableStarters({ starters, bench, conditionMap, formation, managerTraitId });
  if (covers.length === 0) return null;
  const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 break-keep">
      {covers.map((c) => (
        <span key={c.outPlayer.id}>
          {c.inPlayer ? (
            <>
              <strong className="text-white">{c.outPlayer.name}</strong> {c.suspended ? '출전 정지' : '결장'} · {slots[c.slotIndex]?.subPosition}{' '}
              <strong className="text-white">{c.inPlayer.name}</strong> 선발
            </>
          ) : (
            <>
              <strong className="text-white">{c.outPlayer.name}</strong>{' '}
              {c.suspended ? '그대로 출전' : '부상 출전'} · 대신 뛸 벤치 선수 없음
            </>
          )}
        </span>
      ))}
    </div>
  );
}
