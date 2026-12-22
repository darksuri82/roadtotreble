import { FORMATIONS } from '../../data/formations';
import { getLineForSubPosition } from '../../engine/positionEngine';
import type { FormationId } from '../../types/game';
import type { Player, Position, SubPosition } from '../../types/player';

export const MARKET_POS_CHIP_CLASS: Record<Position, string> = {
  FW: 'border-rose-400/35 bg-rose-500/[0.11] text-rose-200',
  MF: 'border-emerald-400/35 bg-emerald-500/[0.11] text-emerald-200',
  DF: 'border-sky-400/35 bg-sky-500/[0.11] text-sky-200',
  GK: 'border-amber-400/35 bg-amber-500/[0.11] text-amber-200',
};

export interface StarterComparison {
  comparePlayer: Player | null;
  comparePosLabel: string;
  compareOvr: number | null;
  delta: number;
  verdict: 'upgrade' | 'even' | 'depth' | 'fill';
  /** Full readable line, e.g. "내 주전 CB 82 대비" */
  lineLabel: string;
  /** Compact inline tag, e.g. "▲+3" or "=0" or "-2" */
  deltaBadge: string;
  attDelta: number;
  midDelta: number;
  defDelta: number;
  staDelta: number;
}

const SIDE_PARTNER: Partial<Record<SubPosition, SubPosition>> = {
  LW: 'LM',
  LM: 'LW',
  RW: 'RM',
  RM: 'RW',
  LB: 'LWB',
  LWB: 'LB',
  RB: 'RWB',
  RWB: 'RB',
};

const lowestOvr = (list: readonly Player[]): Player | null =>
  list.length > 0 ? [...list].sort((a, b) => a.ovr - b.ovr)[0] : null;

/**
 * Compares a transfer / FA target against our current best-matching starter.
 * An empty slot the player can stand in comes before any comparison (v12.91.0: a striker for an empty ST
 * was measured against the left winger). Then the starter in the same formation slot (or its wing/full-back partner slot),
 * then exact sub-position match, then the same line of the pitch. Picks the lowest-OVR
 * starter in that group so upgrade impact reflects the slot being improved.
 */
