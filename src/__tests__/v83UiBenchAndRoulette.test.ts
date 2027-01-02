import { describe, expect, it } from 'vitest';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { optimizeBestLineup } from '../engine/lineupOptimizer';
import type { Player } from '../types/player';

function pickPlayersBySub(sub: string, count: number, excludeIds: Set<string>): Player[] {
  const matched = ACTIVE_PLAYERS.filter(
    (p) => !excludeIds.has(p.id) && (p.mainPositions ?? []).includes(sub as never),
  );
  const chosen = matched.slice(0, count);
  for (const p of chosen) excludeIds.add(p.id);
  return chosen;
}

function buildSampleSquad16(): { starters: Player[]; bench: Player[] } {
  const used = new Set<string>();
  const starters: Player[] = [
    ...pickPlayersBySub('GK', 1, used),
    ...pickPlayersBySub('LB', 1, used),
    ...pickPlayersBySub('CB', 2, used),
    ...pickPlayersBySub('RB', 1, used),
    ...pickPlayersBySub('CDM', 1, used),
    ...pickPlayersBySub('CM', 2, used),
    ...pickPlayersBySub('LW', 1, used),
    ...pickPlayersBySub('ST', 1, used),
    ...pickPlayersBySub('RW', 1, used),
  ];
  const bench: Player[] = [
    ...pickPlayersBySub('ST', 2, used),
    ...pickPlayersBySub('CM', 1, used),
    ...pickPlayersBySub('CB', 1, used),
    ...pickPlayersBySub('GK', 1, used),
  ];
  return { starters, bench };
}

describe('v8.3 free bench order & UCL A/M/D ratings', () => {
  it('sorts post-draft bench freely by line and OVR without forcing outfielders into fixed GK bench slot', () => {
    const used = new Set<string>();
    const gk1 = pickPlayersBySub('GK', 1, used)[0];
    const defs = [
      ...pickPlayersBySub('LB', 1, used),
      ...pickPlayersBySub('CB', 2, used),
      ...pickPlayersBySub('RB', 1, used),
    ];
    const mids = [...pickPlayersBySub('CDM', 1, used), ...pickPlayersBySub('CM', 2, used)];
    const fwds = [
      ...pickPlayersBySub('LW', 1, used),
      ...pickPlayersBySub('ST', 2, used),
      ...pickPlayersBySub('RW', 1, used),
    ];
    const extraMid = pickPlayersBySub('CM', 2, used);
    const extraDef = pickPlayersBySub('CB', 2, used);

    // 16 players with only 1 GK (who must start) → 0 GKs on bench
    const all16: Player[] = [gk1, ...defs, ...mids, ...fwds, ...extraMid, ...extraDef];
    expect(all16).toHaveLength(16);

    const optimized = optimizeBestLineup(
      all16.slice(0, 11),
      all16.slice(11, 16),
      '4-3-3',
      'balanced',
      null,
    );
    expect(optimized.starters[0]?.position).toBe('GK');
    expect(optimized.bench).toHaveLength(5);
    expect(optimized.bench.every((p) => p !== null)).toBe(true);
    // No bench player's position is mutated to GK; bench[0] is simply first non-GK by line order
    expect(optimized.bench.every((p) => p!.position !== 'GK')).toBe(true);
    const lineOrder = { GK: 0, DF: 1, MF: 2, FW: 3 } as const;
    for (let i = 1; i < optimized.bench.length; i += 1) {
      const prev = optimized.bench[i - 1]!;
      const curr = optimized.bench[i]!;
      const prevRank = lineOrder[prev.position];
      const currRank = lineOrder[curr.position];
      expect(prevRank).toBeLessThanOrEqual(currRank);
      if (prevRank === currRank) {
        expect(prev.ovr).toBeGreaterThanOrEqual(curr.ovr);
      }
    }
  });

  it('recomputes real-time A / M / D effective line OVR immediately on formation or starter swap (UCL squad parity)', () => {
    const { starters, bench } = buildSampleSquad16();
    const chemA = calculateChemistry('4-3-3', starters, 'possession', 'tiki_taka');
    const ratingsA = calculateTeamRatings(
      '4-3-3',
      starters,
      chemA.total,
      'tiki_taka',
      chemA.slotSynergies,
    );
    expect(ratingsA.effectiveAtt).toBeGreaterThan(50);
    expect(ratingsA.effectiveMid).toBeGreaterThan(50);
    expect(ratingsA.effectiveDef).toBeGreaterThan(50);

    // Swap a bench striker into CB slot (out-of-position) → effectiveDef must react immediately
    const swapped = [...starters];
    swapped[2] = bench[0]; // ST in CB slot
    const chemB = calculateChemistry('4-3-3', swapped, 'possession', 'tiki_taka');
    const ratingsB = calculateTeamRatings(
      '4-3-3',
      swapped,
      chemB.total,
      'tiki_taka',
      chemB.slotSynergies,
    );
    expect(ratingsB.effectiveDef).toBeLessThan(ratingsA.effectiveDef);
  });
});
