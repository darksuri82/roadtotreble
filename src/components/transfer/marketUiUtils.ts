import { FORMATIONS } from '../../data/formations';
import { getLineForSubPosition } from '../../engine/positionEngine';
import type { FormationId } from '../../types/game';
import type { Player, Position, SubPosition } from '../../types/player';
import { josa } from '../../utils/josa';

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
  /** Full readable line, e.g. "내 주전 CB 82 대비 ▲+3 업그레이드" */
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
 * Order: the starter in the same formation slot (or its wing/full-back partner slot),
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

  if (!comparePlayer) {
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
    return {
      comparePlayer: null,
      comparePosLabel: targetSub,
      compareOvr: null,
      delta: 0,
      verdict: 'fill',
      lineLabel: `내 스쿼드 ${targetSub} 포지션 신규 보강`,
      deltaBadge: '신규',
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
    lineLabel = `${rolePrefix} ${comparePosLabel} ${comparePlayer.ovr} 대비 ▲+${delta} 업그레이드`;
    deltaBadge = `▲+${delta}`;
  } else if (delta === 0) {
    verdict = 'even';
    lineLabel = `${rolePrefix} ${comparePosLabel} ${josa(comparePlayer.ovr, '와/과')} 동급 · 로테이션 경쟁`;
    deltaBadge = '동급';
  } else {
    verdict = 'depth';
    lineLabel = `${rolePrefix} ${comparePosLabel} ${comparePlayer.ovr} 대비 ${delta} · 뎁스 보강`;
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

export const FA_FREE_SIGNING_TITLE = '계약금 €0 무료 영입 · FA 풀에 최대 2명 (OVR 76 이하)';
