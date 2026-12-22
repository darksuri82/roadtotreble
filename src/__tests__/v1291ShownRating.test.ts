import { describe, expect, it } from 'vitest';
import { calculateChemistry } from '../engine/chemistryEngine';
import { computeFullPlayerOvrBreakdown } from '../engine/conditionEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import type { Player } from '../types/player';

/** The rating on the pitch card, in the player popup and in the squad list is the one the match uses. */
describe('v12.91 shown rating while a signing settles in', () => {
  const pick = (pos: Player['position'], n: number, used: Set<string>) =>
    ACTIVE_PLAYERS.filter((p) => p.position === pos && !used.has(p.id) && !p.isYouthAcademy)
      .slice(0, n)
      .map((p) => {
        used.add(p.id);
        return p;
      });
  const used = new Set<string>();
  const starters: Player[] = [...pick('GK', 1, used), ...pick('DF', 4, used), ...pick('MF', 3, used), ...pick('FW', 3, used)];
  const newcomer = starters[5];

  it('takes 1 off until the settling-in matches are over, like the chemistry engine', () => {
    const settling = calculateChemistry('4-3-3', starters, 'balanced', null, undefined, {
      adaptationMatches: { [newcomer.id]: 3 },
    }).slotSynergies[5];
    expect(settling.adaptationPenalty).toBe(-1);
    const shown = computeFullPlayerOvrBreakdown({
      baseOvr: 80,
      playerSynergyBonus: settling.neighborBonus,
      managerBonus: settling.managerBonus,
      adaptationPenalty: settling.adaptationPenalty,
    });
    expect(shown.finalEffectiveOvr).toBe(80 + settling.totalBonus - 1);
    expect(shown.summaryLine).toContain('팀 적응 -1');

    const settled = calculateChemistry('4-3-3', starters).slotSynergies[5];
    expect(settled.adaptationPenalty).toBeUndefined();
    const plain = computeFullPlayerOvrBreakdown({ baseOvr: 80, playerSynergyBonus: settled.neighborBonus });
    expect(plain.adaptationPenalty).toBe(0);
    expect(plain.summaryLine).not.toContain('팀 적응');
  });
});
