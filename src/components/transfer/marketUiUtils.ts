import type { Player, Position } from '../../types/player';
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

/**
 * Compares a transfer / FA target against our current best-matching starter
 * (prefers exact sub-position match, falling back to same position line; picks the
 * lowest-OVR starter in that group so upgrade impact reflects the slot being improved).
 */
export function compareWithUserStarter(
  target: Player,
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  overrideComparePlayerId?: string | null,
): StarterComparison {
  const activeStarters = starters.filter((p): p is Player => p !== null);
  const activeBench = bench.filter((p): p is Player => p !== null);
  const targetSub = target.mainPositions[0] ?? target.position;

  let comparePlayer: Player | null = null;
  if (overrideComparePlayerId) {
    comparePlayer =
      activeStarters.find((p) => p.id === overrideComparePlayerId) ??
      activeBench.find((p) => p.id === overrideComparePlayerId) ??
      null;
  }

  if (!comparePlayer) {
    const exactSubStarters = activeStarters.filter(
      (p) =>
        p.mainPositions[0] === targetSub ||
        p.mainPositions.includes(targetSub),
    );

    const samePosStarters = activeStarters.filter(
      (p) => p.position === target.position,
    );

    if (exactSubStarters.length > 0) {
      comparePlayer = [...exactSubStarters].sort((a, b) => a.ovr - b.ovr)[0];
    } else if (samePosStarters.length > 0) {
      comparePlayer = [...samePosStarters].sort((a, b) => a.ovr - b.ovr)[0];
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
    comparePlayer.mainPositions[0] ?? comparePlayer.position;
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