export function compareWithUserStarter(
  target: Player,
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  overrideComparePlayerId?: string | null,
  formationId?: FormationId,
): StarterComparison {
  const activeStarters = starters.filter((p): p is Player => p !== null);
  const activeBench = bench.filter((p): p is Player => p !== null);
  const targetSub = target.mainPositions[0] ?? target.position;
  const slots = formationId ? FORMATIONS[formationId]?.slots : undefined;
  const startersInSlots = (sub: SubPosition | undefined): Player[] =>
    !slots || !sub
      ? []
      : starters.filter(
          (p, idx): p is Player => p !== null && slots[idx]?.subPosition === sub,
        );

  let comparePlayer: Player | null = null;
  let compareSlotLabel: string | null = null;
  if (overrideComparePlayerId) {
    comparePlayer =
      activeStarters.find((p) => p.id === overrideComparePlayerId) ??
      activeBench.find((p) => p.id === overrideComparePlayerId) ??
      null;
  }

  let emptySlot: SubPosition | null = null;
  if (!comparePlayer && slots) {
    const isEmpty = (sub: SubPosition | undefined) =>
      Boolean(sub) && slots.some((slot, idx) => slot.subPosition === sub && !starters[idx]);
    const first = target.mainPositions[0];
    emptySlot =
      [first, first ? SIDE_PARTNER[first] : undefined, ...target.mainPositions.slice(1)].find(isEmpty) ?? null;
  }

  if (!comparePlayer && !emptySlot) {
    const targetSubPos = target.mainPositions[0];
    const sameSlotStarters = startersInSlots(targetSubPos);
    const partnerSlotStarters = startersInSlots(
      targetSubPos ? SIDE_PARTNER[targetSubPos] : undefined,
    );
    const exactSubStarters = activeStarters.filter(
      (p) =>
        p.mainPositions[0] === targetSub ||
        p.mainPositions.includes(targetSub),
    );

    const targetLine = targetSubPos ? getLineForSubPosition(targetSubPos) : target.position;
    const samePosStarters = activeStarters.filter(
      (p) => (p.mainPositions[0] ? getLineForSubPosition(p.mainPositions[0]) : p.position) === targetLine,
    );

    const sameSlotMatch = lowestOvr(sameSlotStarters);
    const slotMatch = sameSlotMatch ?? lowestOvr(partnerSlotStarters);
    if (slotMatch) {
      comparePlayer = slotMatch;
      compareSlotLabel =
        (sameSlotMatch ? targetSubPos : targetSubPos ? SIDE_PARTNER[targetSubPos] : null) ?? null;
    } else if (exactSubStarters.length > 0) {
      comparePlayer = lowestOvr(exactSubStarters);
    } else if (samePosStarters.length > 0) {
      comparePlayer = lowestOvr(samePosStarters);
    } else {
      const benchSamePos = activeBench
        .filter((p) => p.position === target.position)
        .sort((a, b) => b.ovr - a.ovr);
      comparePlayer = benchSamePos[0] ?? null;
    }
  }

  if (!comparePlayer) {
    // the list shows only the badge beside his first position, so an empty spot elsewhere is named in it
    const elsewhere = emptySlot !== null && emptySlot !== target.mainPositions[0];
    return {
      comparePlayer: null,
      comparePosLabel: emptySlot ?? targetSub,
      compareOvr: null,
      delta: 0,
      verdict: 'fill',
      lineLabel: !emptySlot
        ? `내 팀에 ${targetSub} 선수가 없습니다`
        : elsewhere
          ? '내 선발'
          : `내 선발 ${emptySlot}`,
      deltaBadge: elsewhere ? `${emptySlot} 빈자리` : '빈자리',
      attDelta: 0,
      midDelta: 0,
      defDelta: 0,
      staDelta: 0,
    };
  }

  const comparePosLabel =
    compareSlotLabel ?? comparePlayer.mainPositions[0] ?? comparePlayer.position;
  const delta = target.ovr - comparePlayer.ovr;
  const isStarterMatch = activeStarters.some((p) => p.id === comparePlayer!.id);
  const rolePrefix = isStarterMatch ? '내 주전' : '내 후보';

  let verdict: StarterComparison['verdict'] = 'depth';
  let lineLabel: string;
  let deltaBadge: string;

  if (delta > 0) {
    verdict = 'upgrade';
    lineLabel = `${rolePrefix} ${comparePosLabel} ${comparePlayer.ovr} 대비`;
    deltaBadge = `▲+${delta}`;
  } else if (delta === 0) {
    verdict = 'even';
    lineLabel = `${rolePrefix} ${comparePosLabel} ${comparePlayer.ovr} 대비`;
    deltaBadge = '동급';
  } else {
    verdict = 'depth';
    lineLabel = `${rolePrefix} ${comparePosLabel} ${comparePlayer.ovr} 대비`;
    deltaBadge = `${delta}`;
  }

  return {
    comparePlayer,
    comparePosLabel,
    compareOvr: comparePlayer.ovr,
    delta,
    verdict,
    lineLabel,
    deltaBadge,
    attDelta: target.att - comparePlayer.att,
    midDelta: target.mid - comparePlayer.mid,
    defDelta: target.def - comparePlayer.def,
    staDelta: target.stamina - comparePlayer.stamina,
  };
}

/** A veteran only 'starts right away' when he beats the man in his spot. */
export function describeVeteranFa(age: number, verdict: StarterComparison['verdict']): string {
  return verdict === 'upgrade' || verdict === 'fill'
    ? `${age}세지만 바로 주전으로 뜁니다. 계약금은 시세의 35~45%, 체력은 아껴 써야 합니다.`
    : `${age}세 베테랑입니다. 교체와 로테이션으로 쓰기 좋습니다. 계약금은 시세의 35~45%입니다.`;
}

export function getHeroOvrColor(ovr: number): string {
  if (ovr >= 88) return 'text-cyan-200';
  if (ovr >= 84) return 'text-emerald-200';
  if (ovr >= 80) return 'text-white';
  return 'text-slate-200';
}

export interface BudgetPreviewState {
  deltaM: number;
  label?: string;
}

/** Compact list chip: numeric OVR gaps get an `OVR` prefix so a bare `-9` never stands alone. */
export function formatComparisonChip(comparison: Pick<StarterComparison, 'verdict' | 'deltaBadge'>): string {
  return comparison.verdict === 'upgrade' || comparison.verdict === 'depth'
    ? `OVR ${comparison.deltaBadge}`
    : comparison.deltaBadge;
}

export const FA_FREE_SIGNING_TITLE = '계약금 없이 데려옵니다. OVR 76 이하만, 한 번에 2명까지 나옵니다.';
